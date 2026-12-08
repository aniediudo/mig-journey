# Project "47 Days" — Godot 4.3+ Implementation

This directory contains the native **Godot 4.3+ (GDScript 2.0)** implementation of **Project "47 Days"**, ported 1:1 from the deterministic simulation core (`../src/sim/`) with procedural 3D Sahara/Mediterranean rendering, procedural Web-Audio-equivalent `AudioStreamGenerator` soundscape, and all three playable chapters.

## How to Run in Godot 4

1. Download **Godot Engine 4.3+** (Standard GDScript edition) from https://godotengine.org/download.
2. Open Godot Project Manager → **Import** → select `godot/project.godot`.
3. Press **F5** (or click **Play**) to launch `res://scenes/Main.tscn`. Zero external asset downloads or plugins required.

## Controls
- **WASD / Arrow Keys:** Move across the 3D Séguédine checkpoint perimeter.
- **C:** Toggle Crouch / Prone stealth posture.
- **Shift:** Sprint (drains stamina, increases detection noise).
- **Space:** Recite *"20 Reasons to Stay Alive"* (Night Convoy) / Excavate Quicksand.
- **Hold S / Down:** Duck encroaching desert acacia thorns atop the speeding Tundra.
- **Tab:** Toggle Physical Belongings Check drawer.

## Architecture Map
| Path | Responsibility |
| :--- | :--- |
| `scripts/sim/physiology.gd` | Hydration, stamina, 5L water keg, diurnal thermal load, Sahara sandstorm curve, wakefulness. |
| `scripts/sim/concealment.gd` | Layered concealment (`outer_pocket`, `torso_pocket`, `garri_sack`), `CFA`/`LYD` ledger, anti-ostentation Target Profile, checkpoint search logic. |
| `scripts/sim/factions.gd` | Companions (Austin, Samuel, Bamidele, Oumarou), Connection Man distance decay, water sharing & bailout. |
| `scripts/sim/resistance.gd` | Unarmed improvised non-lethal self-defense gated by `group_solidarity` vs. `threat_threshold`. |
| `scripts/sim/stealth.gd` | 3D Séguédine checkpoint perimeter movement, sweeping searchlight cone, and dune stealth bypass. |
| `scripts/sim/game_state.gd` | Autoload singleton managing full Chapters 1–3 campaign state & loading `res://data/locations.json`. |
| `scripts/world/sahara_world.gd` | Procedural 3D Sahara desert, overloaded Toyota Tundra bed, checkpoint searchlight, sandstorm fog, and Mediterranean swells. |
| `scripts/audio/soundscape.gd` | Procedural `AudioStreamGenerator` desert wind, Tundra engine rumble, and optional 2650 Hz tinnitus tone. |
| `scripts/ui/main_controller.gd` | Documentary UI, Content Advisory & Accessibility toggles, HUD-less sensory overlays, and Chapters 1–3 interactive flows. |
| `scenes/Main.tscn` | Root playable scene wiring 3D World, Audio, and Documentary UI. |
