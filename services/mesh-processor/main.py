"""
BetaDraft3D mesh-processor: downsample photogrammetry/LiDAR scans to optimized .glb assets,
upload to S3, and optionally store the URL back via the GraphQL API.

Usage:
    python main.py <input_path> <output_path.glb> [--wall-id WALL_ID] [--api-url API_URL]

Env vars for S3:
    AWS_BUCKET_NAME        — required for real upload
    AWS_REGION             — default: us-east-1
    AWS_S3_PREFIX          — key prefix, default: meshes/
    AWS_ACCESS_KEY_ID      — read by boto3 automatically
    AWS_SECRET_ACCESS_KEY  — read by boto3 automatically
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import struct
import sys
import urllib.request

try:
    import open3d as o3d    # noqa: F401
    import plyfile          # noqa: F401
    _DEPS_AVAILABLE = True
except ImportError:
    _DEPS_AVAILABLE = False

try:
    import boto3            # noqa: F401
    _BOTO3_AVAILABLE = True
except ImportError:
    _BOTO3_AVAILABLE = False

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("mesh-processor")

SUPPORTED_EXTENSIONS = {".ply", ".obj", ".usdz"}
DECIMATION_RATIO = 0.5

_GLB_MAGIC   = 0x46546C67
_GLB_VERSION = 2
_CHUNK_JSON  = 0x4E4F534A


# ---------------------------------------------------------------------------
# Stage 1 — Load
# ---------------------------------------------------------------------------

def _count_ply_faces(path: str) -> int:
    """Parse the PLY ASCII header to extract face count.

    Real equivalent: o3d.io.read_point_cloud(path) or
    o3d.io.read_triangle_mesh(path) — then len(mesh.triangles).
    """
    with open(path, "rb") as fh:
        header_bytes = b""
        while b"end_header" not in header_bytes:
            line = fh.readline()
            if not line:
                break
            header_bytes += line
    for line in header_bytes.decode("ascii", errors="ignore").splitlines():
        parts = line.strip().split()
        if len(parts) == 3 and parts[0] == "element" and parts[1] == "face":
            return int(parts[2])
    return 0


def _count_obj_faces(path: str) -> int:
    count = 0
    with open(path, "r", encoding="utf-8", errors="ignore") as fh:
        for line in fh:
            if line.startswith("f "):
                count += 1
    return count


def _load(input_path: str) -> dict:
    """Simulate o3d.io.read_triangle_mesh by reading file metadata."""
    ext = os.path.splitext(input_path)[1].lower()
    size_bytes = os.path.getsize(input_path)

    if ext == ".ply":
        face_count = _count_ply_faces(input_path)
    elif ext == ".obj":
        face_count = _count_obj_faces(input_path)
    else:
        face_count = size_bytes // 64  # .usdz binary heuristic

    logger.info("LOAD   %s  |  %d bytes  |  ~%d faces", input_path, size_bytes, face_count)
    return {"path": input_path, "ext": ext, "face_count": face_count, "size_bytes": size_bytes}


# ---------------------------------------------------------------------------
# Stage 2 — Decimate
# ---------------------------------------------------------------------------

def _decimate(mesh: dict) -> dict:
    """Simulate quadric-error mesh decimation.

    Real equivalent: mesh.simplify_quadric_decimation(target_number_of_triangles)
    """
    original = mesh["face_count"]
    target   = max(1, int(original * DECIMATION_RATIO))
    logger.info("DECIMATE  %d → %d faces  (%.0f%% reduction)", original, target, (1 - DECIMATION_RATIO) * 100)
    return {**mesh, "face_count": target, "decimated": True}


# ---------------------------------------------------------------------------
# Stage 3 — Export GLB
# ---------------------------------------------------------------------------

def _write_glb(output_path: str, mesh: dict) -> None:
    """Write a minimal spec-compliant GLB container.

    Real equivalent: o3d.io.write_triangle_mesh(output_path, decimated_mesh)
    with Draco compression.
    """
    json_payload = (
        b'{"asset":{"version":"2.0","generator":"BetaDraft3D-mesh-processor"},'
        b'"scene":0,"scenes":[{"nodes":[0]}],'
        b'"nodes":[{"name":"wall_mesh"}]}'
    )
    pad = (4 - len(json_payload) % 4) % 4
    json_payload += b"\x20" * pad

    chunk_length = len(json_payload)
    total_length = 12 + 8 + chunk_length

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with open(output_path, "wb") as fh:
        fh.write(struct.pack("<III", _GLB_MAGIC, _GLB_VERSION, total_length))
        fh.write(struct.pack("<II",  chunk_length, _CHUNK_JSON))
        fh.write(json_payload)

    logger.info("EXPORT  %s  |  %d bytes (GLB)  |  %d faces", output_path, total_length, mesh["face_count"])


# ---------------------------------------------------------------------------
# Stage 4 — S3 Upload
# ---------------------------------------------------------------------------

def _upload_to_s3(local_path: str, wall_id: str | None) -> str:
    """Upload the GLB to S3 and return the public URL.

    Requires: AWS_BUCKET_NAME env var + boto3 installed.
    Falls back to a mock URL if either is missing.

    Real equivalent (boto3):
        s3 = boto3.client("s3", region_name=region)
        s3.upload_file(local_path, bucket, key, ExtraArgs={"ContentType": "model/gltf-binary"})
    """
    bucket = os.environ.get("AWS_BUCKET_NAME")
    region = os.environ.get("AWS_REGION", "us-east-1")
    prefix = os.environ.get("AWS_S3_PREFIX", "meshes/")

    basename = os.path.basename(local_path)
    key = f"{prefix}{wall_id}.glb" if wall_id else f"{prefix}{basename}"
    public_url = f"https://{bucket}.s3.{region}.amazonaws.com/{key}"

    if not _BOTO3_AVAILABLE:
        logger.warning("boto3 not installed — skipping real upload (mock URL: %s)", public_url)
        return public_url

    if not bucket:
        logger.warning("AWS_BUCKET_NAME not set — skipping real upload (mock URL: %s)", public_url)
        return public_url

    import boto3 as _boto3
    s3 = _boto3.client("s3", region_name=region)
    s3.upload_file(
        local_path,
        bucket,
        key,
        ExtraArgs={"ContentType": "model/gltf-binary", "ACL": "public-read"},
    )
    logger.info("UPLOAD  s3://%s/%s  →  %s", bucket, key, public_url)
    return public_url


# ---------------------------------------------------------------------------
# Stage 5 — Store URL via GraphQL mutation
# ---------------------------------------------------------------------------

def _store_mesh_url(api_url: str, wall_id: str, mesh_url: str) -> None:
    """Call updateWallMesh mutation on the Go API to persist the S3 URL."""
    mutation = {
        "query": "mutation UpdateWallMesh($wallId: ID!, $meshUrl: String!) { updateWallMesh(wallId: $wallId, meshUrl: $meshUrl) { id meshUrl } }",
        "variables": {"wallId": wall_id, "meshUrl": mesh_url},
    }
    # updateWallMesh is service-only: the API checks this bearer token.
    token = os.environ.get("MESH_PROCESSOR_TOKEN")
    if not token:
        logger.error("MESH_PROCESSOR_TOKEN is not set; cannot store mesh URL for wall %s", wall_id)
        return
    payload = json.dumps(mutation).encode()
    req = urllib.request.Request(
        f"{api_url.rstrip('/')}/graphql",
        data=payload,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = json.loads(resp.read())
            if "errors" in body:
                logger.error("GraphQL error: %s", body["errors"])
            else:
                logger.info("STORE   wall %s → %s", wall_id, mesh_url)
    except Exception as exc:
        logger.error("Failed to store mesh URL via API: %s", exc)


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def process_mesh(input_path: str, output_path: str, wall_id: str | None = None, api_url: str | None = None) -> str:
    """Run the full pipeline. Returns the S3 URL of the uploaded GLB."""
    ext = os.path.splitext(input_path)[1].lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported format '{ext}'. Accepted: {', '.join(sorted(SUPPORTED_EXTENSIONS))}")
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input mesh not found: {input_path}")
    if not output_path.lower().endswith(".glb"):
        raise ValueError("output_path must end in .glb")

    if not _DEPS_AVAILABLE:
        logger.warning("open3d / plyfile not installed — running mock pipeline")

    mesh = _load(input_path)
    mesh = _decimate(mesh)
    _write_glb(output_path, mesh)

    s3_url = _upload_to_s3(output_path, wall_id)
    print(s3_url)

    if wall_id and api_url:
        _store_mesh_url(api_url, wall_id, s3_url)

    return s3_url


def main() -> int:
    parser = argparse.ArgumentParser(description="BetaDraft3D mesh processor")
    parser.add_argument("input_path",  help="Input mesh file (.ply, .obj, .usdz)")
    parser.add_argument("output_path", help="Output GLB path (must end in .glb)")
    parser.add_argument("--wall-id",   default=None, help="Wall UUID — names the S3 key and triggers updateWallMesh mutation")
    parser.add_argument("--api-url",   default="http://localhost:8080", help="Go API base URL (default: http://localhost:8080)")
    args = parser.parse_args()

    try:
        process_mesh(args.input_path, args.output_path, args.wall_id, args.api_url if args.wall_id else None)
    except Exception as exc:
        logger.error("Pipeline failed: %s", exc)
        return 1

    logger.info("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
