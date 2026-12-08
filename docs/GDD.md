# Project "47 Days" — Full Game Design Document (GDD)

> **Version:** 1.0 (Production Lock)  
> **Genre:** Narrative Survival Simulation / Systemic Stealth-Traversal (Zero-Combat)  
> **Production Scope:** Stylized / AA Indie Vertical Slice (3–6 Months, 1–4 Devs) → AA Campaign  
> **World Structure:** Hub-and-Corridor Hybrid (*The Last of Us* / *Metro Exodus* pacing)  
> **Target Rating & Tone:** PEGI 16 / ESRB M — *Documentary Restraint*  
> **Investigative Foundation:** Grounded in Fisayo Soyombo's 47-day undercover Foundation for Investigative Journalism (FIJ) reports across the Nigeria–Niger–Libya–Mediterranean corridor.

---

## 1. High Concept & Locked Design Pillars

**Project "47 Days"** is a first-person / over-the-shoulder survival and stealth-traversal simulation depicting the asymmetric reality of irregular trans-Saharan migration. You do not command vehicles, wield firearms, or clear outposts. You survive *inside* a predatory logistics machine run by brokers, traffickers, militias, and checkpoints—carving out micro-agency through **concealment, physiological discipline, spatial evasion, social reading, and migrant solidarity**.

### Locked `/grill-me` Design Decisions

| Pillar | Locked Specification | Design Impact |
| :--- | :--- | :--- |
| **Production Reality** | **Stylized / AA Indie (3–6 Month Vertical Slice)** | Proven first via a browser-playable TypeScript + Three.js slice (`src/`), then ported to Godot 4 or UE5-lite. High-craft silhouettes, warm ochre lighting, and spatial soundscape over uncanny-valley photorealism. |
| **World Structure** | **Hub-and-Corridor Hybrid** | 5–6 compact, densely simulated systemic hubs (Kano, Agadez, Madama, Al Gatrun, Sabha, Ghut Shaal) connected by 5 tightly authored, high-tension traversal set-pieces. |
| **Dual-Mode Protagonist** | **1. Genuine Migrant (Primary)** & **2. Undercover Journalist (Documentary Mode)** | Shared world graph. **Migrant Mode** starts with either family savings or predatory *Pusher* debt and has no emergency extraction. **Journalist Mode** adds a compact satellite GPS tracker (`gpsTracker`), covert documentation stakes, and a Cairo witness-extraction ending—if cover holds. |
| **Combat vs. Vulnerability** | **Improvised Non-Lethal Self-Defense Only** | Zero gunplay, zero weapon inventory. Rare, desperate non-lethal pushback (refusing a slap, grabbing a stick on a forced-labour farm, breaking a *tranke* grab) runs through the **Resistance & Retaliation Threshold** system. |
| **Ethical Guardrails** | **Documentary Restraint (PEGI 16 / ESRB M)** | Visceral depiction of heat, dehydration, exhaustion, and extortion; **strictly off-screen** handling of sexual violence, underage trafficking, and torture (testimony, distant audio, and aftermath only). Includes content advisory and granular sensory/trigger toggles. |
| **Interface Philosophy** | **HUD-Less Diegetic Feedback** | No arcade health/stamina bars or minimaps. Physical state is read via visual distortion (heat haze, eyelid droop, blood vignette, dust occlusion), procedural audio (tinnitus, breathing, wind), and an on-demand **Physical Check Drawer** (`Tab`). |

---

## 2. Core Gameplay Loops

Project "47 Days" operates on a nested **Hub → Corridor → Checkpoint/Hazard → Debrief** macro-loop governed by four tightly coupled simulation systems.

### 2.1 Survival & Physiology Loop (`src/sim/physiology.ts`)

Every desert leg is an attrition equation across **hydration, stamina, thermal load, sandstorm exposure, wakefulness, injury, and illness**.

| Variable | Range / Unit | Simulation Rules & Real-World Basis | Diegetic Feedback |
| :--- | :--- | :--- | :--- |
| **Hydration** | `0–100` | Drains continuously from base metabolism (`0.18/s`), heat factor (`(ambientTempC - 30) / 20`), lack of shade (`1.0×` vs `0.35×` in shade), missing headwrap (`1.35×`), exertion (`+0.65×`), and sandstorm exposure. At `0`, player collapses. | Dry-mouth audio cues, cracked-lips status in Physical Check, progressive vision narrowing & tinnitus above `55%` stress. |
| **5L Water Keg** | `0.0–5.0 L` | Drinking `0.5 L` restores `+21` hydration and `-8` thermal stress (`drinkFromKeg`). Sharing `0.75 L` with penniless companions (Samuel & Bamidele) during breakdowns trades personal survival margin for critical `groupSolidarity`. | Audible slosh weight in Physical Check (*"Heavy slosh"*, *"Light in your hands"*, *"Nearly hollow"*). |
| **Stamina** | `0–100` | Drains during spatial movement, sprinting across checkpoint perimeters, hauling the `12.5 kg` garri sack, bare-hand quicksand excavation (`"Aya Aya!"`), and pushing through sandstorms. Recovers slowly when stationary or shaded; recovery halves when `hydration < 35`. | Heavy labored breathing, shortened stride/camera bob, sluggish movement when exhausted (`stamina < 15`). |
| **Thermal Load** | `8°C–50°C` ambient; `0–100` `thermalStress` | Diurnal swing from freezing desert nights (`8–14°C`) to blistering white-sand midday (`45–50°C`). Rises above `36°C` outside shade; cools in shade (`-0.7/s`) or night air (`-0.45/s`). Losing your turban/headwrap to acacia thorns adds a `1.35×` penalty. Dynamic shade geometry shifts beneath parked trucks and sparse shrubs. | Amber-ochre radial heat shimmer (`#fx-heat`), camera heat-sway, scalding rim warnings. |
| **Sandstorm Hazard** | `sandstormIntensity` (`0.0–1.0`) | Dynamic Sahara dust surge during desert transit. Multiplies Three.js exponential fog density, shifts atmosphere to choking ochre dust, accelerates dust particles, increases camera buffet, surges bandpass wind audio, and adds extra stamina + hydration drain (worsened if `headwrapIntact === false`). | Choking dust screen occlusion, roaring wind, near-zero horizon visibility. |
| **Wakefulness** | `0–100` | During night convoys (`140–180 km/h` atop overloaded Toyota Tundras), wakefulness drains at `(1.65 + (100 - hydration) * 0.015)/s`. Player must trigger **"20 Reasons to Stay Alive"** (`Space` / button) to recite an anchor memory (`+22` wakefulness). Reaching `0` causes micro-sleep and a fatal fall from the truck (`fallenFromTruck = true`). | Closing upper/lower eyelid bars (`.eyelid-top`, `.eyelid-bottom`), drowsy camera dip and sway. |
| **Injury & Illness** | `0–100` each | Acacia thorn strikes inflict `+22` injury, strip `headwrapIntact`, and jolt wakefulness (`+12` adrenaline). Drinking from Toret's **Shared Single Cup** (`drinkSharedCup`) restores `+24` hydration without spending keg water, but adds `+28` `illnessRisk`. | Crimson edge vignette (`#fx-blood`), nausea sway, stamina cap reduction. |
| **Diet Rationing & Physical Decay** | Campaign-long | Eating heavy meals restores stamina faster but raises **Digestive Urgency** (drivers refuse bathroom stops). Surviving on dry bread/garri causes progressive **Weight Loss**, lowering carry capacity and forcing micro-actions (hitching up beltless trousers mid-sprint). | Physical Check posture notes, slipping-trouser stumble cues in Act III treks. |

---

### 2.2 Economy, Bribery & Layered Concealment Loop (`src/sim/concealment.ts`, `src/sim/factions.ts`)

Wealth in the corridor is **physical, illiquid, and dangerous to display**.

#### Multi-Currency Exchange & Friction
- **Three Currencies:** `NGN` (Nigerian Naira), `CFA` (West African CFA Franc, `1 CFA ≈ 3 NGN`), and `LYD` (Libyan Dinar, `1 LYD ≈ 172.4 NGN`).
- **Hub Conversion Penalties:** Entering Niger without `CFA` or Libya without `LYD` forces predatory black-market swaps or fatal inability to pay checkpoint extortion (`5,000–10,000 CFA/head` in Niger; `1,350–1,450 LYD` detention exit fees in Tripoli).
- **Unbanked Vulnerability:** Undocumented migrants in Libya cannot hold bank accounts; carrying cash makes you a robbery target, while relying on informal mobile transfers exposes you to intermediary skimming.
- **Predatory Upsells & Debt Bondage:**
  - *Fake Front Seat:* Brokers in Agadez demand `40,000 CFA` (`payFakeFrontSeat`) for a cab seat that does not exist—leaving the player on the spare tyre rim anyway.
  - *Pusher Debt Path (Migrant Mode):* Lower upfront cash requirement, but unlocks a compounding **Predatory Debt Ledger** in Libya (18 months promised → 2–3 years of coerced labour).

#### Layered Physical Concealment
Players distribute cash (`cfa`, `lyd`) and key items (`phone`, `passport`, and `gpsTracker` in Journalist Mode) across **three physical slots**:

| Slot | Capacity & Trade-Off | Search Vulnerability |
| :--- | :--- | :--- |
| **`outerPocket` (Decoy Pocket)** | Instant access for bribes; zero weight penalty. | **Always spotted** in any frisk. Must hold `≥ 5,000 CFA` decoy cash—an empty outer pocket spikes soldier suspicion (`+20` Target Profile) and triggers deeper searches. |
| **`torsoPocket` (Tailored Inner Lining)** | Stitched inside shirt/trousers; survives casual pat-downs and cursory checkpoint frisks. | Vulnerable **only** to strip searches / high escalation (`escalation >= 85`). |
| **`garriSack` (12.5 kg Food Sack)** | Conceals bulky electronics (`phone`, `gpsTracker`) inside empty Milo/Peak milk sachets buried in garri. | Survives cursory knife-pierce searches **if placed at the back of the unload line** (`sackPlacement === 'back'`). Compromised if placed in `'front'`, if underpaying a bribe, or lost entirely during a **"Bags, No!"** abandonment. Imposes heavy stamina drain on foot treks. |

#### Anti-Ostentation Rule (`calculateTargetProfile`)
Base Target Profile starts at `15/100`:
- Wearing a belt, watch, or jewelry (`hasBeltOrWatch`): `+25`
- Each exposed item (`phone`, `passport`, `gpsTracker`) in `outerPocket`: `+25`
- Carrying `< 5,000 CFA` decoy cash in `outerPocket`: `+20`

High Target Profile draws immediate soldier scrutiny, higher extortion demands, and predatory phone-buyers at Lapei.

#### The 30-Second Triage (*"Bags, No!"*)
At chaotic handoffs (e.g., Al Gatrun → Sabha saloon car boarding), impatient drivers ban all luggage. A live **30-second triage timer** forces the player to physically rummage spilled sacks, choosing which 2–3 items/cash stacks fit into pockets while opportunistic locals close in on abandoned gear.

#### Connection-Man Distance Decay & Photo-Verification
- **Distance-Decay Curve (`advanceConnectionManDecay`):** Your broker (e.g., Alhaji Buzu in Agadez) starts at `55%` responsiveness. As `legProgress` advances from `0.0` (Agadez) to `1.0` (deep Sahara / Libyan border), `distanceDecay` climbs to `85%` and `responsiveness` collapses toward `5%`. Past his home hub, **your arrest or death saves him onward transfer fees**.
- **Counter-Play:** Spend scarce *wee-fee* (Wi-Fi) credit to rally external pressure from home, or **double-spend** with a local fixer (e.g., Umar in Sabha) to bypass a raid-prone ghetto.
- **Photo-Verification vs. *Tranke* Traps:** Legitimate handoff drivers must show the registration photo taken in Kano. Boarding a ride without photo proof triggers a *tranke* abduction/ransom loop.

---

### 2.3 Stealth, Detection & Improvised Non-Lethal Resistance (`src/sim/resistance.ts`)

#### Spatial Stealth & Evasion
Because the protagonist is unarmed, survival relies on **posture, sightlines, and timing**:
1. **Séguédine Checkpoint Perimeter (Chapter 1 Playable 3D Stealth):** Move spatially across the dark desert perimeter (`WASD` / Arrow Keys / tactile controls) while managing `stamina`. Choose between:
   - Approaching the officer to **Negotiate / Bribe** (using **Surrender Protocol**: hands raised, lowered gaze, calm bluffing like *"Powerbank with GPS"*).
   - Hauling the `12.5 kg` garri sack to the **Back-of-Line Cover Zone** while staying outside the sweeping searchlight cone and soldier vision range.
   - Attempting a **Stealth Bypass** around the perimeter dunes—getting caught inside the sweeping spotlight spikes detection and soldier escalation.
2. ***"Konza!"* Highway Stealth (Act III):** Crammed inside a speeding saloon car, drop head below window sightlines on the driver's scream while managing neck strain and panicking passengers.
3. **20 km Night Desert Treks (Act III):** Drop prone in quicksand whenever distant highway headlights or binocular patrols sweep the dunes; decide whether to slow down to carry a collapsing companion.
4. **Tripoli Urban Disguise (Act IV):** Breath-control stillness beneath plastic tables and water containers inside a moving commercial truck; wearing paint-stained work clothes as social camouflage.

#### Improvised Non-Lethal Resistance & Retaliation Threshold
No firearms, no melee combo system. Rare physical pushback (e.g., refusing a trafficker's slap in Mite/quicksand, refusing unpaid forced farm labour in Braq, breaking a *tranke* grab) is resolved deterministically by comparing **Collective Solidarity** against the **Threat Threshold**:

- **Inputs:**
  - `groupSolidarity (0–100)`: Derived from companion `morale`, `trust`, and prior solidarity actions (sharing water at breakdown, bailing out Samuel & Bamidele at Séguédine).
  - `aggressorArmed (boolean)`: Unarmed trafficker/driver (`baseThreshold = 45`) vs. armed militia/soldier (`baseThreshold = 82`).
  - `witnessCount (int)`: Crowded public hubs or 20-migrant farm crews lower unilateral retaliation risk; isolated night tracks raise it.
  - `playerPosture ('comply' | 'stall' | 'pushback')`.
- **Outcomes:**
  1. **`dignity_victory`** (`pushback` & `groupSolidarity >= threatThreshold`): The group closes ranks; the trafficker backs down, halting abuse or forced labour and boosting companion morale/trust.
  2. **`deescalated`** (`comply` or `stall` with low escalation): Survives intact at the cost of cash, labour, or humiliation.
  3. **`assault_injury`** (`pushback` & `groupSolidarity` within `15` points below threshold, or unarmed aggressor): Retaliatory beating (`+25–40` injury), possible item confiscation, morale shock.
  4. **`severe_retaliation`** (`pushback` solo against armed militia/soldier far below threshold): Severe beating, detention/ransom loop, or lethal escalation.

---

### 2.4 Convoy & Open-Sea Physics

| Traversal Set-Piece | Physical Model & Player Controls | Failure / Attrition Mechanics |
| :--- | :--- | :--- |
| **Night Bush Motorcycle (Act I)** | High-speed lateral lean & pillion grip balance over rocky swamps and mud ruts in near-total darkness. | Losing balance throws passenger into brush (`+injury`, dropped gear). |
| **Overloaded Toyota Tundra (Act II)** | `140–180 km/h` desert track with headlamps off. Sinusoidal suspension jolts (`sin(t * 24) * speedFactor * 0.055`), roll sway, spare-tyre rim seating. Player ducks (`S` / `ArrowDown`) under encroaching acacia thorns while reciting *20 Reasons* (`Space`). | Missed thorn duck tears off headwrap (`headwrapIntact = false`, `+22` injury). `wakefulness === 0` triggers fatal fall. |
| **Mud & Quicksand (*"Aya Aya!"*)** | Tyre bogging physics; synchronized bare-hand excavation (`Space` / tap) consuming `stamina` and `hydration` while traffickers jeer. Includes a **non-lethal pushback** opportunity when a trafficker strikes a companion. | Slow excavation prolongs heat/cold exposure and triggers trafficker hostility. |
| **Midday Breakdown (50°C)** | Stationary truck in shadeless white sand; shrinking under-chassis shade zone. Player balances crouching in shade vs. conserving/sharing the 5L water keg. | Leaving shade spikes `thermalStress`; withholding water lowers `groupSolidarity`. |
| **Mediterranean Boat (Act IV)** | Overcrowded 70-person inflatable/wooden vessel in night swells. Buoyancy & roll balance, water-ingress bailing rhythm (drains `stamina`), engine stall restarts, and Coast Guard spotlight evasion vs. surrender (which feeds back into the Libyan *Ganapoli* detention-ransom cycle). | Capsizing / hypothermia / interception; moral triage when non-swimmers lose grip in dark water. |

---

## 3. Mission Flowcharts

### 3.1 Four-Act Campaign Flowchart

```mermaid
flowchart TD
    Start["Mode Select:\nGenuine Migrant vs. Undercover Journalist"] --> Act1

    subgraph Act1["Act I: Departure & The Waiting Machine (Days 1–21)"]
        A1_Kano["Hub: Kano Compound\nPhoto-ID, Captive Economy, Packing"] --> A1_Bush["Corridor: Night Bush Bikes\nKano -> Magaria Border Bypass"]
        A1_Bush --> A1_Magaria["Hub: Magaria -> Chicken-Cage Bus\nCFA Exchange, Thermal Phone Throttling"]
        A1_Magaria --> A1_Agadez["Hub: Agadez / Tchirozerine\nGarri Concealment, Fake Front Seat Trap"]
    end

    Act1 -->|"Motor Don Come!"| Act2

    subgraph Act2["Act II: The Nigerien Sahara (Days 22–29)"]
        A2_Convoy["Corridor: Tundra Night Convoy\n160 km/h, 20 Reasons, Thorns, Sandstorm"] --> A2_Stops["Set-Pieces: Quicksand & Breakdown\nToret Shared Cup, Mite Pushback"]
        A2_Stops --> A2_Lapei["Crossroads: Lapei\nReturnee Testimony & IOM Signpost"]
        A2_Lapei -->|"Choose Voluntary Return"| End_IOM["Ending: IOM Voluntary Return\nSafe Exit, Debt/Mission Unresolved"]
        A2_Lapei -->|"Press North"| A2_Seg["Checkpoint: Seguedine\nSpatial Stealth / Bribe / Companion Bailout"]
        A2_Seg --> A2_Madama["Hub: Madama Frontier Fort\nTundra-to-Hilux Swap, Stranded Survivors"]
    end

    Act2 -->|"4-Hilux Border Run"| Act3

    subgraph Act3["Act III: Deep Libya & The Death Treks (Days 30–40)"]
        A3_Libya["Corridor: Libyan Desert\nHaftar Militias, Desert Bandits, Driver Betrayal"] --> A3_Gatrun["Hub: Al Gatrun Park & Garage\nShifting Shade, Tranke Abduction Trap"]
        A3_Gatrun -->|"Fail Photo-Check"| Det_Tranke["Detention Loop: Tranke Ransom\nBribe / Escape / Solidarity"]
        Det_Tranke --> A3_Gatrun
        A3_Gatrun -->|"Verified Driver"| A3_Treks["Corridor: Konza! & 20 km Treks\nHeadlight Prone Stealth, 30s Bags-No Triage"]
        A3_Treks --> A3_Sabha["Hub: Sabha (Umar's Lodge)\nConnection-Man Collapse, Raid Evasion"]
        A3_Sabha --> A3_Braq["Set-Piece: Braq Smuggling Farm\nCollective Resistance Threshold Standoff"]
    end

    Act3 -->|"Hilux Cab Cram"| Act4

    subgraph Act4["Act IV: Tripoli & The Mediterranean (Days 41–47)"]
        A4_Tripoli["Hub: Ghut Shaal / Janzur\n1,450 LYD Exit Fee, Disguise Truck Stealth"] --> A4_Branch{"Protagonist Mode\n& Final Choice"}
        A4_Branch -->|"Journalist Mode:\nCover Intact"| End_Cairo["Ending: Cairo Witness Extraction\nPublish 47-Day Investigation"]
        A4_Branch -->|"Board Coastal Boat"| A4_Sea["Corridor: Mediterranean Crossing\n70-Person Boat Physics, Bailing, Spotlights"]
        A4_Sea -->|"Coast Guard Interception"| End_Ganapoli["Ending: Ganapoli Detention Cycle\nReturn to Ransom / Forced Labour"]
        A4_Sea -->|"Survive Swells"| End_Sea["Ending: Open-Sea Rescue / Arrival\nBittersweet Survival & Witness"]
    end
```

### 3.2 Chapter 1 Vertical Slice Flowchart (Playable Build)

```mermaid
flowchart TD
    Title["Title Screen\nSelect Mode: Migrant / Journalist\nContent Advisory & Audio Init"] --> Prep

    Prep["Scene 1: Agadez Prep (Day 21, 39°C)\nDistribute CFA/LYD & Items across 3 Slots\nOptional 40,000 CFA Fake Front Seat Trap"] --> Convoy

    Convoy["Scene 2: Night Tundra Convoy (Day 22, 14°C)\n160 km/h Spare-Tyre Ride\nSpace: 20 Reasons | S/Down: Duck Acacia Thorns"] --> Storm

    Storm["Dynamic Hazard: Sahara Sandstorm Surge\nFog & Ochre Dust Spike, Wind Audio Surge\nElevated Stamina & Hydration Drain"] --> ConvoyCheck{"Wakefulness > 0?"}

    ConvoyCheck -->|"No (Micro-Sleep)"| FailFall["Outcome: Fallen From Truck\nImmediate Debrief"]
    ConvoyCheck -->|"Yes"| Quicksand

    Quicksand["Scene 3: Quicksand Recovery ('Aya Aya!')\nRhythmic Digging (Drains Stamina/Hydration)\nTrafficker Slap -> Non-Lethal Pushback Choice"] --> Breakdown

    Breakdown["Scene 4: Midday Breakdown (Day 23, 50°C)\nShade Management vs. Thermal Stress\nChoice: Share 5L Keg with Samuel & Bamidele\nor Conserve / Toret Shared Cup Risk"] --> Checkpoint

    Checkpoint["Scene 5: Seguedine Checkpoint (Night)\n3D Spatial Movement (WASD / Tactile)\nEvade Sweeping Searchlight Cone"] --> CpChoice{"Player Tactical Approach"}

    CpChoice -->|"Stealth Bypass"| CpStealth["Navigate Perimeter Dunes\nZero Bribe if Unspotted;\nSpotlight Catch -> High Escalation"]
    CpChoice -->|"Haul Sack & Negotiate"| CpNegotiate["Place Garri Sack (Front vs. Back)\nSurrender Posture + Bribe (CFA)\nOptional Bailout for Samuel & Bamidele"]

    CpStealth --> Debrief
    CpNegotiate --> Debrief

    Debrief["Scene 6: Chapter 1 Field Debrief\nSurvival Telemetry, Companion Fates,\nConnection-Man Decay, Full Field Journal"]
```

---

## 4. UI / UX Wireframes (HUD-Less Documentary Aesthetic)

### 4.1 HUD-Less Diegetic Viewport Overlay

No persistent health bars, stamina meters, or minimaps. Only a restrained documentary dateline at top-left, tactile utility buttons at top-right, and full-screen physiological distortion layers.

```text
+------------------------------------------------------------------------------+
| [DAY 22 · NIGERIEN SAHARA · 14°C]         [AUDIO: ON]  [PHYSICAL CHECK (TAB)]|
|------------------------------------------------------------------------------|
|  ░░░░░░░░░░░░░░░░░  (Eyelid-Droop Vignette: Top Bar)  ░░░░░░░░░░░░░░░░░░░░░  |
|                                                                              |
|   ~ ~ ~  (Heat Shimmer / Sandstorm Ochre Dust / Blood Edge Vignette)  ~ ~ ~  |
|                                                                              |
|                        [ 3D THREE.JS SAHARA VIEWPORT ]                       |
|                   (Toyota Tundra Bed / Acacia Thorns / Dunes)                |
|                                                                              |
|                                                                              |
|  +------------------------------------------------------------------------+  |
|  | "13. Tighten your knuckles on the hemp rope until the pain wakes you." |  |
|  |   [ SPACE: RECITE REASON ]    [ HOLD S / DOWN: DUCK THORNS ]           |  |
|  +------------------------------------------------------------------------+  |
|  ░░░░░░░░░░░░░░░░ (Eyelid-Droop Vignette: Bottom Bar) ░░░░░░░░░░░░░░░░░░░░░  |
+------------------------------------------------------------------------------+
```

### 4.2 The Physical Check Drawer (`Tab` / Tactile Overlay)

Replaces traditional HUD bars with grounded, physical self-assessment text and direct water-keg rationing.

```text
+-------------------------------------------------------+
|  PHYSICAL CHECK & BELONGINGS                    [ X ] |
+-------------------------------------------------------+
|  BODY & WATER KEG                                     |
|  • Condition: Cracked lips, dizziness rising in heat. |
|  • Stamina:   Breathing heavy; shoulders burning.     |
|  • 5L Keg:    Light in your hands (~2.5L remaining)   |
|  • Headwrap:  Intact (shielding sun & sandstorm dust) |
|  [ DRINK 0.5L FROM KEG ]                              |
+-------------------------------------------------------+
|  CASH & LAYERED CONCEALMENT                           |
|  Total: 70,000 CFA · 124 LYD  | Target Profile: LOW   |
|  • Outer Pocket (Decoy):    15,000 CFA                |
|  • Tailored Torso Pocket:   35,000 CFA · 60 LYD       |
|  • 12.5 kg Garri Sack:      20,000 CFA · 64 LYD       |
|  • Smartphone:    Hidden in 12.5 kg Garri Sack        |
|  • Passport:      Hidden in Tailored Torso Pocket     |
|  • GPS Tracker:   Hidden in 12.5 kg Garri Sack [DOC]  |
+-------------------------------------------------------+
|  CONNECTION MAN                                       |
|  Alhaji Buzu (Agadez)                                 |
|  Responsiveness: 28% · Distance Decay: 45%            |
+-------------------------------------------------------+
|  COMPANIONS ON THE TUNDRA                             |
|  • Austin (Edo, 35)      — 4.0L water · Morale Steady |
|  • Samuel (Akure, 30)    — No water keg · Strained    |
|  • Bamidele (Akure, 25)  — No water keg · Strained    |
|  • Oumarou (Niger, 22)   — 2.5L water · Watchful      |
+-------------------------------------------------------+
```

### 4.3 Layered Concealment & 30-Second *"Bags, No!"* Triage

Used during Agadez pre-departure packing (untimed) and Act III chaotic saloon-car handoffs (30-second countdown).

```text
+------------------------------------------------------------------------------+
|  CONCEALMENT PREP — AGADEZ GARAGE                 [ TARGET PROFILE: 15/100 ] |
|  (In Act III "Bags, No!": [ 00:24 REMAINING — LOCALS CLOSING IN ])           |
+------------------------------------------------------------------------------+
|  [1. OUTER POCKET (DECOY)]     [2. TAILORED TORSO]     [3. 12.5kg GARRI SACK]|
|  Cash:  15,000 CFA             Cash:  35,000 CFA       Cash:  20,000 CFA     |
|         0 LYD                         60 LYD                  64 LYD         |
|  Items: (Empty - Safe)         Items: [Passport]       Items: [Smartphone]   |
|                                                               [GPS Tracker]  |
|  Risk: Always frisked.         Risk: Safe unless       Risk: Safe at back    |
|  Keep >=5,000 CFA decoy.       escalation >= 85.       of line; heavy haul.  |
+------------------------------------------------------------------------------+
|  QUICK ACTIONS:                                                              |
|  [ Move 5,000 CFA: Garri -> Outer ]   [ Move Phone: Garri <-> Torso ]        |
|  [ Remove Watch/Belt (Anti-Ostentation) ]   [ Board Tundra Convoy -> ]       |
+------------------------------------------------------------------------------+
```

### 4.4 Séguédine Checkpoint Interaction & Spatial Stealth Overlay

Combines live 3D spatial movement (evading the sweeping searchlight) with diegetic tactical prompts.

```text
+------------------------------------------------------------------------------+
| [DAY 24 · SÉGUÉDINE CHECKPOINT · 12°C]    [AUDIO: ON]  [PHYSICAL CHECK (TAB)]|
+------------------------------------------------------------------------------+
|                                                                              |
|        [ GUARD SHACK ]            \   SEARCHLIGHT   /                        |
|                                    \     CONE      /                         |
|         (Soldier A)                 \   SWEEPING  /       (Soldier B)        |
|    =======[ BARRIER ]================\===========/==================         |
|                                                                              |
|      [ BACK-OF-LINE COVER ]          ( PLAYER )          [ DUNE BYPASS ]     |
|        (Drop Garri Sack)            WASD / Arrows         (Stealth Exit)     |
|                                                                              |
+------------------------------------------------------------------------------+
|  SÉGUÉDINE MILITARY POST — SPOTLIGHT STATUS: CLEAR   |   STAMINA: STEADY     |
|  Move: [W][A][S][D] or [UP][LEFT][DOWN][RIGHT]                               |
|  Context Actions (when in zone):                                             |
|  [ RAISE HANDS: SURRENDER POSTURE ]  [ PAY 10,000 CFA BRIBE ]                |
|  [ BAIL OUT SAMUEL & BAMIDELE (+10,000 CFA) ]  [ ATTEMPT DUNE BYPASS ]       |
+------------------------------------------------------------------------------+
```

---

## 5. Accessibility, Ethics & Documentary Restraint Compliance

1. **Mandatory Pre-Game Content Advisory:** Displayed on the Title screen before mode selection, clearly stating the real-world FIJ investigative origins and themes of heat exposure, dehydration, extortion, and detention.
2. **Granular Sensory & Trigger Toggles:**
   - **Tinnitus Audio Cap:** Allows muting the `2650 Hz` dehydration drone independently of ambient wind/voice.
   - **Vignette / Eyelid-Droop Intensity:** Scales visual constriction for players sensitive to claustrophobic overlays.
   - **Testimony Skip:** Allows skipping optional audio/text survivor testimonies (e.g., Madama/Al Gatrun) without gameplay penalty.
3. **Off-Screen Restraint Audit:** Sexual violence, underage trafficking, and physical torture are **never** visually depicted or rendered as interactive gameplay; they exist strictly as restrained, off-screen testimony and documentary aftermath.
4. **Attribution:** Prominent credit to Fisayo Soyombo and the Foundation for Investigative Journalism (FIJ), with anonymized composite character names where appropriate.
