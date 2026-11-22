# Art Direction — Marathon "Graphic Realism" Style Guide

All current and future assets, environments, machines, viewmodels, and UI in ForgeGrid follow the **Marathon Graphic Realism** aesthetic established from reference imagery:

## 1. Core Palette (`src/client/marathonStyle.ts`)
- **Structural Foundations:** Matte Carbon Black (`#14181f`), Brutalist Concrete (`#5c6670` / `#6e7780`), Stark Chalk White (`#eceff2`).
- **High-Contrast Color Blocks:**
  - **Acid Lime (`#b8e617`)** — Extractors, structural pipes, conveyor chevrons, active HUD selections.
  - **Signal Crimson (`#e62e4d`) & Magenta (`#eb3678`)** — Monolithic thermal towers, pressurized tanks, hazard ramps, dismantle cues.
  - **Bio-Teal (`#15d4b6`)** — Inflatable waterline pontoons, cybernetic synthesis cores, placement holograms, telemetry accents.

## 2. Graphic & Surface Language
- **Swiss Brutalist Stencils:** Every major machine and megastructure carries oversized bold geometric codes (`M01`, `S09`, `C35`, `A77`, `ST8`, `NU`), monospace sub-labels, corner `+` registration marks, diagonal hazard stripes, and dot-matrix tech glyphs via `createMarathonPanelTexture()`.
- **Silhouette & Props:** Sharp industrial slabs paired with rounded pressurized rooftop tanks, exposed colored exterior conduit piping, and crisp matte/glossy material contrast.
- **Environment:** Lush untamed **Tau Ceti IV** wilderness colliding with localized corporate colony pockets — organic mossy grass & damp loam terrain (with a local holographic snap grid appearing only when placing buildings), shallow reflective marsh pools dotted with lily pads & lotus blooms, dense tall slender backlit forest groves, instanced meadow grass & broad ferns, half-reclaimed salvage crates/barriers, golden morning mist, towering sloped grey monoliths with Acid-Lime caps, orbital sky beam, and looming ringed planet + pink moon.
- **UI & Runner Shell:** Sharp 2px chamfered corners, stark carbon-black HUD panels, Acid Lime focus indicators, and Chalk White / Carbon / Acid Lime cybernetic first-person Runner arms.
