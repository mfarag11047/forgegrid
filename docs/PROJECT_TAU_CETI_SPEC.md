# Project Tau Ceti — Master 155-Item & Recipe Specification (Layers 0–8)

Saved verbatim from the uploaded *Satisfactory-to-Marathon Production Blueprint* so every sprint has exact IDs, stack sizes, energy values, machine classes, and recipe ratios on disk across `/compact` boundaries.

---

## Layer 0: Core Engine & Tier 0 Onboarding (16 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `ore_ferrite` | Ferrite Ore | TRAXUS | S / 100 | `extractor` | Raw Node (Mk.1: 30/60/120/m) |
| `ore_cuprite` | Cuprite Ore | TRAXUS | S / 100 | `extractor` | Raw Node (Mk.1: 30/60/120/m) |
| `ore_regolith` | Regolith Aggregate | TRAXUS | S / 100 | `extractor` | Raw Node (Mk.1: 30/60/120/m) |
| `bio_raw` | Tau-Ceti Biomass | NUCALORIC | S / 200 | Harvest | Hand-harvested flora; `energyMJ: 50` |
| `bio_sparkleaf` | Raw Sparkleaf | NUCALORIC | S / 200 | Harvest | High-silica Tau Ceti flora; `energyMJ: 20` |
| `bio_unstable` | Unstable Biomass | NUCALORIC | S / 200 | `auto_fabricator` (4s) | `4× bio_raw → 20× bio_unstable` (`energyMJ: 180`) |
| `fuel_biocell` | Bio-Cell Briquette | NUCALORIC | S / 200 | `auto_fabricator` (4s) | `8× bio_unstable → 4× fuel_biocell` (`energyMJ: 450`) |
| `ingot_ferrite` | Ferrite Ingot | TRAXUS | S / 100 | `thermal_kiln` (2s) | `1× ore_ferrite → 1× ingot_ferrite` |
| `ingot_cuprite` | Cuprite Ingot | TRAXUS | S / 100 | `thermal_kiln` (2s) | `1× ore_cuprite → 1× ingot_cuprite` |
| `part_deimos_plate` | Deimosite Plate | TRAXUS | S / 200 | `auto_fabricator` (6s) | `3× ingot_ferrite → 2× part_deimos_plate` |
| `part_deimos_rod` | Deimosite Rod | TRAXUS | S / 200 | `auto_fabricator` (4s) | `1× ingot_ferrite → 1× part_deimos_rod` |
| `part_plasma_fil` | Plasma Filament | TRAXUS | S / 500 | `auto_fabricator` (6s) | `1× part_deimos_rod → 4× part_plasma_fil` |
| `part_alt_wire` | Altered Wire | TRAXUS | S / 500 | `auto_fabricator` (4s) | `1× ingot_cuprite → 2× part_alt_wire` |
| `part_cond_cable` | Conduit Cable | TRAXUS | S / 200 | `auto_fabricator` (2s) | `2× part_alt_wire → 1× part_cond_cable` |
| `part_poly_conc` | Poly-Concrete | TRAXUS | S / 500 | `auto_fabricator` (4s) | `3× ore_regolith → 1× part_poly_conc` |
| `part_reinf_plate` | Reinforced Chassis Plate | TRAXUS | S / 100 | `dual_integrator` (12s) | `6× part_deimos_plate + 12× part_plasma_fil → 1× part_reinf_plate` (hand-crafted in T0) |

---

## Layer 1: Tier 1–2 Automation, Sink Economy & Orbital Phase 1 (10 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `part_cuprite_foil` | Cuprite Foil | TRAXUS | S / 200 | `auto_fabricator` (6s) | `2× ingot_cuprite → 1× part_cuprite_foil` |
| `part_kin_rotor` | Kinetic Rotor | TRAXUS | S / 100 | `dual_integrator` (15s) | `5× part_deimos_rod + 25× part_plasma_fil → 1× part_kin_rotor` |
| `part_struct_frame` | Structural Frame | TRAXUS | S / 50 | `dual_integrator` (60s) | `3× part_reinf_plate + 12× part_deimos_rod → 2× part_struct_frame` |
| `part_biostrip` | Biostrip Mesh | NUCALORIC | S / 100 | `dual_integrator` (4s) | `1× bio_sparkleaf + 5× bio_unstable → 1× part_biostrip` |
| `curr_scrip` | Syndicate Scrip | TRAXUS | S / 500 | Sink Currency | Generated via Black Market Deconstructor (`sinkPoints: null`) |
| `orb_hull_plate` | Hull Plating Module (P1) | CYBERACME | S / 50 | `dual_integrator` (30s) | `1× part_reinf_plate + 1× part_kin_rotor → 1× orb_hull_plate` (`isOrbitalPhasePart: 1`) |
| `eq_drop_drill` | Drop-Drill Unit | TRAXUS | S / 50 | `shell_armory` (40s) | `2× part_deimos_plate + 4× part_deimos_rod → 1× eq_drop_drill` |
| `eq_kin_cutter` | Kinetic Cutter | TRAXUS | S / 1 | `shell_armory` (60s) | `5× part_reinf_plate + 25× part_deimos_rod + 160× part_plasma_fil + 15× part_cond_cable → 1× eq_kin_cutter` |
| `eq_patch_kit` | Bio-Patch Kit | NUCALORIC | S / 50 | `shell_armory` (20s) | `10× bio_sparkleaf + 5× bio_unstable → 1× eq_patch_kit` |
| `eq_scanner` | Telemetry Scanner | CYBERACME | S / 1 | `shell_armory` (40s) | `4× part_reinf_plate + 20× part_alt_wire + 50× part_plasma_fil → 1× eq_scanner` |

---

## Layer 2: Tier 3–4 Thermal Power, Traxus Metallurgy & Orbital Phase 2 (13 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `ore_carbonite` | Carbonite Ore | TRAXUS | S / 100 | `extractor` | Raw Node (`energyMJ: 300`) |
| `fld_coolant` | Coolant Water | NUCALORIC | L / 50000 | `fluid_extractor` | Pumped from Tau Ceti basins (120 m³/min) |
| `ingot_trax_steel` | Traxus Steel Ingot | TRAXUS | S / 100 | `alloy_crucible` (4s) | `3× ore_ferrite + 3× ore_carbonite → 3× ingot_trax_steel` |
| `part_trax_beam` | Traxus I-Beam | TRAXUS | S / 200 | `auto_fabricator` (4s) | `4× ingot_trax_steel → 1× part_trax_beam` |
| `part_press_cond` | Pressurized Conduit | TRAXUS | S / 200 | `auto_fabricator` (6s) | `3× ingot_trax_steel → 2× part_press_cond` |
| `part_armor_beam` | Armored Composite Beam | TRAXUS | S / 100 | `dual_integrator` (10s) | `3× part_trax_beam + 6× part_poly_conc → 1× part_armor_beam` |
| `part_stator` | Induction Stator | CYBERACME | S / 100 | `dual_integrator` (12s) | `3× part_press_cond + 8× part_alt_wire → 1× part_stator` |
| `part_servo_motor` | Servo Drive Motor | CYBERACME | S / 50 | `dual_integrator` (12s) | `2× part_kin_rotor + 2× part_stator → 1× part_servo_motor` |
| `orb_exo_rig` | Exoskeletal Rigging (P2) | TRAXUS | S / 50 | `dual_integrator` (24s) | `1× part_struct_frame + 12× part_trax_beam → 2× orb_exo_rig` (`isOrbitalPhasePart: 2`) |
| `orb_wire_loom` | Neural Wiring Loom (P2) | CYBERACME | S / 50 | `dual_integrator` (24s) | `1× part_stator + 20× part_cond_cable → 1× orb_wire_loom` (`isOrbitalPhasePart: 2`) |
| `eq_arc_baton` | Arc Baton | ARACHNE | S / 1 | `shell_armory` (60s) | `5× part_struct_frame + 25× part_deimos_rod + 200× part_alt_wire + 15× part_cond_cable → 1× eq_arc_baton` |
| `eq_spike_gun` | Rail-Spike Launcher | MIDA | S / 1 | `shell_armory` (60s) | `6× part_reinf_plate + 16× part_deimos_rod + 100× part_plasma_fil → 1× eq_spike_gun` |
| `ammo_kin_spike` | Kinetic Spike | MIDA | S / 100 | `auto_fabricator` (4s) | `1× part_deimos_rod → 1× ammo_kin_spike` |

---

## Layer 3: Cradle Telemetry Lab — 4 Early Faction Side-Trees (18 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `ore_aurelite` | Aurelite Ore | CYBERACME | S / 100 | `extractor` | Raw Node |
| `ingot_aurelite` | Aurelite Ingot | CYBERACME | S / 100 | `thermal_kiln` (4s) | `3× ore_aurelite → 1× ingot_aurelite` |
| `part_anom_wire` | Anomalous Wire | CYBERACME | S / 500 | `auto_fabricator` (5s) | `1× ingot_aurelite → 5× part_anom_wire` |
| `elec_logic_lim` | Logic Limiter | CYBERACME | S / 100 | `dual_integrator` (12s) | `5× part_cuprite_foil + 20× part_anom_wire → 1× elec_logic_lim` |
| `ore_quartz` | Silicate Quartz | ARACHNE | S / 100 | `extractor` | Raw Node |
| `part_opt_crys` | Optic Crystal | ARACHNE | S / 200 | `auto_fabricator` (8s) | `5× ore_quartz → 3× part_opt_crys` |
| `part_silica` | Refined Silica | ARACHNE | S / 200 | `auto_fabricator` (8s) | `3× ore_quartz → 5× part_silica` |
| `elec_oscillator` | Thoughtwave Oscillator | ARACHNE | S / 100 | `quad_assembler` (120s) | `36× part_opt_crys + 28× part_cond_cable + 5× part_reinf_plate → 2× elec_oscillator` (hand-crafted before L5) |
| `ore_brimstone` | Sulfuric Brimstone | MIDA | S / 100 | `extractor` | Raw Node |
| `fuel_comp_carb` | Compacted Carbonite | MIDA | S / 100 | `dual_integrator` (12s) | `5× ore_carbonite + 5× ore_brimstone → 5× fuel_comp_carb` (`energyMJ: 630`) |
| `ord_vol_comp` | Volatile Compound | MIDA | S / 200 | `dual_integrator` (4s) | `1× ore_carbonite + 1× ore_brimstone → 2× ord_vol_comp` |
| `ord_breach_chg` | Breach Charge | MIDA | S / 50 | `dual_integrator` (6s) | `2× ord_vol_comp + 2× part_press_cond → 1× ord_breach_chg` |
| `ord_emp_chg` | EMP Breach Charge | MIDA | S / 50 | `dual_integrator` (60s) | `5× ord_breach_chg + 1× elec_oscillator → 5× ord_emp_chg` |
| `bio_catalyst` | Anomalous Catalyst | SEKIGUCHI | S / 50 | Exploration | World collectible (Standard/Deluxe/Superior yield) |
| `core_overclock` | Overclock Core | SEKIGUCHI | S / 100 | `auto_fabricator` (8s) | `1× bio_catalyst → 1× core_overclock` |
| `bio_tissue` | UESC Salvage Tissue | SEKIGUCHI | S / 100 | Exploration / Salvage | Harvested from hostile bots/fauna/salvage pods; converts to Biomass or DNA |
| `bio_dna_cap` | Genetic Telemetry Capsule | SEKIGUCHI | S / 50 | `auto_fabricator` (6s) | `1× bio_tissue → 1× bio_dna_cap` (High Sink Value) |
| `bio_synthsilk` | Synthsilk Strand | SEKIGUCHI | S / 100 | `dual_integrator` (6s) | `2× part_biostrip + 1× bio_tissue → 2× bio_synthsilk` |

---

## Layer 4: Tier 5 Petro-Polymer Refining, Byproduct Loops & Packaging (23 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `fld_crude` | Synthetic Crude | NUCALORIC | L / 50000 | `fluid_extractor` | Raw Oil Node (`energyMJ: 320`) |
| `fld_sludge` | Heavy Petro-Sludge | NUCALORIC | L / 50000 | `petro_separator` | Byproduct of `part_polymer` / `part_elastomer` (`energyMJ: 400`) |
| `fld_fuel` | Combustion Fuel | NUCALORIC | L / 50000 | `petro_separator` (6s) | `6× fld_crude → 4× fld_fuel + 3× part_epoxy` (`energyMJ: 750`); Residual: `6× fld_sludge → 4× fld_fuel` |
| `fld_biofuel` | Liquid Bio-Fuel | NUCALORIC | L / 50000 | `petro_separator` (4s) | `6× fuel_biocell + 3× fld_coolant → 4× fld_biofuel` (`energyMJ: 750`) |
| `fld_hyperfuel` | Hyper-Fuel | NUCALORIC | L / 50000 | `petro_separator` (16s) | `6× fld_fuel + 4× fuel_comp_carb → 5× fld_hyperfuel` (`energyMJ: 2000`) |
| `part_epoxy` | Epoxy Resin | NUCALORIC | S / 200 | `petro_separator` | Byproduct of `fld_fuel`; recycles with `fld_coolant` into `part_polymer` or `part_elastomer` |
| `part_coke` | Carbide Coke | NUCALORIC | S / 200 | `petro_separator` (6s) | `4× fld_sludge → 12× part_coke` (`energyMJ: 180`) |
| `part_polymer` | Tech-Polymer | NUCALORIC | S / 200 | `petro_separator` (6s) | `3× fld_crude → 2× part_polymer + 1× fld_sludge` |
| `part_elastomer` | Elastomer Seal | NUCALORIC | S / 200 | `petro_separator` (6s) | `3× fld_crude → 2× part_elastomer + 2× fld_sludge` |
| `elec_fractal` | Fractal Circuit | CYBERACME | S / 200 | `dual_integrator` (8s) | `2× part_cuprite_foil + 4× part_polymer → 1× elec_fractal` |
| `elec_synapse` | Synapse Connector | CYBERACME | S / 100 | `quad_assembler` (16s) | `56× part_anom_wire + 10× part_cond_cable + 1× elec_fractal → 1× elec_synapse` (hand-crafted in L4) |
| `ord_propellant` | Refined Propellant | MIDA | S / 100 | `petro_separator` (6s) | `2× ord_vol_comp + 1× fld_sludge → 2× ord_propellant` |
| `ord_cluster` | Cluster Charge | MIDA | S / 50 | `dual_integrator` (24s) | `3× ord_breach_chg + 4× ord_propellant → 1× ord_cluster` |
| `pkg_canister` | Empty Pressure Canister | NUCALORIC | S / 100 | `auto_fabricator` (4s) | `2× part_polymer → 4× pkg_canister` |
| `pkg_coolant` | Packaged Coolant Water | NUCALORIC | S / 100 | `canister_sealer` (2s) | `2× fld_coolant + 2× pkg_canister ↔ 2× pkg_coolant` |
| `pkg_crude` | Packaged Synthetic Crude | NUCALORIC | S / 100 | `canister_sealer` (4s) | `2× fld_crude + 2× pkg_canister ↔ 2× pkg_crude` (`energyMJ: 320`) |
| `pkg_sludge` | Packaged Petro-Sludge | NUCALORIC | S / 100 | `canister_sealer` (4s) | `2× fld_sludge + 2× pkg_canister ↔ 2× pkg_sludge` (`energyMJ: 400`) |
| `pkg_fuel` | Packaged Combustion Fuel | NUCALORIC | S / 100 | `canister_sealer` (3s) | `2× fld_fuel + 2× pkg_canister ↔ 2× pkg_fuel` (`energyMJ: 750`) |
| `pkg_biofuel` | Packaged Liquid Bio-Fuel | NUCALORIC | S / 100 | `canister_sealer` (3s) | `2× fld_biofuel + 2× pkg_canister ↔ 2× pkg_biofuel` (`energyMJ: 750`) |
| `pkg_hyperfuel` | Packaged Hyper-Fuel | NUCALORIC | S / 100 | `canister_sealer` (6s) | `2× fld_hyperfuel + 2× pkg_canister ↔ 2× pkg_hyperfuel` (`energyMJ: 2000`) |
| `eq_striders` | Kinetic Striders | ARACHNE | S / 1 | `shell_armory` (60s) | `20× part_silica + 3× part_struct_frame + 3× part_kin_rotor → 1× eq_striders` |
| `eq_gliderig` | Glide-Rig | SEKIGUCHI | S / 1 | `shell_armory` (40s) | `20× part_biostrip + 10× part_cond_cable → 1× eq_gliderig` |
| `eq_zipline` | Line-Zipper | CYBERACME | S / 1 | `shell_armory` (40s) | `1× eq_arc_baton + 30× part_anom_wire + 3× part_deimos_rod + 10× part_cond_cable → 1× eq_zipline` |

---

## Layer 5: Tier 6–7 Quad-Core Assembly, Cetinite Closed-Loop & Orbital Phase 3 (22 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `part_heavy_frame` | Heavy Exoskeletal Frame | TRAXUS | S / 50 | `quad_assembler` (30s) | `5× part_struct_frame + 20× part_press_cond + 5× part_armor_beam + 120× part_plasma_fil → 1× part_heavy_frame` |
| `elec_compute` | CyberAcme Compute Core | CYBERACME | S / 50 | `quad_assembler` (24s) | `4× elec_fractal + 8× part_cond_cable + 16× part_polymer → 1× elec_compute` |
| `orb_drive_eng` | Ballistic Drive Engine (P3) | TRAXUS | S / 50 | `quad_assembler` (60s) | `2× part_servo_motor + 15× part_elastomer + 2× orb_hull_plate → 1× orb_drive_eng` (`isOrbitalPhasePart: 3`) |
| `orb_pred_ctrl` | Predictive Control Unit (P3) | CYBERACME | S / 50 | `quad_assembler` (60s) | `5× orb_wire_loom + 5× elec_fractal + 1× part_heavy_frame + 2× elec_compute → 1× orb_pred_ctrl` (`isOrbitalPhasePart: 3`) |
| `ore_cetinite` | Cetinite Ore | TRAXUS | S / 100 | `extractor` | Raw Node (high-altitude) |
| `fld_cet_slurry` | Cetinite Slurry | NUCALORIC | L / 50000 | `petro_separator` (6s) | `12× ore_cetinite + 18× fld_coolant → 12× fld_cet_slurry + 5× part_silica` |
| `pkg_cet_slurry` | Packaged Cetinite Slurry | NUCALORIC | S / 100 | `canister_sealer` (1s) | `2× fld_cet_slurry + 2× pkg_canister ↔ 2× pkg_cet_slurry` |
| `part_cet_scrap` | Cetinite Scrap | TRAXUS | S / 500 | `petro_separator` (1s) | `4× fld_cet_slurry + 2× ore_carbonite → 6× part_cet_scrap + 2× fld_coolant` (`isByproductLoop: true`) |
| `ingot_cetinite` | Cetinite Ingot | TRAXUS | S / 100 | `alloy_crucible` (4s) | `6× part_cet_scrap + 5× part_silica → 4× ingot_cetinite` |
| `part_clad_cet` | Clad Cetinite Plate | TRAXUS | S / 200 | `dual_integrator` (6s) | `3× ingot_cetinite + 1× ingot_cuprite → 3× part_clad_cet` |
| `part_cet_house` | Cetinite Housing | TRAXUS | S / 200 | `auto_fabricator` (2s) | `3× ingot_cetinite → 2× part_cet_house` |
| `pkg_gas_cyl` | Empty Gas Cylinder | TRAXUS | S / 100 | `auto_fabricator` (1s) | `1× ingot_cetinite → 1× pkg_gas_cyl` |
| `fld_acid` | Acidic Reagent | MIDA | L / 50000 | `petro_separator` (6s) | `5× ore_brimstone + 5× fld_coolant → 5× fld_acid` |
| `pkg_acid` | Packaged Acidic Reagent | MIDA | S / 100 | `canister_sealer` (3s) | `2× fld_acid + 2× pkg_canister ↔ 2× pkg_acid` |
| `fuel_volt_bat` | Volt Battery | CYBERACME | S / 200 | `phase_reactor` (3s) | `2.5× fld_acid + 2× fld_cet_slurry + 1× part_cet_house → 1× fuel_volt_bat + 1.5× fld_coolant` (`energyMJ: 6000`, `isByproductLoop: true`) |
| `part_heat_sink` | Thermal Sink | TRAXUS | S / 100 | `dual_integrator` (8s) | `5× part_clad_cet + 3× part_cuprite_foil → 1× part_heat_sink` |
| `elec_relay` | Telemetry Relay Unit | CYBERACME | S / 50 | `quad_assembler` (48s) | `32× part_cet_house + 1× elec_oscillator + 2× elec_compute → 2× elec_relay` |
| `elec_paradox` | Paradox Supercomputer | CYBERACME | S / 50 | `quad_assembler` (32s) | `4× elec_compute + 2× elec_logic_lim + 3× elec_synapse + 28× part_polymer → 1× elec_paradox` |
| `eq_thruster` | Thruster Pack | ARACHNE | S / 1 | `shell_armory` (60s) | `5× part_servo_motor + 10× part_press_cond + 25× part_deimos_plate + 50× part_alt_wire → 1× eq_thruster` |
| `eq_gasmask` | Atmospheric Gas Mask | SEKIGUCHI | S / 1 | `shell_armory` (60s) | `50× part_biostrip + 10× part_cuprite_foil + 10× part_press_cond → 1× eq_gasmask` |
| `eq_bio_filter` | Bio-Filter Cartridge | SEKIGUCHI | S / 50 | `quad_assembler` (8s) | `2× part_biostrip + 4× ore_carbonite + 2× part_deimos_plate → 1× eq_bio_filter` |
| `eq_pulse_rifle` | Pulse Rifle | MIDA | S / 1 | `shell_armory` (120s) | `2× part_servo_motor + 10× part_elastomer + 25× part_press_cond + 250× part_plasma_fil → 1× eq_pulse_rifle` |

---

## Layer 6: Tier 8 Cryo-Gases, Synchrotron Mechanics & Orbital Phase 4 (19 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `gas_cryo_n2` | Cryo-Nitrogen Gas | ARACHNE | G / 50000 | `well_pressurizer` | Extracted gas well (zero head-lift) |
| `pkg_cryo_n2` | Packaged Cryo-Nitrogen | ARACHNE | S / 100 | `canister_sealer` (1s) | `4× gas_cryo_n2 + 1× pkg_gas_cyl ↔ 1× pkg_cryo_n2` |
| `fld_nitric` | Nitric Oxidizer | MIDA | L / 50000 | `phase_reactor` (6s) | `12× gas_cryo_n2 + 3× fld_coolant + 1× part_deimos_plate → 3× fld_nitric` |
| `pkg_nitric` | Packaged Nitric Oxidizer | MIDA | S / 100 | `canister_sealer` (2s) | `1× fld_nitric + 1× pkg_gas_cyl ↔ 1× pkg_nitric` |
| `gas_rocket_fuel` | Rocket Propellant | MIDA | G / 50000 | `phase_reactor` (6s) | `6× fld_hyperfuel + 1× fld_nitric → 10× gas_rocket_fuel + 1× fuel_comp_carb` (`energyMJ: 3600`, `isByproductLoop: true`) |
| `pkg_rocket_fuel` | Packaged Rocket Propellant | MIDA | S / 100 | `canister_sealer` (1s) | `2× gas_rocket_fuel + 1× pkg_gas_cyl ↔ 1× pkg_rocket_fuel` (`energyMJ: 7200`) |
| `part_cryo_cool` | Cryo-Cooling Module | ARACHNE | S / 100 | `phase_reactor` (10s) | `2× part_heat_sink + 2× part_elastomer + 5× fld_coolant + 25× gas_cryo_n2 → 1× part_cryo_cool` |
| `part_fused_frame` | Fused Cetinite Frame | TRAXUS | S / 50 | `phase_reactor` (40s) | `1× part_heavy_frame + 50× part_cet_house + 25× gas_cryo_n2 → 1× part_fused_frame` |
| `part_turb_motor` | Ballistic Turbine Motor | TRAXUS | S / 50 | `quad_assembler` (32s) | `4× part_cryo_cool + 2× elec_relay + 4× part_servo_motor + 24× part_elastomer → 1× part_turb_motor` |
| `part_cup_powder` | Micro-Cuprite Powder | TRAXUS | S / 500 | `auto_fabricator` (6s) | `30× ingot_cuprite → 5× part_cup_powder` (Endgame Copper sink) |
| `part_press_cube` | Containment Pressure Cube | ARACHNE | S / 50 | `dual_integrator` (60s) | `1× part_fused_frame + 2× elec_relay → 1× part_press_cube` |
| `part_em_rod` | EM Regulator Rod | CYBERACME | S / 100 | `dual_integrator` (30s) | `3× part_stator + 2× elec_logic_lim → 2× part_em_rod` |
| `orb_dir_ai` | Director AI Array (P4) | CYBERACME | S / 50 | `dual_integrator` (80s) | `2× orb_pred_ctrl + 1× elec_paradox → 1× orb_dir_ai` (`isOrbitalPhasePart: 4`) |
| `orb_mag_gen` | Containment Field Gen (P4) | ARACHNE | S / 50 | `dual_integrator` (120s) | `5× orb_exo_rig + 2× part_em_rod → 2× orb_mag_gen` (`isOrbitalPhasePart: 4`) |
| `orb_thruster` | Orbital Thruster Assy (P4) | MIDA | S / 50 | `quad_assembler` (120s) | `5× orb_drive_eng + 2× part_turb_motor + 6× part_cryo_cool + 2× part_fused_frame → 2× orb_thruster` (`isOrbitalPhasePart: 4`) |
| `orb_neutron` | Degenerate Neutron Core (P4/5) | ARACHNE | S / 50 | `synchrotron` (120s) | `200× part_cup_powder + 1× part_press_cube → 1× orb_neutron` (`500–1500 MW`, `isOrbitalPhasePart: 4`) |
| `eq_hover_rig` | Mag-Lev Hover Rig | CYBERACME | S / 1 | `shell_armory` (120s) | `8× part_servo_motor + 4× part_heavy_frame + 8× elec_compute + 40× part_clad_cet → 1× eq_hover_rig` |
| `ammo_pulse` | Pulse Rounds | MIDA | S / 500 | `dual_integrator` (12s) | `3× part_cuprite_foil + 2× ord_propellant → 15× ammo_pulse` |
| `ammo_smart` | Smart-Guidance Rounds | MIDA | S / 500 | `dual_integrator` (24s) | `20× ammo_pulse + 1× elec_synapse → 10× ammo_smart` |

---

## Layer 7: Optional Module — Hazard Fission Power & Waste Reprocessing (11 Items, `ENABLE_FISSION_MODULE`)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `ore_isotope` | Isotope Ore | MIDA | S / 100 | `extractor` | Radioactive Node (`radiationLevel: 'MODERATE'`) |
| `nuc_iso_cell` | Encased Isotope Cell | MIDA | S / 200 | `phase_reactor` (12s) | `10× ore_isotope + 3× part_poly_conc + 8× fld_acid → 5× nuc_iso_cell + 2× fld_acid` (`isByproductLoop: true`) |
| `nuc_iso_rod` | Isotope Fuel Rod | MIDA | S / 50 | `quad_assembler` (150s) | `50× nuc_iso_cell + 3× part_armor_beam + 5× part_em_rod → 1× nuc_iso_rod` (`energyMJ: 750000`) |
| `nuc_iso_waste` | Depleted Isotope Waste | MIDA | S / 500 | `fission_reactor` | Un-sinkable (`sinkPoints: null`, `radiationLevel: 'HIGH'`) |
| `nuc_fertile` | Fertile Isotope Powder | MIDA | S / 500 | `phase_reactor` (24s) | `15× nuc_iso_waste + 10× part_silica + 6× fld_nitric + 6× fld_acid → 20× nuc_fertile + 6× fld_coolant` (`isByproductLoop: true`) |
| `nuc_breed_pel` | Breeder Pellet | MIDA | S / 100 | `synchrotron` (60s) | `100× nuc_fertile + 25× nuc_iso_waste → 30× nuc_breed_pel` (`250–750 MW`) |
| `nuc_breed_cell` | Encased Breeder Cell | MIDA | S / 200 | `dual_integrator` (12s) | `2× nuc_breed_pel + 4× part_poly_conc → 1× nuc_breed_cell` |
| `nuc_breed_rod` | Breeder Fuel Rod | MIDA | S / 50 | `quad_assembler` (240s) | `30× nuc_breed_cell + 18× part_trax_beam + 6× part_em_rod + 10× part_heat_sink → 1× nuc_breed_rod` (`energyMJ: 1500000`, sinkable) |
| `nuc_breed_waste` | Spent Breeder Waste | MIDA | S / 500 | `fission_reactor` | Un-sinkable (`sinkPoints: null`, `radiationLevel: 'EXTREME'`, `isTerminal: true`) |
| `eq_hazmat` | Hazard Suit | SEKIGUCHI | S / 1 | `shell_armory` (120s) | `50× part_elastomer + 50× part_polymer + 50× part_clad_cet + 50× bio_synthsilk → 1× eq_hazmat` |
| `eq_rad_filter` | Rad-Shield Filter | SEKIGUCHI | S / 50 | `quad_assembler` (16s) | `1× eq_bio_filter + 8× part_anom_wire + 1× part_cet_house → 1× eq_rad_filter` |

---

## Layer 8: Tier 9 Anomalous Compiler / Jjaro Endgame & Orbital Phase 5 (23 Items)
| ID | Name | Faction | Form / Stack | Machine & Cycle | Standard Recipe / Notes |
|---|---|---|---|---|---|
| `ore_anomaly` | Anomalous Matter | COMPILER | S / 100 | `extractor` | Rare Tau Ceti Anomaly Node |
| `part_stab_anom` | Stabilized Anomaly | COMPILER | S / 100 | `auto_fabricator` (2s) | `4× ore_anomaly → 1× part_stab_anom` |
| `elec_fluctuator` | Anomaly Fluctuator | COMPILER | S / 100 | `quad_assembler` (6s) | `6× part_stab_anom + 5× part_alt_wire + 3× part_press_cond → 1× elec_fluctuator` |
| `art_compiler` | Compiler Artifact | COMPILER | S / 50 | Exploration | Unlocks Orbital Cloud Depot (`isTerminal: true`) |
| `art_res_loop` | Resonance Loop | COMPILER | S / 50 | Exploration | Unlocks 2× Output Amplification & Power Augmenter (`isTerminal: true`) |
| `part_diamond` | Carbon-Diamond Lattice | COMPILER | S / 200 | `synchrotron` (2s) | `20× ore_carbonite → 1× part_diamond` (`250–750 MW`) |
| `part_chrono` | Chrono-Crystal | COMPILER | S / 200 | `transmuter` (10s) | `2× part_diamond → 1× part_chrono` |
| `ingot_jjaro` | Jjaro Alloy Ingot | COMPILER | S / 100 | `transmuter` (2s) | `2× part_stab_anom + 4× ingot_cetinite → 1× ingot_jjaro` |
| `part_jjaro_mesh` | Jjaro Structural Mesh | COMPILER | S / 200 | `auto_fabricator` (6s) | `1× ingot_jjaro → 3× part_jjaro_mesh` |
| `gas_photonic` | Excited Photonic Gas | COMPILER | G / 50000 | `transmuter` (3s) | Power-only excitation `[] → 10× gas_photonic` |
| `gas_darkspace` | Dark-Space Residue | COMPILER | G / 50000 | `transmuter` (6s) | `5× part_stab_anom → 10× gas_darkspace` (also Quantum Loom byproduct) |
| `part_dark_crys` | Dark-Space Crystal | COMPILER | S / 200 | `synchrotron` (2s) | `1× part_diamond + 5× gas_darkspace → 1× part_dark_crys` (`500–1500 MW`) |
| `elec_super_res` | Superposition Resonator | COMPILER | S / 100 | `quantum_loom` (12s) | `6× part_dark_crys + 1× elec_oscillator + 9× part_clad_cet + 25× gas_photonic → 1× elec_super_res + 25× gas_darkspace` (`isByproductLoop: true`, `0–2000 MW`) |
| `elec_nq_core` | Neural-Quantum Core | COMPILER | S / 100 | `quantum_loom` (20s) | `5× part_chrono + 1× elec_paradox + 15× part_jjaro_mesh + 25× gas_photonic → 1× elec_nq_core + 25× gas_darkspace` (`isByproductLoop: true`, `0–2000 MW`) |
| `part_sing_cell` | Singularity Containment Cell | COMPILER | S / 50 | `quad_assembler` (60s) | `1× orb_neutron + 20× part_dark_crys + 100× part_deimos_plate + 200× part_poly_conc → 10× part_sing_cell` |
| `gas_ion_fuel` | Ionized Plasma Fuel | COMPILER | G / 50000 | `petro_separator` (24s) | `16× gas_rocket_fuel + 1× core_overclock → 16× gas_ion_fuel + 2× fuel_comp_carb` (`energyMJ: 5000`, `isByproductLoop: true`) |
| `pkg_ion_fuel` | Packaged Ionized Fuel | COMPILER | S / 100 | `canister_sealer` (3s) | `4× gas_ion_fuel + 2× pkg_gas_cyl ↔ 2× pkg_ion_fuel` (`energyMJ: 10000`) |
| `nuc_anom_iso` | Anomaly Isotope* | COMPILER | S / 100 | `synchrotron` (6s) | `1× nuc_breed_waste + 1× part_sing_cell + 20× gas_darkspace → 1× nuc_anom_iso` (`500–1500 MW`, `ENABLE_FISSION_MODULE`) |
| `nuc_anom_rod` | Anomaly Fuel Rod* | COMPILER | S / 50 | `quantum_loom` (24s) | `2× nuc_anom_iso + 2× part_em_rod + 40× part_jjaro_mesh + 20× gas_photonic → 1× nuc_anom_rod + 20× gas_darkspace` (`energyMJ: 150000`, zero waste, `ENABLE_FISSION_MODULE`, `isByproductLoop: true`) |
| `fuel_anom_mtx` | Anomaly Power Matrix | COMPILER | S / 50 | `quantum_loom` (24s) | `5× elec_fluctuator + 3× core_overclock + 3× elec_super_res + 24× gas_photonic → 1× fuel_anom_mtx + 24× gas_darkspace` (`isByproductLoop: true`, `isTerminal: true`) |
| `orb_bio_sculp` | Biomata Sculptor (P5) | SEKIGUCHI | S / 50 | `quantum_loom` (120s) | `1× orb_dir_ai + 80× part_jjaro_mesh + 20× bio_synthsilk + 20× gas_photonic → 4× orb_bio_sculp + 20× gas_darkspace` (`isOrbitalPhasePart: 5`, `isByproductLoop: true`) |
| `orb_comp_srv` | Compiler Expansion Server (P5) | COMPILER | S / 50 | `quantum_loom` (15s) | `1× orb_mag_gen + 1× elec_nq_core + 1× elec_super_res + 25× gas_photonic → 1× orb_comp_srv + 25× gas_darkspace` (`isOrbitalPhasePart: 5`, `isByproductLoop: true`) |
| `orb_slip_drv` | Ballistic Slipspace Drive (P5) | COMPILER | S / 50 | `quad_assembler` (60s) | `1× orb_thruster + 5× part_sing_cell + 2× elec_super_res + 40× part_dark_crys → 1× orb_slip_drv` (`isOrbitalPhasePart: 5`) |

- **Additional Layer 8 Recipe — Synthetic Overclock Core (`quantum_loom`, 12s):**
  `2× part_chrono + 2× part_dark_crys + 12× part_opt_crys + 12× gas_photonic → 1× core_overclock + 12× gas_darkspace` (`isByproductLoop: true`)
