# 05 — Technical & Production Specification (Locked)

> Finalized following the 5-dimension scope & risk alignment interview. This document governs all engineering, art, narrative, and ethical decisions for the **3–6 Month Vertical Slice** and subsequent AA production pitch.

---

## 1. Locked Creative & Production Constraints

| Dimension | Locked Decision | Architectural Implication |
| :--- | :--- | :--- |
| **1. Production Reality & Engine** | **Stylized / AA Indie Vertical Slice** (Solo or 2–4 person team, 3–6 months). Prove the core loop via the playable WebGL/TypeScript prototype, then package a pitch-ready vertical slice (Godot 4 or UE5-lite) for funding/grants before scaling to photorealistic AAA. | Zero premature AAA asset bloat. Strict separation between the **engine-agnostic simulation core** (`src/sim/`, JSON data tables) and the **3D presentation layer**. Stylized realism (strong desert silhouettes, baked/dynamic warm ochre lighting, high-craft audio) beats uncanny-valley photorealism on a 1–4 person budget. |
| **2. Combat vs. Vulnerability** | **Improvised Non-Lethal Self-Defense Only.** Unarmed migrant protagonist; zero gunplay. Rare, desperate physical pushback (e.g., Samuel refusing a slap in Mite, grabbing a stick on the Braq farm, breaking free from a *tranke* grab) carries severe retaliation risk. | Implement a **Resistance & Retaliation Threshold** state machine instead of a combat/weapon system. Pushback succeeds only when **Group Solidarity ≥ Threat Threshold**; solo defiance against armed traffickers or militias escalates to beating, confiscation, or lethal consequences. |
| **3. Perspective & Protagonist** | **Dual-Mode Protagonist:** (1) **Genuine Migrant** as the primary campaign (real *Pusher* debt or family life savings, no emergency exit), plus (2) **Undercover Journalist Documentary Mode** (adds hidden satellite GPS tracker, covert photo/audio evidence capture, and "don't blow cover" stakes). **Camera:** First-Person in vehicles/treks/sea; Over-the-Shoulder (OTS) / spatial framing in hubs. | Shared world & hub graph; protagonist mode acts as a **ruleset modifier** (`ProtagonistMode = 'migrant' | 'journalist'`) injecting mode-specific items (GPS tracker, debt ledger), journal framing, and endings (no exit vs. Cairo witness extraction). |
| **4. Ethical Guardrails & Rating** | **Documentary Restraint (PEGI 16 / ESRB M).** Visceral depiction of heat, dehydration, exhaustion, and extortion; **strictly off-screen** handling of sexual violence, underage trafficking, and torture (conveyed solely through restrained testimony, audio distance, and aftermath). | Mandatory pre-game content advisory, granular sensory/trigger toggles (e.g., tinnitus/vignette intensity, testimony skip), zero exploitative camera angles, anonymized character composites, and prominent FIJ / African journalistic attribution. |
| **5. Systemic vs. Scripted Balance** | **Hub-and-Corridor Hybrid** (*The Last of Us / Metro Exodus* structure). Compact, densely simulated systemic hubs connected by tightly authored, high-tension cinematic traversal chapters. | Eliminates unbuildable 2,500 km open-world streaming. Budget concentrates on **5–6 compact, living hubs** (Kano, Agadez, Madama, Al Gatrun, Sabha, Ghut Shaal) and **5 authored traversal set-pieces** (Bush Bikes, Tundra Night Convoy, 20 km Desert Trek, Tripoli Disguise Truck, Mediterranean Boat). |

---

## 2. System Architecture: Hub-and-Corridor Model

```mermaid
flowchart LR
    subgraph Hub["Compact Systemic Hub (OTS / Spatial)"]
        H1["Ambient AI Schedules\n(Brokers, Guards, Vendors, Migrants)"]
        H2["Multi-Currency & Concealment\n(NGN/CFA/LYD, Pockets, Garri Sack)"]
        H3["Social Intel & Solidarity\n(Photo-Check, Arabic Translators, Rumors)"]
    end

    subgraph Corridor["Authored Traversal Chapter (First-Person)"]
        C1["Tactile Survival Loop\n(Wakefulness, Thermal, Hydration, Weight)"]
        C2["Stealth & Evasion Choreography\n(Thorns, Konza!, Headlight Sweeps)"]
        C3["Resistance / De-Escalation Set-Piece\n(Checkpoints, Quicksand, Farm Standoff)"]
    end

    Hub -->|"Motor Don Come! Trigger"| Corridor
    Corridor -->|"Survive / Handoff"| Hub
```

### Key Subsystems to Build / Expand
1. **Physiology & HUD-Less Sensory Driver (`src/sim/physiology.ts`):** Hydration, 5L water keg, diurnal heat/cold, wakefulness (*"20 Reasons to Stay Alive"*), weight loss/attrition, and diegetic audio-visual feedback (heat haze, eyelid droop, tinnitus, shivering).
2. **Concealment & Extortion Economy (`src/sim/concealment.ts`):** Layered storage (`outerPocket`, `torsoPocket`, `garriSack`), anti-ostentation Target Profile, photo-verification checks against *tranke* abductions, and real-time 30-second *"Bags, no"* salvage triage.
3. **Resistance & Retaliation Engine (New in Phase 3):**
   - Inputs: `groupSolidarity (0–100)`, `aggressorArmed (boolean)`, `witnessCount`, `playerPosture ('comply' | 'stall' | 'pushback')`.
   - Outputs: `deescalated`, `dignityVictory` (e.g., Braq farm refusal / Samuel's water stand), `assaultInjury`, or `fatalEscalation`.
4. **Connection Man & Faction Utility AI (`src/sim/factions.ts`):** Distance-decay responsiveness curve, driver betrayal triggers, and companion trust/morale memory across chapters.

---

## 3. Engine Migration & Production Path (3–6 Months)

| Stage | Timeline | Engine / Stack | Goal |
| :--- | :--- | :--- | :--- |
| **Stage A (Current)** | Weeks 1–4 | **TypeScript + Three.js + Vite + Vitest** | Validate all core mechanics in browser (*Chapter 1: Agadez → Séguédine* complete; add *Chapter 2: Al Gatrun → Sabha Night Trek* + *Resistance/Retaliation* system). |
| **Stage B (Pitch Slice)** | Months 2–4 | **Godot 4 (C# / GDScript) or UE5-Lite** | Port deterministic simulation logic & JSON data tables; upgrade to stylized AA 3D art, motion-captured/hand-keyed first-person hands, spatial voice acting (Nigerian Pidgin, Yoruba, Hausa, French, Arabic), and full Chapter 1–2 vertical slice. |
| **Stage C (Funding / Grant)** | Months 5–6 | **Playable Pitch Build + Documentary Deck** | Package playable 25-minute vertical slice + FIJ investigative partnership deck for indie publishers, film/game impact funds, and international grants. |

---

## 4. Guardrail & Quality Checklist (Pre-Milestone Gate)

- [ ] **Zero Gunplay Verification:** Confirm no player weapon inventory or lethal combat loop exists anywhere in the codebase.
- [ ] **Off-Screen Restraint Audit:** Confirm any references to sexual violence, minors, or torture are strictly testimony/aftermath with zero visual depiction.
- [ ] **Deterministic Core Coverage:** Maintain ≥90% unit test coverage across `src/sim/` before porting data schemas to Godot 4 / UE5.
- [ ] **Authentic Cultural Review:** Validate all Nigerian Pidgin, Hausa, Yoruba, French, and Libyan Arabic dialogue lines with native speakers prior to voice recording.
