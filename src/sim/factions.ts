import type { CompanionState, ConnectionManState } from './types';

export function createInitialCompanions(): CompanionState[] {
  return [
    {
      id: 'austin',
      name: 'Austin',
      origin: 'Edo State, Nigeria (35)',
      cfa: 5000,
      waterLiters: 4.0,
      morale: 85,
      trust: 65,
      injured: false,
      detained: false,
      alive: true,
    },
    {
      id: 'samuel',
      name: 'Samuel',
      origin: 'Akure, Ondo State (30)',
      cfa: 0,
      waterLiters: 0,
      morale: 48,
      trust: 60,
      injured: false,
      detained: false,
      alive: true,
    },
    {
      id: 'bamidele',
      name: 'Bamidele',
      origin: 'Akure, Ondo State (25)',
      cfa: 0,
      waterLiters: 0,
      morale: 42,
      trust: 55,
      injured: false,
      detained: false,
      alive: true,
    },
    {
      id: 'oumarou',
      name: 'Oumarou',
      origin: 'Niger Republic (22)',
      cfa: 0,
      waterLiters: 2.5,
      morale: 60,
      trust: 50,
      injured: false,
      detained: false,
      alive: true,
    },
  ];
}

export function createInitialConnectionMan(): ConnectionManState {
  return {
    name: 'Alhaji Buzu',
    homeHub: 'Agadez',
    responsiveness: 55,
    distanceDecay: 0,
    promisesBroken: 4,
  };
}

/**
 * Models the FIJ-documented "Connection Man Distance-Decay":
 * Once the migrant passes the broker's home hub (Agadez), the broker's economic
 * incentive flips—your arrest or death saves him onward transfer payments.
 */
export function advanceConnectionManDecay(
  broker: ConnectionManState,
  legProgress: number // 0 (in Agadez) to 1 (deep desert / Libya border)
): ConnectionManState {
  const decay = Math.min(100, Math.round(legProgress * 85));
  const responsiveness = Math.max(5, Math.round(55 - decay * 0.6));
  return {
    ...broker,
    distanceDecay: decay,
    responsiveness,
  };
}

export function applySolidarityWaterShare(companions: CompanionState[]): CompanionState[] {
  return companions.map((c) => {
    if (c.id === 'samuel' || c.id === 'bamidele') {
      return {
        ...c,
        waterLiters: Number((c.waterLiters + 0.75).toFixed(2)),
        morale: Math.min(100, c.morale + 22),
        trust: Math.min(100, c.trust + 25),
      };
    }
    return c;
  });
}

export function applyCheckpointBailout(
  companions: CompanionState[],
  bailedOut: boolean
): CompanionState[] {
  return companions.map((c) => {
    if (c.id === 'samuel' || c.id === 'bamidele') {
      if (bailedOut) {
        return {
          ...c,
          detained: false,
          morale: Math.min(100, c.morale + 20),
          trust: Math.min(100, c.trust + 30),
        };
      }
      return {
        ...c,
        detained: true,
        morale: Math.max(0, c.morale - 35),
        trust: Math.max(0, c.trust - 30),
      };
    }
    return c;
  });
}
