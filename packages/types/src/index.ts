export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export type HoldKind = 'jug' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'volume';
export type HoldSize = 'xs' | 's' | 'm' | 'l' | 'xl';

/**
 * A hold shape. modelUrl points at a .glb whose flat back lies on the XY plane,
 * with +Z out of the wall and +Y up, in metres.
 */
export interface HoldDesign {
  id: string;
  name: string;
  kind: HoldKind;
  size: HoldSize;
  modelUrl: string;
}

/** How many of one design, in one colour, a gym owns. */
export interface InventoryItem {
  id: string;
  gymId: string;
  design: HoldDesign;
  color: string;
  colorName: string;
  quantity: number;
  /** Mounted on non-archived routes. */
  onWall: number;
  /** quantity - onWall */
  available: number;
}

/** An inventory hold mounted on a wall as part of a route. */
export interface Hold {
  id: string;
  routeId: string;
  inventoryItemId: string;
  design: HoldDesign;
  color: string;
  colorName: string;
  position: Vector3D;
  /** Wall surface normal at position; the model's +Z is aligned to it. */
  normal: Vector3D;
  /** Spin around the normal, radians. */
  rotation: number;
}

export interface Route {
  id: string;
  name: string;
  grade: string;
  holds: Hold[];
  setterId: string;
  gymId: string;
}

export interface Gym {
  id: string;
  name: string;
  walls: {
    id: string;
    name: string;
    meshUrl: string;
  }[];
}

export interface Tick {
  id: string;
  userId: string;
  routeId: string;
  completedAt: string;
  attempts: number;
}
