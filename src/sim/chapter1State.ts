import { createInitialChapter2State } from './chapter2';
import { createInitialChapter3State } from './chapter3';
import { createInitialConcealment } from './concealment';
import { createInitialCompanions, createInitialConnectionMan } from './factions';
import { createInitialPhysiology } from './physiology';
import type { GameState, JournalEntry, ProtagonistMode } from './types';

export function createChapter1State(mode: ProtagonistMode = 'journalist'): GameState {
  return {
    mode,
    scene: 'title',
    accessibility: {
      tinnitusEnabled: true,
      reducedVignette: false,
      contentAdvisoryAccepted: false,
    },
    physiology: createInitialPhysiology(),
    concealment: createInitialConcealment(mode),
    companions: createInitialCompanions(),
    connectionMan: createInitialConnectionMan(),
    sandstormIntensity: 0,
    reasonsRecited: 0,
    thornsDodged: 0,
    thornsHit: 0,
    quicksandProgress: 0,
    quicksandPushbackOutcome: null,
    sharedWaterAtBreakdown: false,
    checkpoint: {
      paidSelf: false,
      stealthBypassed: false,
      spotlightSpotted: false,
      bailedOutCompanions: false,
      sackPlacement: 'back',
      surrenderPostureUsed: false,
      phoneSeized: false,
      trackerSeized: false,
      cashTakenCfa: 0,
      soldierEscalation: 0,
    },
    chapter2: createInitialChapter2State(mode),
    chapter3: createInitialChapter3State(),
    fallenFromTruck: false,
    collapsedFromDehydration: false,
    journal: [
      {
        day: 21,
        location: 'Agadez, Niger',
        text:
          mode === 'journalist'
            ? 'Eighteen days stranded in Agadez. Alhaji Buzu promised a Monday departure; every day since has been another lie. The black Tundra is finally being loaded.'
            : 'Eighteen days waiting on bread and soaked garri in Agadez. Your connection man stopped answering straight. Tonight the black Tundra finally rolls north.',
        tag: 'observation',
      },
    ],
  };
}

export function addJournalEntry(state: GameState, entry: Omit<JournalEntry, 'day'>): void {
  state.journal.push({
    day: state.physiology.day,
    ...entry,
  });
}
