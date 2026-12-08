# Project "47 Days" (Working Title)

> A grounded, high-fidelity narrative action-survival game depicting the irregular migration corridor from Sub-Saharan Africa, across the Sahara Desert, through Libya, and toward Europe via the Mediterranean Sea.

## Vision & Creative Pillars

1. **Systemic World Simulation (*GTA VI* benchmark):** Dense, living transit hubs and border towns where smuggling economies, corrupt security forces, rival syndicates, and fellow migrants operate on persistent schedules and incentives.
2. **Visceral Survival & Cinematic Tension (*Call of Duty* / *This War of Mine* benchmark):** First-person and over-the-shoulder set-pieces—nighttime border runs, 140–180 km/h dark-headlamp desert convoys, quicksand vehicle recoveries, police evasion treks, and open-sea emergencies—driven by sensory immersion, stealth, and split-second moral decisions rather than arcade gunplay.
3. **Investigative & Ethical Grounding:** Built directly from primary undercover journalism, treating human suffering with documentary gravity. No gratuitous exploitation, no "action-hero" glorification—every mechanic reflects real systemic pressures.

## Primary Investigative Source Material

All world-building, economics, terminology, and systemic mechanics are grounded in the 2026 Foundation for Investigative Journalism (FIJ) undercover investigation by **'Fisayo Soyombo**, who spent **47 days** (May 22 – July 7, 2026) travelling undercover from Kano, Nigeria to Tripoli, Libya:

1. [Investigative Journalist 'Fisayo Soyombo Spent 47 Days in the Desert. He Returned With 47 Desserts](https://fij.ng/article/investigative-journalist-fisayo-soyombo-spent-47-days-in-the-desert-he-returned-with-47-desserts/)
2. [UNDERCOVER: Europe Through the Sahara Desert and the Mediterranean Sea (I)](https://fij.ng/article/undercover-europe-through-the-sahara-desert-and-the-mediterranean-sea-i/)
3. [UNDERCOVER: Europe Through the Sahara Desert and the Mediterranean Sea (II)](https://fij.ng/article/undercover-europe-through-the-sahara-desert-and-the-mediterranean-sea-ii/)
4. [UNDERCOVER: Europe Through the Sahara Desert and the Mediterranean Sea (III)](https://fij.ng/article/undercover-europe-through-the-sahara-desert-and-the-mediterranean-sea-iii/)

## Corridor Overview

```
[Kano, Nigeria] ──(car + night bush bikes)──> [Magaria, Zinder]
       ──(chicken minibus)──> [Agadez / Tchirozerine]
       ──(overloaded Tundra convoy)──> [Toret] ──> [Emzig'ghar] ──> [Mite]
       ──> [Lapei] ──> [Séguédine ("Sigidim")] ──> [Madama (Niger-Libya Border)]
       ──(Hilux swap)──> [Al Gatrun, Libya]
       ──(saloon car + 10-20km desert foot treks)──> [Sabha / Mashia Shabia]
       ──(8-in-3-seat Hilux)──> [Braq (Farm)] ──> [Ash Shwayrif]
       ──(commercial truck disguise)──> [Ghut Shaal / Janzur / Tripoli]
       ──> [Mediterranean Coast / Open Sea]
```

## Design Bible Index

| Document | Scope |
| :--- | :--- |
| [`docs/01_INVESTIGATIVE_SYNTHESIS.md`](docs/01_INVESTIGATIVE_SYNTHESIS.md) | Factual synthesis of the 4 FIJ reports: 47-day timeline, economic ledger, trafficking network anatomy, vernacular glossary, and systemic realities. |
| [`docs/02_WORLD_AND_ROUTE_BIBLE.md`](docs/02_WORLD_AND_ROUTE_BIBLE.md) | Hub-by-hub world simulation bible from Kano to the Mediterranean: geography, ambient AI ecosystems, factions, economies, and environmental hazards. |
| [`docs/03_SYSTEMS_AND_MECHANICS.md`](docs/03_SYSTEMS_AND_MECHANICS.md) | Core gameplay loops: Connection Man trust/abandonment network, concealment & multi-currency economy, physiological survival, cinematic set-pieces, and emergent AI. |
| [`docs/04_NARRATIVE_CHARACTERS_AND_ETHICS.md`](docs/04_NARRATIVE_CHARACTERS_AND_ETHICS.md) | Narrative arc, branching outcomes, grounded character archetypes, and the Ethical & Documentary Grounding Charter. |

## Repository Status

- **Phase 0 (Complete):** Investigative ingestion, synthesis, and foundational World/Narrative/Mechanics Bible (`docs/`).
- **Phase 1 (Complete):** Engine-agnostic TypeScript simulation core (`src/sim/`) with Vitest unit suite (`tests/sim.test.ts`).
- **Phase 2 (Complete):** Playable 3D WebGL Vertical Slice — **Chapter 1: Agadez to Séguédine** (`src/renderer/saharaScene.ts`, `src/audio/soundscape.ts`, `src/main.ts`).
- **Phase 3 (Next):** Expand Acts I–IV event graphs, build *Chapter 2: Al Gatrun & The 20 km Sabha Night Trek*, and export UE5 Blueprint/C++ DataTables.

## Running Chapter 1 Locally

```bash
npm install
npm test       # Run deterministic simulation unit tests (Vitest)
npm run dev    # Launch playable 3D Chapter 1 vertical slice (Vite + Three.js)
npm run build  # Type-check & build production bundle
```
