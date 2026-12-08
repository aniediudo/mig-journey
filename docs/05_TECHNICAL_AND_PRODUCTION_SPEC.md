# 05 — Technical & Production Specification (Locked)

> Finalized following the 5-dimension scope & risk alignment interview. This document governs all engineering, art, narrative, and ethical decisions for the **3–6 Month Vertical Slice** and subsequent AA production pitch.

---

## 1. Locked Creative & Production Constraints

| Dimension | Locked Decision | Architectural Implication |
| :--- | :--- | :--- |
| **1. Production Reality & Engine** | **Unreal Engine 5.4+ Photorealistic Target ("GTA 6 Fidelity Target")** built on top of a deterministic, engine-agnostic simulation core (`src/sim/`, JSON DataTables) validated in Three.js & Godot 4. Scoped open-zone hubs instead of an unoptimized infinite open world. | Full UE5.4+ high-craft rendering stack: **Lumen Hardware GI**, **Nanite Virtualized Geometry**, **Virtual Shadow Maps (VSM)**, **TSR/DLSS** upscaling, **MetaHuman** + dynamic Sweat/Dust/Wetness Master Material, **Chaos Cloth**, **Motion Matching**, **Gaea + Nanite Terrain**, **Megascans + PCG**, **Volumetric Fog + Mie Sky Atmosphere**, **FFT Ocean (SSS + Buoyancy)**, and **MassEntity** crowd guardrails. |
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

## 2.5 Visual & Rendering Spec ("GTA 6 Fidelity Target")

To achieve grounded, cinematic photorealism across both the playing character and Saharan/Libyan/Mediterranean environments without violating scope guardrails, production targets **Unreal Engine 5.4+** (`exports/ue5/`), with live visual parity approximations in the playable Three.js (`src/renderer/saharaScene.ts`) and Godot 4 (`godot/scripts/world/sahara_world.gd`) builds:

- **Target Engine & Core Lighting:** Unreal Engine 5.4+ with **Lumen Hardware Ray-Traced GI**, **Nanite Virtualized Geometry** (including Nanite Tessellated/Displaced Landscape), **Virtual Shadow Maps (VSM)**, and **TSR / DLSS** temporal upscaling (`exports/ue5/Config/DefaultEngine.ini`).
- **Character Pipeline:**
  - **MetaHuman** base customized for West/North African regional authenticity (skin tone melanin accuracy, hair/groom, authentic regional garments and headwraps).
  - **Dynamic Master Material (`M_Protagonist_Master` + `MPC_CharacterWeathering`)** driven directly by `FPhysiologyState` and biome telemetry:
    - **Sweat (Roughness & Specular):** Thermal stress modulates skin roughness (`0.58 → 0.16`) and subtle micro-normal sheen.
    - **Sahara Dust (World-Aligned Z-Mask):** Sandstorm exposure and desert travel accumulate warm ochre dust on upward-facing surfaces (shoulders, headwrap folds, boots, cuffs) via world-aligned Z-normal masking.
    - **Sea Wetness:** Coastal/Mediterranean wave spray darkens cloth albedo (`×0.52`), drops roughness (`0.12`), and drives water-droplet normal detail.
  - **Chaos Cloth:** Real-time cloth simulation on headwrap/shemagh tails, loose tunic hems, and cargo tarps reacting to truck slipstream (`160 km/h`) and Saharan gust vectors.
  - **UE5 Motion Matching:** Grounded, weighted locomotion database (`Idle_Exhausted`, `Walk_Weighted`, `Crouch_Stealth`, `Sprint_Desperate`, `Prone_Dune`, `Braced_Vehicle`) driven by stamina, encumbrance (`12.5 kg` garri sack), and stealth posture.
- **Environment Pipeline:**
  - **Terrain:** **Gaea** erosion heightmaps feeding **Nanite Displaced Terrain** for wind-carved Sahara dunes, wadis, and recessed dual tire ruts.
  - **Set Dressing:** **Quixel Megascans** photogrammetry assets scattered via **UE5 PCG (Procedural Content Generation)** graphs for roadside debris, tire ruts, acacia scrub, fuel drums, concrete rubble, and Libyan urban clutter.
  - **Atmosphere:** **Volumetric Fog** + **Sky Atmosphere Mie Scattering** for 49°C heat haze, choking ochre sandstorms, and crisp Saharan night starfields.
  - **Mediterranean Ocean:** **FFT Ocean** shader with deep teal **Subsurface Scattering (SSS)** on wave crests, foam streaks, and real-time **Buoyancy** physics driving dinghy pitch/roll in Chapter 3.
- **Optimization Guardrail:** Enforce strict **LODs** on non-Nanite skeletal/foliage meshes, **MassEntity** (ECS) for background hub crowds (motor parks, markets, checkpoints), and **scoped open-zone hubs** (5–6 compact streaming hubs + 5 authored traversal corridors) rather than an unoptimized infinite open world.

---

## 3. Engine Migration & Production Path

| Stage | Timeline | Engine / Stack | Goal |
| :--- | :--- | :--- | :--- |
| **Stage A (Live Playable)** | Current | **TypeScript + Three.js + Godot 4.3+** | Full playable Chapters 1–3 with deterministic `SimCore`, articulated protagonist + dynamic Sweat/Dust/Wetness PBR shaders, sculpted dune/tire-rut terrain, procedural Mie sky dome, roadside PCG-style scatter, and animated Mediterranean swells. |
| **Stage B (UE5.4+ Vertical Slice)** | Months 2–4 | **Unreal Engine 5.4+ (Lumen, Nanite, VSM, TSR/DLSS)** | Import `exports/ue5/` (`Project47DaysTypes.h`, `Project47VisualFidelity.h/.cpp`, `Config/DefaultEngine.ini`) and `exports/datatables/locations.json`; assemble MetaHuman protagonist + Chaos Cloth + Motion Matching + Gaea/Megascans/PCG hubs + FFT Ocean. |
| **Stage C (Production / Grant)** | Months 5–6 | **Playable UE5.4+ Pitch Build + Documentary Deck** | Package high-fidelity vertical slice + FIJ investigative partnership deck for AAA/AA publishers, film/game impact funds, and international grants. |

---

## 4. Guardrail & Quality Checklist (Pre-Milestone Gate)

- [ ] **Zero Gunplay Verification:** Confirm no player weapon inventory or lethal combat loop exists anywhere in the codebase.
- [ ] **Off-Screen Restraint Audit:** Confirm any references to sexual violence, minors, or torture are strictly testimony/aftermath with zero visual depiction.
- [ ] **Deterministic Core Coverage:** Maintain ≥90% unit test coverage across `src/sim/` before porting data schemas to Godot 4 / UE5.
- [ ] **Authentic Cultural Review:** Validate all Nigerian Pidgin, Hausa, Yoruba, French, and Libyan Arabic dialogue lines with native speakers prior to voice recording.
