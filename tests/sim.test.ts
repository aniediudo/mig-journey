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
  computeSandstormIntensity,
  createInitialPhysiology,
  drinkFromKeg,
  drinkSharedCup,
  reciteReasonToLive,
  tickPhysiology,
} from '../src/sim/physiology';
import {
  applyResistanceToCompanions,
  calculateGroupSolidarity,
  resolveResistance,
} from '../src/sim/resistance';
import {
  CHECKPOINT_ZONES,
  createInitialCheckpointSpatial,
  detectCheckpointZone,
  isPointInSearchlight,
  isPointInSoldierVision,
  stepCheckpointStealth,
} from '../src/sim/stealth';

describe('Physiology, Stamina & Sandstorm Survival Simulation', () => {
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

  it('drains stamina under exertion and recovers faster when stationary in shade', () => {
    const base = { ...createInitialPhysiology(), stamina: 50, ambientTempC: 35 };
    const sprinting = tickPhysiology(base, 4, { inShade: false, exertion: 0.9, nightConvoy: false });
    expect(sprinting.stamina).toBeLessThan(base.stamina);

    const shadedRest = tickPhysiology(sprinting, 4, { inShade: true, exertion: 0, nightConvoy: false });
    const exposedRest = tickPhysiology(sprinting, 4, { inShade: false, exertion: 0, nightConvoy: false });
    expect(shadedRest.stamina).toBeGreaterThan(sprinting.stamina);
    expect(shadedRest.stamina).toBeGreaterThan(exposedRest.stamina);
  });

  it('models Sahara sandstorm intensity curves and accelerates hydration and stamina drain', () => {
    expect(computeSandstormIntensity('agadez_prep', 10)).toBe(0);
    expect(computeSandstormIntensity('convoy_night', 5)).toBe(0);
    expect(computeSandstormIntensity('convoy_night', 21)).toBeGreaterThan(0.8);
    expect(computeSandstormIntensity('breakdown_midday', 12)).toBeGreaterThan(0.75);

    const base = { ...createInitialPhysiology(), ambientTempC: 42, stamina: 80 };
    const clear = tickPhysiology(base, 6, {
      inShade: false,
      exertion: 0.2,
      nightConvoy: false,
      sandstormIntensity: 0,
    });
    const storm = tickPhysiology(base, 6, {
      inShade: false,
      exertion: 0.2,
      nightConvoy: false,
      sandstormIntensity: 0.9,
    });

    expect(storm.hydration).toBeLessThan(clear.hydration);
    expect(storm.stamina).toBeLessThan(clear.stamina);
  });

  it('drains wakefulness on night convoy and restores focus when reciting a reason to stay alive', () => {
    const base = { ...createInitialPhysiology(), ambientTempC: 14, wakefulness: 60 };
    const drowsy = tickPhysiology(base, 15, { inShade: false, exertion: 0, nightConvoy: true });
    expect(drowsy.wakefulness).toBeLessThan(base.wakefulness);

    const focused = reciteReasonToLive(drowsy);
    expect(focused.wakefulness).toBeGreaterThan(drowsy.wakefulness);
  });

  it('models water keg consumption and Toret shared-cup illness trade-off', () => {
    const base = { ...createInitialPhysiology(), hydration: 40, stamina: 50, waterLiters: 1.0 };
    const { next, drankLiters } = drinkFromKeg(base, 0.5);
    expect(drankLiters).toBe(0.5);
    expect(next.waterLiters).toBe(0.5);
    expect(next.hydration).toBeGreaterThan(40);
    expect(next.stamina).toBeGreaterThan(50);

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

describe('Séguédine Checkpoint Spatial Stealth & Searchlight Detection', () => {
  it('moves player spatially, clamps bounds, and reports higher exertion when sprinting vs crouching', () => {
    const start = createInitialCheckpointSpatial();
    const crouchStep = stepCheckpointStealth(
      start,
      { moveX: -1, moveZ: -1, crouching: true, sprinting: false },
      1.0,
      0,
      80
    );
    const sprintStep = stepCheckpointStealth(
      start,
      { moveX: -1, moveZ: -1, crouching: false, sprinting: true },
      1.0,
      0,
      80
    );

    expect(crouchStep.next.playerX).toBeLessThan(start.playerX);
    expect(crouchStep.next.playerZ).toBeLessThan(start.playerZ);
    expect(sprintStep.next.playerX).toBeLessThan(crouchStep.next.playerX);
    expect(sprintStep.exertion).toBeGreaterThan(crouchStep.exertion);
  });

  it('detects searchlight cone hits, soldier vision range, and spikes detection until caught', () => {
    // At t = 0, searchlight targets x = 0, z = -3.5
    expect(isPointInSearchlight(0, -3.5, 0)).toBe(true);
    expect(isPointInSearchlight(-7.5, -2.0, 0)).toBe(false);

    // Standing near soldier at (-1.4, -7.2) triggers vision, crouching shrinks range
    expect(isPointInSoldierVision(-1.4, -4.2, false)).toBe(true);
    expect(isPointInSoldierVision(-1.4, -4.2, true)).toBe(false);

    let state = { ...createInitialCheckpointSpatial(), playerX: 0, playerZ: -3.5 };
    for (let i = 0; i < 6; i++) {
      state = stepCheckpointStealth(
        state,
        { moveX: 0, moveZ: 0, crouching: false, sprinting: false },
        0.5,
        0,
        80
      ).next;
    }
    expect(state.inSpotlight).toBe(true);
    expect(state.detection).toBe(100);
    expect(state.caughtBySpotlight).toBe(true);
  });

  it('identifies officer, back-of-line cover, and perimeter dune bypass zones accurately', () => {
    expect(detectCheckpointZone(CHECKPOINT_ZONES.officer.x, CHECKPOINT_ZONES.officer.z)).toBe('officer');
    expect(detectCheckpointZone(CHECKPOINT_ZONES.back_cover.x, CHECKPOINT_ZONES.back_cover.z)).toBe(
      'back_cover'
    );
    expect(
      detectCheckpointZone(CHECKPOINT_ZONES.perimeter_bypass.x, CHECKPOINT_ZONES.perimeter_bypass.z)
    ).toBe('perimeter_bypass');
    expect(detectCheckpointZone(0, 1.8)).toBe('none');
  });
});

describe('Improvised Non-Lethal Resistance & Retaliation State Machine', () => {
  it('computes group solidarity from active companions and resolves all four outcomes', () => {
    const crew = createInitialCompanions();
    const baseSolidarity = calculateGroupSolidarity(crew);
    expect(baseSolidarity).toBeGreaterThan(50);

    const victory = resolveResistance({
      action: 'refuse_slap',
      groupSolidarity: 75,
      threatThreshold: 55,
      playerStamina: 70,
      armedThreat: false,
    });
    expect(victory.outcome).toBe('dignity_victory');
    expect(victory.injuryDelta).toBe(0);
    expect(victory.solidarityDelta).toBeGreaterThan(0);

    const deescalated = resolveResistance({
      action: 'refuse_slap',
      groupSolidarity: 52,
      threatThreshold: 58,
      playerStamina: 60,
      armedThreat: false,
    });
    expect(deescalated.outcome).toBe('deescalated');

    const assault = resolveResistance({
      action: 'block_and_stand',
      groupSolidarity: 42,
      threatThreshold: 65,
      playerStamina: 50,
      armedThreat: false,
    });
    expect(assault.outcome).toBe('assault_injury');
    expect(assault.injuryDelta).toBeGreaterThan(15);

    const severe = resolveResistance({
      action: 'refuse_slap',
      groupSolidarity: 35,
      threatThreshold: 72,
      playerStamina: 25,
      armedThreat: true,
    });
    expect(severe.outcome).toBe('severe_retaliation');
    expect(severe.injuryDelta).toBeGreaterThan(assault.injuryDelta);
    expect(severe.escalationDelta).toBeGreaterThan(assault.escalationDelta);

    const boostedCrew = applyResistanceToCompanions(crew, victory.solidarityDelta);
    expect(calculateGroupSolidarity(boostedCrew)).toBeGreaterThan(baseSolidarity);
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

describe('Chapter 2: Al Gatrun, 20 km Sabha Trek & Umar Lodge', () => {
  it('enforces photo-verification against Al Gatrun fake-taxi tranke abductions', async () => {
    const { createInitialChapter2State, resolveAlGatrunTaxiEncounter } = await import('../src/sim/chapter2');
    const base = createInitialChapter2State('journalist');

    const trapped = resolveAlGatrunTaxiEncounter(base, 'accept_taxi');
    expect(trapped.captured).toBe(true);
    expect(trapped.next.trankeCaptured).toBe(true);

    const safe = resolveAlGatrunTaxiEncounter(base, 'demand_photo_and_leave');
    expect(safe.captured).toBe(false);
    expect(safe.next.trankeEvaded).toBe(true);
  });

  it('tracks 20 km desert trek progress, headlight sweep detection, and Aminu pace boost', async () => {
    const { createInitialChapter2State, advanceDesertTrek } = await import('../src/sim/chapter2');
    const base = createInitialChapter2State('migrant');

    const soloStep = advanceDesertTrek(base, 4, { proneDuringSweep: false, sweepActive: false });
    const aminuStep = advanceDesertTrek(
      { ...base, aminuHelped: true },
      4,
      { proneDuringSweep: false, sweepActive: false }
    );
    expect(aminuStep.next.trekDistanceKm).toBeGreaterThan(soloStep.next.trekDistanceKm);

    const spotted = advanceDesertTrek(base, 2, { proneDuringSweep: false, sweepActive: true });
    expect(spotted.spotted).toBe(true);
    expect(spotted.next.headlightSweepsSpotted).toBe(1);

    const hidden = advanceDesertTrek(base, 2, { proneDuringSweep: true, sweepActive: true });
    expect(hidden.spotted).toBe(false);
    expect(hidden.next.headlightSweepsDodged).toBe(1);
  });

  it('resolves 30-second Bags No triage item grabs and Sabha double-spend / phone scam', async () => {
    const {
      createInitialChapter2State,
      grabSalvageItem,
      resolveSabhaLodgeChoice,
      SABHA_TOTAL_DOUBLE_SPEND_LYD,
    } = await import('../src/sim/chapter2');

    let ch2 = createInitialChapter2State('journalist');
    const g1 = grabSalvageItem(ch2, 'passport');
    expect(g1.grabbed).toBe(true);
    expect(g1.next.triageSecondsRemaining).toBe(25);
    ch2 = g1.next;

    const sabhaSafe = resolveSabhaLodgeChoice(ch2, 'double_spend_keep_phone');
    expect(sabhaSafe.phoneLostToScam).toBe(false);
    expect(sabhaSafe.next.doubleSpentUmar).toBe(true);
    expect(sabhaSafe.next.lydBalance).toBe(ch2.lydBalance - SABHA_TOTAL_DOUBLE_SPEND_LYD);

    const sabhaScammed = resolveSabhaLodgeChoice(ch2, 'double_spend_give_phone');
    expect(sabhaScammed.phoneLostToScam).toBe(true);

    const sabhaGhetto = resolveSabhaLodgeChoice(ch2, 'wait_for_buzu_ghetto');
    expect(sabhaGhetto.next.sentToSabhaGhetto).toBe(true);
  });
});

describe('Chapter 3: Braq Farm, Tripoli Disguise & Mediterranean Launch', () => {
  it('resolves Braq farm collective refusal via solidarity threshold', async () => {
    const { createInitialChapter3State, resolveBraqFarmStandoff } = await import('../src/sim/chapter3');
    const base = createInitialChapter3State();

    const victory = resolveBraqFarmStandoff(base, 'collective_refusal', 78, 70);
    expect(victory.result.outcome).toBe('dignity_victory');
    expect(victory.next.braqOutcome).toBe('dignity_victory');

    const comply = resolveBraqFarmStandoff(base, 'comply_farm_labour', 40, 50);
    expect(comply.result.outcome).toBe('deescalated');
  });

  it('tracks Tripoli commercial-truck breath stillness stealth and Mediterranean boat buoyancy/bailing', async () => {
    const {
      createInitialChapter3State,
      stepTripoliTruckStealth,
      stepMediterraneanBoat,
      resolveFinalEnding,
    } = await import('../src/sim/chapter3');

    const base = createInitialChapter3State();
    const noisy = stepTripoliTruckStealth({ ...base, truckStillnessNoise: 85 }, false, 1.0);
    expect(noisy.spotted).toBe(true);

    const calm = stepTripoliTruckStealth({ ...base, truckStillnessNoise: 40 }, true, 1.0);
    expect(calm.spotted).toBe(false);
    expect(calm.next.truckStillnessNoise).toBeLessThan(40);

    // Bailing lowers boat water level while advancing progress
    const bailed = stepMediterraneanBoat(
      { ...base, boatWaterLevel: 60, boatProgressPct: 10 },
      1.0,
      { bailing: true, duckingSpotlight: false, spotlightActive: false }
    );
    expect(bailed.next.boatWaterLevel).toBeLessThan(60);
    expect(bailed.next.boatProgressPct).toBeGreaterThan(10);

    // Exposed in Coast Guard spotlight while bailing triggers interception
    const caught = stepMediterraneanBoat(base, 1.0, {
      bailing: true,
      duckingSpotlight: false,
      spotlightActive: true,
    });
    expect(caught.intercepted).toBe(true);

    // Witness exit available to journalist mode
    const witness = resolveFinalEnding(base, 'journalist', 'witness_exit');
    expect(witness.ending).toBe('witness_exit');

    const tripoli = resolveFinalEnding(base, 'migrant', 'stay_tripoli');
    expect(tripoli.ending).toBe('tripoli_loop');
  });
});
