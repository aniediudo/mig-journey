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

## Production Package & Design Bible Index

| Document | Scope |
| :--- | :--- |
| [`docs/world_bible.md`](docs/world_bible.md) | **Research & Lore Bible:** Verified 47-day timeline, 17 corridor location dossiers, dialect/slang glossary, 8 faction profiles, and 3 playable survival scripts. |
| [`docs/GDD.md`](docs/GDD.md) | **Full Game Design Document:** Complete loop specifications (Survival/Physiology, Economy/Bribery, Stealth/Resistance, Convoy/Sea Physics), Mermaid mission flowcharts, and HUD-less UI wireframes. |
| [`docs/architecture.md`](docs/architecture.md) | **Technical Architecture:** Dual-track engine plan (WebGL → Godot 4 / UE5-lite + DataTables), formal state machines, AI behavior trees, and audio-visual pipeline. |
| [`docs/QA_ETHICS_AUDIT.md`](docs/QA_ETHICS_AUDIT.md) | **QA, Ethics & Realism Audit:** Independent verification of investigative fidelity, PEGI 16 / ESRB M Documentary Restraint compliance, and automated build/test sign-off. |
| [`docs/01_INVESTIGATIVE_SYNTHESIS.md`](docs/01_INVESTIGATIVE_SYNTHESIS.md) | Primary FIJ investigative synthesis, economic ledger, and glossary. |
| [`docs/05_TECHNICAL_AND_PRODUCTION_SPEC.md`](docs/05_TECHNICAL_AND_PRODUCTION_SPEC.md) | Locked 5-dimension scope, combat/vulnerability, dual-mode protagonist, and Hub-and-Corridor production constraints. |

## Repository Status

- **Phase 0–2 + Production Package (Complete & Audited):** Full Research & Lore Bible, GDD, Technical Architecture, QA/Ethics Audit, 17 passing simulation unit tests (`tests/sim.test.ts`), and playable 3D Vertical Slice (*Chapter 1: Agadez to Séguédine* featuring spatial `WASD`/D-pad checkpoint stealth, stamina, dynamic Sahara sandstorm visibility drop, and non-lethal resistance).

## Running Chapter 1 Locally

```bash
npm install
npm test       # Run deterministic simulation unit tests (Vitest)
npm run dev    # Launch playable 3D Chapter 1 vertical slice (Vite + Three.js)
npm run build  # Type-check & build production bundle
```
