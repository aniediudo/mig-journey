import './styles/main.css';
import { SoundscapeEngine } from './audio/soundscape';
import { SaharaRenderer } from './renderer/saharaScene';
import { addJournalEntry, createChapter1State } from './sim/chapter1State';
import {
  calculateTargetProfile,
  getTotalCash,
  moveItemToSlot,
  payFakeFrontSeat,
  resolveCheckpointSearch,
  transferCash,
} from './sim/concealment';
import {
  advanceConnectionManDecay,
  applyCheckpointBailout,
  applySolidarityWaterShare,
} from './sim/factions';
import {
  applyThornStrike,
  clamp,
  computeSandstormIntensity,
  drinkFromKeg,
  drinkSharedCup,
  REASONS_TO_STAY_ALIVE,
  reciteReasonToLive,
  tickPhysiology,
} from './sim/physiology';
import {
  applyResistanceToCompanions,
  calculateGroupSolidarity,
  resolveResistance,
  type ResistanceResult,
} from './sim/resistance';
import {
  CHECKPOINT_BOUNDS,
  CHECKPOINT_ZONES,
  createInitialCheckpointSpatial,
  stepCheckpointStealth,
  type CheckpointSpatialState,
  type CheckpointZone,
} from './sim/stealth';
import {
  advanceDesertTrek,
  grabSalvageItem,
  resolveAlGatrunTaxiEncounter,
  resolveSabhaLodgeChoice,
  SABHA_LODGE_RELEASE_LYD,
  SABHA_TOTAL_DOUBLE_SPEND_LYD,
  SABHA_TRIPOLI_EXPEDITE_LYD,
} from './sim/chapter2';
import {
  resolveBraqFarmStandoff,
  resolveFinalEnding,
  stepMediterraneanBoat,
  stepTripoliTruckStealth,
  TRIPOLI_WORKSHOP_EXIT_FEE_LYD,
} from './sim/chapter3';
import type { GameState, SalvageItemId, StashItem, StorageSlot } from './sim/types';

class Project47DaysApp {
  private state: GameState;
  private trekSweepActive = false;
  private trekSweepTimer = 0;
  private trekProne = false;
  private triageElapsed = 0;
  private truckCheckElapsed = 0;
  private truckHoldingBreath = false;
  private seaLaunchStarted = false;
  private boatBailing = false;
  private boatDucking = false;
  private boatSpotlightTimer = 0;
  private boatSpotlightActive = false;
  private renderer: SaharaRenderer;
  private audio: SoundscapeEngine;

  // DOM references
  private uiRoot: HTMLElement;
  private docHeader: HTMLElement;
  private hudDay: HTMLElement;
  private hudPlace: HTMLElement;
  private hudTemp: HTMLElement;
  private fxHeat: HTMLElement;
  private fxSandstorm: HTMLElement;
  private fxBlood: HTMLElement;
  private eyelidTop: HTMLElement;
  private eyelidBottom: HTMLElement;
  private belongingsDrawer: HTMLElement;
  private drawerContent: HTMLElement;
  private btnAudioToggle: HTMLButtonElement;

  // Real-time convoy / set-piece runtime timers
  private lastFrame = performance.now();
  private convoyElapsed = 0;
  private readonly convoyDuration = 34; // seconds of intense night convoy
  private isDucking = false;
  private thornActive = false;
  private thornProgress = 0;
  private nextThornAt = 7;
  private thornResolved = false;
  private breakdownElapsed = 0;
  private readonly breakdownDuration = 22;
  private breakdownDecisionMade = false;
  private sandstormLogged = false;

  // Quicksand & checkpoint non-lethal resistance state
  private quicksandResistanceResult: ResistanceResult | null = null;
  private checkpointResistanceResult: ResistanceResult | null = null;

  // Séguédine checkpoint spatial stealth state
  private checkpointStep: 'explore' | 'bribe' | 'unload' | 'solidarity' = 'explore';
  private checkpointSpatial: CheckpointSpatialState = createInitialCheckpointSpatial();
  private checkpointElapsed = 0;
  private lastRenderedZone: CheckpointZone = 'none';
  private moveInput = { up: false, down: false, left: false, right: false, sprint: false };
  private isCrouching = false;
  private chosenPosture = true;
  private chosenBribe = 10000;
  private chosenSackPlacement: 'front' | 'back' = 'back';

  constructor() {
    const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
    this.uiRoot = document.getElementById('ui-root') as HTMLElement;
    this.docHeader = document.getElementById('doc-header') as HTMLElement;
    this.hudDay = document.getElementById('hud-day') as HTMLElement;
    this.hudPlace = document.getElementById('hud-place') as HTMLElement;
    this.hudTemp = document.getElementById('hud-temp') as HTMLElement;
    this.fxHeat = document.getElementById('fx-heat') as HTMLElement;
    this.fxSandstorm = document.getElementById('fx-sandstorm') as HTMLElement;
    this.fxBlood = document.getElementById('fx-blood') as HTMLElement;
    this.eyelidTop = document.querySelector('.eyelid-top') as HTMLElement;
    this.eyelidBottom = document.querySelector('.eyelid-bottom') as HTMLElement;
    this.belongingsDrawer = document.getElementById('belongings-drawer') as HTMLElement;
    this.drawerContent = document.getElementById('drawer-content') as HTMLElement;
    this.btnAudioToggle = document.getElementById('btn-audio-toggle') as HTMLButtonElement;

    this.state = createChapter1State('journalist');
    this.renderer = new SaharaRenderer(canvas);
    this.audio = new SoundscapeEngine();

    this.bindGlobalControls();
    this.renderUI();
    requestAnimationFrame(this.loop);
  }

  private bindGlobalControls(): void {
    const btnCheck = document.getElementById('btn-field-check') as HTMLButtonElement;
    const btnClose = document.getElementById('btn-close-drawer') as HTMLButtonElement;

    btnCheck.addEventListener('click', () => this.toggleBelongingsDrawer());
    btnClose.addEventListener('click', () => this.toggleBelongingsDrawer(false));

    this.btnAudioToggle.addEventListener('click', () => {
      this.audio.init();
      const nextMuted = !this.audio.isMuted();
      this.audio.setMuted(nextMuted);
      this.btnAudioToggle.textContent = nextMuted ? 'AUDIO: OFF' : 'AUDIO: ON';
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.toggleBelongingsDrawer(false);
        return;
      }
      if (e.key === 'Tab' && this.state.scene !== 'title') {
        e.preventDefault();
        this.toggleBelongingsDrawer();
        return;
      }

      if (this.state.scene === 'convoy_night') {
        if (e.code === 'Space') {
          e.preventDefault();
          this.handleReciteReason();
        } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
          this.isDucking = true;
        }
      } else if (this.state.scene === 'quicksand') {
        if (e.code === 'Space') {
          e.preventDefault();
          this.handleQuicksandDig();
        }
      } else if (this.state.scene === 'checkpoint_seguedine' && this.checkpointStep === 'explore') {
        const key = e.key.toLowerCase();
        if (key === 'w' || e.key === 'ArrowUp') {
          e.preventDefault();
          this.moveInput.up = true;
        } else if (key === 's' || e.key === 'ArrowDown') {
          e.preventDefault();
          this.moveInput.down = true;
        } else if (key === 'a' || e.key === 'ArrowLeft') {
          e.preventDefault();
          this.moveInput.left = true;
        } else if (key === 'd' || e.key === 'ArrowRight') {
          e.preventDefault();
          this.moveInput.right = true;
        } else if (e.key === 'Shift') {
          this.moveInput.sprint = true;
        } else if (key === 'c') {
          this.isCrouching = !this.isCrouching;
          this.syncStealthToggleButtons();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (key === 's' || e.key === 'ArrowDown') {
        this.isDucking = false;
        this.moveInput.down = false;
      }
      if (key === 'w' || e.key === 'ArrowUp') this.moveInput.up = false;
      if (key === 'a' || e.key === 'ArrowLeft') this.moveInput.left = false;
      if (key === 'd' || e.key === 'ArrowRight') this.moveInput.right = false;
      if (e.key === 'Shift') this.moveInput.sprint = false;
    });
  }

  private toggleBelongingsDrawer(force?: boolean): void {
    const shouldOpen =
      force !== undefined ? force : this.belongingsDrawer.classList.contains('hidden');
    if (shouldOpen) {
      this.renderBelongingsDrawer();
      this.belongingsDrawer.classList.remove('hidden');
    } else {
      this.belongingsDrawer.classList.add('hidden');
    }
  }

  private renderBelongingsDrawer(): void {
    const { physiology, concealment, companions, connectionMan } = this.state;
    const totals = getTotalCash(concealment);
    const waterDesc =
      physiology.waterLiters > 3
        ? 'Heavy slosh (~' + physiology.waterLiters.toFixed(1) + 'L remaining)'
        : physiology.waterLiters > 1
        ? 'Light in your hands (~' + physiology.waterLiters.toFixed(1) + 'L remaining)'
        : 'Nearly hollow (~' + physiology.waterLiters.toFixed(1) + 'L remaining)';

    const bodyDesc =
      physiology.hydration > 65
        ? 'Mouth dry, steady pulse.'
        : physiology.hydration > 35
        ? 'Cracked lips, dizziness rising in the heat.'
        : 'Severe dehydration — vision narrowing, legs unsteady.';

    const staminaDesc =
      physiology.stamina > 65
        ? 'Legs steady; breath even.'
        : physiology.stamina > 30
        ? 'Breathing ragged; shoulders heavy from digging and sand.'
        : 'Spent — sprinting impossible until you catch your breath.';

    const solidarity = calculateGroupSolidarity(companions);

    const itemsHtml = concealment.items
      .map((item) => {
        const status = item.confiscated
          ? 'CONFISCATED'
          : item.lost
          ? 'LOST'
          : `Hidden in ${this.formatSlotName(item.slot)}`;
        return `<p class="status-line"><strong>${item.label}:</strong> ${status}</p>`;
      })
      .join('');

    const crewHtml = companions
      .map((c) => {
        const status = c.detained
          ? 'Held by soldiers'
          : c.waterLiters <= 0
          ? 'No water keg'
          : `${c.waterLiters.toFixed(1)}L water`;
        return `<p class="status-line"><strong>${c.name}</strong> (${c.origin}) — ${status}</p>`;
      })
      .join('');

    this.drawerContent.innerHTML = `
      <div class="status-block">
        <h4>Body & Water Keg</h4>
        <p class="status-line">${bodyDesc}</p>
        <p class="status-line"><strong>Stamina:</strong> ${staminaDesc} (${Math.round(physiology.stamina)}%)</p>
        <p class="status-line"><strong>5L Keg:</strong> ${waterDesc}</p>
        <p class="status-line"><strong>Headwrap:</strong> ${physiology.headwrapIntact ? 'Intact (shielding sun & dust)' : 'Torn off by desert thorns'}</p>
        <div class="btn-row" style="margin-top:0.65rem;">
          <button id="drawer-drink-btn" class="mini-btn" type="button" ${physiology.waterLiters <= 0 ? 'disabled' : ''}>
            DRINK 0.5L FROM KEG
          </button>
        </div>
      </div>

      <div class="status-block">
        <h4>Cash & Layered Concealment</h4>
        <p class="status-line mono">Total: ${totals.cfa.toLocaleString()} CFA · ${totals.lyd} LYD</p>
        <p class="status-line">Outer Pocket (Decoy): ${concealment.cash.outerPocket.cfa.toLocaleString()} CFA</p>
        <p class="status-line">Tailored Torso Pocket: ${concealment.cash.torsoPocket.cfa.toLocaleString()} CFA · ${concealment.cash.torsoPocket.lyd} LYD</p>
        <p class="status-line">12.5kg Garri Sack: ${concealment.cash.garriSack.cfa.toLocaleString()} CFA · ${concealment.cash.garriSack.lyd} LYD</p>
        ${itemsHtml}
      </div>

      <div class="status-block">
        <h4>Connection Man</h4>
        <p class="status-line"><strong>${connectionMan.name}</strong> (${connectionMan.homeHub})</p>
        <p class="status-line">Responsiveness: ${connectionMan.responsiveness}% · Distance Decay: ${connectionMan.distanceDecay}%</p>
      </div>

      <div class="status-block">
        <h4>Companions on the Tundra · Solidarity ${solidarity}/100</h4>
        ${crewHtml}
      </div>
    `;

    const drinkBtn = document.getElementById('drawer-drink-btn');
    drinkBtn?.addEventListener('click', () => {
      const { next, drankLiters } = drinkFromKeg(this.state.physiology, 0.5);
      if (drankLiters > 0) {
        this.state.physiology = next;
        this.audio.playCue('water');
        this.renderBelongingsDrawer();
      }
    });
  }

  private formatSlotName(slot: StorageSlot): string {
    if (slot === 'outerPocket') return 'Outer Pocket (Decoy)';
    if (slot === 'torsoPocket') return 'Tailored Torso Pocket';
    return '12.5kg Garri Sack';
  }

  private setScene(scene: GameState['scene']): void {
    this.state.scene = scene;
    this.state.sandstormIntensity = 0;
    this.moveInput = { up: false, down: false, left: false, right: false, sprint: false };
    this.isCrouching = false;
    this.toggleBelongingsDrawer(false);

    if (scene === 'agadez_prep') {
      this.state.physiology.day = 21;
      this.state.physiology.ambientTempC = 39;
    } else if (scene === 'convoy_night') {
      this.state.physiology.day = 22;
      this.state.physiology.ambientTempC = 14;
      this.state.physiology.wakefulness = 84;
      this.convoyElapsed = 0;
      this.sandstormLogged = false;
      this.thornActive = false;
      this.thornProgress = 0;
      this.nextThornAt = 6.5;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.45);
    } else if (scene === 'quicksand') {
      this.state.physiology.ambientTempC = 16;
      this.state.quicksandProgress = 0;
      this.quicksandResistanceResult = null;
    } else if (scene === 'breakdown_midday') {
      this.state.physiology.day = 23;
      this.state.physiology.ambientTempC = 49;
      this.breakdownElapsed = 0;
      this.breakdownDecisionMade = false;
      this.sandstormLogged = false;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.72);
    } else if (scene === 'checkpoint_seguedine') {
      this.state.physiology.day = 24;
      this.state.physiology.ambientTempC = 18;
      this.checkpointStep = 'explore';
      this.checkpointSpatial = createInitialCheckpointSpatial();
      this.checkpointElapsed = 0;
      this.lastRenderedZone = 'none';
      this.checkpointResistanceResult = null;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.9);
      this.audio.playCue('alert');
    } else if (scene === 'al_gatrun_park') {
      this.state.physiology.day = 32;
      this.state.physiology.ambientTempC = 47;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 1.0);
    } else if (scene === 'konza_trek') {
      this.state.physiology.day = 33;
      this.state.physiology.ambientTempC = 15;
      this.trekSweepActive = false;
      this.trekSweepTimer = 0;
      this.trekProne = false;
    } else if (scene === 'bags_no_triage') {
      this.state.physiology.day = 34;
      this.state.physiology.ambientTempC = 17;
      this.triageElapsed = 0;
      this.audio.playCue('alert');
    } else if (scene === 'sabha_lodge') {
      this.state.physiology.day = 35;
      this.state.physiology.ambientTempC = 28;
    } else if (scene === 'braq_farm') {
      this.state.physiology.day = 38;
      this.state.physiology.ambientTempC = 43;
    } else if (scene === 'tripoli_disguise') {
      this.state.physiology.day = 43;
      this.state.physiology.ambientTempC = 26;
      this.truckCheckElapsed = 0;
      this.truckHoldingBreath = false;
    } else if (scene === 'mediterranean_launch') {
      this.state.physiology.day = 47;
      this.state.physiology.ambientTempC = 19;
      this.seaLaunchStarted = false;
      this.boatBailing = false;
      this.boatDucking = false;
      this.boatSpotlightTimer = 0;
      this.boatSpotlightActive = false;
    } else if (scene === 'debrief_ch3') {
      this.state.physiology.day = 47;
      this.state.physiology.ambientTempC = 22;
    }

    this.updateHeader();
    this.renderUI();
  }

  private updateHeader(): void {
    if (this.state.scene === 'title') {
      this.docHeader.classList.add('hidden');
      return;
    }
    this.docHeader.classList.remove('hidden');
    this.hudDay.textContent = `DAY ${this.state.physiology.day}`;
    this.hudTemp.textContent = `${this.state.physiology.ambientTempC}°C`;

    const placeMap: Record<GameState['scene'], string> = {
      title: '',
      agadez_prep: 'AGADEZ GHETTO, NIGER',
      convoy_night: 'OPEN SAHARA · 160 KM/H NIGHT CONVOY',
      quicksand: 'SAHARA TRACK · BOGGED IN QUICKSAND',
      breakdown_midday: 'DEEP SAHARA · FUEL PUMP FAILURE',
      checkpoint_seguedine: 'SÉGUÉDINE ("SIGIDIM") MILITARY CHECKPOINT',
      debrief: 'CHAPTER 1 FIELD REPORT · MADAMA APPROACH',
      al_gatrun_park: 'AL GATRUN PARK, LIBYA · SHADE & TRANKE RISK',
      konza_trek: 'AL GATRUN → SABHA · 20 KM DESERT NIGHT TREK',
      bags_no_triage: 'SABHA HIGHWAY · 30-SECOND "BAGS, NO!" TRIAGE',
      sabha_lodge: 'SABHA, LIBYA · UMAR\'S LODGE',
      debrief_ch2: 'CHAPTER 2 FIELD REPORT · TRIPOLI APPROACH',
      braq_farm: 'BRAQ, LIBYA · SMUGGLING FARM',
      tripoli_disguise: 'GHUT SHAAL / TRIPOLI · URBAN TRUCK DISGUISE',
      mediterranean_launch: 'MEDITERRANEAN COAST · DAY 47',
      debrief_ch3: 'DAY 47 EPILOGUE · FULL CORRIDOR RECORD',
    };
    this.hudPlace.textContent = placeMap[this.state.scene];
    const isCh3 =
      this.state.scene === 'braq_farm' ||
      this.state.scene === 'tripoli_disguise' ||
      this.state.scene === 'mediterranean_launch' ||
      this.state.scene === 'debrief_ch3';
    const isCh2 =
      this.state.scene === 'al_gatrun_park' ||
      this.state.scene === 'konza_trek' ||
      this.state.scene === 'bags_no_triage' ||
      this.state.scene === 'sabha_lodge' ||
      this.state.scene === 'debrief_ch2';
    document.title = isCh3
      ? '47 DAYS — Chapter 3: Braq, Tripoli & The Mediterranean'
      : isCh2
      ? '47 DAYS — Chapter 2: Al Gatrun to Sabha'
      : '47 DAYS — Chapter 1: Agadez to Séguédine';
  }

  private updateSensoryOverlays(): void {
    const { thermalStress, wakefulness, injury } = this.state.physiology;
    const fxScale = this.state.accessibility.reducedVignette ? 0.45 : 1.0;

    // Heat haze glow
    const heatOpacity = Math.max(0, (thermalStress - 20) / 80) * fxScale;
    this.fxHeat.style.opacity = String(heatOpacity.toFixed(2));

    // Sahara sandstorm choking ochre visibility drop
    this.fxSandstorm.style.opacity = String((this.state.sandstormIntensity * 0.85 * fxScale).toFixed(2));

    // Blood/injury peripheral vignette
    this.fxBlood.style.opacity = String(((injury / 100) * fxScale).toFixed(2));

    // Eyelid droop during night convoy
    if (this.state.scene === 'convoy_night') {
      const droop = Math.max(0, (70 - wakefulness) / 70) * (this.state.accessibility.reducedVignette ? 24 : 46);
      this.eyelidTop.style.height = `${droop.toFixed(1)}%`;
      this.eyelidBottom.style.height = `${droop.toFixed(1)}%`;
    } else {
      this.eyelidTop.style.height = '0%';
      this.eyelidBottom.style.height = '0%';
    }
  }

  private handleReciteReason(): void {
    this.state.physiology = reciteReasonToLive(this.state.physiology);
    this.state.reasonsRecited += 1;
    this.audio.playCue('breath');
    const textEl = document.getElementById('reason-text');
    if (textEl) {
      const reason =
        REASONS_TO_STAY_ALIVE[(this.state.reasonsRecited - 1) % REASONS_TO_STAY_ALIVE.length];
      textEl.textContent = reason;
    }
  }

  private handleQuicksandDig(): void {
    this.state.quicksandProgress = Math.min(100, this.state.quicksandProgress + 11);
    this.state.physiology = tickPhysiology(this.state.physiology, 1.1, {
      inShade: false,
      exertion: 1,
      nightConvoy: false,
    });
    this.audio.playCue('dig');

    const fillEl = document.getElementById('quicksand-fill');
    if (fillEl) {
      fillEl.style.width = `${this.state.quicksandProgress}%`;
    }

    if (this.state.quicksandProgress >= 100) {
      addJournalEntry(this.state, {
        location: 'Sahara Track',
        text: 'Dug wet sand from beneath the rear tyres with bare hands while traffickers shouted "Aya aya come you!" and filmed us laughing.',
        tag: 'observation',
      });
      this.setScene('breakdown_midday');
    }
  }

  private renderUI(): void {
    const s = this.state.scene;
    if (s === 'title') {
      this.renderTitleScreen();
    } else if (s === 'agadez_prep') {
      this.renderAgadezPrep();
    } else if (s === 'convoy_night') {
      this.renderConvoyNight();
    } else if (s === 'quicksand') {
      this.renderQuicksand();
    } else if (s === 'breakdown_midday') {
      this.renderBreakdownMidday();
    } else if (s === 'checkpoint_seguedine') {
      this.renderCheckpoint();
    } else if (s === 'al_gatrun_park') {
      this.renderAlGatrunPark();
    } else if (s === 'konza_trek') {
      this.renderKonzaTrek();
    } else if (s === 'bags_no_triage') {
      this.renderBagsNoTriage();
    } else if (s === 'sabha_lodge') {
      this.renderSabhaLodge();
    } else if (s === 'debrief_ch2') {
      this.renderDebriefCh2();
    } else if (s === 'braq_farm') {
      this.renderBraqFarm();
    } else if (s === 'tripoli_disguise') {
      this.renderTripoliDisguise();
    } else if (s === 'mediterranean_launch') {
      this.renderMediterraneanLaunch();
    } else if (s === 'debrief_ch3') {
      this.renderDebriefCh3();
    } else {
      this.renderDebrief();
    }
  }

  private renderTitleScreen(): void {
    const mode = this.state.mode;
    const acc = this.state.accessibility;
    this.uiRoot.innerHTML = `
      <section class="title-stage">
        <p class="eyebrow">PROJECT "47 DAYS" · COMPLETE VERTICAL SLICE · CHAPTERS 1–3</p>
        <h1>THE 47-DAY CORRIDOR</h1>
        <p class="title-subtitle">
          A grounded narrative survival simulation adapted from 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, May 22 – July 7, 2026). No gunplay. No arcade bars. Only concealment, endurance, and split-second moral choices.
        </p>

        <div class="slot-box" style="margin-bottom:1.15rem;border-color:rgba(200,139,75,0.4);">
          <h3>Content Advisory (PEGI 16 / ESRB M · Documentary Restraint)</h3>
          <p class="slot-desc" style="margin-bottom:0.65rem;color:var(--text-secondary);">
            Depicts real-world irregular migration hardships: dehydration, extortion, abduction risk (<em>tranke</em>), and systemic abuse. Sensitive abuses remain strictly off-screen via restrained testimony.
          </p>
          <div class="btn-row" style="gap:0.5rem;">
            <button id="toggle-tinnitus" class="mini-btn" type="button">
              TINNITUS AUDIO (2650Hz): ${acc.tinnitusEnabled ? 'ON' : 'OFF'}
            </button>
            <button id="toggle-vignette" class="mini-btn" type="button">
              SENSORY VIGNETTE: ${acc.reducedVignette ? 'REDUCED' : 'FULL'}
            </button>
          </div>
        </div>

        <div class="mode-grid">
          <button id="mode-migrant" class="mode-card ${mode === 'migrant' ? 'selected' : ''}" type="button">
            <strong>Grounded Migrant (Primary)</strong>
            <span>Travel with no safety net toward Libya ("IT"). Every hidden note and act of solidarity determines whether you and your companions survive.</span>
          </button>
          <button id="mode-journalist" class="mode-card ${mode === 'journalist' ? 'selected' : ''}" type="button">
            <strong>Undercover Journalist (Documentary Mode)</strong>
            <span>Carry a hidden satellite GPS tracker alongside your phone. Document the corridor without blowing your cover at checkpoints.</span>
          </button>
        </div>

        <div class="btn-row">
          <button id="btn-start-chapter" class="primary-btn" type="button">CH 1 — AGADEZ TO SÉGUÉDINE (DAY 21)</button>
          <button id="btn-start-chapter2" class="secondary-btn" type="button">CH 2 — AL GATRUN & SABHA TREK (DAY 32)</button>
          <button id="btn-start-chapter3" class="secondary-btn" type="button">CH 3 — BRAQ, TRIPOLI & SEA (DAY 38–47)</button>
        </div>
      </section>
    `;

    document.getElementById('toggle-tinnitus')?.addEventListener('click', () => {
      this.state.accessibility.tinnitusEnabled = !this.state.accessibility.tinnitusEnabled;
      this.audio.setTinnitusEnabled(this.state.accessibility.tinnitusEnabled);
      this.renderTitleScreen();
    });
    document.getElementById('toggle-vignette')?.addEventListener('click', () => {
      this.state.accessibility.reducedVignette = !this.state.accessibility.reducedVignette;
      this.renderTitleScreen();
    });
    document.getElementById('mode-journalist')?.addEventListener('click', () => {
      const prevAcc = { ...this.state.accessibility };
      this.state = createChapter1State('journalist');
      this.state.accessibility = prevAcc;
      this.renderTitleScreen();
    });
    document.getElementById('mode-migrant')?.addEventListener('click', () => {
      const prevAcc = { ...this.state.accessibility };
      this.state = createChapter1State('migrant');
      this.state.accessibility = prevAcc;
      this.renderTitleScreen();
    });
    document.getElementById('btn-start-chapter')?.addEventListener('click', () => {
      this.state.accessibility.contentAdvisoryAccepted = true;
      this.audio.init();
      this.audio.setTinnitusEnabled(this.state.accessibility.tinnitusEnabled);
      this.setScene('agadez_prep');
    });
    document.getElementById('btn-start-chapter2')?.addEventListener('click', () => {
      this.state.accessibility.contentAdvisoryAccepted = true;
      this.audio.init();
      this.audio.setTinnitusEnabled(this.state.accessibility.tinnitusEnabled);
      this.setScene('al_gatrun_park');
    });
    document.getElementById('btn-start-chapter3')?.addEventListener('click', () => {
      this.state.accessibility.contentAdvisoryAccepted = true;
      this.audio.init();
      this.audio.setTinnitusEnabled(this.state.accessibility.tinnitusEnabled);
      this.setScene('braq_farm');
    });
  }

  private renderAgadezPrep(): void {
    const c = this.state.concealment;
    const targetRisk = calculateTargetProfile(c);
    const riskLabel =
      targetRisk < 30 ? 'Low Profile' : targetRisk < 60 ? 'Moderate Exposure' : 'High Search Target';

    const renderSlot = (slot: StorageSlot, title: string, desc: string) => {
      const wallet = c.cash[slot];
      const items = c.items.filter((i) => i.slot === slot && !i.confiscated && !i.lost);
      const otherSlots = (['outerPocket', 'torsoPocket', 'garriSack'] as StorageSlot[]).filter(
        (s) => s !== slot
      );

      const cashBtns = otherSlots
        .map(
          (dest) =>
            `<button class="mini-btn move-cash-btn" data-from="${slot}" data-to="${dest}" type="button" ${
              wallet.cfa < 5000 ? 'disabled' : ''
            }>→ 5K CFA to ${dest === 'outerPocket' ? 'Outer' : dest === 'torsoPocket' ? 'Torso' : 'Garri'}</button>`
        )
        .join('');

      const itemRows = items
        .map((item: StashItem) => {
          const nextSlot: StorageSlot =
            slot === 'outerPocket' ? 'torsoPocket' : slot === 'torsoPocket' ? 'garriSack' : 'outerPocket';
          return `<div style="margin-top:0.5rem;">
            <span class="mono" style="font-size:0.74rem;color:var(--text-primary);">${item.label}</span>
            <button class="mini-btn move-item-btn" data-item="${item.id}" data-to="${nextSlot}" type="button" style="margin-left:0.4rem;">
              Move → ${nextSlot === 'outerPocket' ? 'Outer' : nextSlot === 'torsoPocket' ? 'Torso' : 'Garri'}
            </button>
          </div>`;
        })
        .join('');

      return `
        <div class="slot-box">
          <h3>${title}</h3>
          <p class="slot-desc">${desc}</p>
          <div class="slot-cash">${wallet.cfa.toLocaleString()} CFA · ${wallet.lyd} LYD</div>
          <div class="slot-actions">${cashBtns}</div>
          ${itemRows}
        </div>
      `;
    };

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">SCENE 1 · AGADEZ GHETTO · DUSK (39°C)</p>
        <h2>"Motor Don Come" — Concealment Before Departure</h2>
        <p class="narrative-copy">
          After 18 days on bread and soaked garri, the black Toyota Tundra is loaded with heavy sacks and a car engine. You sit beside Austin (Edo), Oumarou (Niger), and Samuel & Bamidele (Akure)—the two Akure men have no water kegs and not a single CFA note. Keep decoy cash in your outer pocket for soldiers, and hide what you cannot afford to lose.
        </p>
        <p class="mono" style="font-size:0.76rem;color:var(--accent-amber);margin:0 0 0.75rem;">
          CURRENT TARGET PROFILE: ${riskLabel.toUpperCase()} (${targetRisk}/100) · TOTAL CASH: ${getTotalCash(c).cfa.toLocaleString()} CFA
        </p>

        <div class="slot-grid">
          ${renderSlot('outerPocket', 'Outer Pocket (Decoy)', 'First place soldiers frisk. Keep 10,000–15,000 CFA here to appease checkpoints without triggering a strip search.')}
          ${renderSlot('torsoPocket', 'Tailored Torso Pocket', 'Sewn inside your inner jeans by your tailor. Survives cursory pat-downs unless soldiers escalate.')}
          ${renderSlot('garriSack', '12.5kg Garri Sack', 'Buries phones & extra notes beneath cassava flakes. Safe from quick searches if kept at the back of the line.')}
        </div>

        <div class="btn-row">
          <button id="btn-fake-seat" class="secondary-btn" type="button" ${c.paidFakeFrontSeat ? 'disabled' : ''}>
            ${
              c.paidFakeFrontSeat
                ? 'PAID 40,000 CFA FOR FRONT SEAT (SCAMMED)'
                : 'PAY ALHAJI BUZU 40,000 CFA FOR "FRONT CAB SEAT"'
            }
          </button>
          <button id="btn-climb-truck" class="primary-btn" type="button">
            CLIMB ONTO THE TUNDRA (SPARE TYRE) →
          </button>
        </div>
      </section>
    `;

    this.uiRoot.querySelectorAll('.move-cash-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.state.concealment = transferCash(
          this.state.concealment,
          el.dataset.from as StorageSlot,
          el.dataset.to as StorageSlot,
          'cfa',
          5000
        );
        this.audio.playCue('coin');
        this.renderAgadezPrep();
      });
    });

    this.uiRoot.querySelectorAll('.move-item-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.state.concealment = moveItemToSlot(
          this.state.concealment,
          el.dataset.item as StashItem['id'],
          el.dataset.to as StorageSlot
        );
        this.audio.playCue('coin');
        this.renderAgadezPrep();
      });
    });

    document.getElementById('btn-fake-seat')?.addEventListener('click', () => {
      const { next, paid } = payFakeFrontSeat(this.state.concealment);
      if (paid) {
        this.state.concealment = next;
        this.audio.playCue('alert');
        addJournalEntry(this.state, {
          location: 'Agadez',
          text: 'Paid Alhaji Buzu 40,000 CFA for a promised seat inside the truck cab. When the Tundra arrived, the traffickers laughed—no migrant ever rides inside.',
          tag: 'warning',
        });
        this.renderAgadezPrep();
      }
    });

    document.getElementById('btn-climb-truck')?.addEventListener('click', () => {
      addJournalEntry(this.state, {
        location: 'Agadez Departure',
        text: 'Wedged myself into the spare tyre atop the cargo sacks. A trafficker barked: "If you sleep, you fall off. And if you fall off, you die!"',
        tag: 'observation',
      });
      this.setScene('convoy_night');
    });
  }

  private renderConvoyNight(): void {
    this.uiRoot.innerHTML = `
      <section class="convoy-overlay">
        <div id="sandstorm-warning" class="sandstorm-banner hidden">
          SAHARA SANDSTORM SURGE — VISIBILITY DROPPING · STAMINA & HYDRATION DRAINING FASTER
        </div>
        <div id="thorn-warning" class="thorn-banner hidden">
          LOW ACACIA THORNS AHEAD — HOLD [S / ↓] OR PRESS DUCK NOW
        </div>

        <div class="reason-card">
          <div class="reason-label">20 REASONS TO STAY ALIVE · HEADLAMPS OFF · 160 KM/H</div>
          <p id="reason-text" class="reason-text">
            "Make sure you don't sleep. If you sleep, you fall off. And if you fall off, you die!"
          </p>
          <div class="tactile-track" aria-label="Night Convoy Distance Progress">
            <div id="convoy-progress" class="tactile-fill" style="width:0%"></div>
          </div>
          <div class="btn-row">
            <button id="btn-recite-reason" class="primary-btn" type="button">
              RECITE REASON TO STAY ALIVE [SPACE]
            </button>
            <button id="btn-duck-hold" class="danger-btn" type="button">
              DUCK THORNS [HOLD S / ↓]
            </button>
          </div>
        </div>
      </section>
    `;

    document.getElementById('btn-recite-reason')?.addEventListener('click', () => {
      this.handleReciteReason();
    });

    const duckBtn = document.getElementById('btn-duck-hold');
    duckBtn?.addEventListener('mousedown', () => (this.isDucking = true));
    duckBtn?.addEventListener('mouseup', () => (this.isDucking = false));
    duckBtn?.addEventListener('mouseleave', () => (this.isDucking = false));
    duckBtn?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.isDucking = true;
    });
    duckBtn?.addEventListener('touchend', () => (this.isDucking = false));
  }

  private renderQuicksand(): void {
    const solidarity = calculateGroupSolidarity(this.state.companions);
    const res = this.quicksandResistanceResult;
    const outcomeHtml = res
      ? `<div class="resistance-result outcome-${res.outcome}">
          <strong class="mono" style="text-transform:uppercase;font-size:0.72rem;display:block;margin-bottom:0.25rem;">
            NON-LETHAL PUSHBACK OUTCOME: ${res.outcome.replace('_', ' ')}
          </strong>
          ${res.narrative}
        </div>`
      : '';

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">SET-PIECE · 04:10 AM · BOGGED IN QUICKSAND · SOLIDARITY ${solidarity}/100</p>
        <h2>"Aya Aya Come You!"</h2>
        <p class="quote-strip">
          A frail trafficker with a knife tucked in his waist grabs your collar and raises his palm to slap you toward the buried rear tyre. The slippery sand swallows half the force you push.
        </p>
        <p class="narrative-copy">
          Dig the wet sand from around the rim with your bare hands and push with Austin, Samuel, and Bamidele—or catch his wrist and stand ground together (non-lethal resistance, gated by Group Solidarity vs. Threat Threshold 58).
        </p>
        ${outcomeHtml}
        <div class="tactile-track">
          <div id="quicksand-fill" class="tactile-fill" style="width:${this.state.quicksandProgress}%"></div>
        </div>
        <div class="btn-row">
          <button id="btn-dig-push" class="primary-btn" type="button">
            EXCAVATE TYRE & PUSH [SPACE / CLICK]
          </button>
          <button id="btn-quicksand-pushback" class="secondary-btn" type="button" ${res ? 'disabled' : ''}>
            ${
              res
                ? `PUSHBACK RESOLVED (${res.outcome.replace('_', ' ').toUpperCase()})`
                : 'REFUSE SLAP & STAND GROUND WITH COMPANIONS (NON-LETHAL)'
            }
          </button>
        </div>
      </section>
    `;

    document.getElementById('btn-dig-push')?.addEventListener('click', () => {
      this.handleQuicksandDig();
    });

    document.getElementById('btn-quicksand-pushback')?.addEventListener('click', () => {
      if (this.quicksandResistanceResult) return;
      const result = resolveResistance({
        action: 'refuse_slap',
        groupSolidarity: calculateGroupSolidarity(this.state.companions),
        threatThreshold: 58,
        playerStamina: this.state.physiology.stamina,
        armedThreat: false,
      });

      this.quicksandResistanceResult = result;
      this.state.quicksandPushbackOutcome = result.outcome;
      this.state.physiology.injury = clamp(this.state.physiology.injury + result.injuryDelta, 0, 100);
      this.state.physiology.stamina = clamp(this.state.physiology.stamina - result.staminaCost, 0, 100);
      this.state.companions = applyResistanceToCompanions(this.state.companions, result.solidarityDelta);

      if (result.outcome === 'dignity_victory') {
        this.state.quicksandProgress = Math.min(100, this.state.quicksandProgress + 24);
        this.audio.playCue('breath');
      } else {
        this.audio.playCue('alert');
      }

      addJournalEntry(this.state, {
        location: 'Sahara Quicksand',
        text: `Non-lethal pushback against trafficker (${result.outcome.replace('_', ' ')}): ${result.narrative}`,
        tag: result.outcome === 'dignity_victory' ? 'solidarity' : 'warning',
      });

      this.renderQuicksand();
    });
  }

  private renderBreakdownMidday(): void {
    const p = this.state.physiology;
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <div id="sandstorm-warning" class="sandstorm-banner ${this.state.sandstormIntensity > 0.35 ? '' : 'hidden'}">
          BLINDING OCHRE DUST SQUALL — VISIBILITY DROPPING · STAMINA & HYDRATION DRAINING FASTER
        </div>
        <p class="eyebrow">SCENE 3 · OPEN SAHARA · 49°C · FUEL PUMP FAILURE</p>
        <h2>Three Hours Without Shade</h2>
        <p class="narrative-copy">
          One of the convoy trucks breaks down in endless white sand. There is no tree, no hut, no well. The traffickers sit inside the cabs while driving you away from the shade under the repair truck. Your 5L keg holds <strong>${p.waterLiters.toFixed(1)}L</strong> · Stamina <strong>${Math.round(p.stamina)}%</strong>. Samuel and Bamidele have nothing—their lips are cracked white.
        </p>
        <div class="tactile-track">
          <div id="breakdown-fill" class="tactile-fill" style="width:${Math.min(
            100,
            Math.round((this.breakdownElapsed / this.breakdownDuration) * 100)
          )}%"></div>
        </div>
        <div class="btn-row">
          <button id="btn-drink-self" class="secondary-btn" type="button" ${p.waterLiters < 0.5 ? 'disabled' : ''}>
            DRINK 0.5L YOURSELF
          </button>
          <button id="btn-share-water" class="primary-btn" type="button" ${
            this.breakdownDecisionMade || p.waterLiters < 1.5 ? 'disabled' : ''
          }>
            ${
              this.state.sharedWaterAtBreakdown
                ? 'SHARED 1.5L WITH SAMUEL & BAMIDELE'
                : 'SHARE 1.5L WITH SAMUEL & BAMIDELE'
            }
          </button>
          <button id="btn-toret-cup" class="secondary-btn" type="button">
            DRINK FROM SHARED ROADSIDE DRUM CUP (RISK ILLNESS)
          </button>
          <button id="btn-continue-night" class="primary-btn" type="button">
            TRUCK REPAIRED — RESUME TO SÉGUÉDINE →
          </button>
        </div>
      </section>
    `;

    document.getElementById('btn-drink-self')?.addEventListener('click', () => {
      const { next, drankLiters } = drinkFromKeg(this.state.physiology, 0.5);
      if (drankLiters > 0) {
        this.state.physiology = next;
        this.audio.playCue('water');
        this.renderBreakdownMidday();
      }
    });

    document.getElementById('btn-share-water')?.addEventListener('click', () => {
      if (this.state.physiology.waterLiters >= 1.5 && !this.breakdownDecisionMade) {
        this.state.physiology.waterLiters = Number((this.state.physiology.waterLiters - 1.5).toFixed(2));
        this.state.companions = applySolidarityWaterShare(this.state.companions);
        this.state.sharedWaterAtBreakdown = true;
        this.breakdownDecisionMade = true;
        this.audio.playCue('water');
        addJournalEntry(this.state, {
          location: 'Open Sahara Breakdown',
          text: 'Shared 1.5L from my dwindling keg with Samuel and Bamidele while the mechanic replaced the fuel pump in 49°C heat.',
          tag: 'solidarity',
        });
        this.renderBreakdownMidday();
      }
    });

    document.getElementById('btn-toret-cup')?.addEventListener('click', () => {
      this.state.physiology = drinkSharedCup(this.state.physiology);
      this.audio.playCue('water');
      addJournalEntry(this.state, {
        location: 'Toret Stopover',
        text: 'Closed my eyes and drank from the single communal cup dipped by hundreds of migrants—thirst won over caution.',
        tag: 'choice',
      });
      this.renderBreakdownMidday();
    });

    document.getElementById('btn-continue-night')?.addEventListener('click', () => {
      this.setScene('checkpoint_seguedine');
    });
  }

  private syncStealthToggleButtons(): void {
    const crouchBtn = document.getElementById('btn-crouch-toggle');
    if (crouchBtn) {
      crouchBtn.textContent = this.isCrouching ? 'POSTURE: CROUCH [C]' : 'POSTURE: STAND [C]';
      crouchBtn.classList.toggle('active', this.isCrouching);
    }
  }

  private worldToRadarPercent(x: number, z: number): { left: number; top: number } {
    const left =
      ((x - CHECKPOINT_BOUNDS.minX) / (CHECKPOINT_BOUNDS.maxX - CHECKPOINT_BOUNDS.minX)) * 100;
    const top =
      ((z - CHECKPOINT_BOUNDS.minZ) / (CHECKPOINT_BOUNDS.maxZ - CHECKPOINT_BOUNDS.minZ)) * 100;
    return {
      left: clamp(left, 4, 96),
      top: clamp(top, 8, 92),
    };
  }

  private updateStealthHUD(): void {
    const sp = this.checkpointSpatial;
    const playerDot = document.getElementById('radar-player');
    const beamEl = document.getElementById('radar-beam');
    const detFill = document.getElementById('stealth-detection-fill');
    const stamFill = document.getElementById('stealth-stamina-fill');
    const detLabel = document.getElementById('stealth-detection-label');
    const stamLabel = document.getElementById('stealth-stamina-label');
    const actionBtn = document.getElementById('btn-zone-action') as HTMLButtonElement | null;

    if (playerDot) {
      const pos = this.worldToRadarPercent(sp.playerX, sp.playerZ);
      playerDot.style.left = `${pos.left.toFixed(1)}%`;
      playerDot.style.top = `${pos.top.toFixed(1)}%`;
      playerDot.classList.toggle('spotted', sp.inSpotlight || sp.inSoldierVision);
    }

    if (beamEl) {
      const beamPos = this.worldToRadarPercent(sp.searchlightX, -3.5);
      beamEl.style.left = `${beamPos.left.toFixed(1)}%`;
    }

    if (detFill) detFill.style.width = `${Math.round(sp.detection)}%`;
    if (stamFill) stamFill.style.width = `${Math.round(this.state.physiology.stamina)}%`;
    if (detLabel) {
      detLabel.textContent = sp.inSpotlight
        ? `IN SEARCHLIGHT CONE! (${Math.round(sp.detection)}%)`
        : sp.inSoldierVision
        ? `IN SOLDIER VISION (${Math.round(sp.detection)}%)`
        : `SHADOW EXPOSURE (${Math.round(sp.detection)}%)`;
    }
    if (stamLabel) {
      stamLabel.textContent = `STAMINA (${Math.round(this.state.physiology.stamina)}%)`;
    }

    if (actionBtn && sp.activeZone !== this.lastRenderedZone) {
      this.lastRenderedZone = sp.activeZone;
      if (sp.activeZone === 'officer') {
        actionBtn.disabled = false;
        actionBtn.className = 'primary-btn';
        actionBtn.textContent = 'APPROACH OFFICER TO NEGOTIATE / BRIBE';
      } else if (sp.activeZone === 'back_cover') {
        actionBtn.disabled = sp.sackStashedAtBack;
        actionBtn.className = 'primary-btn';
        actionBtn.textContent = sp.sackStashedAtBack
          ? 'GARRI SACK STASHED IN BACK COVER — MOVE TO OFFICER OR DUNES'
          : 'STASH 12.5KG GARRI SACK IN BACK COVER ZONE';
      } else if (sp.activeZone === 'perimeter_bypass') {
        actionBtn.disabled = false;
        actionBtn.className = 'primary-btn';
        actionBtn.textContent = 'SLIP PAST PERIMETER DUNES (STEALTH BYPASS)';
      } else {
        actionBtn.disabled = true;
        actionBtn.className = 'secondary-btn';
        actionBtn.textContent = 'MOVE TO OFFICER, BACK COVER, OR EAST DUNES (WASD / ARROWS)';
      }
    }
  }

  private renderCheckpoint(): void {
    const totalCfa = getTotalCash(this.state.concealment).cfa;

    if (this.checkpointStep === 'explore') {
      const officerPos = this.worldToRadarPercent(CHECKPOINT_ZONES.officer.x, CHECKPOINT_ZONES.officer.z);
      const coverPos = this.worldToRadarPercent(
        CHECKPOINT_ZONES.back_cover.x,
        CHECKPOINT_ZONES.back_cover.z
      );
      const bypassPos = this.worldToRadarPercent(
        CHECKPOINT_ZONES.perimeter_bypass.x,
        CHECKPOINT_ZONES.perimeter_bypass.z
      );

      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SCENE 4 · SÉGUÉDINE ("SIGIDIM") CHECKPOINT · LIVE 3D PERIMETER STEALTH</p>
          <h2>Evade the Searchlight — Choose Your Approach</h2>
          <p class="narrative-copy">
            Move across the dark checkpoint yard (<strong>WASD / Arrow Keys</strong> or the tactile pad, <strong>C</strong> to crouch, <strong>Shift</strong> to sprint). Stay out of the sweeping guard-tower spotlight: haul your <strong>garri sack</strong> to the west back-of-line cover, approach the <strong>officer</strong> to negotiate, or flank wide east through the dunes for a <strong>Stealth Bypass</strong>.
          </p>

          <div class="stealth-meters">
            <div class="meter-box">
              <label id="stealth-detection-label">SHADOW EXPOSURE (0%)</label>
              <div class="tactile-track" style="margin:0;">
                <div id="stealth-detection-fill" class="tactile-fill danger" style="width:0%"></div>
              </div>
            </div>
            <div class="meter-box">
              <label id="stealth-stamina-label">STAMINA (${Math.round(this.state.physiology.stamina)}%)</label>
              <div class="tactile-track" style="margin:0;">
                <div id="stealth-stamina-fill" class="tactile-fill sage" style="width:${Math.round(this.state.physiology.stamina)}%"></div>
              </div>
            </div>
          </div>

          <div class="stealth-layout">
            <div class="perimeter-radar" aria-label="Checkpoint Perimeter Radar">
              <div id="radar-beam" class="radar-beam" style="left:50%"></div>
              <div class="radar-zone zone-cover" style="left:${coverPos.left.toFixed(1)}%;top:${coverPos.top.toFixed(1)}%">
                BACK COVER${this.checkpointSpatial.sackStashedAtBack ? ' ✓' : ''}
              </div>
              <div class="radar-zone zone-officer" style="left:${officerPos.left.toFixed(1)}%;top:${officerPos.top.toFixed(1)}%">
                OFFICER
              </div>
              <div class="radar-zone zone-bypass" style="left:${bypassPos.left.toFixed(1)}%;top:${bypassPos.top.toFixed(1)}%">
                DUNE BYPASS
              </div>
              <div id="radar-player" class="radar-player" style="left:50%;top:90%"></div>
            </div>

            <div class="dpad-wrap">
              <div class="dpad-grid">
                <span></span>
                <button class="dpad-btn" data-dir="up" type="button">W ↑</button>
                <span></span>
                <button class="dpad-btn" data-dir="left" type="button">A ←</button>
                <button class="dpad-btn" data-dir="down" type="button">S ↓</button>
                <button class="dpad-btn" data-dir="right" type="button">D →</button>
              </div>
              <div class="btn-row" style="gap:0.4rem;">
                <button id="btn-crouch-toggle" class="mini-btn" type="button">POSTURE: STAND [C]</button>
                <button id="btn-sprint-hold" class="mini-btn" type="button">SPRINT [SHIFT]</button>
              </div>
            </div>
          </div>

          <div class="btn-row">
            <button id="btn-zone-action" class="secondary-btn" type="button" disabled>
              MOVE TO OFFICER, BACK COVER, OR EAST DUNES (WASD / ARROWS)
            </button>
            <button id="btn-skip-to-officer" class="ghost-btn" type="button">
              STEP STRAIGHT TO OFFICER LINE
            </button>
          </div>
        </section>
      `;

      // Bind tactile D-pad hold controls (mouse + touch)
      this.uiRoot.querySelectorAll('.dpad-btn').forEach((el) => {
        const dir = (el as HTMLElement).dataset.dir as 'up' | 'down' | 'left' | 'right';
        const setDir = (active: boolean) => {
          this.moveInput[dir] = active;
          el.classList.toggle('active', active);
        };
        el.addEventListener('mousedown', () => setDir(true));
        el.addEventListener('mouseup', () => setDir(false));
        el.addEventListener('mouseleave', () => setDir(false));
        el.addEventListener('touchstart', (e) => {
          e.preventDefault();
          setDir(true);
        });
        el.addEventListener('touchend', () => setDir(false));
      });

      document.getElementById('btn-crouch-toggle')?.addEventListener('click', () => {
        this.isCrouching = !this.isCrouching;
        this.syncStealthToggleButtons();
      });

      const sprintBtn = document.getElementById('btn-sprint-hold');
      sprintBtn?.addEventListener('mousedown', () => (this.moveInput.sprint = true));
      sprintBtn?.addEventListener('mouseup', () => (this.moveInput.sprint = false));
      sprintBtn?.addEventListener('mouseleave', () => (this.moveInput.sprint = false));
      sprintBtn?.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.moveInput.sprint = true;
      });
      sprintBtn?.addEventListener('touchend', () => (this.moveInput.sprint = false));

      document.getElementById('btn-zone-action')?.addEventListener('click', () => {
        const zone = this.checkpointSpatial.activeZone;
        if (zone === 'back_cover' && !this.checkpointSpatial.sackStashedAtBack) {
          this.checkpointSpatial.sackStashedAtBack = true;
          this.chosenSackPlacement = 'back';
          this.audio.playCue('dig');
          addJournalEntry(this.state, {
            location: 'Séguédine Perimeter',
            text: 'Hauled the 12.5 kg garri sack under shadow cover behind the rear cargo crates while the searchlight swept past.',
            tag: 'observation',
          });
          this.lastRenderedZone = 'none';
          this.renderCheckpoint();
        } else if (zone === 'officer') {
          this.moveInput = { up: false, down: false, left: false, right: false, sprint: false };
          this.checkpointStep = 'bribe';
          this.renderCheckpoint();
        } else if (zone === 'perimeter_bypass') {
          this.moveInput = { up: false, down: false, left: false, right: false, sprint: false };
          this.state.checkpoint.stealthBypassed = true;
          this.state.checkpoint.sackPlacement = 'back';
          this.audio.playCue('breath');
          addJournalEntry(this.state, {
            location: 'Séguédine Dunes',
            text: 'Timed the guard-tower searchlight sweep and skirted the east dunes past the barrier—avoiding the 10,000 CFA extortion and sack slash entirely.',
            tag: 'choice',
          });
          this.checkpointStep = 'solidarity';
          this.renderCheckpoint();
        }
      });

      document.getElementById('btn-skip-to-officer')?.addEventListener('click', () => {
        this.moveInput = { up: false, down: false, left: false, right: false, sprint: false };
        this.checkpointStep = 'bribe';
        this.renderCheckpoint();
      });

      this.lastRenderedZone = 'none';
      this.updateStealthHUD();
    } else if (this.checkpointStep === 'bribe') {
      const spottedWarning = this.state.checkpoint.spotlightSpotted
        ? `<div class="resistance-result outcome-assault_injury">
            <strong class="mono" style="font-size:0.72rem;">CAUGHT IN SEARCHLIGHT CONE</strong><br/>
            The watchtower spotlight pinned you in the open. Soldiers rush forward with rifles raised—escalation is already heightened.
          </div>`
        : '';

      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SCENE 4 · SÉGUÉDINE ("SIGIDIM") MILITARY CHECKPOINT · 11:20 PM</p>
          <h2>"Your Money or I Shoot You!"</h2>
          ${spottedWarning}
          <p class="quote-strip">
            Oumarou is waved aside as a Nigerien citizen. A soldier in grey fatigues aims his rifle at the rest of you: "Each of you, 10,000 CFA."
          </p>
          <p class="narrative-copy">
            Your outer decoy pocket holds <strong>${this.state.concealment.cash.outerPocket.cfa.toLocaleString()} CFA</strong> (Total available: ${totalCfa.toLocaleString()} CFA). ${
              this.checkpointSpatial.sackStashedAtBack
                ? 'Your garri sack is already tucked safely in the back-of-line cover.'
                : 'How you hold your body and respond determines whether they escalate to a full strip search.'
            }
          </p>
          <div class="btn-row">
            <button id="btn-comply-pay" class="primary-btn" type="button" ${totalCfa < 10000 ? 'disabled' : ''}>
              RAISE HANDS & PAY 10,000 CFA IMMEDIATELY
            </button>
            <button id="btn-beg-half" class="secondary-btn" type="button" ${totalCfa < 5000 ? 'disabled' : ''}>
              RAISE HANDS & OFFER ONLY 5,000 CFA
            </button>
            <button id="btn-refuse" class="danger-btn" type="button">
              CLAIM YOU HAVE NO MONEY (HIGH RISK)
            </button>
          </div>
        </section>
      `;

      document.getElementById('btn-comply-pay')?.addEventListener('click', () => {
        this.chosenPosture = true;
        this.chosenBribe = 10000;
        this.audio.playCue('coin');
        if (this.checkpointSpatial.sackStashedAtBack) {
          this.chosenSackPlacement = 'back';
          this.resolveCheckpointAndContinue();
        } else {
          this.checkpointStep = 'unload';
          this.renderCheckpoint();
        }
      });
      document.getElementById('btn-beg-half')?.addEventListener('click', () => {
        this.chosenPosture = true;
        this.chosenBribe = 5000;
        this.audio.playCue('alert');
        if (this.checkpointSpatial.sackStashedAtBack) {
          this.chosenSackPlacement = 'back';
          this.resolveCheckpointAndContinue();
        } else {
          this.checkpointStep = 'unload';
          this.renderCheckpoint();
        }
      });
      document.getElementById('btn-refuse')?.addEventListener('click', () => {
        this.chosenPosture = false;
        this.chosenBribe = 0;
        this.audio.playCue('alert');
        if (this.checkpointSpatial.sackStashedAtBack) {
          this.chosenSackPlacement = 'back';
          this.resolveCheckpointAndContinue();
        } else {
          this.checkpointStep = 'unload';
          this.renderCheckpoint();
        }
      });
    } else if (this.checkpointStep === 'unload') {
      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SÉGUÉDINE CHECKPOINT · FORCED CARGO UNLOADING</p>
          <h2>Knives in the Sacks</h2>
          <p class="narrative-copy">
            Soldiers herd the Tundra into a dark corner and order you to unhook the ropes and unload every heavy sack. Two soldiers begin slashing open the first sacks with knives—they are impatient because more migrant trucks are approaching down the track. Where do you place your 12.5 kg garri sack?
          </p>
          <div class="btn-row">
            <button id="btn-sack-back" class="primary-btn" type="button">
              KEEP GARRI SACK AT THE BACK OF THE LINE (SLOWER, STAY ARM'S LENGTH FROM RIFLES)
            </button>
            <button id="btn-sack-front" class="danger-btn" type="button">
              DROP IT AT THE FRONT TO FINISH FASTER
            </button>
          </div>
        </section>
      `;

      document.getElementById('btn-sack-back')?.addEventListener('click', () => {
        this.chosenSackPlacement = 'back';
        this.resolveCheckpointAndContinue();
      });
      document.getElementById('btn-sack-front')?.addEventListener('click', () => {
        this.chosenSackPlacement = 'front';
        this.resolveCheckpointAndContinue();
      });
    } else {
      const remainingCfa = getTotalCash(this.state.concealment).cfa;
      const solidarity = calculateGroupSolidarity(this.state.companions);
      const res = this.checkpointResistanceResult;
      const resHtml = res
        ? `<div class="resistance-result outcome-${res.outcome}">
            <strong class="mono" style="text-transform:uppercase;font-size:0.72rem;display:block;margin-bottom:0.25rem;">
              COLLECTIVE STAND OUTCOME: ${res.outcome.replace('_', ' ')}
            </strong>
            ${res.narrative}
          </div>`
        : '';

      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SÉGUÉDINE CHECKPOINT · MORAL FORK · SOLIDARITY ${solidarity}/100</p>
          <h2>Samuel & Bamidele Held Back</h2>
          <p class="narrative-copy">
            ${
              this.state.checkpoint.stealthBypassed
                ? 'From the shadows past the dune ridge, you look back: soldiers have pulled penniless Samuel and Bamidele out of the line. '
                : 'The soldiers have searched Samuel and Bamidele—penniless, they are pulled out of the line. '
            }If they cannot produce 5,000 CFA each (10,000 CFA total), their only shared phone will be seized or they will be left stranded in Séguédine. You have <strong>${remainingCfa.toLocaleString()} CFA</strong> left for the Libyan border ahead.
          </p>
          ${resHtml}
          <div class="btn-row">
            ${
              res
                ? `<button id="btn-finish-chapter" class="primary-btn" type="button">CONTINUE TOWARD MADAMA →</button>`
                : `
                  <button id="btn-bail-out" class="primary-btn" type="button" ${remainingCfa < 10000 ? 'disabled' : ''}>
                    PAY 10,000 CFA TO FREE SAMUEL & BAMIDELE
                  </button>
                  <button id="btn-collective-stand" class="secondary-btn" type="button">
                    STAND SHOULDER-TO-SHOULDER & REFUSE TO LEAVE THEM (NON-LETHAL RESISTANCE)
                  </button>
                  <button id="btn-stay-silent" class="ghost-btn" type="button">
                    KEEP YOUR HEAD DOWN & PROTECT YOUR REMAINING CASH
                  </button>
                `
            }
          </div>
        </section>
      `;

      document.getElementById('btn-finish-chapter')?.addEventListener('click', () => {
        this.setScene('debrief');
      });

      document.getElementById('btn-bail-out')?.addEventListener('click', () => {
        const searchRes = resolveCheckpointSearch(this.state.concealment, {
          demandedCfa: 10000,
          payAmountCfa: 10000,
          sackPlacement: 'back',
          surrenderPostureUsed: true,
        });
        this.state.concealment = searchRes.next;
        this.state.checkpoint.bailedOutCompanions = true;
        this.state.checkpoint.cashTakenCfa += searchRes.cashTakenCfa;
        this.state.companions = applyCheckpointBailout(this.state.companions, true);
        this.audio.playCue('coin');
        addJournalEntry(this.state, {
          location: 'Séguédine Checkpoint',
          text: 'Stepped in and paid 5,000 CFA each for Samuel and Bamidele so they could rejoin the Tundra.',
          tag: 'solidarity',
        });
        this.setScene('debrief');
      });

      document.getElementById('btn-collective-stand')?.addEventListener('click', () => {
        const result = resolveResistance({
          action: 'collective_sitdown',
          groupSolidarity: calculateGroupSolidarity(this.state.companions),
          threatThreshold: 72,
          playerStamina: this.state.physiology.stamina,
          armedThreat: true,
        });
        this.checkpointResistanceResult = result;
        this.state.physiology.injury = clamp(this.state.physiology.injury + result.injuryDelta, 0, 100);
        this.state.physiology.stamina = clamp(this.state.physiology.stamina - result.staminaCost, 0, 100);
        this.state.checkpoint.soldierEscalation = clamp(
          this.state.checkpoint.soldierEscalation + result.escalationDelta,
          0,
          100
        );
        this.state.companions = applyResistanceToCompanions(this.state.companions, result.solidarityDelta);

        const freed = result.outcome === 'dignity_victory' || result.outcome === 'deescalated';
        this.state.checkpoint.bailedOutCompanions = freed;
        this.state.companions = applyCheckpointBailout(this.state.companions, freed);
        this.audio.playCue(freed ? 'breath' : 'alert');

        addJournalEntry(this.state, {
          location: 'Séguédine Checkpoint',
          text: `Collective non-lethal stand (${result.outcome.replace('_', ' ')}): ${
            freed
              ? 'With trucks backing up behind us, the soldiers waved Samuel and Bamidele back onto the Tundra.'
              : 'Armed soldiers retaliated before we could force a release; Samuel and Bamidele were pulled back.'
          }`,
          tag: freed ? 'solidarity' : 'warning',
        });
        this.renderCheckpoint();
      });

      document.getElementById('btn-stay-silent')?.addEventListener('click', () => {
        this.state.checkpoint.bailedOutCompanions = false;
        this.state.companions = applyCheckpointBailout(this.state.companions, false);
        addJournalEntry(this.state, {
          location: 'Séguédine Checkpoint',
          text: 'Kept my eyes on the sand as soldiers pulled Samuel and Bamidele aside. Survival in the desert narrows the circle.',
          tag: 'choice',
        });
        this.setScene('debrief');
      });
    }
  }

  private resolveCheckpointAndContinue(): void {
    const res = resolveCheckpointSearch(this.state.concealment, {
      demandedCfa: 10000,
      payAmountCfa: this.chosenBribe,
      sackPlacement: this.chosenSackPlacement,
      surrenderPostureUsed: this.chosenPosture,
    });

    const spotlightPenalty = this.state.checkpoint.spotlightSpotted ? 25 : 0;

    this.state.concealment = res.next;
    this.state.checkpoint = {
      ...this.state.checkpoint,
      paidSelf: this.chosenBribe >= 10000,
      sackPlacement: this.chosenSackPlacement,
      surrenderPostureUsed: this.chosenPosture,
      phoneSeized: res.phoneSeized,
      trackerSeized: res.trackerSeized,
      cashTakenCfa: res.cashTakenCfa,
      soldierEscalation: clamp(res.escalation + spotlightPenalty, 0, 100),
    };

    if (res.phoneSeized || res.trackerSeized) {
      addJournalEntry(this.state, {
        location: 'Séguédine Checkpoint',
        text: `Soldiers tore through the front sacks—${
          res.trackerSeized ? 'my GPS tracker and ' : ''
        }${res.phoneSeized ? 'my phone were' : 'my device was'} confiscated.`,
        tag: 'warning',
      });
    } else {
      addJournalEntry(this.state, {
        location: 'Séguédine Checkpoint',
        text: 'Soldiers tired out before reaching the back sacks and moved on to extort the next truck. My hidden electronics survived.',
        tag: 'observation',
      });
    }

    this.checkpointStep = 'solidarity';
    this.renderCheckpoint();
  }

  private renderDebrief(): void {
    const totals = getTotalCash(this.state.concealment);
    const { physiology, checkpoint, connectionMan, companions } = this.state;
    const crewTogether = companions.filter((c) => !c.detained && c.alive).length;

    const journalHtml = this.state.journal
      .map(
        (j) =>
          `<div class="journal-item"><strong>DAY ${j.day} · ${j.location.toUpperCase()}</strong>${j.text}</div>`
      )
      .join('');

    const checkpointMethod = checkpoint.stealthBypassed
      ? 'Stealth Bypassed Dunes'
      : checkpoint.spotlightSpotted
      ? 'Spotted in Searchlight'
      : checkpoint.paidSelf
      ? 'Negotiated & Bribed'
      : 'Underpaid / Escalated';

    const titleText = this.state.fallenFromTruck
      ? 'You Lost Consciousness on the Tundra'
      : this.state.collapsedFromDehydration
      ? 'Collapsed from Dehydration in the Open Sahara'
      : 'Field Report: Days 21–24';

    const bodyText = this.state.fallenFromTruck
      ? 'Sleep overtook you atop the speeding truck. In the Sahara corridor, drivers rarely stop for passengers who fall.'
      : this.state.collapsedFromDehydration
      ? 'Without shade or water in 49°C white sand, multi-organ exhaustion overtook your body before the fuel pump could be repaired.'
      : 'You survived the Nigerien Sahara convoy, sandstorm squalls, and the Séguédine checkpoint. Ahead lies Madama—the 1931 French colonial fort ringed by landmines—and southern Libya.';

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 1 COMPLETE · APPROACHING MADAMA (NIGER–LIBYA FRONTIER)</p>
        <h2>${titleText}</h2>
        <p class="narrative-copy">${bodyText}</p>

        <div class="debrief-grid">
          <div class="debrief-card">
            <div class="label">Remaining Assets</div>
            <div class="value">${totals.cfa.toLocaleString()} CFA · ${totals.lyd} LYD</div>
          </div>
          <div class="debrief-card">
            <div class="label">Electronics & Checkpoint</div>
            <div class="value">${checkpointMethod} · ${checkpoint.phoneSeized ? 'Phone Lost' : 'Phone Intact'}${
      this.state.mode === 'journalist'
        ? checkpoint.trackerSeized
          ? ' · Tracker Lost'
          : ' · Tracker Active'
        : ''
    }</div>
          </div>
          <div class="debrief-card">
            <div class="label">Physiology & Stamina</div>
            <div class="value">${Math.round(physiology.hydration)}% Hydrated · ${Math.round(physiology.stamina)}% Stamina · ${physiology.waterLiters.toFixed(1)}L</div>
          </div>
          <div class="debrief-card">
            <div class="label">Companions & Broker</div>
            <div class="value">${crewTogether}/4 Together · Broker ${connectionMan.responsiveness}%</div>
          </div>
        </div>

        <div class="journal-list">${journalHtml}</div>

        <p class="ethics-note">
          <strong>Investigative Attribution:</strong> Every location, price, and survival pressure in this vertical slice is grounded in 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, May 22 – July 7, 2026; published September 2026).
        </p>

        <div class="btn-row" style="margin-top:1rem;">
          ${
            !this.state.fallenFromTruck && !this.state.collapsedFromDehydration
              ? '<button id="btn-continue-ch2" class="primary-btn" type="button">CONTINUE TO CHAPTER 2 — AL GATRUN (DAY 32) →</button>'
              : ''
          }
          <button id="btn-replay" class="secondary-btn" type="button">RETURN TO TITLE</button>
        </div>
      </section>
    `;

    document.getElementById('btn-continue-ch2')?.addEventListener('click', () => {
      this.setScene('al_gatrun_park');
    });

    document.getElementById('btn-replay')?.addEventListener('click', () => {
      const prevAcc = { ...this.state.accessibility };
      this.state = createChapter1State(this.state.mode);
      this.state.accessibility = prevAcc;
      this.setScene('title');
    });
  }

  private renderAlGatrunPark(): void {
    const ch2 = this.state.chapter2;
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 2 · SCENE 1 · AL GATRUN PARK, LIBYA · DAY 32 (47°C)</p>
        <h2>Nowhere to Hide — The Fake "Taxi" Trap</h2>
        <p class="narrative-copy">
          Your Libyan driver dumped you at an open, sun-scorched lot with only two sparse shrubs and a few derelict vehicles. Austin, Samuel, and Bamidele were collected by their connection men. <strong>Alhaji Buzu has stopped answering your calls</strong> (Responsiveness: ${this.state.connectionMan.responsiveness}%). Inside the park restaurant, two agitated Arabic-speaking men notice you are stranded and repeatedly insist on arranging a <strong>"taxi"</strong> for you—without ever asking your destination or showing your Kano registration photo.
        </p>

        ${
          ch2.trankeAttempted
            ? `<p class="quote-strip">${
                ch2.trankeCaptured
                  ? 'Without photo verification, the "taxi" locked its doors and diverted into a ransom compound. You were tranke-d.'
                  : 'You walked straight out of the restaurant before they could box you in, found wee-fee, and had contacts back home blow up Alhaji Buzu’s phone until a verified car moved you to the mechanic-workshop garage.'
              }</p>`
            : ''
        }

        <div class="btn-row">
          ${
            !ch2.trankeAttempted
              ? `
                <button id="btn-refuse-taxi" class="primary-btn" type="button">
                  REFUSE UNVERIFIED "TAXI", WALK OUT & BLOW UP BUZU'S PHONE VIA WEE-FEE
                </button>
                <button id="btn-take-taxi" class="danger-btn" type="button">
                  ACCEPT THEIR "TAXI" TO ESCAPE THE 47°C SUN (NO PHOTO CHECK)
                </button>
              `
              : ch2.trankeCaptured
              ? `<button id="btn-ch2-debrief-tranke" class="danger-btn" type="button">VIEW FIELD REPORT (CAPTURED / TRANKE-D)</button>`
              : `<button id="btn-to-konza" class="primary-btn" type="button">BOARD SABHA SALOON CAR (9 PASSENGERS) →</button>`
          }
        </div>
      </section>
    `;

    document.getElementById('btn-refuse-taxi')?.addEventListener('click', () => {
      const res = resolveAlGatrunTaxiEncounter(this.state.chapter2, 'demand_photo_and_leave');
      this.state.chapter2 = res.next;
      this.audio.playCue('breath');
      addJournalEntry(this.state, {
        location: 'Al Gatrun Park',
        text: 'Spotted a classic fake-taxi tranke setup at the park restaurant. Left immediately and mobilized contacts back home to force Alhaji Buzu into sending a verified pickup.',
        tag: 'choice',
      });
      this.renderAlGatrunPark();
    });

    document.getElementById('btn-take-taxi')?.addEventListener('click', () => {
      const res = resolveAlGatrunTaxiEncounter(this.state.chapter2, 'accept_taxi');
      this.state.chapter2 = res.next;
      this.audio.playCue('alert');
      addJournalEntry(this.state, {
        location: 'Al Gatrun Park',
        text: 'Boarded an unverified "taxi" without Kano photo proof and was tranke-d into a ransom holding compound.',
        tag: 'warning',
      });
      this.renderAlGatrunPark();
    });

    document.getElementById('btn-ch2-debrief-tranke')?.addEventListener('click', () => {
      this.setScene('debrief_ch2');
    });

    document.getElementById('btn-to-konza')?.addEventListener('click', () => {
      this.setScene('konza_trek');
    });
  }

  private renderKonzaTrek(): void {
    const ch2 = this.state.chapter2;
    const pct = Math.min(100, Math.round((ch2.trekDistanceKm / 20) * 100));
    this.uiRoot.innerHTML = `
      <section class="convoy-overlay">
        <div id="headlight-warning" class="thorn-banner ${this.trekSweepActive ? '' : 'hidden'}">
          HIGHWAY HEADLIGHTS & POLICE BINOCULARS SWEEPING — DROP PRONE NOW!
        </div>

        <section class="stage-panel">
          <p class="eyebrow">CHAPTER 2 · SCENE 2 · AL GATRUN → SABHA · 20 KM DESERT NIGHT TREK</p>
          <h2>"Konza!" — Out of the Car Into Quicksand</h2>
          <p class="narrative-copy">
            After screaming <em>"Konza!"</em> (bow your heads) on the expressway, the driver flung the doors open and chased all nine of you into pitch-black desert quicksand to bypass binocular-equipped Libyan police checkpoints. Your beltless jeans keep slipping from weeks of weight loss, and your 12.5 kg garri sack drags you to the back of the line.
          </p>
          ${
            ch2.aminuHelped
              ? '<p class="quote-strip">"Hold my hands! Don’t give up!" — Aminu from Yobe State takes your heavy garri sack onto his own shoulder, taking a commander’s sandal strike on your behalf. Your 21st reason to stay alive.</p>'
              : ''
          }
          <p class="mono" style="font-size:0.78rem;color:var(--accent-amber);margin:0 0 0.45rem;">
            TREK DISTANCE: ${ch2.trekDistanceKm.toFixed(1)} / 20.0 KM · HEADLIGHTS EVADED: ${ch2.headlightSweepsDodged} · SPOTTED: ${ch2.headlightSweepsSpotted} · STAMINA: ${Math.round(this.state.physiology.stamina)}%
          </p>
          <div class="tactile-track">
            <div class="tactile-fill" style="width:${pct}%"></div>
          </div>
          <div class="btn-row">
            <button id="btn-trek-step" class="primary-btn" type="button">
              PUSH FORWARD THROUGH QUICKSAND (+3.5 KM)
            </button>
            <button id="btn-trek-prone" class="${this.trekProne ? 'danger-btn' : 'secondary-btn'}" type="button">
              ${this.trekProne ? 'PRONE IN SAND (HIDDEN)' : 'DROP PRONE IN DUNES'}
            </button>
            ${
              !ch2.aminuHelped && ch2.trekDistanceKm >= 6
                ? '<button id="btn-accept-aminu" class="primary-btn" type="button">ACCEPT AMINU\'S HAND & LET HIM CARRY GARRI SACK</button>'
                : ''
            }
          </div>
        </section>
      </section>
    `;

    document.getElementById('btn-trek-step')?.addEventListener('click', () => {
      this.trekProne = false;
      const res = advanceDesertTrek(this.state.chapter2, 3.5, {
        proneDuringSweep: false,
        sweepActive: this.trekSweepActive,
      });
      this.state.chapter2 = res.next;
      this.state.physiology = tickPhysiology(this.state.physiology, 1.8, {
        inShade: true,
        exertion: 0.9,
        nightConvoy: false,
      });
      this.audio.playCue(res.spotted ? 'alert' : 'dig');

      if (this.state.chapter2.trekDistanceKm >= 20) {
        const sweeps = this.state.chapter2.headlightSweepsDodged;
        addJournalEntry(this.state, {
          location: 'Al Gatrun → Sabha Desert',
          text: `Completed the 20 km night desert evasion trek (${sweeps} headlight ${sweeps === 1 ? 'sweep' : 'sweeps'} evaded). ${
            this.state.chapter2.aminuHelped
              ? 'Aminu from Yobe State carried my garri sack and absorbed the commander’s blows without complaint.'
              : 'Barely made the rendezvous alone.'
          }`,
          tag: this.state.chapter2.aminuHelped ? 'solidarity' : 'observation',
        });
        this.setScene('bags_no_triage');
      } else {
        this.renderKonzaTrek();
      }
    });

    document.getElementById('btn-trek-prone')?.addEventListener('click', () => {
      this.trekProne = !this.trekProne;
      if (this.trekProne && this.trekSweepActive) {
        const res = advanceDesertTrek(this.state.chapter2, 0, {
          proneDuringSweep: true,
          sweepActive: true,
        });
        this.state.chapter2 = res.next;
        this.trekSweepActive = false;
        this.trekSweepTimer = 0;
        this.audio.playCue('breath');
      }
      this.renderKonzaTrek();
    });

    document.getElementById('btn-accept-aminu')?.addEventListener('click', () => {
      this.state.chapter2.aminuHelped = true;
      this.audio.playCue('breath');
      this.renderKonzaTrek();
    });
  }

  private renderBagsNoTriage(): void {
    const ch2 = this.state.chapter2;
    const itemButtons = ch2.triageItems
      .map(
        (item) => `
          <button class="${item.grabbed ? 'mini-btn' : item.critical ? 'primary-btn' : 'secondary-btn'} triage-grab-btn"
            data-id="${item.id}" type="button" ${item.grabbed || ch2.triageSecondsRemaining <= 0 ? 'disabled' : ''}>
            ${item.grabbed ? '✓ SAVED: ' : `GRAB (-${item.grabTimeSeconds}s): `}${item.label}
          </button>
        `
      )
      .join('');

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 2 · SCENE 3 · PRE-DAWN CAR HANDOFF · 30-SECOND TRIAGE</p>
        <h2>"Bags, No!" — 30 Seconds Before the Door Slams</h2>
        <p class="narrative-copy">
          The final Sabha-bound car pulls up, but the driver points at your luggage: <strong>"Bags, no!"</strong> Everyone else is already seated and waving frantically. Two opportunistic locals are closing in on your spilled garri and laptop bags. Grab only what fits on your person before the car speeds off without you!
        </p>
        <p class="mono" style="font-size:1.05rem;color:${
          ch2.triageSecondsRemaining <= 10 ? 'var(--accent-rust)' : 'var(--accent-amber)'
        };margin:0 0 0.85rem;">
          TIME BEFORE CAR LEAVES: ${ch2.triageSecondsRemaining}s
        </p>
        <div class="btn-row" style="margin-bottom:1.15rem;">
          ${itemButtons}
        </div>
        <div class="btn-row">
          <button id="btn-dart-into-car" class="primary-btn" type="button">
            DART INTO THE SABHA CAR BEFORE THE DOOR CLOSES →
          </button>
        </div>
      </section>
    `;

    this.uiRoot.querySelectorAll('.triage-grab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.id as SalvageItemId;
        const res = grabSalvageItem(this.state.chapter2, id);
        this.state.chapter2 = res.next;
        this.audio.playCue('coin');
        this.renderBagsNoTriage();
      });
    });

    document.getElementById('btn-dart-into-car')?.addEventListener('click', () => {
      this.state.chapter2.boardedSabhaCar = true;
      const savedLabels = this.state.chapter2.triageItems
        .filter((i) => i.grabbed)
        .map((i) => i.label.split(' (')[0])
        .join(', ');
      addJournalEntry(this.state, {
        location: 'Sabha Highway Handoff',
        text: `Forced to abandon my bags under "Bags, no!" — salvaged ${savedLabels || 'nothing'} in the 30-second scramble before jumping into the moving saloon car.`,
        tag: 'choice',
      });
      this.setScene('sabha_lodge');
    });
  }

  private renderSabhaLodge(): void {
    const ch2 = this.state.chapter2;
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 2 · SCENE 4 · SABHA, LIBYA · UMAR'S LODGE (DAY 35)</p>
        <h2>"Your Death in the Desert Is More Money in His Pocket"</h2>
        <p class="quote-strip">
          Veteran Nigerian migrants Prince (Abia) and Eric (Port Harcourt) inspect your unanswered messages to Alhaji Buzu: "He lives in Agadez—you’ve passed him. He wants you arrested in Sabha’s ghetto so he never pays Umar the ${SABHA_LODGE_RELEASE_LYD} LYD release fee."
        </p>
        <p class="narrative-copy">
          Umar, the retired soldier running the lodge, offers to expedite you out of Sabha tonight for <strong>${SABHA_TOTAL_DOUBLE_SPEND_LYD.toLocaleString()} LYD</strong> (${SABHA_LODGE_RELEASE_LYD} LYD release + ${SABHA_TRIPOLI_EXPEDITE_LYD} LYD Tripoli transit; your reserve: <strong>${ch2.lydBalance.toLocaleString()} LYD</strong>)—and then casually suggests you hand him your phone so he can <em>"mail it safely to Tripoli."</em>
        </p>

        <div class="btn-row">
          <button id="btn-double-spend-keep" class="primary-btn" type="button">
            DOUBLE-SPEND ${SABHA_TOTAL_DOUBLE_SPEND_LYD.toLocaleString()} LYD TO UMAR — REFUSE PHONE-MAIL SCAM
          </button>
          <button id="btn-double-spend-give" class="secondary-btn" type="button">
            DOUBLE-SPEND & HAND OVER PHONE FOR "SAFE MAILING"
          </button>
          <button id="btn-wait-ghetto" class="danger-btn" type="button">
            REFUSE DOUBLE-SPEND — TRANSFER TO HIGH-RAID SABHA GHETTO
          </button>
        </div>
      </section>
    `;

    document.getElementById('btn-double-spend-keep')?.addEventListener('click', () => {
      const res = resolveSabhaLodgeChoice(this.state.chapter2, 'double_spend_keep_phone');
      this.state.chapter2 = res.next;
      this.audio.playCue('coin');
      addJournalEntry(this.state, {
        location: "Umar's Lodge, Sabha",
        text: 'Paid Umar 640 + 1,700 LYD to escape Sabha before a ghetto transfer, and saw through his scam to confiscate my phone under the pretext of mailing it to Tripoli.',
        tag: 'choice',
      });
      this.setScene('debrief_ch2');
    });

    document.getElementById('btn-double-spend-give')?.addEventListener('click', () => {
      const res = resolveSabhaLodgeChoice(this.state.chapter2, 'double_spend_give_phone');
      this.state.chapter2 = res.next;
      this.audio.playCue('alert');
      addJournalEntry(this.state, {
        location: "Umar's Lodge, Sabha",
        text: 'Paid Umar 2,340 LYD, but fell for his "mail your phone to Tripoli" scam—losing my last direct link to the outside world.',
        tag: 'warning',
      });
      this.setScene('debrief_ch2');
    });

    document.getElementById('btn-wait-ghetto')?.addEventListener('click', () => {
      const res = resolveSabhaLodgeChoice(this.state.chapter2, 'wait_for_buzu_ghetto');
      this.state.chapter2 = res.next;
      this.audio.playCue('alert');
      addJournalEntry(this.state, {
        location: 'Sabha Ghetto',
        text: 'Refused to double-spend and was dumped in the Sabha ghetto, facing constant police raids where migrants break legs scaling walls to escape.',
        tag: 'warning',
      });
      this.setScene('debrief_ch2');
    });
  }

  private renderDebriefCh2(): void {
    const ch2 = this.state.chapter2;
    const savedCritical = ch2.triageItems.filter((i) => i.critical && i.grabbed).length;
    const totalCritical = ch2.triageItems.filter((i) => i.critical).length;

    const journalHtml = this.state.journal
      .map(
        (j) =>
          `<div class="journal-item"><strong>DAY ${j.day} · ${j.location.toUpperCase()}</strong>${j.text}</div>`
      )
      .join('');

    const outcomeHeading = ch2.trankeCaptured
      ? 'Captured in Al Gatrun (Tranke Detention Loop)'
      : ch2.sentToSabhaGhetto
      ? 'Trapped in the Sabha Ghetto'
      : 'Departing Sabha for Braq & Tripoli (Day 35)';

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 2 COMPLETE · AL GATRUN → SABHA FIELD REPORT</p>
        <h2>${outcomeHeading}</h2>
        <p class="narrative-copy">
          ${
            ch2.trankeCaptured
              ? 'Without photo verification in Al Gatrun, the unverified "taxi" diverted into a ransom compound—the exact trap that holds migrants for months of extortion.'
              : ch2.sentToSabhaGhetto
              ? 'Waiting on Alhaji Buzu landed you inside Sabha’s high-raid ghetto. Ahead for those who break out lie Braq’s smuggling farm, Ash Shwayrif, and Tripoli’s 1,350 LYD workshops.'
              : 'You survived Al Gatrun’s abduction trap, the 20 km desert night trek, the 30-second "Bags, no!" scramble, and Sabha’s broker betrayal. Ahead lie Braq’s forced-labour farm, Ash Shwayrif, Ghut Shaal, and the Mediterranean coast.'
          }
        </p>

        <div class="debrief-grid">
          <div class="debrief-card">
            <div class="label">Al Gatrun Tranke Trap</div>
            <div class="value">${ch2.trankeEvaded ? 'Evaded via Photo Rule' : 'Captured (Tranke-d)'}</div>
          </div>
          <div class="debrief-card">
            <div class="label">20 km Desert Trek</div>
            <div class="value">${ch2.trekDistanceKm.toFixed(1)} km · ${ch2.aminuHelped ? 'Aminu Carried Bag' : 'Solo March'}</div>
          </div>
          <div class="debrief-card">
            <div class="label">30s "Bags, No!" Salvage</div>
            <div class="value">${savedCritical}/${totalCritical} Critical Items Saved</div>
          </div>
          <div class="debrief-card">
            <div class="label">Sabha Lodge Outcome</div>
            <div class="value">${
              ch2.doubleSpentUmar
                ? ch2.refusedPhoneMailScam
                  ? 'Expedited · Phone Kept'
                  : 'Expedited · Phone Scammed'
                : 'Sabha Ghetto / Stranded'
            }</div>
          </div>
        </div>

        <div class="journal-list">${journalHtml}</div>

        <p class="ethics-note">
          <strong>Investigative Attribution:</strong> Grounded in 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, May 22 – July 7, 2026; published September 2026).
        </p>

        <div class="btn-row" style="margin-top:1rem;">
          ${
            !ch2.trankeCaptured
              ? '<button id="btn-continue-ch3" class="primary-btn" type="button">CONTINUE TO CHAPTER 3 — BRAQ & TRIPOLI (DAY 38) →</button>'
              : ''
          }
          <button id="btn-return-title" class="secondary-btn" type="button">RETURN TO TITLE</button>
        </div>
      </section>
    `;

    document.getElementById('btn-continue-ch3')?.addEventListener('click', () => {
      this.setScene('braq_farm');
    });

    document.getElementById('btn-return-title')?.addEventListener('click', () => {
      const prevAcc = { ...this.state.accessibility };
      this.state = createChapter1State(this.state.mode);
      this.state.accessibility = prevAcc;
      this.setScene('title');
    });
  }

  private renderBraqFarm(): void {
    const ch3 = this.state.chapter3;
    const solidarity = Math.max(74, calculateGroupSolidarity(this.state.companions)); // 20 multinational migrants united in hut
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 3 · SCENE 1 · BRAQ SMUGGLING FARM, LIBYA · DAY 38 (43°C)</p>
        <h2>Twenty Against One Stick — Collective Refusal</h2>
        <p class="narrative-copy">
          After riding eight-to-a-three-man-seat in a Hilux out of Sabha, you are held on an isolated rural farm in Braq alongside twenty migrants from Nigeria, Ghana, Niger, and South Sudan. The driver's brother bursts into the hut swinging a heavy wooden stick after stripping cash from the neighbouring shed: <em>"Any migrant who wants money should earn it on the farm."</em>
        </p>
        <p class="mono" style="font-size:0.78rem;color:var(--accent-amber);margin:0 0 0.75rem;">
          HUT SOLIDARITY: ${solidarity}/100 · THREAT THRESHOLD: 62/100 (UNARMED OVERSEER WITH STICK)
        </p>

        ${
          ch3.braqRefusalAttempted
            ? `<p class="quote-strip">${
                ch3.braqOutcome === 'dignity_victory'
                  ? 'Twenty migrants lock eyes and refuse to move. When he strikes the darkest-skinned man twice, another grabs a stick in self-defense—pandemonium erupts, you pull him back from lethal escalation, and the overseer backs down. Nobody works the farm today.'
                  : 'You file out silently into the 43°C fields for hours of unpaid labour under the scorching sun to avoid a wider confrontation.'
              }</p>`
            : ''
        }

        <div class="btn-row">
          ${
            !ch3.braqRefusalAttempted
              ? `
                <button id="btn-braq-refuse" class="primary-btn" type="button">
                  STAND TOGETHER WITH ALL 20 MIGRANTS — REFUSE UNPAID FARM LABOUR
                </button>
                <button id="btn-braq-comply" class="secondary-btn" type="button">
                  KEEP HEAD DOWN & WORK THE FARM FIELDS IN SILENCE
                </button>
              `
              : `<button id="btn-to-tripoli" class="primary-btn" type="button">MOVE NORTH VIA ASH SHWAYRIF TO GHUT SHAAL / TRIPOLI →</button>`
          }
        </div>
      </section>
    `;

    document.getElementById('btn-braq-refuse')?.addEventListener('click', () => {
      const res = resolveBraqFarmStandoff(
        this.state.chapter3,
        'collective_refusal',
        solidarity,
        this.state.physiology.stamina
      );
      this.state.chapter3 = res.next;
      this.audio.playCue('breath');
      addJournalEntry(this.state, {
        location: 'Braq Smuggling Farm',
        text: 'Twenty migrants from Nigeria, Ghana, Niger, and South Sudan refused unpaid farm labour together. Even inside a system built on submission, saying no held the line.',
        tag: 'solidarity',
      });
      this.renderBraqFarm();
    });

    document.getElementById('btn-braq-comply')?.addEventListener('click', () => {
      const res = resolveBraqFarmStandoff(
        this.state.chapter3,
        'comply_farm_labour',
        solidarity,
        this.state.physiology.stamina
      );
      this.state.chapter3 = res.next;
      this.state.physiology = tickPhysiology(this.state.physiology, 3.0, {
        inShade: false,
        exertion: 0.9,
        nightConvoy: false,
      });
      this.audio.playCue('dig');
      addJournalEntry(this.state, {
        location: 'Braq Smuggling Farm',
        text: 'Endured hours of unpaid farm labour under 43°C heat to avoid triggering an armed escalation before the north-bound transfer.',
        tag: 'choice',
      });
      this.renderBraqFarm();
    });

    document.getElementById('btn-to-tripoli')?.addEventListener('click', () => {
      this.setScene('tripoli_disguise');
    });
  }

  private renderTripoliDisguise(): void {
    const ch3 = this.state.chapter3;
    const progressPct = Math.min(100, Math.round((this.truckCheckElapsed / 10) * 100));
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 3 · SCENE 2 · GHUT SHAAL (JANZUR) & TRIPOLI · DAY 43</p>
        <h2>Paint-Stained Clothes Beneath Broken Furniture</h2>
        <p class="narrative-copy">
          Inside a fenced mechanic workshop in Ghut Shaal, the boss—who wears spotless white robes to Friday Jummat prayers—extracts <strong>${TRIPOLI_WORKSHOP_EXIT_FEE_LYD.toLocaleString()} LYD exit fees</strong> per migrant (~40,500 LYD daily). To pass Tripoli’s heavily policed checkpoints, smugglers dress you in paint-stained factory overalls and wedge you inside a commercial truck beneath water containers and plastic tables.
        </p>

        ${
          !ch3.tripoliExitPaid
            ? `
              <div class="btn-row">
                <button id="btn-pay-workshop-hide" class="primary-btn" type="button">
                  PAY ${TRIPOLI_WORKSHOP_EXIT_FEE_LYD.toLocaleString()} LYD EXIT FEE & HIDE UNDER TRUCK FURNITURE
                </button>
              </div>
            `
            : ch3.truckCheckpointPassed
            ? `
              <p class="quote-strip">
                Bootsteps circle the tailgate. You stay motionless in the suffocating dark until the officer waves the commercial truck through. You have reached Tripoli’s coast.
              </p>
              <div class="btn-row">
                <button id="btn-to-coast" class="primary-btn" type="button">REACH THE MEDITERRANEAN COAST (DAY 47) →</button>
              </div>
            `
            : `
              <p class="mono" style="font-size:0.78rem;color:var(--accent-amber);margin:0 0 0.4rem;">
                TAILGATE INSPECTION PROGRESS: ${progressPct}% · MOVEMENT NOISE: ${Math.round(ch3.truckStillnessNoise)}%
              </p>
              <div class="tactile-track">
                <div id="truck-check-fill" class="tactile-fill" style="width:${progressPct}%"></div>
              </div>
              <div class="btn-row">
                <button id="btn-hold-breath" class="${this.truckHoldingBreath ? 'primary-btn' : 'danger-btn'}" type="button">
                  ${this.truckHoldingBreath ? 'HOLDING BREATH & STILL (SILENT)' : 'HOLD BREATH & FREEZE UNDER FURNITURE'}
                </button>
              </div>
            `
        }
      </section>
    `;

    document.getElementById('btn-pay-workshop-hide')?.addEventListener('click', () => {
      this.state.chapter3.tripoliExitPaid = true;
      this.truckCheckElapsed = 0;
      this.truckHoldingBreath = true;
      this.audio.playCue('coin');
      addJournalEntry(this.state, {
        location: 'Ghut Shaal, Tripoli',
        text: 'Paid the 1,350 LYD workshop exit fee and hid beneath plastic tables and water containers in paint-stained factory clothes to pass Tripoli police checkpoints.',
        tag: 'observation',
      });
      this.renderTripoliDisguise();
    });

    document.getElementById('btn-hold-breath')?.addEventListener('click', () => {
      this.truckHoldingBreath = !this.truckHoldingBreath;
      this.audio.playCue('breath');
      this.renderTripoliDisguise();
    });

    document.getElementById('btn-to-coast')?.addEventListener('click', () => {
      this.setScene('mediterranean_launch');
    });
  }

  private renderMediterraneanLaunch(): void {
    const ch3 = this.state.chapter3;

    if (!this.seaLaunchStarted) {
      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">CHAPTER 3 · SCENE 3 · TRIPOLI & THE MEDITERRANEAN COAST · DAY 47</p>
          <h2>The Arithmetic of Desperation</h2>
          <p class="quote-strip">
            Austin—arrested once at sea, imprisoned, ransomed, and working unpaid in Tripoli—refuses to turn back: "Am I better than those who have died? Am I better than those who have been in prison for several months?"
          </p>
          <p class="narrative-copy">
            On the beach outside Tripoli, an overcrowded inflatable dinghy is being loaded with more than seventy passengers—many of whom cannot swim. Tonight you face the final fork of the 47-day corridor.
          </p>
          <div class="btn-row">
            <button id="btn-board-dinghy" class="danger-btn" type="button">
              BOARD THE OVERCROWDED MEDITERRANEAN BOAT ("IT")
            </button>
            <button id="btn-stay-tripoli" class="secondary-btn" type="button">
              REFUSE THE BOAT — STAY IN TRIPOLI'S UNDOCUMENTED LABOUR LOOP
            </button>
            ${
              this.state.mode === 'journalist'
                ? '<button id="btn-witness-exit" class="primary-btn" type="button">ACTIVATE EMERGENCY WITNESS EXIT (TRIPOLI → CAIRO → LAGOS)</button>'
                : ''
            }
          </div>
        </section>
      `;

      document.getElementById('btn-board-dinghy')?.addEventListener('click', () => {
        this.seaLaunchStarted = true;
        this.boatBailing = false;
        this.boatDucking = false;
        this.boatSpotlightTimer = 0;
        this.boatSpotlightActive = false;
        this.audio.playCue('alert');
        this.renderMediterraneanLaunch();
      });

      document.getElementById('btn-stay-tripoli')?.addEventListener('click', () => {
        const res = resolveFinalEnding(this.state.chapter3, this.state.mode, 'stay_tripoli');
        this.state.chapter3 = res.next;
        addJournalEntry(this.state, {
          location: 'Tripoli, Libya',
          text: 'Declined the overloaded boat and remained trapped in Tripoli’s undocumented cash-and-raid loop—unable to bank, unable to report unpaid wages.',
          tag: 'choice',
        });
        this.setScene('debrief_ch3');
      });

      document.getElementById('btn-witness-exit')?.addEventListener('click', () => {
        const res = resolveFinalEnding(this.state.chapter3, this.state.mode, 'witness_exit');
        this.state.chapter3 = res.next;
        addJournalEntry(this.state, {
          location: 'Tripoli → Cairo → Lagos (July 7, 2026)',
          text: 'Activated the pre-planned air exit after 47 days to carry the evidence home—leaving Austin and thousands of others behind in the machine.',
          tag: 'observation',
        });
        this.setScene('debrief_ch3');
      });
      return;
    }

    // Active Open-Sea Buoyancy & Bailing Crisis
    this.uiRoot.innerHTML = `
      <section class="convoy-overlay">
        <div id="coastguard-warning" class="thorn-banner ${this.boatSpotlightActive ? '' : 'hidden'}">
          LIBYAN COAST GUARD SPOTLIGHT SWEEPING — STOP BAILING & DUCK BELOW GUNWALE!
        </div>

        <section class="stage-panel">
          <p class="eyebrow">OPEN-SEA CRISIS · 70+ PASSENGERS · DARK MEDITERRANEAN SWELLS</p>
          <h2>Keep the Dinghy Afloat</h2>
          <p class="narrative-copy">
            Cold black water floods over the rubber gunwale. Bail water to keep buoyancy below 100%, but duck immediately whenever the Coast Guard searchlight sweeps across the swells—interception means return to Tripoli's ransom detention loop.
          </p>
          <p id="boat-status-line" class="mono" style="font-size:0.8rem;color:var(--accent-amber);margin:0 0 0.5rem;">
            OPEN WATER PROGRESS: ${Math.round(ch3.boatProgressPct)}% · WATER IN BOAT: ${Math.round(ch3.boatWaterLevel)}%
          </p>
          <div class="tactile-track">
            <div id="boat-progress-fill" class="tactile-fill" style="width:${Math.round(ch3.boatProgressPct)}%"></div>
          </div>
          <div class="btn-row">
            <button id="btn-bail-water" class="${this.boatBailing ? 'primary-btn' : 'secondary-btn'}" type="button">
              ${this.boatBailing ? 'BAILING WATER (ACTIVE)' : 'BAIL WATER WITH PLASTIC JUG'}
            </button>
            <button id="btn-duck-spotlight" class="${this.boatDucking ? 'danger-btn' : 'secondary-btn'}" type="button">
              ${this.boatDucking ? 'DUCKED BELOW GUNWALE (HIDDEN)' : 'DUCK BELOW GUNWALE'}
            </button>
          </div>
        </section>
      </section>
    `;

    document.getElementById('btn-bail-water')?.addEventListener('click', () => {
      this.boatBailing = !this.boatBailing;
      if (this.boatBailing) this.boatDucking = false;
      this.audio.playCue('water');
      this.renderMediterraneanLaunch();
    });

    document.getElementById('btn-duck-spotlight')?.addEventListener('click', () => {
      this.boatDucking = !this.boatDucking;
      if (this.boatDucking) this.boatBailing = false;
      this.audio.playCue('breath');
      this.renderMediterraneanLaunch();
    });
  }

  private renderDebriefCh3(): void {
    const ending = this.state.chapter3.ending ?? 'tripoli_loop';
    const endingMeta: Record<string, { title: string; summary: string }> = {
      witness_exit: {
        title: 'Ending: The Witness Exit (July 7, 2026 — Day 47)',
        summary:
          'You boarded the pre-arranged flight from Tripoli via Cairo back to Lagos after 47 days—carrying out photographs, audio, and testimonies of the Sahara–Libya extraction machine, haunted by companions like Austin still trapped on the shore.',
      },
      tripoli_loop: {
        title: 'Ending: The Tripoli Loop (Stranded in Libya)',
        summary:
          'You survived the desert only to enter Libya’s undocumented shadow economy—working menial jobs where employers withhold pay, unable to open a bank account, and constantly dodging police raids.',
      },
      coast_guard_detention: {
        title: 'Ending: Intercepted at Sea (Detention & Ransom Cycle)',
        summary:
          'A Coast Guard spotlight pinned the dinghy in dark swells. Returned to shore under Libya Law No. 19 of 2010, you are cycled back into a militia detention compound demanding another ransom from home.',
      },
      sea_tragedy: {
        title: 'Ending: Lost in the Mediterranean',
        summary:
          'The overloaded dinghy took on too much black water in the dark swells. Like the boat Destiny’s sister survived—where only two of seventy lived—most who disappear at sea leave no official record.',
      },
      mediterranean_survivor: {
        title: 'Ending: Adrift in International Waters',
        summary:
          'Through freezing swells and darkness, your boat stayed afloat past the coastal patrol zone until a maritime rescue vessel spotted the silhouette at dawn. Survival is narrow, traumatic, and never a triumph.',
      },
    };

    const meta = endingMeta[ending];
    const journalHtml = this.state.journal
      .map(
        (j) =>
          `<div class="journal-item"><strong>DAY ${j.day} · ${j.location.toUpperCase()}</strong>${j.text}</div>`
      )
      .join('');

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">DAY 47 · PROJECT "47 DAYS" · DOCUMENTARY EPILOGUE</p>
        <h2>${meta.title}</h2>
        <p class="narrative-copy">${meta.summary}</p>

        <div class="debrief-grid">
          <div class="debrief-card">
            <div class="label">Braq Smuggling Farm</div>
            <div class="value">${this.state.chapter3.braqOutcome === 'dignity_victory' ? 'Collective Refusal Held' : 'Endured Forced Labour'}</div>
          </div>
          <div class="debrief-card">
            <div class="label">Tripoli Urban Disguise</div>
            <div class="value">${this.state.chapter3.truckCheckpointPassed ? 'Cleared Under Furniture' : 'Detained / Bypassed'}</div>
          </div>
          <div class="debrief-card">
            <div class="label">Protagonist Mode</div>
            <div class="value">${this.state.mode === 'journalist' ? 'Undercover Journalist' : 'Grounded Migrant'}</div>
          </div>
          <div class="debrief-card">
            <div class="label">Corridor Record</div>
            <div class="value">47 Days · Kano → Tripoli</div>
          </div>
        </div>

        <div class="journal-list">${journalHtml}</div>

        <p class="ethics-note">
          <strong>Investigative Attribution & Documentary Note:</strong> Project "47 Days" is adapted from 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, May 22 – July 7, 2026; published September 2026). Between 2016 and 2026, IOM assisted 65,700 stranded Nigerians to return home from Libya, while an estimated 85,000 attempt the crossing annually.
        </p>

        <div class="btn-row" style="margin-top:1rem;">
          <button id="btn-epilogue-title" class="primary-btn" type="button">RETURN TO TITLE</button>
        </div>
      </section>
    `;

    document.getElementById('btn-epilogue-title')?.addEventListener('click', () => {
      const prevAcc = { ...this.state.accessibility };
      this.state = createChapter1State(this.state.mode);
      this.state.accessibility = prevAcc;
      this.setScene('title');
    });
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    // Scene-specific simulation ticks
    if (this.state.scene === 'convoy_night') {
      this.convoyElapsed += dt;
      this.state.sandstormIntensity = computeSandstormIntensity('convoy_night', this.convoyElapsed);

      const stormBanner = document.getElementById('sandstorm-warning');
      if (this.state.sandstormIntensity > 0.35) {
        stormBanner?.classList.remove('hidden');
        if (!this.sandstormLogged) {
          this.sandstormLogged = true;
          addJournalEntry(this.state, {
            location: 'Night Sahara Track',
            text: 'A sudden Sahara sandstorm engulfed the convoy—visibility collapsed to ochre dust while the driver kept pushing past 150 km/h.',
            tag: 'warning',
          });
        }
      } else {
        stormBanner?.classList.add('hidden');
      }

      this.state.physiology = tickPhysiology(this.state.physiology, dt, {
        inShade: false,
        exertion: 0.15,
        nightConvoy: true,
        sandstormIntensity: this.state.sandstormIntensity,
      });

      const progEl = document.getElementById('convoy-progress');
      if (progEl) {
        progEl.style.width = `${Math.min(100, (this.convoyElapsed / this.convoyDuration) * 100).toFixed(1)}%`;
      }

      const warnEl = document.getElementById('thorn-warning');
      if (!this.thornActive && this.convoyElapsed >= this.nextThornAt) {
        this.thornActive = true;
        this.thornProgress = 0;
        this.thornResolved = false;
        warnEl?.classList.remove('hidden');
        this.audio.playCue('alert');
      }

      if (this.thornActive) {
        this.thornProgress += dt * 0.42;
        if (this.thornProgress >= 0.86 && !this.thornResolved) {
          this.thornResolved = true;
          if (this.isDucking) {
            this.state.thornsDodged += 1;
          } else {
            this.state.thornsHit += 1;
            this.state.physiology = applyThornStrike(this.state.physiology);
            this.audio.playCue('thorn');
            addJournalEntry(this.state, {
              location: 'Night Sahara Track',
              text: 'Failed to duck an encroaching thorn branch in the dark—my headwrap tore away and blood trickled into my eyes.',
              tag: 'warning',
            });
          }
        }
        if (this.thornProgress >= 1.05) {
          this.thornActive = false;
          this.thornProgress = 0;
          this.nextThornAt = this.convoyElapsed + 11.5;
          warnEl?.classList.add('hidden');
        }
      }

      if (this.state.physiology.wakefulness <= 0) {
        this.state.fallenFromTruck = true;
        this.setScene('debrief');
      } else if (this.convoyElapsed >= this.convoyDuration) {
        this.thornActive = false;
        this.isDucking = false;
        this.setScene('quicksand');
      }
    } else if (this.state.scene === 'breakdown_midday') {
      this.breakdownElapsed += dt;
      this.state.sandstormIntensity = computeSandstormIntensity(
        'breakdown_midday',
        this.breakdownElapsed
      );

      const stormBanner = document.getElementById('sandstorm-warning');
      if (this.state.sandstormIntensity > 0.35) {
        stormBanner?.classList.remove('hidden');
      } else {
        stormBanner?.classList.add('hidden');
      }

      this.state.physiology = tickPhysiology(this.state.physiology, dt, {
        inShade: false,
        exertion: 0.05,
        nightConvoy: false,
        sandstormIntensity: this.state.sandstormIntensity,
      });

      // Dehydration fail-state parity with architecture.md FSM
      if (this.state.physiology.hydration <= 0) {
        this.state.collapsedFromDehydration = true;
        this.setScene('debrief');
      }

      const fillEl = document.getElementById('breakdown-fill');
      if (fillEl) {
        fillEl.style.width = `${Math.min(100, (this.breakdownElapsed / this.breakdownDuration) * 100).toFixed(1)}%`;
      }
    } else if (this.state.scene === 'checkpoint_seguedine') {
      this.checkpointElapsed += dt;
      if (this.checkpointStep === 'explore') {
        const moveX = (this.moveInput.right ? 1 : 0) - (this.moveInput.left ? 1 : 0);
        const moveZ = (this.moveInput.down ? 1 : 0) - (this.moveInput.up ? 1 : 0);

        const stepped = stepCheckpointStealth(
          this.checkpointSpatial,
          {
            moveX,
            moveZ,
            crouching: this.isCrouching,
            sprinting: this.moveInput.sprint,
          },
          dt,
          this.checkpointElapsed,
          this.state.physiology.stamina
        );
        this.checkpointSpatial = stepped.next;

        this.state.physiology = tickPhysiology(this.state.physiology, dt, {
          inShade: true,
          exertion: stepped.exertion,
          nightConvoy: false,
        });

        this.updateStealthHUD();

        if (this.checkpointSpatial.caughtBySpotlight) {
          this.state.checkpoint.spotlightSpotted = true;
          this.moveInput = { up: false, down: false, left: false, right: false, sprint: false };
          this.audio.playCue('alert');
          addJournalEntry(this.state, {
            location: 'Séguédine Checkpoint',
            text: 'Pinned in the sweeping watchtower searchlight while crossing the perimeter—soldiers rushed forward with rifles raised.',
            tag: 'warning',
          });
          this.checkpointStep = 'bribe';
          this.renderCheckpoint();
        }
      }
    } else if (this.state.scene === 'konza_trek') {
      // Periodic highway headlight sweep every ~7 seconds
      this.trekSweepTimer += dt;
      const warnEl = document.getElementById('headlight-warning');
      if (!this.trekSweepActive && this.trekSweepTimer >= 6.5) {
        this.trekSweepActive = true;
        this.trekSweepTimer = 0;
        warnEl?.classList.remove('hidden');
        this.audio.playCue('alert');
      } else if (this.trekSweepActive && this.trekSweepTimer >= 3.2) {
        this.trekSweepActive = false;
        this.trekSweepTimer = 0;
        warnEl?.classList.add('hidden');
      }
    } else if (this.state.scene === 'bags_no_triage') {
      this.triageElapsed += dt;
      if (this.triageElapsed >= 1 && this.state.chapter2.triageSecondsRemaining > 0) {
        this.triageElapsed = 0;
        this.state.chapter2.triageSecondsRemaining = Math.max(
          0,
          this.state.chapter2.triageSecondsRemaining - 1
        );
        this.renderBagsNoTriage();
      }
    } else if (
      this.state.scene === 'tripoli_disguise' &&
      this.state.chapter3.tripoliExitPaid &&
      !this.state.chapter3.truckCheckpointPassed
    ) {
      this.truckCheckElapsed += dt;
      const stepped = stepTripoliTruckStealth(this.state.chapter3, this.truckHoldingBreath, dt);
      this.state.chapter3 = stepped.next;

      const fillEl = document.getElementById('truck-check-fill');
      if (fillEl) {
        fillEl.style.width = `${Math.min(100, (this.truckCheckElapsed / 10) * 100).toFixed(1)}%`;
      }

      if (stepped.spotted) {
        this.audio.playCue('alert');
        const res = resolveFinalEnding(
          this.state.chapter3,
          this.state.mode,
          'stay_tripoli'
        );
        this.state.chapter3 = res.next;
        addJournalEntry(this.state, {
          location: 'Tripoli Checkpoint',
          text: 'Shifted beneath the plastic tables during the tailgate inspection—police pulled the truck over and cycled us back into Tripoli detention.',
          tag: 'warning',
        });
        this.setScene('debrief_ch3');
      } else if (this.truckCheckElapsed >= 10) {
        this.state.chapter3.truckCheckpointPassed = true;
        this.audio.playCue('breath');
        this.renderTripoliDisguise();
      }
    } else if (this.state.scene === 'mediterranean_launch' && this.seaLaunchStarted) {
      this.boatSpotlightTimer += dt;
      const warnEl = document.getElementById('coastguard-warning');
      if (!this.boatSpotlightActive && this.boatSpotlightTimer >= 5.5) {
        this.boatSpotlightActive = true;
        this.boatSpotlightTimer = 0;
        warnEl?.classList.remove('hidden');
        this.audio.playCue('alert');
      } else if (this.boatSpotlightActive && this.boatSpotlightTimer >= 3.0) {
        this.boatSpotlightActive = false;
        this.boatSpotlightTimer = 0;
        warnEl?.classList.add('hidden');
      }

      const sea = stepMediterraneanBoat(this.state.chapter3, dt, {
        bailing: this.boatBailing,
        duckingSpotlight: this.boatDucking,
        spotlightActive: this.boatSpotlightActive,
      });
      this.state.chapter3 = sea.next;

      const statusLine = document.getElementById('boat-status-line');
      if (statusLine) {
        statusLine.textContent = `OPEN WATER PROGRESS: ${Math.round(
          sea.next.boatProgressPct
        )}% · WATER IN BOAT: ${Math.round(sea.next.boatWaterLevel)}%`;
      }
      const progEl = document.getElementById('boat-progress-fill');
      if (progEl) {
        progEl.style.width = `${Math.round(sea.next.boatProgressPct)}%`;
      }

      if (sea.capsized) {
        const res = resolveFinalEnding(this.state.chapter3, this.state.mode, 'attempt_sea', 'capsized');
        this.state.chapter3 = res.next;
        this.setScene('debrief_ch3');
      } else if (sea.intercepted) {
        const res = resolveFinalEnding(this.state.chapter3, this.state.mode, 'attempt_sea', 'intercepted');
        this.state.chapter3 = res.next;
        this.setScene('debrief_ch3');
      } else if (sea.reachedOpenWater) {
        const res = resolveFinalEnding(this.state.chapter3, this.state.mode, 'attempt_sea', 'survived');
        this.state.chapter3 = res.next;
        this.setScene('debrief_ch3');
      }
    }

    // Update audio ambience & diegetic overlays
    const speedFactor =
      this.state.scene === 'convoy_night'
        ? 1.0
        : this.state.scene === 'quicksand' || this.state.scene === 'tripoli_disguise'
        ? 0.2
        : 0;
    const stressLevel = Math.max(
      this.state.physiology.thermalStress / 100,
      (100 - this.state.physiology.wakefulness) / 100,
      this.state.scene === 'checkpoint_seguedine' ? this.checkpointSpatial.detection / 100 : 0,
      this.state.scene === 'mediterranean_launch' ? this.state.chapter3.boatWaterLevel / 100 : 0
    );
    this.audio.updateAmbience({
      windLevel:
        this.state.scene === 'convoy_night' ||
        this.state.scene === 'konza_trek' ||
        this.state.scene === 'mediterranean_launch'
          ? 0.9
          : this.state.scene === 'breakdown_midday' || this.state.scene === 'al_gatrun_park'
          ? 0.4
          : 0.25,
      engineSpeed: speedFactor,
      stressLevel,
      sandstormIntensity: this.state.sandstormIntensity,
    });
    this.updateSensoryOverlays();

    // Render 3D Sahara Viewport
    this.renderer.render(dt, {
      scene: this.state.scene,
      ducking: this.isDucking || this.trekProne || this.boatDucking,
      speedFactor,
      wakefulness: this.state.physiology.wakefulness,
      thermalStress: this.state.physiology.thermalStress,
      sandstormIntensity: this.state.sandstormIntensity,
      thornProgress: this.thornActive ? this.thornProgress : null,
      searchlightSweep:
        this.state.scene === 'checkpoint_seguedine' ||
        (this.state.scene === 'konza_trek' && this.trekSweepActive) ||
        (this.state.scene === 'mediterranean_launch' && this.boatSpotlightActive),
      searchlightX:
        this.state.scene === 'checkpoint_seguedine' ? this.checkpointSpatial.searchlightX : undefined,
      playerX:
        this.state.scene === 'checkpoint_seguedine' ? this.checkpointSpatial.playerX : undefined,
      playerZ:
        this.state.scene === 'checkpoint_seguedine' ? this.checkpointSpatial.playerZ : undefined,
      crouching:
        this.state.scene === 'checkpoint_seguedine'
          ? this.checkpointSpatial.crouching
          : this.trekProne || this.boatDucking,
    });

    requestAnimationFrame(this.loop);
  };
}

new Project47DaysApp();
