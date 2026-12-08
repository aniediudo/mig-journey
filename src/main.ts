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
  drinkFromKeg,
  drinkSharedCup,
  REASONS_TO_STAY_ALIVE,
  reciteReasonToLive,
  tickPhysiology,
} from './sim/physiology';
import type { GameState, StashItem, StorageSlot } from './sim/types';

class Project47DaysApp {
  private state: GameState;
  private renderer: SaharaRenderer;
  private audio: SoundscapeEngine;

  // DOM references
  private uiRoot: HTMLElement;
  private docHeader: HTMLElement;
  private hudDay: HTMLElement;
  private hudPlace: HTMLElement;
  private hudTemp: HTMLElement;
  private fxHeat: HTMLElement;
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
  private checkpointStep: 'bribe' | 'unload' | 'solidarity' = 'bribe';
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
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        this.isDucking = false;
      }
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
        <h4>Companions on the Tundra</h4>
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
    this.toggleBelongingsDrawer(false);

    if (scene === 'agadez_prep') {
      this.state.physiology.day = 21;
      this.state.physiology.ambientTempC = 39;
    } else if (scene === 'convoy_night') {
      this.state.physiology.day = 22;
      this.state.physiology.ambientTempC = 14;
      this.state.physiology.wakefulness = 84;
      this.convoyElapsed = 0;
      this.thornActive = false;
      this.thornProgress = 0;
      this.nextThornAt = 6.5;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.45);
    } else if (scene === 'quicksand') {
      this.state.physiology.ambientTempC = 16;
      this.state.quicksandProgress = 0;
    } else if (scene === 'breakdown_midday') {
      this.state.physiology.day = 23;
      this.state.physiology.ambientTempC = 49;
      this.breakdownElapsed = 0;
      this.breakdownDecisionMade = false;
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.72);
    } else if (scene === 'checkpoint_seguedine') {
      this.state.physiology.day = 24;
      this.state.physiology.ambientTempC = 18;
      this.checkpointStep = 'bribe';
      this.state.connectionMan = advanceConnectionManDecay(this.state.connectionMan, 0.9);
      this.audio.playCue('alert');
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
    };
    this.hudPlace.textContent = placeMap[this.state.scene];
  }

  private updateSensoryOverlays(): void {
    const { thermalStress, wakefulness, injury } = this.state.physiology;

    // Heat haze glow
    const heatOpacity = Math.max(0, (thermalStress - 20) / 80);
    this.fxHeat.style.opacity = String(heatOpacity.toFixed(2));

    // Blood/injury peripheral vignette
    this.fxBlood.style.opacity = String((injury / 100).toFixed(2));

    // Eyelid droop during night convoy
    if (this.state.scene === 'convoy_night') {
      const droop = Math.max(0, (70 - wakefulness) / 70) * 46;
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
    } else {
      this.renderDebrief();
    }
  }

  private renderTitleScreen(): void {
    const mode = this.state.mode;
    this.uiRoot.innerHTML = `
      <section class="title-stage">
        <p class="eyebrow">PROJECT "47 DAYS" · VERTICAL SLICE · CHAPTER 1</p>
        <h1>AGADEZ TO SÉGUÉDINE</h1>
        <p class="title-subtitle">
          A grounded narrative survival simulation adapted from 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ). No gunplay. No arcade bars. Only concealment, endurance, and split-second moral choices.
        </p>

        <div class="mode-grid">
          <button id="mode-journalist" class="mode-card ${mode === 'journalist' ? 'selected' : ''}" type="button">
            <strong>Undercover Journalist</strong>
            <span>Carry a hidden satellite GPS tracker alongside your phone. Document the corridor without blowing your cover at military checkpoints.</span>
          </button>
          <button id="mode-migrant" class="mode-card ${mode === 'migrant' ? 'selected' : ''}" type="button">
            <strong>Grounded Migrant</strong>
            <span>Travel solely to survive the crossing to Libya ("IT"). Every CFA note hidden in your lining determines whether you and your companions make it through.</span>
          </button>
        </div>

        <div class="btn-row">
          <button id="btn-start-chapter" class="primary-btn" type="button">BEGIN DAY 21 — AGADEZ</button>
        </div>
      </section>
    `;

    document.getElementById('mode-journalist')?.addEventListener('click', () => {
      this.state = createChapter1State('journalist');
      this.renderTitleScreen();
    });
    document.getElementById('mode-migrant')?.addEventListener('click', () => {
      this.state = createChapter1State('migrant');
      this.renderTitleScreen();
    });
    document.getElementById('btn-start-chapter')?.addEventListener('click', () => {
      this.audio.init();
      this.setScene('agadez_prep');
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
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">SET-PIECE · 04:10 AM · BOGGED IN QUICKSAND</p>
        <h2>"Aya Aya Come You!"</h2>
        <p class="quote-strip">
          A frail trafficker with a knife tucked in his waist grabs your collar and shoves you toward the buried rear tyre. The slippery sand swallows half the force you push.
        </p>
        <p class="narrative-copy">
          Dig the wet sand from around the rim with your bare hands and push with Austin, Samuel, and Bamidele before the traffickers escalate.
        </p>
        <div class="tactile-track">
          <div id="quicksand-fill" class="tactile-fill" style="width:${this.state.quicksandProgress}%"></div>
        </div>
        <div class="btn-row">
          <button id="btn-dig-push" class="primary-btn" type="button">
            EXCAVATE TYRE & PUSH [SPACE / CLICK]
          </button>
        </div>
      </section>
    `;

    document.getElementById('btn-dig-push')?.addEventListener('click', () => {
      this.handleQuicksandDig();
    });
  }

  private renderBreakdownMidday(): void {
    const p = this.state.physiology;
    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">SCENE 3 · OPEN SAHARA · 49°C · FUEL PUMP FAILURE</p>
        <h2>Three Hours Without Shade</h2>
        <p class="narrative-copy">
          One of the convoy trucks breaks down in endless white sand. There is no tree, no hut, no well. The traffickers sit inside the cabs while driving you away from the shade under the repair truck. Your 5L keg holds <strong>${p.waterLiters.toFixed(1)}L</strong>. Samuel and Bamidele have nothing—their lips are cracked white.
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

  private renderCheckpoint(): void {
    const totalCfa = getTotalCash(this.state.concealment).cfa;

    if (this.checkpointStep === 'bribe') {
      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SCENE 4 · SÉGUÉDINE ("SIGIDIM") MILITARY CHECKPOINT · 11:20 PM</p>
          <h2>"Your Money or I Shoot You!"</h2>
          <p class="quote-strip">
            Oumarou is waved aside as a Nigerien citizen. A soldier in grey fatigues aims his rifle at the rest of you: "Each of you, 10,000 CFA."
          </p>
          <p class="narrative-copy">
            Your outer decoy pocket holds <strong>${this.state.concealment.cash.outerPocket.cfa.toLocaleString()} CFA</strong> (Total available: ${totalCfa.toLocaleString()} CFA). How you hold your body and respond determines whether they escalate to a full strip search.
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
        this.checkpointStep = 'unload';
        this.audio.playCue('coin');
        this.renderCheckpoint();
      });
      document.getElementById('btn-beg-half')?.addEventListener('click', () => {
        this.chosenPosture = true;
        this.chosenBribe = 5000;
        this.checkpointStep = 'unload';
        this.audio.playCue('alert');
        this.renderCheckpoint();
      });
      document.getElementById('btn-refuse')?.addEventListener('click', () => {
        this.chosenPosture = false;
        this.chosenBribe = 0;
        this.checkpointStep = 'unload';
        this.audio.playCue('alert');
        this.renderCheckpoint();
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
      this.uiRoot.innerHTML = `
        <section class="stage-panel">
          <p class="eyebrow">SÉGUÉDINE CHECKPOINT · MORAL FORK</p>
          <h2>Samuel & Bamidele Held Back</h2>
          <p class="narrative-copy">
            The soldiers have searched Samuel and Bamidele—penniless, they are pulled out of the line. If they cannot produce 5,000 CFA each (10,000 CFA total), their only shared phone will be seized or they will be left stranded in Séguédine. You have <strong>${remainingCfa.toLocaleString()} CFA</strong> left for the Libyan border ahead.
          </p>
          <div class="btn-row">
            <button id="btn-bail-out" class="primary-btn" type="button" ${remainingCfa < 10000 ? 'disabled' : ''}>
              PAY 10,000 CFA TO FREE SAMUEL & BAMIDELE
            </button>
            <button id="btn-stay-silent" class="secondary-btn" type="button">
              KEEP YOUR HEAD DOWN & PROTECT YOUR REMAINING CASH
            </button>
          </div>
        </section>
      `;

      document.getElementById('btn-bail-out')?.addEventListener('click', () => {
        // Deduct 10,000 CFA
        const res = resolveCheckpointSearch(this.state.concealment, {
          demandedCfa: 10000,
          payAmountCfa: 10000,
          sackPlacement: 'back',
          surrenderPostureUsed: true,
        });
        this.state.concealment = res.next;
        this.state.checkpoint.bailedOutCompanions = true;
        this.state.checkpoint.cashTakenCfa += res.cashTakenCfa;
        this.state.companions = applyCheckpointBailout(this.state.companions, true);
        this.audio.playCue('coin');
        addJournalEntry(this.state, {
          location: 'Séguédine Checkpoint',
          text: 'Stepped in and paid 5,000 CFA each for Samuel and Bamidele so they could rejoin the Tundra.',
          tag: 'solidarity',
        });
        this.setScene('debrief');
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

    this.state.concealment = res.next;
    this.state.checkpoint = {
      ...this.state.checkpoint,
      paidSelf: this.chosenBribe >= 10000,
      sackPlacement: this.chosenSackPlacement,
      surrenderPostureUsed: this.chosenPosture,
      phoneSeized: res.phoneSeized,
      trackerSeized: res.trackerSeized,
      cashTakenCfa: res.cashTakenCfa,
      soldierEscalation: res.escalation,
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

    this.uiRoot.innerHTML = `
      <section class="stage-panel">
        <p class="eyebrow">CHAPTER 1 COMPLETE · APPROACHING MADAMA (NIGER–LIBYA FRONTIER)</p>
        <h2>${this.state.fallenFromTruck ? 'You Lost Consciousness on the Tundra' : 'Field Report: Days 21–24'}</h2>
        <p class="narrative-copy">
          ${
            this.state.fallenFromTruck
              ? 'Sleep overtook you atop the speeding truck. In the Sahara corridor, drivers rarely stop for passengers who fall.'
              : 'You survived the Nigerien Sahara convoy and the Séguédine checkpoint. Ahead lies Madama—the 1931 French colonial fort ringed by landmines, where Tundras swap passengers into Hiluxes for the crossing into Haftar-controlled southern Libya.'
          }
        </p>

        <div class="debrief-grid">
          <div class="debrief-card">
            <div class="label">Remaining Assets</div>
            <div class="value">${totals.cfa.toLocaleString()} CFA · ${totals.lyd} LYD</div>
          </div>
          <div class="debrief-card">
            <div class="label">Electronics & Evidence</div>
            <div class="value">${checkpoint.phoneSeized ? 'Phone Confiscated' : 'Phone Intact'}${
      this.state.mode === 'journalist'
        ? checkpoint.trackerSeized
          ? ' · Tracker Lost'
          : ' · Tracker Active'
        : ''
    }</div>
          </div>
          <div class="debrief-card">
            <div class="label">Physiology & Keg</div>
            <div class="value">${Math.round(physiology.hydration)}% Hydrated · ${physiology.waterLiters.toFixed(1)}L Left</div>
          </div>
          <div class="debrief-card">
            <div class="label">Companions & Broker</div>
            <div class="value">${crewTogether}/4 Together · Broker ${connectionMan.responsiveness}%</div>
          </div>
        </div>

        <div class="journal-list">${journalHtml}</div>

        <p class="ethics-note">
          <strong>Investigative Attribution:</strong> Every location, price, and survival pressure in this vertical slice is grounded in 'Fisayo Soyombo's 47-day undercover investigation for the Foundation for Investigative Journalism (FIJ, September 2026). Next planned slice: <em>Chapter 2 — Al Gatrun & The 20 km Sabha Night Trek</em>.
        </p>

        <div class="btn-row" style="margin-top:1rem;">
          <button id="btn-replay" class="primary-btn" type="button">REPLAY CHAPTER 1</button>
        </div>
      </section>
    `;

    document.getElementById('btn-replay')?.addEventListener('click', () => {
      this.state = createChapter1State(this.state.mode);
      this.setScene('title');
    });
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    // Scene-specific simulation ticks
    if (this.state.scene === 'convoy_night') {
      this.convoyElapsed += dt;
      this.state.physiology = tickPhysiology(this.state.physiology, dt, {
        inShade: false,
        exertion: 0.15,
        nightConvoy: true,
      });

      // Update convoy progress strip
      const progEl = document.getElementById('convoy-progress');
      if (progEl) {
        progEl.style.width = `${Math.min(100, (this.convoyElapsed / this.convoyDuration) * 100).toFixed(1)}%`;
      }

      // Thorn shrub timing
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

      // Fall-off check if wakefulness hits 0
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
      this.state.physiology = tickPhysiology(this.state.physiology, dt, {
        inShade: false,
        exertion: 0.05,
        nightConvoy: false,
      });
      const fillEl = document.getElementById('breakdown-fill');
      if (fillEl) {
        fillEl.style.width = `${Math.min(100, (this.breakdownElapsed / this.breakdownDuration) * 100).toFixed(1)}%`;
      }
    }

    // Update audio ambience & diegetic overlays
    const speedFactor = this.state.scene === 'convoy_night' ? 1.0 : this.state.scene === 'quicksand' ? 0.15 : 0;
    const stressLevel = Math.max(
      this.state.physiology.thermalStress / 100,
      (100 - this.state.physiology.wakefulness) / 100
    );
    this.audio.updateAmbience({
      windLevel: this.state.scene === 'convoy_night' ? 0.95 : this.state.scene === 'breakdown_midday' ? 0.4 : 0.25,
      engineSpeed: speedFactor,
      stressLevel,
    });
    this.updateSensoryOverlays();

    // Render 3D Sahara Viewport
    this.renderer.render(dt, {
      scene: this.state.scene,
      ducking: this.isDucking,
      speedFactor,
      wakefulness: this.state.physiology.wakefulness,
      thermalStress: this.state.physiology.thermalStress,
      thornProgress: this.thornActive ? this.thornProgress : null,
      searchlightSweep: this.state.scene === 'checkpoint_seguedine',
    });

    requestAnimationFrame(this.loop);
  };
}

new Project47DaysApp();
