import type { Chapter2State, ProtagonistMode, SalvageItem, SalvageItemId } from './types';

export const SABHA_LODGE_RELEASE_LYD = 640;
export const SABHA_TRIPOLI_EXPEDITE_LYD = 1700;
export const SABHA_TOTAL_DOUBLE_SPEND_LYD = SABHA_LODGE_RELEASE_LYD + SABHA_TRIPOLI_EXPEDITE_LYD;

export function createInitialChapter2State(mode: ProtagonistMode): Chapter2State {
  const triageItems: SalvageItem[] = [
    { id: 'passport', label: 'Nigerian Passport (Bottom of Laptop Bag)', grabTimeSeconds: 5, grabbed: false, critical: true },
    { id: 'phone', label: 'Smartphone (Buried in 12.5kg Garri)', grabTimeSeconds: 6, grabbed: false, critical: true },
    { id: 'garriCash', label: 'Rolled Dinars & CFA Inside Garri', grabTimeSeconds: 7, grabbed: false, critical: true },
    { id: 'milkSachetCash', label: 'Cash Folded in Empty Peak Milk & Milo Sachets', grabTimeSeconds: 6, grabbed: false, critical: false },
    { id: 'shawl', label: 'Shawl / Cold-Night Cover', grabTimeSeconds: 3, grabbed: false, critical: false },
    { id: 'foodHygiene', label: 'Noodles, Corn Flakes, Soap & Charger', grabTimeSeconds: 8, grabbed: false, critical: false },
  ];

  if (mode === 'journalist') {
    triageItems.splice(2, 0, {
      id: 'gpsTracker',
      label: 'Backup Field Notes & SIM Cards',
      grabTimeSeconds: 4,
      grabbed: false,
      critical: true,
    });
  }

  return {
    shadeSpot: 'peugeot',
    trankeAttempted: false,
    trankeEvaded: false,
    trankeCaptured: false,
    trekDistanceKm: 0,
    headlightSweepsDodged: 0,
    headlightSweepsSpotted: 0,
    aminuHelped: false,
    triageSecondsRemaining: 30,
    triageItems,
    boardedSabhaCar: false,
    lydBalance: 2500, // Equivalent savings/transfer available for Sabha double-spend choice
    doubleSpentUmar: false,
    refusedPhoneMailScam: false,
    sentToSabhaGhetto: false,
  };
}

/**
 * Resolves the Al Gatrun fake-taxi abduction ("tranke") encounter.
 * FIJ Photo-Verification rule: never board a vehicle if the driver cannot show your Kano photo
 * or if unverified strangers at a park restaurant insist on arranging a "taxi".
 */
export function resolveAlGatrunTaxiEncounter(
  state: Chapter2State,
  action: 'accept_taxi' | 'demand_photo_and_leave'
): { next: Chapter2State; captured: boolean; summary: string } {
  if (action === 'accept_taxi') {
    return {
      captured: true,
      summary:
        'Without photo verification, the "taxi" diverts off the park into a locked compound. You have been tranke-d—held for ransom calls back home.',
      next: {
        ...state,
        trankeAttempted: true,
        trankeEvaded: false,
        trankeCaptured: true,
      },
    };
  }

  return {
    captured: false,
    summary:
      'You recognize the tranke pattern, walk out of the restaurant immediately, and use wee-fee to have contacts back home blow up Alhaji Buzu’s phone until a verified car fetches you to the garage.',
    next: {
      ...state,
      trankeAttempted: true,
      trankeEvaded: true,
      trankeCaptured: false,
    },
  };
}

/**
 * Advances the 20 km Al Gatrun -> Sabha desert night trek.
 * Carrying heavy bags slows pace until Aminu (Yobe State) steps in to carry the garri sack.
 */
export function advanceDesertTrek(
  state: Chapter2State,
  stepKm: number,
  options: { proneDuringSweep: boolean; sweepActive: boolean }
): { next: Chapter2State; spotted: boolean } {
  let spotted = false;
  let dodged = state.headlightSweepsDodged;
  let spottedCount = state.headlightSweepsSpotted;

  if (options.sweepActive) {
    if (options.proneDuringSweep) {
      dodged += 1;
    } else {
      spotted = true;
      spottedCount += 1;
    }
  }

  const paceMultiplier = state.aminuHelped ? 1.35 : 0.85;
  const gained = options.proneDuringSweep ? 0 : stepKm * paceMultiplier;
  const nextDist = Math.min(20, Number((state.trekDistanceKm + gained).toFixed(1)));

  return {
    spotted,
    next: {
      ...state,
      trekDistanceKm: nextDist,
      headlightSweepsDodged: dodged,
      headlightSweepsSpotted: spottedCount,
    },
  };
}

/**
 * Executes a single item grab during the 30-second "Bags, no!" Sabha car boarding triage.
 */
export function grabSalvageItem(
  state: Chapter2State,
  itemId: SalvageItemId
): { next: Chapter2State; grabbed: boolean; timeExpired: boolean } {
  const target = state.triageItems.find((i) => i.id === itemId);
  if (!target || target.grabbed || state.triageSecondsRemaining <= 0) {
    return { next: state, grabbed: false, timeExpired: state.triageSecondsRemaining <= 0 };
  }

  const remaining = Math.max(0, state.triageSecondsRemaining - target.grabTimeSeconds);
  const nextItems = state.triageItems.map((i) => (i.id === itemId ? { ...i, grabbed: true } : i));

  return {
    grabbed: true,
    timeExpired: remaining <= 0,
    next: {
      ...state,
      triageSecondsRemaining: remaining,
      triageItems: nextItems,
    },
  };
}

/**
 * Resolves the Sabha Lodge (Umar's House) economic & trust fork:
 * - Double-spend 640 LYD (release) + 1,700 LYD (expedited Tripoli transit) to escape Sabha's high-raid ghetto.
 * - Refuse Umar's "hand me your phone, I will mail it to Tripoli" theft scam.
 */
export function resolveSabhaLodgeChoice(
  state: Chapter2State,
  choice: 'double_spend_keep_phone' | 'double_spend_give_phone' | 'wait_for_buzu_ghetto'
): { next: Chapter2State; phoneLostToScam: boolean } {
  if (choice === 'wait_for_buzu_ghetto') {
    return {
      phoneLostToScam: false,
      next: {
        ...state,
        doubleSpentUmar: false,
        sentToSabhaGhetto: true,
        refusedPhoneMailScam: true,
      },
    };
  }

  const canAfford = state.lydBalance >= SABHA_TOTAL_DOUBLE_SPEND_LYD;
  const spent = canAfford ? SABHA_TOTAL_DOUBLE_SPEND_LYD : state.lydBalance;
  const phoneLost = choice === 'double_spend_give_phone';

  return {
    phoneLostToScam: phoneLost,
    next: {
      ...state,
      lydBalance: state.lydBalance - spent,
      doubleSpentUmar: true,
      sentToSabhaGhetto: false,
      refusedPhoneMailScam: !phoneLost,
    },
  };
}
