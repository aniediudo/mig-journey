import './styles/main.css';
import './styles/gtaHud.css';
import { SoundscapeEngine } from './audio/soundscape';
import { GTAWorldEngine, type GTAWorldSnapshot, type WorldInteractable } from './renderer/gtaWorld';
import { createChapter1State } from './sim/chapter1State';
import { getTotalCash, payFakeFrontSeat, resolveCheckpointSearch } from './sim/concealment';
import { applyCheckpointBailout, applySolidarityWaterShare } from './sim/factions';
import { drinkFromKeg, tickPhysiology } from './sim/physiology';
import type { GameState } from './sim/types';

interface DialogueChoice {
  key: string;
  label: string;
  action: () => void;
}

/**
 * Third-Person Over-the-Shoulder GTA-Style Playable Controller for Project "47 Days".
 * Drops the player directly into the living 3D Agadez → Sahara → Séguédine world with
 * an articulated playable character, patrolling & interactive NPCs, a drivable Toyota Tundra,
 * a live GTA mini-map radar, and minimal floating [E] prompts + subtitles.
 */
export class GTACorridorApp {
  private world: GTAWorldEngine;
  private audio: SoundscapeEngine;
  private state: GameState;

  private hudRoot: HTMLElement;
  private fxHeat: HTMLElement;
  private fxSandstorm: HTMLElement;
  private fxBlood: HTMLElement;

  private input = { up: false, down: false, left: false, right: false, sprint: false, crouch: false };
  private lastFrame = performance.now();
  private lastSnapshot: GTAWorldSnapshot | null = null;

  private subtitleText =
    'Welcome to Agadez (Day 21). Move with WASD, drag mouse to orbit camera. Talk to Alhaji Buzu or companions [E], or board the black Toyota Tundra and drive north to Séguédine.';
  private subtitleTimer = 9;
  private activeDialogue: { speaker: string; line: string; choices: DialogueChoice[] } | null = null;
  private missionComplete = false;

  constructor() {
    const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
    this.fxHeat = document.getElementById('fx-heat') as HTMLElement;
    this.fxSandstorm = document.getElementById('fx-sandstorm') as HTMLElement;
    this.fxBlood = document.getElementById('fx-blood') as HTMLElement;

    // Hide legacy modal header/ui-root so the 3D world is 100% unobstructed
    document.getElementById('doc-header')?.classList.add('hidden');
    const legacyUi = document.getElementById('ui-root');
    if (legacyUi) legacyUi.innerHTML = '';

    this.hudRoot = document.createElement('div');
    this.hudRoot.id = 'gta-hud';
    document.getElementById('app')?.appendChild(this.hudRoot);

    this.state = createChapter1State('migrant');
    this.world = new GTAWorldEngine(canvas);
    this.audio = new SoundscapeEngine();

    this.mountHudShell();
    this.bindInputs();
    requestAnimationFrame(this.loop);
  }

  private mountHudShell(): void {
    this.hudRoot.innerHTML = `
      <div class="gta-top-left">
        <div id="gta-zone-tag" class="gta-zone-tag">DAY 21 · AGADEZ GHETTO & MARKET HUB</div>
        <div class="gta-controls-hint">
          WASD: Move / Drive · SHIFT: Sprint · C: Crouch · E: Interact / Board Truck · DRAG MOUSE: Rotate Camera
        </div>
        <div class="gta-hub-bar" aria-label="Corridor Sector Fast Travel">
          <button class="gta-hub-btn" data-hub="agadez" type="button">AGADEZ</button>
          <button class="gta-hub-btn" data-hub="seguedine" type="button">SÉGUÉDINE</button>
          <button class="gta-hub-btn" data-hub="madama" type="button">MADAMA FORT</button>
          <button class="gta-hub-btn" data-hub="al_gatrun" type="button">AL GATRUN</button>
          <button class="gta-hub-btn" data-hub="sabha" type="button">SABHA</button>
          <button class="gta-hub-btn" data-hub="tripoli" type="button">TRIPOLI COAST</button>
        </div>
      </div>

      <div class="gta-top-right">
        <div id="gta-cash" class="gta-cash">70,000 CFA · 124 LYD</div>
        <div class="gta-bars">
          <div class="gta-bar-item">
            <span>WATER (5.0L)</span>
            <div class="gta-bar-track"><div id="bar-hyd" class="gta-bar-fill hyd" style="width:82%"></div></div>
          </div>
          <div class="gta-bar-item">
            <span>STAMINA</span>
            <div class="gta-bar-track"><div id="bar-stam" class="gta-bar-fill stam" style="width:88%"></div></div>
          </div>
          <div class="gta-bar-item">
            <span>ALERT</span>
            <div class="gta-bar-track"><div id="bar-det" class="gta-bar-fill det" style="width:0%"></div></div>
          </div>
        </div>
        <div class="btn-row" style="gap:0.4rem;">
          <button id="gta-drink-btn" class="ghost-btn" type="button">DRINK [F]</button>
          <button id="gta-audio-btn" class="ghost-btn" type="button">AUDIO: ON</button>
        </div>
      </div>

      <div class="gta-minimap-wrap">
        <div id="gta-minimap" class="gta-minimap">
          <div class="minimap-road"></div>
          <div id="mm-entities"></div>
          <div id="mm-player" class="minimap-dot player" style="left:50%;top:50%"></div>
        </div>
        <div id="gta-objective" class="minimap-caption">OBJECTIVE: Talk in Agadez or Drive North to Séguédine</div>
      </div>

      <div class="gta-bottom-center">
        <div id="gta-alert-strip" class="gta-alert-strip hidden"></div>
        <button id="gta-prompt" class="gta-prompt-pill hidden" type="button"></button>
        <div id="gta-choices" class="gta-choice-bar hidden"></div>
        <div id="gta-subtitle" class="gta-subtitle"></div>
      </div>
    `;

    this.hudRoot.querySelectorAll('.gta-hub-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hub = (btn as HTMLElement).dataset.hub as
          | 'agadez'
          | 'seguedine'
          | 'madama'
          | 'al_gatrun'
          | 'sabha'
          | 'tripoli';
        this.closeDialogue();
        this.world.teleportToHub(hub);
        this.audio.playCue('breath');
        this.showSubtitle(`Arrived at ${hub.replace('_', ' ').toUpperCase()}. Explore on foot [WASD] or drive the parked truck [E].`, 5);
      });
    });

    document.getElementById('gta-prompt')?.addEventListener('click', () => this.triggerInteract());
    document.getElementById('gta-drink-btn')?.addEventListener('click', () => this.handleDrink());
    document.getElementById('gta-audio-btn')?.addEventListener('click', () => {
      this.audio.init();
      const next = !this.audio.isMuted();
      this.audio.setMuted(next);
      const btn = document.getElementById('gta-audio-btn');
      if (btn) btn.textContent = next ? 'AUDIO: OFF' : 'AUDIO: ON';
    });
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      this.audio.init();
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') this.input.up = true;
      if (k === 's' || e.key === 'ArrowDown') this.input.down = true;
      if (k === 'a' || e.key === 'ArrowLeft') this.input.left = true;
      if (k === 'd' || e.key === 'ArrowRight') this.input.right = true;
      if (e.key === 'Shift') this.input.sprint = true;
      if (k === 'c') this.input.crouch = !this.input.crouch;
      if (k === 'f') this.handleDrink();
      if (k === 'e') this.triggerInteract();

      if (this.activeDialogue) {
        const match = this.activeDialogue.choices.find((c) => c.key === k);
        if (match) {
          match.action();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') this.input.up = false;
      if (k === 's' || e.key === 'ArrowDown') this.input.down = false;
      if (k === 'a' || e.key === 'ArrowLeft') this.input.left = false;
      if (k === 'd' || e.key === 'ArrowRight') this.input.right = false;
      if (e.key === 'Shift') this.input.sprint = false;
    });
  }

  private showSubtitle(text: string, duration = 6): void {
    this.subtitleText = text;
    this.subtitleTimer = duration;
  }

  private handleDrink(): void {
    const { next, drankLiters } = drinkFromKeg(this.state.physiology, 0.5);
    if (drankLiters > 0) {
      this.state.physiology = next;
      this.audio.playCue('water');
      this.showSubtitle(`Drank 0.5L from your 5L water keg (${next.waterLiters.toFixed(1)}L remaining).`, 3.5);
    } else {
      this.showSubtitle('Your 5L water keg is empty!', 3.5);
    }
  }

  private openDialogue(speaker: string, line: string, choices: DialogueChoice[]): void {
    this.activeDialogue = { speaker, line, choices };
    this.showSubtitle(`${speaker}: "${line}"`, 14);
    const bar = document.getElementById('gta-choices');
    if (!bar) return;
    bar.innerHTML = '';
    for (const c of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary-btn';
      btn.textContent = `[${c.key}] ${c.label}`;
      btn.addEventListener('click', () => c.action());
      bar.appendChild(btn);
    }
    bar.classList.remove('hidden');
  }

  private closeDialogue(): void {
    this.activeDialogue = null;
    document.getElementById('gta-choices')?.classList.add('hidden');
  }

  private triggerInteract(): void {
    const target: WorldInteractable | null = this.lastSnapshot?.nearestInteractable ?? null;
    if (!target) return;
    this.audio.init();

    if (target.type === 'vehicle') {
      this.closeDialogue();
      const boarded = this.world.toggleVehicle();
      this.audio.playCue(boarded ? 'dig' : 'breath');
      this.showSubtitle(
        boarded
          ? 'Boarded the black Toyota Tundra! Drive north [W/A/S/D] across the Sahara track toward Séguédine Checkpoint.'
          : 'Dismounted the Tundra. Move on foot [WASD] — press [C] to crouch past patrolling soldiers.',
        6
      );
      return;
    }

    if (target.type === 'stash') {
      this.world.sackStashed = true;
      this.audio.playCue('dig');
      this.showSubtitle(
        'Hidden your 12.5kg garri sack (phone & reserve cash) behind the west cover crates—safe from cursory knife searches.',
        6
      );
      return;
    }

    if (target.type === 'checkpoint_exit') {
      if (target.id === 'mediterranean_dinghy') {
        this.openDialogue(
          'Mediterranean Launch Beach — Day 47 (Janzur / Ghut Shaal)',
          'An overcrowded inflatable dinghy rocks in the surf. Dozens wait in the dark for Lampedusa, Italy. This is the final fork of the 47-day corridor.',
          [
            {
              key: '1',
              label: 'Board the Overcrowded Dinghy (High-Risk Crossing)',
              action: () => {
                this.missionComplete = true;
                this.audio.playCue('alert');
                this.closeDialogue();
                this.showSubtitle(
                  'ENDING I — THE SEA: You push off into the Mediterranean swell. Survival depends on the sea, Coast Guard patrols, and rescue boats.',
                  14
                );
              },
            },
            {
              key: '2',
              label: 'Step Back into Tripoli (Stay in the Detention-Labor Loop)',
              action: () => {
                this.missionComplete = true;
                this.audio.playCue('breath');
                this.closeDialogue();
                this.showSubtitle(
                  'ENDING II — THE LOOP: You refuse the boat and return to Ghut Shaal’s workshops—alive, indebted, and waiting for another window.',
                  14
                );
              },
            },
            {
              key: '3',
              label: 'Witness Exit — Preserve Evidence & Publish Investigation',
              action: () => {
                this.missionComplete = true;
                this.audio.playCue('coin');
                this.closeDialogue();
                this.showSubtitle(
                  'ENDING III — THE WITNESS (FIJ): Your hidden phone survived 47 days from Agadez to Tripoli. The corridor’s testimony reaches the world.',
                  14
                );
              },
            },
          ]
        );
        return;
      }

      this.missionComplete = true;
      this.audio.playCue('breath');
      this.showSubtitle(
        'CHECKPOINT BYPASSED! You slipped past Séguédine’s east dunes without losing a single CFA note. Next corridor: Madama & Al Gatrun, Libya.',
        14
      );
      return;
    }

    // Interactive NPCs
    if (target.id === 'alhaji_buzu') {
      this.openDialogue(
        'Alhaji Buzu',
        'Motor don come! Give me 40,000 CFA and I will put you inside the front seat of the Tundra.',
        [
          {
            key: '1',
            label: 'Pay 40,000 CFA (Risk Scam)',
            action: () => {
              const res = payFakeFrontSeat(this.state.concealment);
              this.state.concealment = res.next;
              this.audio.playCue('alert');
              this.closeDialogue();
              this.showSubtitle(
                'Alhaji Buzu pockets your 40,000 CFA and walks away—no migrant ever gets a front seat.',
                6
              );
            },
          },
          {
            key: '2',
            label: 'Refuse & Keep Cash for Checkpoints',
            action: () => {
              this.audio.playCue('breath');
              this.closeDialogue();
              this.showSubtitle(
                'You refuse Buzu’s upsell and keep your cash hidden for the military checkpoints ahead.',
                5
              );
            },
          },
        ]
      );
    } else if (target.id === 'austin') {
      this.openDialogue(
        'Austin (Edo)',
        'My mum paid ₦3.5M for this crossing to Italy. I can’t swim, brother, but I have seen too much to be scared.',
        [
          {
            key: '1',
            label: 'Stay Close on the Truck',
            action: () => {
              this.closeDialogue();
              this.showSubtitle('Austin nods firmly and checks the ropes on the black Toyota Tundra.', 5);
            },
          },
        ]
      );
    } else if (target.id === 'samuel') {
      this.openDialogue(
        'Samuel & Bamidele (Akure)',
        'We have no water keg and no CFA left—our pusher only paid the driver. Can you spare 1.5L?',
        [
          {
            key: '1',
            label: 'Share 1.5L Water (Boost Solidarity)',
            action: () => {
              if (this.state.physiology.waterLiters >= 1.5) {
                this.state.physiology.waterLiters = Number((this.state.physiology.waterLiters - 1.5).toFixed(2));
                this.state.companions = applySolidarityWaterShare(this.state.companions);
                this.audio.playCue('water');
                this.showSubtitle('Shared 1.5L with Samuel & Bamidele. Group solidarity rises.', 5);
              } else {
                this.showSubtitle('Not enough water left in your keg.', 4);
              }
              this.closeDialogue();
            },
          },
          {
            key: '2',
            label: 'Keep Your Water',
            action: () => {
              this.closeDialogue();
              this.showSubtitle('You hold onto your keg—the Sahara heat shows no mercy.', 4);
            },
          },
        ]
      );
    } else if (target.id === 'checkpoint_officer') {
      this.openDialogue(
        'Séguédine Officer',
        'Your money or I shoot you! 10,000 CFA per head—and 10,000 more for your two penniless friends!',
        [
          {
            key: '1',
            label: 'Raise Hands & Pay 20,000 CFA (Save Yourself + Samuel & Bamidele)',
            action: () => {
              const res = resolveCheckpointSearch(this.state.concealment, {
                demandedCfa: 10000,
                payAmountCfa: 20000,
                sackPlacement: this.world.sackStashed ? 'back' : 'front',
                surrenderPostureUsed: true,
              });
              this.state.concealment = res.next;
              this.state.companions = applyCheckpointBailout(this.state.companions, true);
              this.missionComplete = true;
              this.audio.playCue('coin');
              this.closeDialogue();
              this.showSubtitle(
                `CHECKPOINT CLEARED! Paid ${res.cashTakenCfa.toLocaleString()} CFA. All companions freed; ${
                  res.phoneSeized ? 'your phone was seized!' : 'your hidden phone survived.'
                }`,
                10
              );
            },
          },
          {
            key: '2',
            label: 'Pay Only 10,000 CFA (Leave Companions Behind)',
            action: () => {
              const res = resolveCheckpointSearch(this.state.concealment, {
                demandedCfa: 10000,
                payAmountCfa: 10000,
                sackPlacement: this.world.sackStashed ? 'back' : 'front',
                surrenderPostureUsed: true,
              });
              this.state.concealment = res.next;
              this.state.companions = applyCheckpointBailout(this.state.companions, false);
              this.missionComplete = true;
              this.audio.playCue('coin');
              this.closeDialogue();
              this.showSubtitle(
                'CHECKPOINT CLEARED. You paid 10,000 CFA for yourself while soldiers pulled Samuel & Bamidele aside.',
                10
              );
            },
          },
        ]
      );
    } else if (target.id === 'anita_madama') {
      this.openDialogue(
        'Anita (Madama Frontier Shelter)',
        'Libyan patrols shoot black Tundras on sight past the 1931 Fort—every convoy swaps to white Hilux pickups here, and the dunes east of the runway are mined.',
        [
          {
            key: '1',
            label: 'Heed Warning & Prep for White Hilux Crossing',
            action: () => {
              this.audio.playCue('breath');
              this.closeDialogue();
              this.showSubtitle(
                'Noted: stay on the packed wheel tracks past Madama Airfield and watch for Libyan Hilux convoys toward Al Gatrun.',
                7
              );
            },
          },
        ]
      );
    } else if (target.id === 'tranke_stranger') {
      this.openDialogue(
        'Al Gatrun Park Stranger ("Taxi Driver")',
        'Hey brother, your connection man sent me to pick you up from Al Gatrun Park. Hop in—free ride to Sabha!',
        [
          {
            key: '1',
            label: 'Demand Photo Verification from Your Connection Man (Safe)',
            action: () => {
              this.audio.playCue('breath');
              this.closeDialogue();
              this.showSubtitle(
                'He curses and walks off. You just avoided a tranke (ransom-house kidnapping trap) at Al Gatrun Park.',
                7
              );
            },
          },
          {
            key: '2',
            label: 'Trust Him & Follow to the Side Road (Tranke Trap)',
            action: () => {
              this.audio.playCue('alert');
              this.closeDialogue();
              this.showSubtitle(
                'AMBUSH ALERT: Armed tranke brokers demand ransom! Never leave Al Gatrun Park without a verified connection photo.',
                8
              );
            },
          },
        ]
      );
    } else if (target.id === 'prince_sabha') {
      this.openDialogue(
        'Prince (Sabha Migrant Camp)',
        'Alhaji Buzu abandoned half his passengers in Fezzan. Keep your head down below Fort Elena—militia raids sweep these concrete compounds at dusk.',
        [
          {
            key: '1',
            label: 'Thank Prince & Verify Safe Route North',
            action: () => {
              this.audio.playCue('breath');
              this.closeDialogue();
              this.showSubtitle(
                'Prince points you toward Umar’s Lodge and warns you to check every dinar rate before handing over cash.',
                6
              );
            },
          },
        ]
      );
    } else if (target.id === 'umar_sabha') {
      this.openDialogue(
        'Umar (Sabha Lodge Broker)',
        'Transport to Tripoli is 2,340 LYD—and give me your phone so I can "mail" it safely past the checkpoints for you.',
        [
          {
            key: '1',
            label: 'Refuse Phone Handover & Challenge the Double-Charge',
            action: () => {
              this.audio.playCue('coin');
              this.closeDialogue();
              this.showSubtitle(
                'You keep your phone concealed and expose the double-spend scam. Your documentary evidence stays intact.',
                7
              );
            },
          },
          {
            key: '2',
            label: 'Hand Over Phone & Cash (Lose Evidence)',
            action: () => {
              this.audio.playCue('alert');
              this.closeDialogue();
              this.showSubtitle(
                'Umar vanishes with your phone and dinars—the classic Sabha phone-mail scam documented in the 47-day report.',
                7
              );
            },
          },
        ]
      );
    } else if (target.id === 'workshop_boss') {
      this.openDialogue(
        'Ghut Shaal Mechanic Boss (Tripoli)',
        'You want out of the workshop to the Mediterranean beach? 1,350 LYD exit fee—and ride disguised in the back of a commercial truck so militias don’t pull you out.',
        [
          {
            key: '1',
            label: 'Accept Commercial-Truck Disguise & Head to the Launch Beach',
            action: () => {
              this.audio.playCue('coin');
              this.closeDialogue();
              this.showSubtitle(
                'You slip past Ghut Shaal’s checkpoints toward the surf. Walk north to the Mediterranean dinghy [E] to face the Day 47 fork.',
                8
              );
            },
          },
        ]
      );
    }
  }

  private updateMinimap(snap: GTAWorldSnapshot): void {
    const container = document.getElementById('mm-entities');
    if (!container) return;

    // Radar centered on player, range ±32 meters
    const range = 34;
    const toPct = (wx: number, wz: number) => ({
      left: 50 + ((wx - snap.playerX) / range) * 50,
      top: 50 + ((wz - snap.playerZ) / range) * 50,
    });

    const dots: string[] = [];

    // Tundra icon
    if (!snap.inVehicle) {
      const p = toPct(snap.vehicleX, snap.vehicleZ);
      if (p.left >= 2 && p.left <= 98 && p.top >= 2 && p.top <= 98) {
        dots.push(`<div class="minimap-dot truck" style="left:${p.left.toFixed(1)}%;top:${p.top.toFixed(1)}%"></div>`);
      }
    }

    // East Dune Stealth Bypass waypoint
    const wp = toPct(13, -76);
    if (wp.left >= 2 && wp.left <= 98 && wp.top >= 2 && wp.top <= 98) {
      dots.push(`<div class="minimap-dot waypoint" style="left:${wp.left.toFixed(1)}%;top:${wp.top.toFixed(1)}%"></div>`);
    }

    // NPCs
    for (const npc of snap.npcs) {
      const p = toPct(npc.x, npc.z);
      if (p.left < 2 || p.left > 98 || p.top < 2 || p.top > 98) continue;
      const cls =
        npc.role === 'soldier' || npc.role === 'officer'
          ? 'npc-soldier'
          : npc.role === 'broker'
          ? 'npc-broker'
          : 'npc-friendly';
      dots.push(`<div class="minimap-dot ${cls}" style="left:${p.left.toFixed(1)}%;top:${p.top.toFixed(1)}%"></div>`);
    }

    container.innerHTML = dots.join('');
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    const snap = this.world.step(dt, this.input);
    this.lastSnapshot = snap;

    // Update physiology from live movement/driving/sandstorm
    const exertion = snap.inVehicle ? 0.1 : snap.sprinting ? 0.85 : this.input.up || this.input.down || this.input.left || this.input.right ? 0.35 : 0.0;
    this.state.physiology = tickPhysiology(this.state.physiology, dt, {
      inShade: snap.inVehicle,
      exertion,
      nightConvoy: false,
      sandstormIntensity: snap.sandstormIntensity,
    });

    // Audio & Diegetic Overlays
    this.audio.updateAmbience({
      windLevel: snap.inVehicle ? 0.85 : 0.3,
      engineSpeed: snap.inVehicle ? Math.min(1, snap.vehicleSpeed / 20) : 0,
      stressLevel: Math.max(snap.detection / 100, this.state.physiology.thermalStress / 100),
      sandstormIntensity: snap.sandstormIntensity,
    });
    this.fxSandstorm.style.opacity = (snap.sandstormIntensity * 0.65).toFixed(2);
    this.fxHeat.style.opacity = Math.max(0, (this.state.physiology.thermalStress - 25) / 100).toFixed(2);
    this.fxBlood.style.opacity = (snap.detection > 70 ? (snap.detection - 70) / 60 : 0).toFixed(2);

    // Update minimal GTA HUD
    const zoneEl = document.getElementById('gta-zone-tag');
    if (zoneEl) zoneEl.textContent = `${snap.inVehicle ? 'DRIVING TUNDRA · ' : ''}${snap.zoneName} · ${snap.gpsLabel}`;

    const totals = getTotalCash(this.state.concealment);
    const cashEl = document.getElementById('gta-cash');
    if (cashEl) cashEl.textContent = `${totals.cfa.toLocaleString()} CFA · ${totals.lyd} LYD`;

    const hydBar = document.getElementById('bar-hyd');
    const stamBar = document.getElementById('bar-stam');
    const detBar = document.getElementById('bar-det');
    if (hydBar) hydBar.style.width = `${Math.round(this.state.physiology.hydration)}%`;
    if (stamBar) stamBar.style.width = `${Math.round(this.state.physiology.stamina)}%`;
    if (detBar) detBar.style.width = `${Math.round(snap.detection)}%`;

    // Contextual [E] prompt
    const promptEl = document.getElementById('gta-prompt');
    if (promptEl) {
      if (snap.nearestInteractable && !this.activeDialogue) {
        promptEl.textContent = snap.nearestInteractable.label;
        promptEl.classList.remove('hidden');
      } else {
        promptEl.classList.add('hidden');
      }
    }

    // Dynamic Alert Strip (Sandstorm or Searchlight)
    const alertEl = document.getElementById('gta-alert-strip');
    if (alertEl) {
      if (snap.inSpotlight) {
        alertEl.textContent = 'IN CHECKPOINT SEARCHLIGHT — CROUCH [C] OR MOVE INTO SHADOW!';
        alertEl.classList.remove('hidden');
      } else if (snap.sandstormIntensity > 0.35) {
        alertEl.textContent = 'SAHARA SANDSTORM — LOW VISIBILITY';
        alertEl.classList.remove('hidden');
      } else {
        alertEl.classList.add('hidden');
      }
    }

    // Subtitle fade
    const subEl = document.getElementById('gta-subtitle');
    if (subEl) {
      if (this.subtitleTimer > 0) {
        this.subtitleTimer -= dt;
        subEl.textContent = this.subtitleText;
        subEl.classList.remove('hidden');
      } else if (!this.activeDialogue) {
        subEl.classList.add('hidden');
      }
    }

    const objEl = document.getElementById('gta-objective');
    if (objEl) {
      const z = snap.inVehicle ? snap.vehicleZ : snap.playerZ;
      objEl.textContent =
        z >= 8
          ? 'OBJECTIVE: Talk to NPCs [E] or Board Toyota Tundra [E] & Drive North'
          : z >= -50
          ? 'OBJECTIVE: Drive North Through Sahara Sandstorm to Séguédine'
          : z >= -95
          ? this.missionComplete
            ? 'SÉGUÉDINE CLEARED — Continue North to Madama Frontier (or Use Sector Bar)'
            : 'OBJECTIVE: Dismount [E] · Stash Garri Sack · Bribe Officer or Stealth Bypass East Dunes'
          : z >= -145
          ? 'OBJECTIVE (MADAMA): Speak with Anita [E] · Inspect 1931 Fort & White Hilux Swap'
          : z >= -195
          ? 'OBJECTIVE (AL GATRUN): Avoid Tranke Kidnapping Trap [E] · Head North to Sabha'
          : z >= -245
          ? 'OBJECTIVE (SABHA): Talk to Prince & Umar [E] Below Fort Elena · Protect Your Phone'
          : 'OBJECTIVE (TRIPOLI COAST): Speak with Workshop Boss [E] · Reach Mediterranean Dinghy (Day 47)';
    }

    this.updateMinimap(snap);
    requestAnimationFrame(this.loop);
  };
}
