import { clamp } from './physiology';

export type CheckpointZone = 'none' | 'officer' | 'back_cover' | 'perimeter_bypass';

export interface CheckpointSpatialState {
  playerX: number; // -8.5 (west cover) to +8.5 (east dunes)
  playerZ: number; // +2.5 (near truck) to -12.5 (past barrier)
  crouching: boolean;
  sprinting: boolean;
  searchlightX: number;
  detection: number; // 0 to 100
  inSpotlight: boolean;
  inSoldierVision: boolean;
  activeZone: CheckpointZone;
  sackStashedAtBack: boolean;
  caughtBySpotlight: boolean;
}

export interface SpatialMoveInput {
  moveX: number; // -1 (left/west) to +1 (right/east)
  moveZ: number; // -1 (forward/north toward barrier) to +1 (back/south)
  crouching: boolean;
  sprinting: boolean;
}

export const CHECKPOINT_BOUNDS = {
  minX: -8.5,
  maxX: 8.5,
  minZ: -12.5,
  maxZ: 2.8,
} as const;

export const CHECKPOINT_ZONES = {
  officer: { x: 0, z: -4.5, radius: 2.1 },
  back_cover: { x: -5.2, z: -2.4, radius: 2.2 },
  perimeter_bypass: { x: 7.0, z: -10.2, radius: 2.3 },
} as const;

export const SEARCHLIGHT_ORIGIN = { x: 5.4, z: -12.5 } as const;
export const SOLDIER_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -1.4, z: -7.2 },
  { x: 1.8, z: -7.2 },
];

export function createInitialCheckpointSpatial(): CheckpointSpatialState {
  return {
    playerX: 0,
    playerZ: 1.8,
    crouching: false,
    sprinting: false,
    searchlightX: 0,
    detection: 0,
    inSpotlight: false,
    inSoldierVision: false,
    activeZone: 'none',
    sackStashedAtBack: false,
    caughtBySpotlight: false,
  };
}

/**
 * Deterministic sweeping searchlight target X coordinate across the checkpoint yard.
 */
export function computeSearchlightTargetX(timeSeconds: number): number {
  return Math.sin(timeSeconds * 0.78) * 6.4;
}

/**
 * Geometric check: is point (x, z) inside the sweeping searchlight cone originating
 * from the guard shack (5.4, -12.5) toward (lightTargetX, -3.5)?
 */
export function isPointInSearchlight(x: number, z: number, lightTargetX: number): boolean {
  const ox = SEARCHLIGHT_ORIGIN.x;
  const oz = SEARCHLIGHT_ORIGIN.z;
  const tx = lightTargetX;
  const tz = -3.5;

  const dx = tx - ox;
  const dz = tz - oz;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return false;

  // Project player position onto searchlight ray
  const t = ((x - ox) * dx + (z - oz) * dz) / lenSq;
  // Beam extends from guard shack (t > 0.12) out to truck perimeter (t <= 1.85)
  if (t < 0.12 || t > 1.85) return false;

  const projX = ox + t * dx;
  const projZ = oz + t * dz;
  const perpDist = Math.hypot(x - projX, z - projZ);

  // Cone widens with distance from the tower
  const coneRadius = 0.7 + t * 1.45;
  return perpDist <= coneRadius;
}

/**
 * Checks whether player is within close soldier vision range near the barrier.
 */
export function isPointInSoldierVision(x: number, z: number, crouching: boolean): boolean {
  const radius = crouching ? 2.2 : 3.35;
  return SOLDIER_POSITIONS.some((s) => Math.hypot(x - s.x, z - s.z) <= radius);
}

/**
 * Determines which interactive checkpoint zone the player is standing in.
 */
export function detectCheckpointZone(x: number, z: number): CheckpointZone {
  if (
    Math.hypot(x - CHECKPOINT_ZONES.perimeter_bypass.x, z - CHECKPOINT_ZONES.perimeter_bypass.z) <=
    CHECKPOINT_ZONES.perimeter_bypass.radius
  ) {
    return 'perimeter_bypass';
  }
  if (
    Math.hypot(x - CHECKPOINT_ZONES.back_cover.x, z - CHECKPOINT_ZONES.back_cover.z) <=
    CHECKPOINT_ZONES.back_cover.radius
  ) {
    return 'back_cover';
  }
  if (
    Math.hypot(x - CHECKPOINT_ZONES.officer.x, z - CHECKPOINT_ZONES.officer.z) <=
    CHECKPOINT_ZONES.officer.radius
  ) {
    return 'officer';
  }
  return 'none';
}

/**
 * Advances one frame of live 3D spatial stealth movement across the Séguédine checkpoint.
 * Returns updated spatial state and physical exertion (0-1) to feed into tickPhysiology.
 */
export function stepCheckpointStealth(
  state: CheckpointSpatialState,
  input: SpatialMoveInput,
  dtSeconds: number,
  timeSeconds: number,
  stamina: number
): { next: CheckpointSpatialState; exertion: number } {
  const mag = Math.hypot(input.moveX, input.moveZ);
  const normX = mag > 0.001 ? input.moveX / Math.max(1, mag) : 0;
  const normZ = mag > 0.001 ? input.moveZ / Math.max(1, mag) : 0;
  const isMoving = mag > 0.05;

  const canSprint = input.sprinting && !input.crouching && stamina > 8;
  let speed = 3.2; // normal walk
  let exertion = 0;

  if (isMoving) {
    if (input.crouching) {
      speed = 1.9;
      exertion = 0.25;
    } else if (canSprint) {
      speed = 5.1;
      exertion = 0.92;
    } else {
      speed = stamina < 15 ? 2.1 : 3.2;
      exertion = 0.42;
    }
  }

  const nextX = clamp(
    state.playerX + normX * speed * dtSeconds,
    CHECKPOINT_BOUNDS.minX,
    CHECKPOINT_BOUNDS.maxX
  );
  const nextZ = clamp(
    state.playerZ + normZ * speed * dtSeconds,
    CHECKPOINT_BOUNDS.minZ,
    CHECKPOINT_BOUNDS.maxZ
  );

  const searchlightX = computeSearchlightTargetX(timeSeconds);
  const inSpotlight = isPointInSearchlight(nextX, nextZ, searchlightX);
  const inSoldierVision = isPointInSoldierVision(nextX, nextZ, input.crouching);
  const activeZone = detectCheckpointZone(nextX, nextZ);

  let detection = state.detection;
  if (inSpotlight) {
    const spikeRate = input.crouching ? 30 : canSprint ? 58 : 44;
    detection = clamp(detection + spikeRate * dtSeconds, 0, 100);
  } else if (inSoldierVision && activeZone !== 'officer') {
    const visionRate = input.crouching ? 16 : 28;
    detection = clamp(detection + visionRate * dtSeconds, 0, 100);
  } else {
    // Cool down when hidden in shadows
    detection = clamp(detection - 15 * dtSeconds, 0, 100);
  }

  const caughtBySpotlight = state.caughtBySpotlight || detection >= 100;

  return {
    exertion,
    next: {
      ...state,
      playerX: Number(nextX.toFixed(3)),
      playerZ: Number(nextZ.toFixed(3)),
      crouching: input.crouching,
      sprinting: canSprint && isMoving,
      searchlightX,
      detection: Number(detection.toFixed(2)),
      inSpotlight,
      inSoldierVision,
      activeZone,
      caughtBySpotlight,
    },
  };
}
