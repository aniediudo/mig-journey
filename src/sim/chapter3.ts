import { clamp } from './physiology';
import { resolveResistance, type ResistanceResult } from './resistance';
import type { Chapter3State, EndingType, ProtagonistMode } from './types';

export const TRIPOLI_WORKSHOP_EXIT_FEE_LYD = 1350;

export function createInitialChapter3State(): Chapter3State {
  return {
    braqRefusalAttempted: false,
    braqOutcome: null,
    tripoliExitPaid: false,
    truckStillnessNoise: 0,
    truckCheckpointPassed: false,
    truckSpotted: false,
    boatWaterLevel: 18, // 0 (dry) to 100 (capsized)
    boatProgressPct: 0, // 0 to 100
    coastGuardSpotlightActive: false,
    coastGuardIntercepted: false,
    ending: null,
  };
}

/**
 * Resolves the Braq Smuggling Farm collective forced-labour standoff (Day 38).
 * Grounded in FIJ Part III: ~20 multinational migrants (Nigeria, Ghana, Niger, South Sudan)
 * unite inside the hut to refuse unpaid farm work under a stick-wielding overseer.
 */
export function resolveBraqFarmStandoff(
  state: Chapter3State,
  action: 'collective_refusal' | 'comply_farm_labour',
  groupSolidarity: number,
  playerStamina: number
): { next: Chapter3State; result: ResistanceResult } {
  const result = resolveResistance({
    action: action === 'collective_refusal' ? 'collective_sitdown' : 'comply_quietly',
    groupSolidarity,
    threatThreshold: 62,
    playerStamina,
    armedThreat: false, // stick-wielding overseer, not rifle militia
  });

  return {
    result,
    next: {
      ...state,
      braqRefusalAttempted: true,
      braqOutcome: result.outcome,
    },
  };
}

/**
 * Steps the Tripoli commercial-truck disguise stealth check:
 * Player wears paint-stained factory clothes hidden under water containers & furniture.
 * Holding breath/stillness during tailgate inspection prevents police detection.
 */
export function stepTripoliTruckStealth(
  state: Chapter3State,
  holdingBreath: boolean,
  dtSeconds: number
): { next: Chapter3State; spotted: boolean } {
  const noiseDelta = holdingBreath ? -14 * dtSeconds : 24 * dtSeconds;
  const nextNoise = clamp(state.truckStillnessNoise + noiseDelta, 0, 100);
  const spotted = nextNoise >= 100;

  return {
    spotted,
    next: {
      ...state,
      truckStillnessNoise: Number(nextNoise.toFixed(1)),
      truckSpotted: spotted,
    },
  };
}

/**
 * Steps the Mediterranean open-sea dinghy buoyancy & wave crisis (Day 47):
 * Overcrowded 70+ passenger boat in dark swells; water floods in continuously;
 * player bails water and ducks beneath gunwale when Coast Guard spotlights sweep.
 */
export function stepMediterraneanBoat(
  state: Chapter3State,
  dtSeconds: number,
  options: {
    bailing: boolean;
    duckingSpotlight: boolean;
    spotlightActive: boolean;
  }
): { next: Chapter3State; capsized: boolean; intercepted: boolean; reachedOpenWater: boolean } {
  const waveFloodRate = 5.4; // % per second
  const bailRate = options.bailing ? 14.5 : 0;
  const nextWater = clamp(state.boatWaterLevel + (waveFloodRate - bailRate) * dtSeconds, 0, 100);

  const forwardRate = options.bailing ? 3.2 : 5.2;
  const nextProgress = clamp(state.boatProgressPct + forwardRate * dtSeconds, 0, 100);

  const capsized = nextWater >= 100;
  const intercepted = options.spotlightActive && !options.duckingSpotlight && options.bailing;
  const reachedOpenWater = !capsized && !intercepted && nextProgress >= 100;

  return {
    capsized,
    intercepted,
    reachedOpenWater,
    next: {
      ...state,
      boatWaterLevel: Number(nextWater.toFixed(1)),
      boatProgressPct: Number(nextProgress.toFixed(1)),
      coastGuardSpotlightActive: options.spotlightActive,
      coastGuardIntercepted: state.coastGuardIntercepted || intercepted,
    },
  };
}

export function resolveFinalEnding(
  state: Chapter3State,
  mode: ProtagonistMode,
  choice: 'attempt_sea' | 'stay_tripoli' | 'witness_exit',
  seaOutcome?: 'survived' | 'intercepted' | 'capsized'
): { next: Chapter3State; ending: EndingType } {
  let ending: EndingType;

  if (choice === 'witness_exit' && mode === 'journalist') {
    ending = 'witness_exit';
  } else if (choice === 'stay_tripoli') {
    ending = 'tripoli_loop';
  } else if (seaOutcome === 'intercepted') {
    ending = 'coast_guard_detention';
  } else if (seaOutcome === 'capsized') {
    ending = 'sea_tragedy';
  } else {
    ending = 'mediterranean_survivor';
  }

  return {
    ending,
    next: {
      ...state,
      ending,
    },
  };
}
