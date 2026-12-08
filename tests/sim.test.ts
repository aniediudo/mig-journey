import { describe, expect, it } from 'vitest';
import {
  calculateTargetProfile,
  createInitialConcealment,
  getTotalCash,
  moveItemToSlot,
  payFakeFrontSeat,
  resolveCheckpointSearch,
  transferCash,
} from '../src/sim/concealment';
import {
  advanceConnectionManDecay,
  applyCheckpointBailout,
  applySolidarityWaterShare,
  createInitialCompanions,
  createInitialConnectionMan,
} from '../src/sim/factions';
import {
  applyThornStrike,
  createInitialPhysiology,
  drinkFromKeg,
  drinkSharedCup,
  reciteReasonToLive,
  tickPhysiology,
} from '../src/sim/physiology';

describe('Physiology & Thermal Survival Simulation', () => {
  it('drains hydration and raises thermal stress faster in blistering sun without headwrap', () => {
    const base = { ...createInitialPhysiology(), ambientTempC: 48 };
    const shaded = tickPhysiology(base, 10, { inShade: true, exertion: 0, nightConvoy: false });
    const exposed = tickPhysiology(base, 10, { inShade: false, exertion: 0, nightConvoy: false });
    const bareHead = tickPhysiology(
      { ...base, headwrapIntact: false },
      10,
      { inShade: false, exertion: 0, nightConvoy: false }
    );

    expect(exposed.hydration).toBeLessThan(shaded.hydration);
    expect(exposed.thermalStress).toBeGreaterThan(shaded.thermalStress);
    expect(bareHead.thermalStress).toBeGreaterThan(exposed.thermalStress);
  });

  it('drains wakefulness on night convoy and restores focus when reciting a reason to stay alive', () => {
    const base = { ...createInitialPhysiology(), ambientTempC: 14, wakefulness: 60 };
    const drowsy = tickPhysiology(base, 15, { inShade: false, exertion: 0, nightConvoy: true });
    expect(drowsy.wakefulness).toBeLessThan(base.wakefulness);

    const focused = reciteReasonToLive(drowsy);
    expect(focused.wakefulness).toBeGreaterThan(drowsy.wakefulness);
  });

  it('models water keg consumption and Toret shared-cup illness trade-off', () => {
    const base = { ...createInitialPhysiology(), hydration: 40, waterLiters: 1.0 };
    const { next, drankLiters } = drinkFromKeg(base, 0.5);
    expect(drankLiters).toBe(0.5);
    expect(next.waterLiters).toBe(0.5);
    expect(next.hydration).toBeGreaterThan(40);

    const shared = drinkSharedCup(base);
    expect(shared.hydration).toBeGreaterThan(40);
    expect(shared.illnessRisk).toBeGreaterThan(base.illnessRisk);
  });

  it('applies thorn strike injury and strips headwrap', () => {
    const base = createInitialPhysiology();
    const struck = applyThornStrike(base);
    expect(struck.injury).toBeGreaterThan(0);
    expect(struck.headwrapIntact).toBe(false);
  });
});

describe('Concealment & Extortion Economy Simulation', () => {
  it('transfers cash cleanly across layered storage slots without creating money', () => {
    const init = createInitialConcealment('journalist');
    const before = getTotalCash(init);
    const moved = transferCash(init, 'torsoPocket', 'outerPocket', 'cfa', 10000);
    expect(getTotalCash(moved)).toEqual(before);
    expect(moved.cash.outerPocket.cfa).toBe(init.cash.outerPocket.cfa + 10000);
  });

  it('penalizes ostentation and zero decoy cash in Target Profile', () => {
    const base = createInitialConcealment('migrant');
    const safeScore = calculateTargetProfile(base);

    const exposedPhone = moveItemToSlot(base, 'phone', 'outerPocket');
    expect(calculateTargetProfile(exposedPhone)).toBeGreaterThan(safeScore);

    const emptyDecoy = transferCash(base, 'outerPocket', 'torsoPocket', 'cfa', 15000);
    expect(calculateTargetProfile(emptyDecoy)).toBeGreaterThan(safeScore);
  });

  it('preserves garri-hidden phone and tracker when bribing properly and placing sack at back', () => {
    const base = createInitialConcealment('journalist');
    const res = resolveCheckpointSearch(base, {
      demandedCfa: 10000,
      payAmountCfa: 10000,
      sackPlacement: 'back',
      surrenderPostureUsed: true,
    });

    expect(res.cashTakenCfa).toBe(10000);
    expect(res.phoneSeized).toBe(false);
    expect(res.trackerSeized).toBe(false);
  });

  it('confiscates garri-hidden electronics when sack is placed in the front search line', () => {
    const base = createInitialConcealment('journalist');
    const res = resolveCheckpointSearch(base, {
      demandedCfa: 10000,
      payAmountCfa: 10000,
      sackPlacement: 'front',
      surrenderPostureUsed: true,
    });

    expect(res.phoneSeized).toBe(true);
    expect(res.trackerSeized).toBe(true);
  });

  it('deducts 40,000 CFA when falling for Alhaji Buzu fake front seat scam', () => {
    const base = createInitialConcealment('migrant');
    const before = getTotalCash(base).cfa;
    const { next, paid } = payFakeFrontSeat(base);
    expect(paid).toBe(true);
    expect(next.paidFakeFrontSeat).toBe(true);
    expect(getTotalCash(next).cfa).toBe(before - 40000);
  });
});

describe('Factions, Companions & Connection Man Decay', () => {
  it('decays Connection Man responsiveness as player leaves Agadez behind', () => {
    const broker = createInitialConnectionMan();
    const decayed = advanceConnectionManDecay(broker, 0.8);
    expect(decayed.distanceDecay).toBeGreaterThan(50);
    expect(decayed.responsiveness).toBeLessThan(broker.responsiveness);
  });

  it('updates Samuel and Bamidele outcomes on water sharing and checkpoint bailout', () => {
    const crew = createInitialCompanions();
    const shared = applySolidarityWaterShare(crew);
    const samuel = shared.find((c) => c.id === 'samuel')!;
    expect(samuel.waterLiters).toBeGreaterThan(0);

    const abandoned = applyCheckpointBailout(shared, false);
    expect(abandoned.find((c) => c.id === 'bamidele')!.detained).toBe(true);

    const rescued = applyCheckpointBailout(shared, true);
    expect(rescued.find((c) => c.id === 'bamidele')!.detained).toBe(false);
  });
});
