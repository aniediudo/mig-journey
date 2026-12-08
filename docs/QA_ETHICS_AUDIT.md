# Project "47 Days" — QA, Ethics & Realism Audit Report (`docs/QA_ETHICS_AUDIT.md`)

> **Audit Scope:** Wave 1 Production Package & Chapter 1 3D Vertical Slice (`docs/world_bible.md`, `docs/GDD.md`, `docs/architecture.md`, `src/`, `tests/`, `index.html`)  
> **Primary Baseline:** `docs/01_INVESTIGATIVE_SYNTHESIS.md` ('Fisayo Soyombo / FIJ 47-Day Undercover Investigation, May 22 – July 7, 2026)  
> **Rating & Ethical Standard:** Documentary Restraint (**PEGI 16 / ESRB M**)  
> **Overall Release Verdict:** **APPROVED — SIGN-OFF GRANTED (PASS WITH MINOR NON-BLOCKING POLISH NOTES)**

---

## 1. Executive Summary

An independent audit of Project "47 Days" confirms that the Wave 1 documentation package (`docs/world_bible.md`, `docs/GDD.md`, `docs/architecture.md`) and playable browser vertical slice (`src/`, `tests/`) faithfully uphold investigative accuracy, PEGI 16 / ESRB M Documentary Restraint guardrails, and all **Definition of Done #4** gameplay and stability requirements.

- **Build & Test Gate:** `npm test` passed **17 / 17** Vitest unit tests (`tests/sim.test.ts`, 15 ms); `npm run build` (`tsc && vite build`) succeeded with **0 TypeScript or bundler errors**.
- **Ethics & Rating Gate:** **Zero** player gunplay, weapon inventories, or lethal combat mechanics exist in `src/` or `docs/`. All references to sexual violence, underage trafficking, and torture are strictly off-screen (testimony/aftermath only).
- **Realism Gate:** Exact 47-day chronology (May 22 – July 7, 2026), 2026 currency baselines (`1 CFA ≈ ₦3`, `1 LYD ≈ ₦172.4`), extortion ledger, and Kano → Tripoli corridor geography match `docs/01_INVESTIGATIVE_SYNTHESIS.md`.

---

## 2. Audit Pass/Fail Verification Tables

### 2.1 Investigative & Realism Fidelity

| Check Item | Primary Baseline (`docs/01_INVESTIGATIVE_SYNTHESIS.md`) | Audited Artifacts | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **47-Day Chronology** | May 22 – July 7, 2026 (Days 1–47) | `docs/world_bible.md`, `docs/GDD.md`, `src/sim/physiology.ts`, `src/main.ts` | **PASS** | Exact dates verified across all 4 FIJ reports (FIJ-0 to FIJ-III); playable Chapter 1 accurately spans Days 21–24 (Agadez → Séguédine). |
| **2026 Currency Rates** | `1 CFA ≈ ₦3`, `1 LYD ≈ ₦172.4` | `docs/world_bible.md`, `docs/GDD.md`, `docs/architecture.md`, `src/sim/physiology.ts` | **PASS** | Exact constants (`CFA_TO_NGN: 3`, `LYD_TO_NGN: 172.4`) verified in both docs and `EXCHANGE_RATES` code. |
| **Authentic Corridor Locations** | Kano → Magaria → Agadez → Toret → Emzig'ghar → Mite → Lapei → Séguédine → Madama → Al Gatrun → Sabha → Braq → Ash Shwayrif → Ghut Shaal/Tripoli | `docs/world_bible.md` (17 dossiers), `docs/GDD.md`, `src/main.ts` | **PASS** | All 14 required corridor nodes (plus Ungongo, Tatokou, Tchirozerine, Mashia Shabia, Janzur, launch coast) documented accurately in `world_bible.md`. |
| **Extortion & Logistics Ledger** | 40,000 CFA fake front seat; 5,000–10,000 CFA Nigerien checkpoints (Nigeriens exempt); 12.5 kg garri sack; 5L water keg; 1,350–1,450 LYD Tripoli exit fee | `docs/world_bible.md`, `docs/GDD.md`, `src/sim/concealment.ts`, `src/sim/factions.ts`, `src/main.ts` | **PASS** | Authentic fees, Nigerien citizen exemption (Oumarou), and Connection-Man distance-decay math implemented accurately. |

### 2.2 Ethical & Content-Rating Guardrails (PEGI 16 / ESRB M Documentary Restraint)

| Guardrail | Requirement | Verification Method | Status | Findings |
| :--- | :--- | :--- | :---: | :--- |
| **Zero Player Gunplay / Lethal Combat** | No player firearms, ammo, weapon inventory, or lethal combat in `src/` or `docs/GDD.md`. | Full inspection of `src/sim/`, `src/main.ts`, `docs/GDD.md` + regex scan (`shoot\|gun\|rifle\|weapon\|combat`). | **PASS** | Protagonist is permanently unarmed. `src/sim/resistance.ts` models only non-lethal actions (`refuse_slap`, `block_and_stand`, `collective_sitdown`, `comply_quietly`). |
| **Strictly Off-Screen Sensitive Themes** | Sexual violence, underage trafficking, and torture conveyed only via restrained testimony/aftermath—zero visual or interactive depiction. | Audited `docs/world_bible.md` (dossiers, Scenario 3 camera directions, Section 7), `docs/GDD.md` (Section 5), and `src/`. | **PASS** | Hard off-screen compliance enforced in every doc and script (e.g., Braq annex stays strictly off-camera); zero graphic depictions in `src/`. |
| **Anti-Essentialist / Non-Racist Portrayal** | Frame cruelty via profit incentives, post-war impunity, and Libya Law No. 19 of 2010; include human contradictions and local kindness. | Audited `docs/world_bible.md` Section 5 & Section 7, `src/sim/factions.ts`, `src/main.ts`. | **PASS** | Explicit systemic framing; includes local kindness anomalies (Hadiri in Madama, Ibrahim & Aminu) and avoids ethnic/religious caricatures. |
| **FIJ Investigative Attribution** | Prominent credit to 'Fisayo Soyombo and the Foundation for Investigative Journalism (FIJ). | Audited `docs/world_bible.md`, `docs/GDD.md`, `index.html`, `src/main.ts` (Title & Debrief). | **PASS** | Clear, prominent attribution across all documentation and in-game title/debrief screens. |

### 2.3 Code Stability & Definition of Done #4 Verification

| Verification Check | Expected Behavior / Result | Observed Result | Status |
| :--- | :--- | :--- | :---: |
| **`npm test`** | All simulation unit tests pass. | **17 / 17 passed** (`tests/sim.test.ts`, Vitest v2.1.9, 15 ms tests / 581 ms total). | **PASS** |
| **`npm run build`** | Zero TypeScript (`tsc`) or Vite bundler errors. | **0 errors** (`tsc && vite build`, 13 modules transformed, built in 3.83 s; `dist/assets/index-Dk_HxC-G.js` 554.91 kB). | **PASS** |
| **Movement, Stamina, Hydration & Concealment** | `WASD`/Arrows movement, stamina/hydration drain & recovery, 3-slot layered cash/item concealment. | Verified in `src/sim/stealth.ts`, `src/sim/physiology.ts`, `src/sim/concealment.ts`, and `src/main.ts` (keyboard + tactile D-pad, Crouch `C`, Sprint `Shift`, Physical Check drawer). | **PASS** |
| **Interactive Checkpoint Negotiation + Stealth Bypass** | Live 3D checkpoint perimeter with sweeping searchlight, back-of-line sack cover, officer bribe/negotiation, and dune stealth bypass. | Verified in `src/sim/stealth.ts`, `src/renderer/saharaScene.ts` (volumetric `SpotLight` cone + landmarks), and `src/main.ts` (`officer`, `back_cover`, `perimeter_bypass` zones). | **PASS** |
| **Dynamic Sandstorm Visibility Drop** | Dynamic sandstorm intensity curve affecting 3D fog/dust, wind audio, screen overlay, and stamina/hydration drain. | Verified in `computeSandstormIntensity()` (`src/sim/physiology.ts`), `SaharaRenderer` (`FogExp2` density + ochre color + 680 gusting dust particles), `SoundscapeEngine` wind surge, and `#fx-sandstorm` overlay. | **PASS** |
| **Improvised Non-Lethal Resistance / Retaliation** | `groupSolidarity` vs. `threatThreshold` resolving all 4 outcomes (`dignity_victory`, `deescalated`, `assault_injury`, `severe_retaliation`). | Verified in `src/sim/resistance.ts`, unit-tested in `tests/sim.test.ts`, and playable in both Quicksand (`refuse_slap`) and Séguédine Moral Fork (`collective_sitdown`). | **PASS** |

---

## 3. Minor Polish Items (Non-Blocking for Wave 1 Sign-Off)

None of the items below block Wave 1 release sign-off, but they are recommended for the next polish pass / Milestone 2:

1. **Unify Act Numbering Across Docs:** `docs/world_bible.md` organizes the 47-day arc into **Acts I–V**, whereas `docs/GDD.md` compresses the same timeline into **Acts I–IV**. Unifying both documents on one canonical Act structure will prevent milestone confusion during Track B (Godot 4 / UE5-lite) production.
2. **Expose Granular Accessibility Toggles in Title UI:** `docs/GDD.md` Section 5 specifies a pre-game Content Advisory banner plus independent Tinnitus Audio Cap (`2650 Hz`) and Vignette/Eyelid Intensity toggles. Adding these controls to `src/main.ts` (alongside the existing global `AUDIO: ON/OFF` toggle) is recommended before external playtesting.
3. **Midday Breakdown Dehydration Fail-State Parity:** `docs/architecture.md` (Section 2.1 FSM) specifies `BreakdownMidday --> Debrief : hydration == 0`. `src/main.ts` currently enforces `wakefulness <= 0` fall-off in `convoy_night` but does not yet auto-transition to `debrief` if `hydration` reaches `0` in `breakdown_midday`.
4. **Debrief Attribution Date Alignment:** The debrief footer in `src/main.ts` cites `(FIJ, September 2026)`; aligning it to `(FIJ, May 22 – July 7, 2026)` keeps it 100% consistent with `docs/01_INVESTIGATIVE_SYNTHESIS.md` and `docs/world_bible.md`.
5. **Vite Bundle Chunk Splitting:** `npm run build` emits a standard non-blocking Vite chunk-size advisory (`index-Dk_HxC-G.js` at 554.91 kB due to bundled Three.js). Splitting `three` into a vendor chunk via `build.rollupOptions.output.manualChunks` in `vite.config.ts` will clear the warning.

---

## 4. Release Sign-Off Verdict

**VERDICT: APPROVED — RELEASE SIGN-OFF GRANTED**

All investigative fidelity checks, PEGI 16 / ESRB M Documentary Restraint ethical guardrails, Definition of Done #4 gameplay systems, unit tests (17/17), and production build checks (`tsc && vite build`, 0 errors) have passed independent verification. Project "47 Days" Wave 1 is cleared for handoff and Milestone 2 progression.
