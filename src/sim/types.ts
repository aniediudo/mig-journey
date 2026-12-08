export type CurrencyCode = 'NGN' | 'CFA' | 'LYD';

export type StorageSlot = 'outerPocket' | 'torsoPocket' | 'garriSack';

export type ProtagonistMode = 'migrant' | 'journalist';

export type SceneId =
  | 'title'
  | 'agadez_prep'
  | 'convoy_night'
  | 'quicksand'
  | 'breakdown_midday'
  | 'checkpoint_seguedine'
  | 'debrief';

export interface Wallet {
  cfa: number;
  lyd: number;
}

export interface StashItem {
  id: 'phone' | 'passport' | 'gpsTracker';
  label: string;
  slot: StorageSlot;
  confiscated: boolean;
  lost: boolean;
}

export interface ConcealmentState {
  cash: Record<StorageSlot, Wallet>;
  items: StashItem[];
  hasBeltOrWatch: boolean;
  paidFakeFrontSeat: boolean;
  garriKg: number;
}

export interface PhysiologyState {
  /** 0 (fatal dehydration) to 100 (hydrated) */
  hydration: number;
  /** 0 (exhausted/unable to sprint) to 100 (fresh) */
  stamina: number;
  /** Remaining water in 5.0L keg */
  waterLiters: number;
  /** Ambient temperature in Celsius (8°C night to 50°C midday) */
  ambientTempC: number;
  /** 0 (normal) to 100 (heatstroke/collapse) */
  thermalStress: number;
  /** 0 (asleep/fallen off truck) to 100 (wide awake) */
  wakefulness: number;
  /** 0 (healthy) to 100 (severely wounded/bleeding) */
  injury: number;
  /** 0 (clear) to 100 (severe dehydration/infection nausea) */
  illnessRisk: number;
  /** Whether the player still has their turban/headwrap intact */
  headwrapIntact: boolean;
  /** Days elapsed in the 47-day corridor */
  day: number;
}

export interface CompanionState {
  id: 'austin' | 'samuel' | 'bamidele' | 'oumarou';
  name: string;
  origin: string;
  cfa: number;
  waterLiters: number;
  morale: number; // 0-100
  trust: number; // 0-100
  injured: boolean;
  detained: boolean;
  alive: boolean;
}

export interface ConnectionManState {
  name: string;
  homeHub: string;
  /** 0 = completely ghosted, 100 = responsive */
  responsiveness: number;
  /** Increases as player moves past Agadez toward Libya */
  distanceDecay: number;
  promisesBroken: number;
}

export type ResistanceOutcomeType =
  | 'dignity_victory'
  | 'deescalated'
  | 'assault_injury'
  | 'severe_retaliation';

export interface CheckpointOutcome {
  paidSelf: boolean;
  stealthBypassed: boolean;
  spotlightSpotted: boolean;
  bailedOutCompanions: boolean;
  sackPlacement: 'front' | 'back';
  surrenderPostureUsed: boolean;
  phoneSeized: boolean;
  trackerSeized: boolean;
  cashTakenCfa: number;
  soldierEscalation: number; // 0-100
}

export interface JournalEntry {
  day: number;
  location: string;
  text: string;
  tag: 'observation' | 'choice' | 'warning' | 'solidarity';
}

export interface GameState {
  mode: ProtagonistMode;
  scene: SceneId;
  physiology: PhysiologyState;
  concealment: ConcealmentState;
  companions: CompanionState[];
  connectionMan: ConnectionManState;
  /** 0 (clear) to 1 (blinding Sahara sandstorm visibility drop) */
  sandstormIntensity: number;
  reasonsRecited: number;
  thornsDodged: number;
  thornsHit: number;
  quicksandProgress: number;
  quicksandPushbackOutcome: ResistanceOutcomeType | null;
  sharedWaterAtBreakdown: boolean;
  checkpoint: CheckpointOutcome;
  fallenFromTruck: boolean;
  journal: JournalEntry[];
}
