export type CameraNavMode = 'orbit' | 'move';

export type MoveDirection = 'up' | 'down' | 'left' | 'right';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface PanBasis {
  right: Vec3Like;
  up: Vec3Like;
}

export interface PanBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface MoveInputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export function createEmptyMoveInput(): MoveInputState {
  return { up: false, down: false, left: false, right: false };
}

export function hasActiveMoveInput(input: MoveInputState): boolean {
  return input.up || input.down || input.left || input.right;
}

/**
 * Computes a frame-rate-independent screen-space pan offset along the camera's
 * right & up basis vectors so "Atas/Bawah/Kiri/Kanan" always matches the user's screen.
 */
export function computeScreenSpacePanDelta(
  input: MoveInputState,
  basis: PanBasis,
  distanceToTarget: number,
  deltaSeconds: number,
  speedMultiplier = 0.65
): Vec3Like {
  const horiz = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const vert = (input.up ? 1 : 0) - (input.down ? 1 : 0);

  if (horiz === 0 && vert === 0 || deltaSeconds <= 0) {
    return { x: 0, y: 0, z: 0 };
  }

  // Normalize diagonal motion so moving up+right isn't faster than cardinal movement
  const invMag = horiz !== 0 && vert !== 0 ? Math.SQRT1_2 : 1;
  const nx = horiz * invMag;
  const ny = vert * invMag;

  // Scale pan speed gently by camera distance so close-up PAN and wide WAN/Globe feel equally smooth
  const step = Math.max(2.4, distanceToTarget * speedMultiplier) * Math.min(deltaSeconds, 0.1);

  return {
    x: (basis.right.x * nx + basis.up.x * ny) * step,
    y: (basis.right.y * nx + basis.up.y * ny) * step,
    z: (basis.right.z * nx + basis.up.z * ny) * step,
  };
}

/**
 * Applies a pan delta to both camera target and camera position while clamping target
 * inside safe scene bounds so the user can never pan completely out of the world.
 */
export function applyClampedPan(
  cameraPos: Vec3Like,
  targetPos: Vec3Like,
  delta: Vec3Like,
  bounds: PanBounds
): { nextCamera: Vec3Like; nextTarget: Vec3Like } {
  const clampedTarget: Vec3Like = {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, targetPos.x + delta.x)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, targetPos.y + delta.y)),
    z: Math.max(bounds.minZ, Math.min(bounds.maxZ, targetPos.z + delta.z)),
  };

  const appliedDx = clampedTarget.x - targetPos.x;
  const appliedDy = clampedTarget.y - targetPos.y;
  const appliedDz = clampedTarget.z - targetPos.z;

  return {
    nextTarget: clampedTarget,
    nextCamera: {
      x: cameraPos.x + appliedDx,
      y: cameraPos.y + appliedDy,
      z: cameraPos.z + appliedDz,
    },
  };
}
