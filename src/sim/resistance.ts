import { clamp } from './physiology';
import type { CompanionState, ResistanceOutcomeType } from './types';

export type ResistanceAction =
  | 'refuse_slap'
  | 'block_and_stand'
  | 'collective_sitdown'
  | 'comply_quietly';

export interface ResistanceContext {
  action: ResistanceAction;
  /** 0–100 collective trust & morale across living, non-detained companions */
  groupSolidarity: number;
  /** 0–100 threat threshold required to force de-escalation or dignity victory */
  threatThreshold: number;
  /** 0–100 player physical stamina */
  playerStamina: number;
  /** True when facing firearm-bearing soldiers/militia; false for unarmed/knife trafficker */
  armedThreat: boolean;
}

export interface ResistanceResult {
  outcome: ResistanceOutcomeType;
  solidarityDelta: number;
  injuryDelta: number;
  staminaCost: number;
  escalationDelta: number;
  narrative: string;
}

/**
 * Computes collective group solidarity (0-100) from active (alive, non-detained) companions.
 * Reflects FIJ reporting: collective cohesion determines whether pushback forces an abuser
 * to back down or leaves a migrant isolated for retaliation.
 */
export function calculateGroupSolidarity(companions: CompanionState[]): number {
  const active = companions.filter((c) => c.alive && !c.detained);
  if (active.length === 0) return 0;

  const avg =
    active.reduce((sum, c) => sum + c.trust * 0.6 + c.morale * 0.4, 0) / active.length;
  // Bonus when all 4 companions remain together, penalty when splintered
  const cohesionBonus = active.length >= 4 ? 8 : active.length <= 2 ? -10 : 0;
  return Math.round(clamp(avg + cohesionBonus, 0, 100));
}

/**
 * Evaluates improvised non-lethal resistance (refusing a trafficker's slap, catching a wrist,
 * or staging a collective stand with companions) under Documentary Restraint guardrails.
 * No lethal combat or gunplay—outcomes depend strictly on groupSolidarity vs. threatThreshold.
 */
export function resolveResistance(ctx: ResistanceContext): ResistanceResult {
  if (ctx.action === 'comply_quietly') {
    return {
      outcome: 'deescalated',
      solidarityDelta: -4,
      injuryDelta: 0,
      staminaCost: 2,
      escalationDelta: -5,
      narrative:
        'You keep your eyes on the sand and absorb the shouting. The moment passes without a blow, though morale drops.',
    };
  }

  const actionBonus =
    ctx.action === 'collective_sitdown'
      ? 12
      : ctx.action === 'block_and_stand'
      ? 6
      : 4; // refuse_slap

  const staminaModifier = ctx.playerStamina >= 40 ? 5 : ctx.playerStamina < 20 ? -12 : -5;
  const armedPenalty = ctx.armedThreat ? 16 : 0;

  const effectiveLeverage = ctx.groupSolidarity + actionBonus + staminaModifier - armedPenalty;
  const margin = effectiveLeverage - ctx.threatThreshold;

  if (margin >= 10) {
    return {
      outcome: 'dignity_victory',
      solidarityDelta: 14,
      injuryDelta: 0,
      staminaCost: 12,
      escalationDelta: -10,
      narrative:
        'You catch his wrist and hold steady. Austin, Samuel, and Bamidele step shoulder-to-shoulder behind you—outnumbered and unwilling to risk a scene, he mutters a curse and backs off.',
    };
  }

  if (margin >= -8) {
    return {
      outcome: 'deescalated',
      solidarityDelta: 6,
      injuryDelta: 5,
      staminaCost: 16,
      escalationDelta: 6,
      narrative:
        'You block the strike and refuse to kneel. Shouting erupts and a shove bruises your ribs, but your companions close ranks until he waves you back to the line.',
    };
  }

  if (margin >= -24) {
    return {
      outcome: 'assault_injury',
      solidarityDelta: -5,
      injuryDelta: 22,
      staminaCost: 20,
      escalationDelta: 22,
      narrative:
        'Without enough backing from the group, your refusal draws a hard strike to the shoulder before companions pull you clear. Pain flares as they shout you down.',
    };
  }

  return {
    outcome: 'severe_retaliation',
    solidarityDelta: -14,
    injuryDelta: 40,
    staminaCost: 26,
    escalationDelta: 38,
    narrative:
      'Defying an armed threat without collective backing triggers swift, brutal retaliation. A rifle butt drops you to the sand while the rest of the line freezes in fear.',
  };
}

/**
 * Applies a solidarity/morale shift to active companions after a resistance encounter.
 */
export function applyResistanceToCompanions(
  companions: CompanionState[],
  solidarityDelta: number
): CompanionState[] {
  return companions.map((c) => {
    if (!c.alive || c.detained) return c;
    return {
      ...c,
      morale: Math.round(clamp(c.morale + solidarityDelta, 0, 100)),
      trust: Math.round(clamp(c.trust + Math.round(solidarityDelta * 0.8), 0, 100)),
    };
  });
}
