import type { ConcealmentState, ProtagonistMode, StashItem, StorageSlot } from './types';

export function createInitialConcealment(mode: ProtagonistMode): ConcealmentState {
  const items: StashItem[] = [
    { id: 'phone', label: 'Smartphone (Documenting & Contacts)', slot: 'garriSack', confiscated: false, lost: false },
    { id: 'passport', label: 'Nigerian Passport', slot: 'torsoPocket', confiscated: false, lost: false },
  ];

  if (mode === 'journalist') {
    items.push({
      id: 'gpsTracker',
      label: 'Compact Satellite GPS Tracker',
      slot: 'garriSack',
      confiscated: false,
      lost: false,
    });
  }

  return {
    cash: {
      outerPocket: { cfa: 15000, lyd: 0 },
      torsoPocket: { cfa: 35000, lyd: 60 },
      garriSack: { cfa: 20000, lyd: 64 },
    },
    items,
    hasBeltOrWatch: false,
    paidFakeFrontSeat: false,
    garriKg: 12.5,
  };
}

export function getTotalCash(state: ConcealmentState): { cfa: number; lyd: number } {
  const slots: StorageSlot[] = ['outerPocket', 'torsoPocket', 'garriSack'];
  return slots.reduce(
    (acc, slot) => ({
      cfa: acc.cfa + state.cash[slot].cfa,
      lyd: acc.lyd + state.cash[slot].lyd,
    }),
    { cfa: 0, lyd: 0 }
  );
}

export function transferCash(
  state: ConcealmentState,
  from: StorageSlot,
  to: StorageSlot,
  currency: 'cfa' | 'lyd',
  amount: number
): ConcealmentState {
  if (from === to || amount <= 0) return state;
  const available = state.cash[from][currency];
  const moved = Math.min(available, amount);
  if (moved <= 0) return state;

  return {
    ...state,
    cash: {
      ...state.cash,
      [from]: { ...state.cash[from], [currency]: state.cash[from][currency] - moved },
      [to]: { ...state.cash[to], [currency]: state.cash[to][currency] + moved },
    },
  };
}

export function moveItemToSlot(
  state: ConcealmentState,
  itemId: StashItem['id'],
  targetSlot: StorageSlot
): ConcealmentState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === itemId && !item.confiscated && !item.lost ? { ...item, slot: targetSlot } : item
    ),
  };
}

export function payFakeFrontSeat(state: ConcealmentState): { next: ConcealmentState; paid: boolean } {
  const fee = 40000;
  if (state.paidFakeFrontSeat) return { next: state, paid: false };
  const total = getTotalCash(state).cfa;
  if (total < fee) return { next: state, paid: false };

  let remaining = fee;
  const nextCash = {
    outerPocket: { ...state.cash.outerPocket },
    torsoPocket: { ...state.cash.torsoPocket },
    garriSack: { ...state.cash.garriSack },
  };

  for (const slot of ['garriSack', 'torsoPocket', 'outerPocket'] as StorageSlot[]) {
    const take = Math.min(nextCash[slot].cfa, remaining);
    nextCash[slot].cfa -= take;
    remaining -= take;
  }

  return {
    paid: true,
    next: {
      ...state,
      cash: nextCash,
      paidFakeFrontSeat: true,
    },
  };
}

/**
 * Computes a 0-100 "Target Profile" based on anti-ostentation rules from the FIJ report.
 * Keeping a phone in an outer pocket or wearing a watch/belt draws immediate soldier attention.
 */
export function calculateTargetProfile(state: ConcealmentState): number {
  let score = 15;
  if (state.hasBeltOrWatch) score += 25;
  const exposedItems = state.items.filter(
    (i) => !i.confiscated && !i.lost && i.slot === 'outerPocket'
  ).length;
  score += exposedItems * 25;
  // Having ZERO decoy cash in outer pocket actually raises search suspicion during frisks
  if (state.cash.outerPocket.cfa < 5000) score += 20;
  return Math.min(100, score);
}

/**
 * Evaluates a Nigerien military checkpoint frisk & cursory sack search (Séguédine).
 * - Paying the demanded bribe from the outer pocket avoids deep frisking.
 * - Placing your garri sack at the back of the line prevents cursory knife searches from reaching your phone/tracker.
 */
export function resolveCheckpointSearch(
  state: ConcealmentState,
  params: {
    demandedCfa: number;
    payAmountCfa: number;
    sackPlacement: 'front' | 'back';
    surrenderPostureUsed: boolean;
  }
): {
  next: ConcealmentState;
  cashTakenCfa: number;
  phoneSeized: boolean;
  trackerSeized: boolean;
  escalation: number;
} {
  let remainingToPay = params.payAmountCfa;
  const nextCash = {
    outerPocket: { ...state.cash.outerPocket },
    torsoPocket: { ...state.cash.torsoPocket },
    garriSack: { ...state.cash.garriSack },
  };

  for (const slot of ['outerPocket', 'torsoPocket', 'garriSack'] as StorageSlot[]) {
    const take = Math.min(nextCash[slot].cfa, remainingToPay);
    nextCash[slot].cfa -= take;
    remainingToPay -= take;
  }

  const actuallyPaid = params.payAmountCfa - remainingToPay;
  const underpaid = actuallyPaid < params.demandedCfa;
  let escalation = 20;
  if (underpaid) escalation += 45;
  if (!params.surrenderPostureUsed) escalation += 20;
  if (params.sackPlacement === 'front') escalation += 15;

  let phoneSeized = false;
  let trackerSeized = false;

  const nextItems = state.items.map((item) => {
    if (item.confiscated || item.lost) return item;

    // Outer pocket items are always spotted during any frisk
    if (item.slot === 'outerPocket' && (item.id === 'phone' || item.id === 'gpsTracker')) {
      if (item.id === 'phone') phoneSeized = true;
      if (item.id === 'gpsTracker') trackerSeized = true;
      return { ...item, confiscated: true };
    }

    // Garri sack items are found if placed in the front search line OR if soldiers escalate due to underpayment
    if (
      item.slot === 'garriSack' &&
      (params.sackPlacement === 'front' || underpaid) &&
      (item.id === 'phone' || item.id === 'gpsTracker')
    ) {
      if (item.id === 'phone') phoneSeized = true;
      if (item.id === 'gpsTracker') trackerSeized = true;
      return { ...item, confiscated: true };
    }

    // Tailored torso pocket survives cursory checkpoint frisks unless escalation >= 85
    if (
      item.slot === 'torsoPocket' &&
      escalation >= 85 &&
      (item.id === 'phone' || item.id === 'gpsTracker')
    ) {
      if (item.id === 'phone') phoneSeized = true;
      if (item.id === 'gpsTracker') trackerSeized = true;
      return { ...item, confiscated: true };
    }

    return item;
  });

  // If soldiers didn't get full bribe, they strip all remaining outer-pocket cash
  let extraTaken = 0;
  if (underpaid && nextCash.outerPocket.cfa > 0) {
    extraTaken = nextCash.outerPocket.cfa;
    nextCash.outerPocket.cfa = 0;
  }

  return {
    next: {
      ...state,
      cash: nextCash,
      items: nextItems,
    },
    cashTakenCfa: actuallyPaid + extraTaken,
    phoneSeized,
    trackerSeized,
    escalation: Math.min(100, escalation),
  };
}
