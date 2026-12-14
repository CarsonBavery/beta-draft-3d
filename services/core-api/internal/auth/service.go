package auth

import (
	"context"
	"crypto/subtle"
	"net/http"
	"os"
	"strings"
)

const serviceContextKey contextKey = "auth_service"

// ServiceFromRequest reports whether the request carries the internal service
// token (Authorization: Bearer <MESH_PROCESSOR_TOKEN>). Service-only mutations
// such as updateWallMesh are disabled entirely while the variable is unset.
func ServiceFromRequest(r *http.Request) bool {
	want := os.Getenv("MESH_PROCESSOR_TOKEN")
	if want == "" {
		return false
	}
	got, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	return ok && subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}

// WithService marks the context as an authenticated internal service call.
func WithService(ctx context.Context) context.Context {
	return context.WithValue(ctx, serviceContextKey, true)
}

// IsService reports whether WithService marked the context.
func IsService(ctx context.Context) bool {
	ok, _ := ctx.Value(serviceContextKey).(bool)
	return ok
}
