import type { PhysiologyState } from './types';

export const EXCHANGE_RATES = {
  CFA_TO_NGN: 3,
  LYD_TO_NGN: 172.4,
} as const;

export const REASONS_TO_STAY_ALIVE: readonly string[] = [
  '1. Your mother still waits for a voice note confirming you reached Sabha.',
  '2. The tailor who sewed your hidden pocket did not stitch a shroud.',
  '3. If you sleep, you fall off. If you fall off, nobody stops the Tundra.',
  '4. Two pairs of hands gripped the same rope—stay awake so you do not drag the next man.',
  '5. Dawn is less than four hours away; the desert wind always breaks before sunrise.',
  '6. You still have your passport dry inside the lining.',
  '7. Every mile past Agadez is one mile you refused to surrender to lies.',
  '8. Samuel and Bamidele have no water keg—they need someone thinking clearly.',
  '9. Count the stars above the Kaouar escarpment; keep your eyes fixed above the dust.',
  '10. Breathe through the turban cloth; sand in the lungs makes sleep come faster.',
  '11. Remember the sound of rain on zinc roofs back home.',
  '12. Remember the smell of roasted plantain at dusk.',
  '13. Tighten your knuckles on the hemp rope until the pain wakes your wrists.',
  '14. Do not let Alhaji Buzu profit from your disappearance.',
  '15. Oumarou is watching your shoulders—if you sway, he braces you.',
  '16. The truck driver will not slow down below 150 km/h; your grip is your only seatbelt.',
  '17. Count ten slow breaths, then check the horizon for low acacia thorns.',
  '18. You promised yourself you would witness the truth and return to speak it.',
  '19. Your legs are cramped, not broken—shift weight inside the spare tyre rim.',
  '20. Stay awake for one more minute. Just one more minute.',
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createInitialPhysiology(): PhysiologyState {
  return {
    hydration: 82,
    waterLiters: 5.0,
    ambientTempC: 39,
    thermalStress: 18,
    wakefulness: 88,
    injury: 0,
    illnessRisk: 5,
    headwrapIntact: true,
    day: 21,
  };
}

/**
 * Advances physiological state over `dtSeconds` of active exposure.
 * Reflects FIJ findings: 45–50°C midday heat causes rapid dehydration & organ strain;
 * losing headwrap accelerates thermal stress; night convoy drains wakefulness.
 */
export function tickPhysiology(
  state: PhysiologyState,
  dtSeconds: number,
  options: {
    inShade: boolean;
    exertion: number; // 0 (resting) to 1 (digging quicksand / sprinting)
    nightConvoy: boolean;
  }
): PhysiologyState {
  const next = { ...state };
  const heatFactor = Math.max(0, (next.ambientTempC - 30) / 20); // 0 at 30°C, 1 at 50°C
  const shadeMultiplier = options.inShade ? 0.35 : 1.0;
  const headwrapPenalty = next.headwrapIntact ? 1.0 : 1.35;

  // Hydration drain per second (scaled for 10-15 min vertical slice pacing)
  const hydrationDrain =
    (0.18 + heatFactor * 0.55 * shadeMultiplier * headwrapPenalty + options.exertion * 0.65) *
    dtSeconds;
  next.hydration = clamp(next.hydration - hydrationDrain, 0, 100);

  // Thermal stress rises in blistering sun, cools in shade or night air
  if (next.ambientTempC >= 36 && !options.inShade) {
    const heatGain = (0.35 + heatFactor * 0.85) * headwrapPenalty * dtSeconds;
    next.thermalStress = clamp(next.thermalStress + heatGain, 0, 100);
  } else {
    const coolRate = options.inShade ? 0.7 : 0.45;
    next.thermalStress = clamp(next.thermalStress - coolRate * dtSeconds, 0, 100);
  }

  // Night convoy wakefulness drain ("If you sleep, you fall off")
  if (options.nightConvoy) {
    const fatigueDrain = (1.65 + (100 - next.hydration) * 0.015) * dtSeconds;
    next.wakefulness = clamp(next.wakefulness - fatigueDrain, 0, 100);
  }

  return next;
}

export function drinkFromKeg(
  state: PhysiologyState,
  liters: number
): { next: PhysiologyState; drankLiters: number } {
  const actual = Math.min(state.waterLiters, Math.max(0, liters));
  if (actual <= 0) {
    return { next: state, drankLiters: 0 };
  }
  const hydrationGain = actual * 42;
  const thermalRelief = actual * 16;
  return {
    drankLiters: Number(actual.toFixed(2)),
    next: {
      ...state,
      waterLiters: Number((state.waterLiters - actual).toFixed(2)),
      hydration: clamp(state.hydration + hydrationGain, 0, 100),
      thermalStress: clamp(state.thermalStress - thermalRelief, 0, 100),
    },
  };
}

/**
 * Models Toret's "One Cup, Hundreds of Users" dilemma: restores hydration without
 * spending keg water, at the cost of elevated illness risk.
 */
export function drinkSharedCup(state: PhysiologyState): PhysiologyState {
  return {
    ...state,
    hydration: clamp(state.hydration + 24, 0, 100),
    illnessRisk: clamp(state.illnessRisk + 28, 0, 100),
  };
}

export function reciteReasonToLive(state: PhysiologyState): PhysiologyState {
  return {
    ...state,
    wakefulness: clamp(state.wakefulness + 22, 0, 100),
  };
}

export function applyThornStrike(state: PhysiologyState): PhysiologyState {
  return {
    ...state,
    injury: clamp(state.injury + 22, 0, 100),
    headwrapIntact: false,
    wakefulness: clamp(state.wakefulness + 12, 0, 100), // adrenaline jolt
  };
}
