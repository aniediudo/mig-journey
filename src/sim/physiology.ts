import type { PhysiologyState, SceneId } from './types';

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
    stamina: 88,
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
 * Computes dynamic Sahara sandstorm intensity (0 to 1) during desert transit scenes.
 * Surges sharply mid-convoy and during the midday breakdown squall.
 */
export function computeSandstormIntensity(scene: SceneId, elapsedSeconds: number): number {
  if (scene === 'convoy_night') {
    // Sandstorm surge from t=13s to t=29s, peaking around t=21s
    if (elapsedSeconds < 13 || elapsedSeconds > 29) return 0;
    const phase = (elapsedSeconds - 13) / 16; // 0 -> 1
    return clamp(Number((Math.sin(phase * Math.PI) * 0.92).toFixed(3)), 0, 1);
  }
  if (scene === 'breakdown_midday') {
    // Blinding ochre dust squall between t=5s and t=19s
    if (elapsedSeconds < 5 || elapsedSeconds > 19) return 0;
    const phase = (elapsedSeconds - 5) / 14;
    return clamp(Number((Math.sin(phase * Math.PI) * 0.85).toFixed(3)), 0, 1);
  }
  return 0;
}

/**
 * Advances physiological state over `dtSeconds` of active exposure.
 * Reflects FIJ findings: 45–50°C midday heat causes rapid dehydration & organ strain;
 * losing headwrap accelerates thermal stress; sandstorms choke visibility and accelerate
 * hydration/stamina drain; night convoy drains wakefulness.
 */
export function tickPhysiology(
  state: PhysiologyState,
  dtSeconds: number,
  options: {
    inShade: boolean;
    exertion: number; // 0 (resting) to 1 (digging quicksand / sprinting)
    nightConvoy: boolean;
    sandstormIntensity?: number; // 0 (clear) to 1 (blinding sandstorm)
  }
): PhysiologyState {
  const next = { ...state };
  const sandstorm = clamp(options.sandstormIntensity ?? 0, 0, 1);
  const heatFactor = Math.max(0, (next.ambientTempC - 30) / 20); // 0 at 30°C, 1 at 50°C
  const shadeMultiplier = options.inShade ? 0.35 : 1.0;
  const headwrapPenalty = next.headwrapIntact ? 1.0 : 1.35;

  // Hydration drain per second (scaled for 10-15 min vertical slice pacing)
  const sandstormHydrationPenalty = sandstorm * 0.52 * headwrapPenalty;
  const hydrationDrain =
    (0.18 +
      heatFactor * 0.55 * shadeMultiplier * headwrapPenalty +
      options.exertion * 0.65 +
      sandstormHydrationPenalty) *
    dtSeconds;
  next.hydration = clamp(next.hydration - hydrationDrain, 0, 100);

  // Stamina drains with movement/sprinting/digging/sandstorm exertion; recovers slowly when stationary/shaded
  const dehydrationFatigue = 1 + (100 - next.hydration) / 180;
  if (options.exertion > 0.1 || sandstorm > 0.3) {
    const staminaDrain =
      (options.exertion * 7.8 + sandstorm * 3.1 * headwrapPenalty) * dehydrationFatigue * dtSeconds;
    next.stamina = clamp(next.stamina - staminaDrain, 0, 100);
  } else {
    const recoveryBase = options.inShade ? 5.6 : 2.8;
    const recoveryScale =
      clamp(next.hydration / 100, 0.25, 1) * clamp(1 - next.thermalStress / 145, 0.25, 1);
    next.stamina = clamp(next.stamina + recoveryBase * recoveryScale * dtSeconds, 0, 100);
  }

  // Thermal stress rises in blistering sun, cools in shade or night air
  if (next.ambientTempC >= 36 && !options.inShade) {
    const heatGain = (0.35 + heatFactor * 0.85 + sandstorm * 0.25) * headwrapPenalty * dtSeconds;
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
  const staminaRelief = actual * 14;
  return {
    drankLiters: Number(actual.toFixed(2)),
    next: {
      ...state,
      waterLiters: Number((state.waterLiters - actual).toFixed(2)),
      hydration: clamp(state.hydration + hydrationGain, 0, 100),
      stamina: clamp(state.stamina + staminaRelief, 0, 100),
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
