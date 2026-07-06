export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface Hold {
  id: string;
  coordinate: Vector3D;
  type: 'start' | 'hand' | 'foot' | 'finish';
  color: string;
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
