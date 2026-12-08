# Project "47 Days" — Technical Architecture Specification

> **Version:** 2.0 (GTA 6 Fidelity Target — UE 5.4+ Lock)  
> **Track A (Live Playable Prototype):** TypeScript 5.6 + Three.js 0.170 + Vite 6 + Vitest 5.1 & Native Godot 4.3+  
> **Track B (Target Photorealistic Production):** Unreal Engine 5.4+ (Lumen Hardware GI, Nanite, VSM, TSR/DLSS, MetaHuman, Chaos Cloth, Motion Matching, Gaea/Megascans/PCG, FFT Ocean, MassEntity)  
> **Core Architectural Rule:** Strict separation between the **deterministic, engine-agnostic simulation core (`src/sim/`)** and the **3D/audio/UI presentation layer**.

---

## 1. Dual-Track Engine Setup & AA Porting Strategy

Project "47 Days" uses a **Two-Track Architecture** designed for a 1–4 person team executing a 3–6 month Vertical Slice without premature AAA asset bloat.

```mermaid
flowchart LR
    subgraph Data["Engine-Agnostic Data Layer (JSON DataTables)"]
        D1["routes_hubs.json"]
        D2["physiology_hazards.json"]
        D3["concealment_economy.json"]
        D4["factions_resistance.json"]
        D5["dialogue_i18n.json"]
    end

    subgraph SimCore["Deterministic Simulation Core (Pure Logic)"]
        S1["physiology.ts / PhysiologySim.cs"]
        S2["concealment.ts / ConcealmentSim.cs"]
        S3["factions.ts / FactionSim.cs"]
        S4["resistance.ts / ResistanceSim.cs"]
        S5["chapterState.ts / CampaignState.cs"]
    end

    subgraph TrackA["Track A: Browser Vertical Slice (Weeks 1–4)"]
        A1["Three.js SaharaRenderer\n(saharaScene.ts)"]
        A2["Web Audio SoundscapeEngine\n(soundscape.ts)"]
        A3["HUD-Less DOM/CSS Shell\n(main.ts + main.css)"]
    end

    subgraph TrackB["Track B: UE 5.4+ GTA 6 Fidelity Target"]
        B1["Lumen Hardware GI + Nanite + VSM + TSR/DLSS\n(DefaultEngine.ini + Project47VisualFidelity)"]
        B2["MetaHuman + Dynamic Sweat/Dust/Wetness\nChaos Cloth + Motion Matching"]
        B3["Gaea Nanite Dunes + Megascans PCG\nVolumetric Fog + FFT Ocean + MassEntity Crowds"]
    end

    Data --> SimCore
    SimCore --> TrackA
    SimCore --> TrackB
```

### 1.1 Track A: TypeScript + Three.js + Vite Vertical Slice (Current Codebase)

| Layer | Directory / File | Responsibility | Determinism & Testability |
| :--- | :--- | :--- | :--- |
| **Domain Types** | `src/sim/types.ts` | Immutable state contracts (`GameState`, `PhysiologyState`, `ConcealmentState`, `CompanionState`, `ConnectionManState`, `CheckpointOutcome`, `ProtagonistMode`). | Zero DOM/WebGL imports. |
| **Physiology & Hazard Sim** | `src/sim/physiology.ts` | Pure state transition functions (`tickPhysiology`, `drinkFromKeg`, `drinkSharedCup`, `reciteReasonToLive`, `applyThornStrike`) handling hydration, stamina, thermal stress, sandstorm load, wakefulness, and injury. | 100% deterministic; unit-tested in `tests/sim.test.ts`. |
| **Economy & Concealment** | `src/sim/concealment.ts` | Pure functions (`transferCash`, `moveItemToSlot`, `payFakeFrontSeat`, `calculateTargetProfile`, `resolveCheckpointSearch`) for `NGN`/`CFA`/`LYD`, layered storage, and anti-ostentation. | 100% deterministic; zero side effects. |
| **Factions & Solidarity** | `src/sim/factions.ts` | Pure functions (`advanceConnectionManDecay`, `applySolidarityWaterShare`, `applyCheckpointBailout`) modeling broker distance-decay and companion morale/trust. | 100% deterministic. |
| **Non-Lethal Resistance** | `src/sim/resistance.ts` | Evaluates improvised pushback against `groupSolidarity` vs. `threatThreshold`, `aggressorArmed`, and `witnessCount` with zero gunplay. | 100% deterministic. |
| **3D Renderer** | `src/renderer/saharaScene.ts` | `SaharaRenderer` consumes a flat `SceneVisualState` snapshot each frame (`render(dt, visual)`). Owns terrain, Tundra bed, dust particles, acacia thorns, sandstorm fog, and checkpoint `SpotLight`. | Read-only consumer of sim state. |
| **Procedural Audio** | `src/audio/soundscape.ts` | `SoundscapeEngine` synthesizes wind, engine rumble, tinnitus, and one-shot tactile cues via Web Audio API. | Read-only consumer of normalized RTPCs (`windLevel`, `engineSpeed`, `stressLevel`). |
| **Runtime Shell** | `src/main.ts` | `requestAnimationFrame` loop, input bindings (`WASD`/Arrows/`Space`/`Tab`), HUD-less diegetic overlays, and Physical Check drawer. | Thin glue layer; no simulation math. |

### 1.2 Track B: Unreal Engine 5.4+ ("GTA 6 Fidelity Target") & Godot 4 Porting Strategy

1. **Direct SimCore & Rendering Bridge (`exports/ue5/`):**
   - `exports/ue5/Project47DaysTypes.h` mirrors `src/sim/types.ts` as UE5 `USTRUCT` / `UENUM` contracts and adds visual fidelity descriptors (`FCharacterWeatheringParams`, `EMotionMatchingLocomotionTag`, `FBiomeAtmosphereProfile`, `FPCGScatteringProfile`, `FFFTOceanState`, `FMassEntityCrowdBudget`).
   - `exports/ue5/Project47VisualFidelity.h/.cpp` provides `UProject47VisualFidelitySubsystem` to drive `MPC_CharacterWeathering` (`SweatRoughness`, `SaharaDustZMask`, `SeaWetness`, `ClothWindAlpha`), UE5 Motion Matching tags, Sky Atmosphere Mie scattering, Volumetric Fog extinction, and FFT Ocean buoyancy directly from `FPhysiologyState` and biome state.
   - `exports/ue5/Config/DefaultEngine.ini` enables Lumen Hardware GI, Nanite + Nanite Landscape Displacement, Virtual Shadow Maps, TSR/DLSS, and Volumetric Fog out of the box.
2. **Scoped Open-Zone Hubs & MassEntity Guardrail:** Rather than an unoptimized infinite open world, Track B streams **5–6 compact open-zone hubs** (Kano, Agadez, Madama, Al Gatrun, Sabha, Ghut Shaal) and **5 authored traversal corridors** with strict LOD budgets and **MassEntity** background crowds.
3. **Live Playable Parity (Track A & Godot 4):** Both `src/renderer/saharaScene.ts` (Three.js) and `godot/scripts/world/sahara_world.gd` (Godot 4) implement real-time procedural approximations of the protagonist character rig (with dynamic sweat/dust/wetness PBR materials and cloth wind sway), sculpted dune terrain with tire ruts and roadside debris scatter, procedural Mie-scattering sky domes, and animated Mediterranean ocean swells.

### 1.3 Canonical JSON DataTable Schemas

All tuning constants migrate out of code into versioned JSON DataTables shared between Track A and Track B.

#### A. Hub & Corridor Graph (`data/routes_hubs.json`)
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "RouteNode",
  "type": "object",
  "required": ["id", "type", "act", "currency", "ambientTempRangeC", "nextNodes"],
  "properties": {
    "id": { "type": "string", "examples": ["agadez_garage", "seguedine_checkpoint"] },
    "type": { "type": "string", "enum": ["hub", "corridor", "checkpoint", "setpiece"] },
    "act": { "type": "integer", "minimum": 1, "maximum": 4 },
    "currency": { "type": "string", "enum": ["NGN", "CFA", "LYD"] },
    "ambientTempRangeC": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 },
    "sandstormProbability": { "type": "number", "minimum": 0, "maximum": 1 },
    "legProgress": { "type": "number", "minimum": 0, "maximum": 1 },
    "nextNodes": { "type": "array", "items": { "type": "string" } }
  }
}
```

#### B. Physiology & Sandstorm Curves (`data/physiology_hazards.json`)
```json
{
  "baseHydrationDrainPerSec": 0.18,
  "heatFactorBaselineC": 30.0,
  "heatFactorSpanC": 20.0,
  "shadeHydrationMultiplier": 0.35,
  "missingHeadwrapPenalty": 1.35,
  "staminaDrain": {
    "walk": 4.5,
    "sprint": 14.0,
    "haulGarriSackMultiplier": 1.65,
    "quicksandDig": 9.0,
    "sandstormMultiplier": 1.45
  },
  "staminaRecovery": {
    "stationary": 7.5,
    "shadedBonus": 1.35,
    "dehydratedPenaltyBelow35": 0.5
  },
  "kegDrink": {
    "hydrationPerLiter": 42.0,
    "thermalReliefPerLiter": 16.0
  },
  "exchangeRates": {
    "CFA_TO_NGN": 3.0,
    "LYD_TO_NGN": 172.4
  }
}
```

#### C. Resistance Threshold & Faction Encounter Schema (`data/factions_resistance.json`)
```json
{
  "encounterId": "braq_farm_refusal",
  "locationId": "braq_farm",
  "aggressorFaction": "libyan_trafficker",
  "aggressorArmed": false,
  "baseThreatThreshold": 58,
  "witnessCountModifier": -1.5,
  "outcomes": {
    "dignity_victory": { "moraleDelta": 20, "trustDelta": 25, "injuryDelta": 0 },
    "deescalated": { "moraleDelta": -10, "trustDelta": 0, "injuryDelta": 0 },
    "assault_injury": { "moraleDelta": -15, "trustDelta": 5, "injuryDelta": 30 },
    "severe_retaliation": { "moraleDelta": -40, "trustDelta": -20, "injuryDelta": 65 }
  }
}
```

#### D. Multilingual Dialogue & Localization Schema (`data/dialogue_i18n.json`)
```json
{
  "lineId": "agadez_motor_don_come",
  "speakerId": "driver_tundra",
  "dialect": "nigerian_pidgin",
  "nativeText": "Oya, motor don come! Carry your load, no waste time!",
  "subtitleEn": "Move, the truck is here! Grab your bag, don't waste time!",
  "audioAssetKey": "vo_ch1_agadez_motor_01",
  "contentTag": "standard"
}
```

---

## 2. Formal State Machines

### 2.1 Game Scene Finite State Machine (Chapter 1 & Failure/Abort Branches)

```mermaid
stateDiagram-v2
    [*] --> Title

    Title --> AgadezPrep : Select Mode (Migrant / Journalist)
    AgadezPrep --> ConvoyNight : Board Tundra ("Motor Don Come!")

    state ConvoyNight {
        [*] --> NightTransit
        NightTransit --> SandstormSurge : sandstormIntensity > 0.35
        SandstormSurge --> NightTransit : Storm Clears
        NightTransit --> ThornHazard : Thorn Spawn Timer
        ThornHazard --> NightTransit : Duck / Strike Resolved
    }

    ConvoyNight --> Debrief : wakefulness == 0 (Fallen From Truck)
    ConvoyNight --> Quicksand : Convoy Timer Complete

    Quicksand --> BreakdownMidday : quicksandProgress >= 100
    BreakdownMidday --> Debrief : hydration == 0 (Fatal Dehydration)
    BreakdownMidday --> CheckpointSeguedine : Breakdown Timer Complete

    state CheckpointSeguedine {
        [*] --> SpatialPerimeter
        SpatialPerimeter --> OfficerNegotiation : Enter Barrier Zone
        SpatialPerimeter --> StealthBypass : Reach Dune Exit Unspotted
        SpatialPerimeter --> SpotlightAlert : Caught in Searchlight Cone
        SpotlightAlert --> OfficerNegotiation : Forced Interception
        OfficerNegotiation --> Resolved : Bribe / Surrender / Bailout
        StealthBypass --> Resolved : Clean Evasion
    }

    CheckpointSeguedine --> Debrief : Checkpoint Resolved
    Debrief --> Title : Restart / Switch Mode
```

### 2.2 Player Posture & Stealth Finite State Machine

```mermaid
stateDiagram-v2
    [*] --> StandingExposed

    StandingExposed --> CrouchedShaded : Hold Crouch / Enter Truck Shade
    CrouchedShaded --> StandingExposed : Release Crouch / Leave Shade

    StandingExposed --> DuckingKonza : Hold S or Down (Convoy Thorns / "Konza!")
    DuckingKonza --> StandingExposed : Release S or Down

    StandingExposed --> HaulingSack : Pick Up 12.5kg Garri Sack (Stamina x1.65)
    HaulingSack --> StandingExposed : Drop Sack at Back-of-Line Cover

    StandingExposed --> ProneDuneCover : Drop Prone (Headlight / Searchlight Sweep)
    CrouchedShaded --> ProneDuneCover : Drop Prone
    ProneDuneCover --> CrouchedShaded : Stand to Crouch

    StandingExposed --> SurrenderPosture : Weapon Drawn / Raise Hands Input
    CrouchedShaded --> SurrenderPosture : Forced Surrender
    HaulingSack --> SurrenderPosture : Drop Sack & Raise Hands
    SurrenderPosture --> StandingExposed : Officer Clears / De-escalation

    note right of ProneDuneCover
        Visibility multiplier: 0.25x
        Movement speed: 0.2x
        Stamina recovery: 1.0x
    end note

    note right of SurrenderPosture
        Lowers soldier escalation (-20)
        Disables movement until resolved
    end note
```

### 2.3 Improvised Resistance & Retaliation Threshold FSM (`src/sim/resistance.ts`)

```mermaid
stateDiagram-v2
    [*] --> ConfrontationStart

    ConfrontationStart --> Compliant : playerPosture == "comply"
    ConfrontationStart --> StallingBluff : playerPosture == "stall"
    ConfrontationStart --> EvaluatePushback : playerPosture == "pushback"

    Compliant --> Deescalated : Pay / Obey (No Injury, Morale Cost)
    StallingBluff --> Deescalated : Escalation < 60 (Bluff Holds)
    StallingBluff --> AssaultInjury : Escalation >= 60 (Bluff Fails)

    state EvaluatePushback <<choice>>
    EvaluatePushback --> DignityVictory : groupSolidarity >= threatThreshold
    EvaluatePushback --> AssaultInjury : groupSolidarity >= (threatThreshold - 15) && !aggressorArmed
    EvaluatePushback --> SevereRetaliation : groupSolidarity < (threatThreshold - 15) || aggressorArmed

    DignityVictory --> [*] : Aggressor Backs Down (+Morale, +Trust)
    Deescalated --> [*] : Survive Intact (Resource / Dignity Cost)
    AssaultInjury --> [*] : Beating (+Injury, Possible Confiscation)
    SevereRetaliation --> [*] : Severe Injury / Detention / Fatal Escalation
```

---

## 3. AI Behavior Trees

All NPC actors share a lightweight Blackboard + Behavior Tree architecture (implemented as deterministic evaluators in Track A and Godot LimboAI / UE5 Behavior Trees in Track B).

### 3.1 Checkpoint Soldiers (Nigerien Extortionist vs. Libyan Militia)

**Blackboard Keys:** `playerInZone`, `playerInSpotlight`, `bribePaidCfa`, `demandedCfa`, `targetProfile`, `surrenderPosture`, `sackPlacement`, `escalation`, `factionVariant ('nigerien' | 'libyan_militia')`.

```mermaid
flowchart TD
    Root["Selector: Checkpoint Soldier Root"] --> AlertSeq["Sequence: High Escalation (>= 85)"]
    Root --> SearchSeq["Sequence: Active Frisk & Bag Search"]
    Root --> PatrolSeq["Sequence: Perimeter Watch"]

    AlertSeq --> C1{"escalation >= 85\nOR Spotlight Caught?"}
    C1 --> A1["Draw Weapon & Shout Halt"]
    A1 --> A2{"surrenderPosture?"}
    A2 -->|"No"| A3["Strip Search Torso Pocket\n& Inflict Assault Injury"]
    A2 -->|"Yes"| A4["Confiscate Exposed/Sack Electronics\n& Seize Outer Cash"]

    SearchSeq --> C2{"playerInZone?"}
    C2 --> A5["Demand Bribe (5,000-10,000 CFA)\nScaled by targetProfile"]
    A5 --> C3{"factionVariant ==\n'libyan_militia'?"}
    C3 -->|"Yes (Thorough)"| A6["Order 3-Hour Full Unload\nSearch All Sacks"]
    C3 -->|"No (Nigerien Cursory)"| A7{"bribePaid >= demanded\nAND sackPlacement == 'back'?"}
    A7 -->|"Yes"| A8["Cursory Knife Poke\nWave Convoy Through"]
    A7 -->|"No"| A9["Escalate (+45) & Deep Search Sack"]

    PatrolSeq --> A10["Sweep Barrier Sightline\nMonitor Unload Queue"]
```

### 3.2 Patrol Searchlight Detection AI

**Blackboard Keys:** `sweepAngle`, `sweepSpeed`, `coneHalfAngle (Math.PI / 7)`, `playerPos`, `playerPosture`, `sandstormIntensity`, `suspicion (0–100)`.

```mermaid
flowchart TD
    SL_Root["Sequence: Searchlight Tick (dt)"] --> SL_Sweep["Update Sweep Target:\nx = sin(time * sweepSpeed) * 4.5"]
    SL_Sweep --> SL_Check{"Player Within\nSpotlight Cone & Range?"}

    SL_Check -->|"No"| SL_Decay["Decay suspicion (-18 * dt)\nState = CLEAR"]
    SL_Check -->|"Yes"| SL_Vis["Compute Visibility Multiplier:\nPosture (Prone 0.25 / Crouch 0.55 / Stand 1.0)\nx (1 - sandstormIntensity * 0.55)"]
    SL_Vis --> SL_Accum["suspicion += 52 * visMult * dt"]
    SL_Accum --> SL_Thresh{"suspicion >= 100?"}
    SL_Thresh -->|"No"| SL_Warn["Lock Beam Slightly Toward Player\nEmit Audio Tension Cue"]
    SL_Thresh -->|"Yes"| SL_Alarm["BROADCAST: SPOTLIGHT_CAUGHT\nSpike Soldier Escalation (+35)"]
```

### 3.3 Trafficker / Driver Utility AI

Traffickers evaluate four competing utility axes every hub/corridor tick rather than following scripted villainy:

| Utility Axis | Formula / Drivers | Resulting Action |
| :--- | :--- | :--- |
| **Speed & Fuel Margin** | `U_speed = (1 - fuelRatio) * 0.5 + timeBehindSchedule * 0.5` | Drives 140–180 km/h with headlamps off; refuses bathroom stops; triggers **30-second *"Bags, No!"*** luggage ban when overloaded. |
| **Self-Preservation / Bribe Minimization** | `U_betray = checkpointHostility * (1 - syndicateTreaty) * (playerTargetProfile / 100)` | Points rogue soldiers to a migrant's cash to protect his own cut; negotiates with armed desert bandits if route treaty holds. |
| **Syndicate / Broker Pressure** | `U_abandon = connectionMan.distanceDecay / 100` | Past Agadez, stops waiting for stragglers or injured migrants; dumps groups at cheap raid-prone ghettos. |
| **Dominance Enforcement** | `U_force = (1 - groupSolidarity / 100) * migrantDefiance` | Uses whips/slaps when migrants are isolated (`groupSolidarity < threatThreshold`); backs down during unified farm/convoy standoffs. |

### 3.4 Migrant Crowd & Solidarity Dynamics

**Blackboard Keys:** `companions[]`, `groupSolidarity`, `ambientTempC`, `shadeZones[]`, `policeAlert`.

```mermaid
flowchart TD
    MC_Root["Parallel: Migrant Crowd Tick"] --> MC_Shade["Subtree: Thermal & Shade Seeking"]
    MC_Root --> MC_Sol["Subtree: Solidarity & Morale Propagation"]

    MC_Shade --> C_Hot{"ambientTempC >= 38?"}
    C_Hot -->|"Yes"| A_Shade["Query Dynamic Truck/Shrub Shade Polygons\nCluster Inside Shifting Shadow"]
    C_Hot -->|"No"| A_Huddle["Huddle Against Night Wind on Cargo Sacks"]

    MC_Sol --> A_Calc["Compute groupSolidarity =\navg(aliveCompanions.morale * 0.45 + trust * 0.55)"]
    A_Calc --> C_Crisis{"Crisis Active?\n(Slap / Checkpoint / Breakdown)"}
    C_Crisis -->|"groupSolidarity >= 60"| A_Support["Share Water / Brace Player on Rope\nBack Player in Non-Lethal Pushback"]
    C_Crisis -->|"groupSolidarity < 35"| A_Panic["Self-Preservation Mode:\nRefuse Pushback / Risk Pointing Out Player Under Duress"]
```

---

## 4. Audio-Visual Pipeline

### 4.1 3D Desert & Sandstorm Rendering (`src/renderer/saharaScene.ts` → Track B)

| Pipeline Stage | Track A (Three.js 0.170) | Track B (Godot 4 Forward+ / UE5-Lite) |
| :--- | :--- | :--- |
| **Tone Mapping & Color** | `ACESFilmicToneMapping`, `exposure = 1.05`, `devicePixelRatio` capped at `2`. | ACES Filmic with custom stylized ochre/slate LUTs per time-of-day preset. |
| **Procedural Terrain** | `PlaneGeometry(180, 220, 48, 56)` displaced by multi-frequency sine dunes with a flattened central tire track (`Math.abs(x) / 6.5`), z-wrapped for infinite high-speed convoy motion. | Modular heightmap desert chunks + triplanar sand-ripple normal maps and dynamic tire-rut decals. |
| **Diurnal Lighting Presets** | 4 atmospheric states: **Agadez Dusk** (`#281a12` fog, warm `#ff9b54` sun), **Sahara Night** (`#090b10` fog, 650-star sky dome, headlamps off), **Midday 50°C** (`#dcc29b` white-sand glare, `dirLight = 2.4`), **Séguédine Checkpoint** (`#0a0b0d`, sweeping `SpotLight` intensity `14`). | Real-time directional sun/moon rig with baked skylight probes and dynamic moving-shade shadows beneath trucks and shrubs. |
| **Dynamic Sandstorm System** | Driven by `sandstormIntensity (0–1)`: interpolates `FogExp2.density` from `0.028` up to `0.11`, shifts fog/background color toward choking ochre (`#9e7346`), accelerates the 420-particle `dustPoints` stream, and adds lateral camera buffet. | GPU volumetric fog + multi-layer Niagara/GPUParticles3D blowing sand sheets + wind-driven cloth simulation on headwraps and cargo tarps. |
| **Set-Piece Geometry** | Procedural `truckGroup` (Toyota Tundra cab, cargo sacks, yellow 5L kegs, spare-tyre rim seat, hemp rope, hunched companion silhouettes), rushing `thornBranch`, and `checkpointGroup` (striped barrier, guard shack, soldiers). | Stylized low/mid-poly AA meshes with hand-keyed first-person hands gripping the cargo rope, lifting the 5L water keg, and raising hands in Surrender Posture. |

### 4.2 HUD-Less Post-FX Shader Pipeline

Every physiological variable maps directly to a diegetic screen-space effect—never a numerical bar—with an accessibility multiplier (`fxIntensityScale ∈ [0.25, 1.0]`).

| Physiological Driver | Track A Implementation (DOM/CSS) | Track B Shader Pass (GLSL / HLSL) |
| :--- | :--- | :--- |
| **Thermal Stress (`thermalStress`)** | `#fx-heat` radial amber-ochre gradient opacity + sinusoidal camera `heatSway`. | Screen-space **Heat Haze UV Refraction** (scrolling Perlin noise distortion strongest near horizon) + warm highlight bloom. |
| **Wakefulness (`wakefulness`)** | `.eyelid-top` / `.eyelid-bottom` black vignette curtains closing inward + `drowsySway` pitch dip. | Smoothstep **Eyelid Occlusion Mask** + dual-pass Gaussian peripheral blur + micro-sleep fade-to-black pulse below `20%`. |
| **Dehydration (`hydration`)** | Peripheral contrast shift + tinnitus trigger (`stressLevel > 0.55`). | Progressive **Desaturation + Chromatic Aberration** on screen edges + subtle double-vision offset below `25%`. |
| **Sandstorm (`sandstormIntensity`)** | Ochre dust screen tint + increased Three.js `FogExp2` density. | Full-screen **Wind-Driven Grit & Lens-Dust Overlay** + contrast compression. |
| **Injury (`injury`)** | `#fx-blood` crimson edge vignette pulse. | Subtle **Heartbeat Edge Vignette** (desaturated crimson, restrained per PEGI 16 Documentary Restraint). |

### 4.3 Procedural Spatial Web Audio → FMOD / Wwise Migration

#### Track A Node Graph (`src/audio/soundscape.ts`)
- **Desert Wind & Sandstorm:** 2-second looped white noise buffer → `BiquadFilterNode` (`bandpass`, `340 Hz`, `Q = 1.4`) → `windGain` (`0.03 + windLevel * 0.24`, surging frequency & gain during sandstorms).
- **Toyota Tundra Engine:** `OscillatorNode` (`sawtooth`, `38–90 Hz` mapped to `engineSpeed`) → `lowpass` (`140 Hz`) → `engineGain` (`0–0.22`).
- **Dehydration / Stress Tinnitus:** `OscillatorNode` (`sine`, `2650 Hz`) → `tinnitusGain` (active only when `stressLevel > 0.55`, capped at `0.06` and independently mutable via accessibility toggle).
- **Procedural One-Shot Cues:** `thorn` (sawtooth drop `190→55 Hz`), `dig` (triangle thud `110→48 Hz`), `breath` (sine sigh `220→160 Hz`), `water` (sine pour `420→640 Hz`), `coin` (sine clink `880→1180 Hz`), `alert` (square pulse `150→125 Hz`).

#### Track B Migration Mapping (FMOD Studio / Wwise)

| Track A Parameter / Cue | FMOD / Wwise Event or RTPC | Spatialization & Mixing Notes |
| :--- | :--- | :--- |
| `windLevel` + `sandstormIntensity` | `RTPC_DesertWind` + `RTPC_Sandstorm` | Multi-layer ambisonic Sahara wind beds; dynamic low-pass occlusion when ducking behind cargo sacks or inside hub compounds. |
| `engineSpeed` | `event:/Vehicles/Tundra_Engine` (`RTPC_RPM`) | 3D emitter anchored at truck cab (`z = -2.6`) with suspension rattle layers and distant muffled Arabic cab radio. |
| `stressLevel` | `RTPC_PhysioStress` | Drives subtle heartbeat LPF pulse and optional tinnitus bus (routed to a dedicated `VCA_Accessibility_Tinnitus` channel). |
| `searchlightSweep` / Soldiers | `event:/Checkpoint/Soldier_Bark`, `Spotlight_Hum` | True 3D HRTF spatial emitters so players can track patrolling soldiers and approaching headlights by ear in pitch darkness. |
| Dialogue & Testimonies | `event:/VO/{Act}/{Dialect}/{LineId}` | Spatialized voices in **Nigerian Pidgin, Hausa, Yoruba, French, and Libyan Arabic** with distance attenuation and compound courtyard convolution reverb. Off-screen sensitive testimonies use distant, muffled architectural occlusion strictly adhering to Documentary Restraint. |
