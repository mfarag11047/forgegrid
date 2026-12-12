import {
  CRADLE_DISCOVERY_ITEMS,
  CradleFaction,
  HUB_MILESTONES_BY_ID,
  isOnboardingComplete,
  TIER0_MILESTONE_IDS,
  Tier0MilestoneId,
} from './milestones';
import { BuildingType, GameMode, TutorialProgressState, WorldState } from './types';

/**
 * Headless Guided Onboarding, Explanation Cards & Command Codex Catalog.
 * Strictly zero Three.js or DOM imports.
 *
 * Implements the report's three-tier non-intrusive guidance architecture:
 * 1. Tier 0 Sequential Hands-On Scaffolding ("Pain Before Relief" + Scripted First Breach)
 * 2. Periodic Just-In-Time Explanation Cards (directly resolving Satisfactory's 4 Teaching Cliffs)
 * 3. Pull-Based Field Manual & Warfare Matchup Codex ([H] / Runner Terminal Tab 05)
 */

export type TutorialCardCategory = 'basics' | 'logistics' | 'trains' | 'warfare' | 'exploration';

export interface TutorialCardStep {
  badge: string;
  heading: string;
  body: string;
}

export interface TutorialCardDef {
  id: string;
  code: string;
  category: TutorialCardCategory;
  title: string;
  subtitle: string;
  accentColor: string;
  /** Short 1-line summary shown in the slide-in non-blocking Briefing Toast */
  toastSummary: string;
  /** Concise 3-step visual breakdown (never walls of text!) */
  steps: TutorialCardStep[];
  /** Explicit ergonomic keybind pills shown on the card */
  hotkeys: Array<{ key: string; label: string }>;
  /** Related player buildings shown as clickable quick-equip/pin chips */
  relatedBuildings?: BuildingType[];
  /** Optional tactical tip callout at the bottom of the card */
  proTip?: string;
  /** True only for the very first Tier 0 drop-in welcome card (may spotlight cleanly at run start) */
  autoSpotlightOnStart?: boolean;
}

export interface CombatMatchupCardDef {
  id: string;
  code: string;
  name: string;
  role: string;
  accentColor: string;
  strengths: string;
  counteredBy: string;
  tacticalNote: string;
}

export const TUTORIAL_CARD_CATEGORIES: ReadonlyArray<{ id: 'all' | TutorialCardCategory; label: string }> = [
  { id: 'all', label: 'All Guides' },
  { id: 'basics', label: 'Basics & Power' },
  { id: 'logistics', label: 'Logistics & Fluids' },
  { id: 'trains', label: 'Maglev Trains' },
  { id: 'warfare', label: 'Warfare & IADS' },
  { id: 'exploration', label: 'Exploration & Gear' },
];

export const TUTORIAL_CARDS: TutorialCardDef[] = [
  // 1. Drop-In Welcome (Tier 0.1)
  {
    id: 'guide_drop_in',
    code: 'OPS-00',
    category: 'basics',
    title: 'Welcome to Tau Ceti IV',
    subtitle: 'Drop-Pod Insertion & Survey Basics',
    accentColor: '#b8e617',
    toastSummary: 'Press [V] to pulse-scan nearby Ferrite & Cuprite nodes, then LMB to hand-mine.',
    autoSpotlightOnStart: true,
    steps: [
      {
        badge: '01',
        heading: 'Telemetry Pulse Scan [V]',
        body: 'Fire a sonar wave to reveal nearby Ferrite, Cuprite & Regolith deposits on your top compass and Tactical Map.',
      },
      {
        badge: '02',
        heading: 'Harvest Starter Materials',
        body: 'Aim at glowing ore nodes or flora and hold LMB to hand-mine raw ore and Tau-Ceti Biomass for starter fuel.',
      },
      {
        badge: '03',
        heading: '15-Minute Opening Grace Period',
        body: 'UESC Sector 07 sits far to the North. You have a full 15-minute safe grace window before periodic raids begin.',
      },
    ],
    hotkeys: [
      { key: 'WASD', label: 'Move' },
      { key: 'V', label: 'Pulse Scan' },
      { key: 'Q', label: 'Build Catalog' },
      { key: 'Tab', label: 'Inventory & Map' },
      { key: 'H', label: 'Field Manual' },
    ],
    relatedBuildings: ['drop_drill', 'storage'],
    proTip: 'Press [Tab] anytime to switch between Inventory, Tactical Map, Milestones (04), and this Field Manual (05).',
  },

  // 2. First Power Grid (Tier 0.2)
  {
    id: 'guide_power_grid',
    code: 'PWR-01',
    category: 'basics',
    title: 'Power Grids & Fueling',
    subtitle: 'Biomass Burners, Poles & MW Capacity',
    accentColor: '#b8e617',
    toastSummary: 'Biomass Burner (G-01) & Power Pole (P-01) unlocked! Wire poles to energize machines.',
    steps: [
      {
        badge: '01',
        heading: 'Place & Fuel a Biomass Burner (G-01)',
        body: 'Open Build Catalog [Q], place a G-01 Burner (30 MW), press [E] on it, and load Tau-Ceti Biomass or Bio-Cell Briquettes.',
      },
      {
        badge: '02',
        heading: 'Connect via Power Poles (P-01)',
        body: 'Place a Power Pole Mk.1 (4 ports, 32m span). Select the Power Cable tool [7] and click Generator → Pole → Machines.',
      },
      {
        badge: '03',
        heading: 'Watch the Top-Right MW Readout',
        body: 'Keep Grid Capacity above Demand. If Demand exceeds Capacity, machines overload until you add generators or refuel.',
      },
    ],
    hotkeys: [
      { key: 'Q', label: 'Build Catalog' },
      { key: 'E', label: 'Inspect / Load Fuel' },
      { key: '7', label: 'Power Wire Tool' },
      { key: 'R', label: 'Rotate' },
    ],
    relatedBuildings: ['biomass_burner', 'power_pole'],
    proTip: 'Refining raw Biomass into Unstable Biomass and Bio-Cell Briquettes triples your burn time per fuel slot.',
  },

  // 3. First Automated Line (Tier 0.3)
  {
    id: 'guide_first_automation',
    code: 'LOG-01',
    category: 'basics',
    title: 'Belts, Ports & Machine Recipes',
    subtitle: 'Extractor → Kiln → Auto-Fabricator Loop',
    accentColor: '#15d4b6',
    toastSummary: 'Extractor Mk.1, Belts, Kiln, Fabricator, Splitters & Mergers unlocked!',
    steps: [
      {
        badge: '01',
        heading: 'Read Color-Coded Port Arrows',
        body: 'ORANGE ports are Solid Inputs (IN). GREEN ports are Solid Outputs (OUT). Drag Conveyor Belts from Green → Orange.',
      },
      {
        badge: '02',
        heading: 'Assign Recipes via [E]',
        body: 'Aim at any Thermal Kiln (S-09) or Auto-Fabricator (C-35), press [E], and choose its active recipe.',
      },
      {
        badge: '03',
        heading: 'Split & Merge Lines',
        body: 'Use Splitters (L-06) to divide 1 belt into 3 outputs and Mergers (L-07) to combine up to 3 belts into 1.',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Set Machine Recipe' },
      { key: 'R', label: 'Rotate Blueprint' },
      { key: 'C', label: 'Recipe Directory' },
    ],
    relatedBuildings: ['miner', 'belt', 'smelter', 'constructor', 'splitter', 'merger'],
    proTip: 'Every machine inspector shows exact items/min input & output rates plus live buffer alerts when full or starved.',
  },

  // 4. Foundations & 100% Dismantle Refund (Tier 0.4)
  {
    id: 'guide_architecture_refund',
    code: 'ARC-01',
    category: 'basics',
    title: 'Foundations & 100% Dismantle Refund',
    subtitle: 'Zero-Penalty Factory Redesign',
    accentColor: '#f59e0b',
    toastSummary: '4m × 4m Foundations, Ramps & Walls unlocked! Dismantling always refunds 100% of materials.',
    steps: [
      {
        badge: '01',
        heading: 'Snap Flat Multi-Story Floors',
        body: 'Foundation Decks (AR-01) snap cleanly on a 4m × 4m macro-grid so machines, belts, and walls align effortlessly.',
      },
      {
        badge: '02',
        heading: 'Sloped Belt & Pipe Ramps',
        body: 'Belts and pipes automatically tilt to hug Ramp Blocks (AR-02), letting you route production cleanly across stories.',
      },
      {
        badge: '03',
        heading: '100% Refund Voluntary Dismantle',
        body: 'Press [F] (or Hold [X]) to dismantle any player building or structure. You ALWAYS recover 100% of its materials.',
      },
    ],
    hotkeys: [
      { key: 'F', label: 'Dismantle Mode' },
      { key: 'Hold X', label: 'Quick Dismantle' },
      { key: 'R', label: 'Rotate Snap' },
    ],
    relatedBuildings: ['foundation', 'ramp', 'wall', 'ramp_wall'],
    proTip: 'Never hesitate to tear down starter spaghetti — voluntary dismantling is 100% free!',
  },

  // 5. Automated Base Defense & Salvage (Tier 0.5)
  {
    id: 'guide_base_defense',
    code: 'DEF-01',
    category: 'warfare',
    title: 'Automated Defense & Salvage',
    subtitle: 'Belt-Fed Turrets, Fortifications & 50% Salvage Crates',
    accentColor: '#e62e4d',
    toastSummary: 'DT-01 Auto-Turret, AR-07 Blast Door & AR-08 Fence unlocked! Belt in Kinetic Spikes.',
    steps: [
      {
        badge: '01',
        heading: 'Belt-Feed Your Turrets (DT-01)',
        body: 'Wire power (8 MW) and run a conveyor belt of Kinetic Spikes or Pulse Ammo into DT-01’s Orange intake port.',
      },
      {
        badge: '02',
        heading: 'Fortified Perimeters (4–5× HP)',
        body: 'AR-08 Armored Fences (1,200 HP) and AR-07 Blast Doors (1,500 HP, toggle with [E]) block enemy gunfire and LOS.',
      },
      {
        badge: '03',
        heading: 'Field Repair & 50% Salvage Crates',
        body: 'Repair damaged fortifications up close with [R]. Destroyed buildings drop SLV-50 Salvage Crates — press [E] to recover 50% materials.',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Blast Door / Salvage' },
      { key: 'R', label: 'Field Repair Structure' },
    ],
    relatedBuildings: ['turret_kinetic', 'armored_fence', 'blast_door'],
    proTip: 'Defending against UESC raids NEVER triggers extra retaliation waves — automate your ammo line early for stress-free defense.',
  },

  // 6. Milestones & Orbital DCON Phases (Tier 0.6 -> Tier 1–2)
  {
    id: 'guide_milestones_dcon',
    code: 'DCON-01',
    category: 'basics',
    title: 'Milestones & Orbital DCON Phases',
    subtitle: 'Dual-Gate Progression & Paired Tiers',
    accentColor: '#15d4b6',
    toastSummary: 'Tiers 1–2 open! Choose any Milestone in [Tab] → 04 MILESTONES, and feed DCON-01 for Tiers 3–4.',
    steps: [
      {
        badge: '01',
        heading: 'Non-Linear Paired Tiers [Tab → 04]',
        body: 'Inside any unlocked Tier pair (1–2, 3–4, 5–6, 7–8), tackle HUB Milestones in any order that solves your current bottleneck.',
      },
      {
        badge: '02',
        heading: 'Orbital DCON Macro Gates',
        body: 'Belt or load specialized Orbital Parts into DCON-01 to launch the rocket and unlock the next Tier pair (and advance UESC ceilings).',
      },
      {
        badge: '03',
        heading: 'Plan Chains in Recipe Directory [C]',
        body: 'Press [C] anytime to search all 150 recipes, see required machines, and check exact items/min rates.',
      },
    ],
    hotkeys: [
      { key: 'Tab', label: '04 Milestones' },
      { key: 'C', label: 'Recipe Directory' },
      { key: 'E', label: 'Inspect DCON-01' },
    ],
    relatedBuildings: ['orbital_uplink', 'shell_armory'],
    proTip: 'UESC threat ceilings stay capped to your Orbital DCON Phase — take all the time you need before launching the next Phase!',
  },

  // 7. Ergonomic Hotkeys & In-Place Upgrades (Fixes Teaching Cliff #3!)
  {
    id: 'guide_ergonomics_upgrades',
    code: 'ERG-02',
    category: 'logistics',
    title: 'Pro Builder Shortcuts & In-Place Upgrades',
    subtitle: 'Fast Upgrades, Hotbar Pinning & Overflow Sink',
    accentColor: '#15d4b6',
    toastSummary: 'Belt Mk.2 & BM-09 Sink unlocked! Aim Mk.2 directly over Mk.1 belts/miners to upgrade in-place.',
    steps: [
      {
        badge: '01',
        heading: 'Seamless In-Place Tier Upgrades',
        body: 'Never tear down old belts, miners, or power poles! Aim a Mk.2–Mk.5 blueprint directly at a Mk.1 unit to upgrade in-place keeping wires & items.',
      },
      {
        badge: '02',
        heading: 'Pin Favorites to Slots [1–8]',
        body: 'Inside Build Catalog [Q], click "Pin Slot" on any machine to customize your 1–8 hotbar for rapid field building.',
      },
      {
        badge: '03',
        heading: 'Overflow Pressure Valve (BM-09)',
        body: 'Feed excess production into the Black Market Deconstructor (BM-09) to earn Syndicate Scrip and keep factories running continuously.',
      },
    ],
    hotkeys: [
      { key: 'Q', label: 'Pin to Hotbar' },
      { key: '1-8', label: 'Hotbar Blueprints' },
      { key: 'F6 / F9', label: 'Quick Save / Load' },
    ],
    relatedBuildings: ['belt_mk2', 'sink', 'telemetry_lab'],
    proTip: 'When inspecting any Miner, Belt, or Power Pole via [E], you can also click the Upgrade Bar to upgrade an entire connected belt run!',
  },

  // 8. Cradle Telemetry Lab Discovery (MAM Equivalent)
  {
    id: 'guide_cradle_discovery',
    code: 'CTL-03',
    category: 'exploration',
    title: 'Cradle Telemetry Lab Discovery',
    subtitle: 'Hidden Megacorp Research & Overclock Cores',
    accentColor: '#22c55e',
    toastSummary: 'New exotic specimen discovered! Bring samples to Cradle Telemetry Lab (CTL-03) to unlock faction tech.',
    steps: [
      {
        badge: '01',
        heading: 'Discovery-Gated Faction Trees',
        body: 'Four optional trees unlock as you explore: Aurelite (SE Canyon), Quartz (NW Basalt), Brimstone (SW Bamboo), and Catalysts (Wilds).',
      },
      {
        badge: '02',
        heading: 'Sekiguchi Overclock Cores (100%–250%)',
        body: 'Slot up to 3 Overclock Cores inside any Miner or Processor via [E] to boost output up to 2.5× (at higher non-linear MW draw).',
      },
      {
        badge: '03',
        heading: 'High-Leverage Tactical Perks',
        body: 'Cradle research unlocks Logic Limiters, Thoughtwave Oscillators, Compacted Carbonite fuel, and Breach/EMP Charges.',
      },
    ],
    hotkeys: [
      { key: 'V', label: 'Scan Exotic Nodes' },
      { key: 'E', label: 'Open CTL-03 Lab' },
    ],
    relatedBuildings: ['telemetry_lab'],
    proTip: 'Scanning [V] plots exotic nodes even over unexplored Fog of War — click any deposit on 02 TACTICAL MAP to pin a compass waypoint!',
  },

  // 9. Autonomous Robot Armies (UF-01)
  {
    id: 'guide_robot_army',
    code: 'UF-01',
    category: 'warfare',
    title: 'Autonomous Robot Armies',
    subtitle: 'Belt-Fed Unit Fabricators & Tactical Map Command',
    accentColor: '#b8e617',
    toastSummary: 'UF-01 Unit Fabricator & RD-01 Radar unlocked! Command fabricated robot squads from 02 TACTICAL MAP.',
    steps: [
      {
        badge: '01',
        heading: 'Manufacture Robots on Belts (UF-01)',
        body: 'Press [E] on UF-01 to pick a chassis (Skitter Drone → ForgeGuard Strider → Siege Breacher → Apex Mech) and belt in its parts.',
      },
      {
        badge: '02',
        heading: 'Command Squads on 02 TACTICAL MAP',
        body: 'Open [Tab] → 02 TACTICAL MAP. Click individual units or Shift+Drag (or click Box Select) to select a squad, then Right-Click any destination.',
      },
      {
        badge: '03',
        heading: 'Economic Warfare Against UESC',
        body: 'Send squads to destroy UESC Forward Extractors and Power Relays — starving Sector 07 weakens and stalls future UESC raids!',
      },
    ],
    hotkeys: [
      { key: 'Tab', label: '02 Tactical Map' },
      { key: 'Shift+Drag', label: 'Box-Select Units' },
      { key: 'RMB', label: 'Order Squad Move' },
    ],
    relatedBuildings: ['unit_fabricator', 'radar_tower'],
    proTip: 'Place RD-01 Tactical Radar Towers near your frontlines to reveal incoming UESC raids and outposts across a 240m radius.',
  },

  // 10. Fluid Pipes & Automated Thermal Power (Fixes Teaching Cliff #1!)
  {
    id: 'guide_fluids_thermal',
    code: 'FLD-03',
    category: 'logistics',
    title: 'Fluid Pipes & Automated Thermal Power',
    subtitle: 'Water Basins, 300 m³/min Pipes & 75 MW Thermal Plants',
    accentColor: '#38bdf8',
    toastSummary: 'FE-02 Fluid Extractor, P-04 Pipe & TG-75 Thermal Generator unlocked — say goodbye to hand-refueling Biomass!',
    steps: [
      {
        badge: '01',
        heading: 'Pump Coolant Water (FE-02 → P-04)',
        body: 'Place Fluid Extractor FE-02 (120 m³/min) on a Coolant Water basin or marsh pool, then connect CYAN fluid ports with Fluid Pipes (300 m³/min max).',
      },
      {
        badge: '02',
        heading: 'Golden Thermal Ratio (TG-75)',
        body: 'Each Thermal Generator (75 MW) burns 15 Carbonite/min + 45 m³/min Water. 3 Fluid Extractors (360 m³/min) cleanly feed 8 Thermal Generators (600 MW)!',
      },
      {
        badge: '03',
        heading: 'Inspect & Flush Pipes via [E]',
        body: 'Each pipe network carries one fluid type at a time. Press [E] on any pipe segment to inspect live fill level or Flush the network when re-routing.',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Inspect / Flush Pipe' },
      { key: 'V', label: 'Scan Carbonite & Water' },
    ],
    relatedBuildings: ['fluid_extractor', 'pipe', 'coal_generator'],
    proTip: 'Keep 1 Biomass Burner on standby to jump-start your Water Extractors if a Thermal Grid ever trips from overload.',
  },

  // 11. Maglev Unirail & Automated Timetables (Fixes Teaching Cliff #2!)
  {
    id: 'guide_maglev_trains',
    code: 'TRN-04',
    category: 'trains',
    title: 'Maglev Unirail & Automated Timetables',
    subtitle: 'Curved Splines, Station Wings & Bi-Directional Schedules',
    accentColor: '#18d8c0',
    toastSummary: 'Complete Maglev Fleet (TR-00..03 & TS-01) unlocked! Automate cross-map solid & fluid freight.',
    steps: [
      {
        badge: '01',
        heading: 'Snap Stations (TS-01) & Splines (TR-00)',
        body: 'Place two powered TS-01 Freight Stations (50 MW each). Click start & end points with TR-00 Maglev Rail — track ends auto-snap flush to station rails.',
      },
      {
        badge: '02',
        heading: 'Station Left-IN / Right-OUT Wings',
        body: 'TS-01 Left Wing accepts 2 Belts + 2 Pipes IN; Right Wing outputs 2 Belts + 2 Pipes OUT. Set each station to LOAD or UNLOAD in its [E] Console.',
      },
      {
        badge: '03',
        heading: 'Auto-Coupling & Timetables',
        body: 'Aim TR-01 Locomotive, TR-02 Solid Cars & TR-03 Tankers at the rail to snap & auto-couple. Open [E] → 02 TRAIN ROSTER to add stops & enable Autopilot!',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Station Console & Timetables' },
      { key: 'R', label: 'Flip Car Facing' },
    ],
    relatedBuildings: ['train_track', 'train_station', 'train_locomotive', 'train_solid_car', 'train_liquid_car'],
    proTip: 'TR-01 Locomotives support push-pull bi-directional travel — even a single-track point-to-point shuttle line works seamlessly!',
  },

  // 12. Long-Range Artillery Bombardment (HT-155)
  {
    id: 'guide_artillery',
    code: 'ART-04',
    category: 'warfare',
    title: 'Heavy Artillery & Railgun Defenses',
    subtitle: '420m Parabolic Shelling & Fire Missions',
    accentColor: '#f97316',
    toastSummary: 'HT-155 Artillery, DT-02 Rail Turret & SG-01 Dome Shield unlocked! Shell UESC outposts from 02 TACTICAL MAP.',
    steps: [
      {
        badge: '01',
        heading: 'Belt-Feed Ordnance Shells (HT-155)',
        body: 'Supply 45 MW power and belt HE, Cluster, or EMP shells into HT-155 (45m–420m range). EMP shells disable enemy turrets, shields & CIWS!',
      },
      {
        badge: '02',
        heading: 'Call Fire Missions on 02 TACTICAL MAP',
        body: 'Open [Tab] → 02 TACTICAL MAP, toggle 🎯 Artillery Mode, and click any hostile outpost or UESC compound to fire a coordinated salvo.',
      },
      {
        badge: '03',
        heading: 'Auto-Fire Counter-Battery',
        body: 'Press [E] on HT-155 to toggle Auto-Fire — batteries automatically shell spotted UESC outposts and raids inside radar coverage.',
      },
    ],
    hotkeys: [
      { key: 'Tab', label: '02 Map → Artillery Strike' },
      { key: 'E', label: 'Toggle Auto-Fire' },
    ],
    relatedBuildings: ['artillery_battery', 'turret_rail', 'shield_generator'],
    proTip: 'Fire an EMP barrage first to shut down UESC CIWS & shield domes, then follow with HE/Cluster salvos or a robot push!',
  },

  // 13. Dome Shield Generator & Power Scaling (SG-01)
  {
    id: 'guide_dome_shield',
    code: 'SHD-04',
    category: 'warfare',
    title: 'Dome Shield Generator (SG-01)',
    subtitle: 'Adjustable Radius vs. MW Power Headroom',
    accentColor: '#18d8c0',
    toastSummary: 'SG-01 Dome Shield online! Press [E] to tune dome radius (12m–64m) — larger domes draw significantly more MW.',
    steps: [
      {
        badge: '01',
        heading: 'Intercepts Gunfire, Shells & Missiles',
        body: 'SG-01 projects a spherical Bio-Teal force field that absorbs hostile shots, artillery shells, and missiles while letting friendly fire exit cleanly.',
      },
      {
        badge: '02',
        heading: 'Tune Radius to Fit Your Grid [E]',
        body: 'Open [E] on SG-01 to adjust dome radius from 12m (15 MW) up to 64m (224 MW). If grid power drops or overloads, the dome collapses!',
      },
      {
        badge: '03',
        heading: 'Watch for EMP & Reboot Timers',
        body: 'If enemy firepower shatters the dome, capacitors enter a brief reboot cycle — layer AR-08 walls and DT-01/02 turrets inside.',
      },
    ],
    hotkeys: [{ key: 'E', label: 'Tune Dome Radius' }],
    relatedBuildings: ['shield_generator'],
    proTip: 'Two compact 28m domes often protect a factory perimeter for far fewer MW than one maxed-out 64m dome.',
  },

  // 14. Petro-Polymers & Byproduct Backpressure (Fixes Teaching Cliff #1b!)
  {
    id: 'guide_petro_byproducts',
    code: 'PET-05',
    category: 'logistics',
    title: 'Refineries & Byproduct Backpressure',
    subtitle: 'Preventing Multi-Output Stalls in PB-30',
    accentColor: '#a855f7',
    toastSummary: 'PB-30 Petro-Bio Separator & FG-250 Fuel Generator unlocked! Keep both solid & fluid outputs moving.',
    steps: [
      {
        badge: '01',
        heading: 'Dual-Output Stalling Rule',
        body: 'Petro-Bio Separators (PB-30) output BOTH a solid product (Polymer/Elastomer) AND a fluid byproduct. If EITHER buffer fills up, the entire refinery halts!',
      },
      {
        badge: '02',
        heading: 'Use BM-09 Sink as a Pressure Valve',
        body: 'Route surplus Polymer, Coke, or Packaged Fluid via a Splitter into a Black Market Deconstructor (BM-09) so fuel power plants never stall.',
      },
      {
        badge: '03',
        heading: 'Scale Up to 250 MW Fuel Generators',
        body: 'Pipe refined Combustion Fuel or Hyper-Fuel into FG-250 turbines (250 MW each) to power heavy late-game manufacturing & shields.',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Inspect Refinery Buffers' },
      { key: 'C', label: 'Check Byproduct Chains' },
    ],
    relatedBuildings: ['refinery', 'fuel_generator', 'packager', 'sink'],
    proTip: 'Canister Sealers (CS-10) let you package excess liquid byproducts onto belts for sinking or long-distance belt transport.',
  },

  // 15. Integrated Air Defense — RD-01 + CIWS-01
  {
    id: 'guide_iads_air_defense',
    code: 'IADS-05',
    category: 'warfare',
    title: 'Integrated Air Defense (RD-01 + CIWS-01)',
    subtitle: 'Radar Data-Link, Smart Target Splitting & 3D LOS',
    accentColor: '#38bdf8',
    toastSummary: 'CIWS-01 Point-Defense unlocked! Pair with a powered RD-01 Radar for 155m range + smart target splitting.',
    steps: [
      {
        badge: '01',
        heading: 'Solo (85m) vs. Radar-Linked (155m)',
        body: 'A standalone CIWS-01 intercepts shells & missiles within 85m. Linking a powered friendly RD-01 Radar boosts intercept range to 155m!',
      },
      {
        badge: '02',
        heading: 'Smart Multi-Target De-Confliction',
        body: 'Radar-linked CIWS batteries automatically split fire across multiple simultaneous incoming shells/missiles instead of overkilling one target.',
      },
      {
        badge: '03',
        heading: 'Elevate for Clear 3D Line-of-Sight',
        body: 'CIWS-01 obeys real 3D line-of-sight — mount turrets on rooftops or elevated Foundation towers clear of tall walls and hills.',
      },
    ],
    hotkeys: [{ key: 'E', label: 'Check Radar Link Status' }],
    relatedBuildings: ['point_defense', 'radar_tower'],
    proTip: 'Protect your RD-01 Radar under a Dome Shield — if EMP disables your Radar, linked CIWS batteries temporarily drop back to 85m solo mode.',
  },

  // 16. Strategic Missile Silo (MS-01)
  {
    id: 'guide_missile_silo',
    code: 'ICBM-06',
    category: 'warfare',
    title: 'Strategic Missile Silo (MS-01)',
    subtitle: 'Map-Wide HE, EMP & Tactical Fission Strikes',
    accentColor: '#e62e4d',
    toastSummary: 'Subterranean MS-01 Missile Silo unlocked! Feed 3 belts + 1 fuel pipe, then launch from 02 TACTICAL MAP.',
    steps: [
      {
        badge: '01',
        heading: 'Assemble & Fuel the Missile',
        body: 'Press [E] on MS-01 to pick a warhead (HE-01, EMP-03, or Tactical Fission). Supply 85 MW, belt Hull + Guidance + Warhead, and pipe Rocket/Hyper/Ion Fuel.',
      },
      {
        badge: '02',
        heading: 'Launch Anywhere From 02 TACTICAL MAP',
        body: 'Once ARMED, open [Tab] → 02 TACTICAL MAP, click 🚀 Missile Strike, and designate any target across the entire 3 km basin.',
      },
      {
        badge: '03',
        heading: 'Overwhelm Enemy Pinwheel CIWS',
        body: 'UESC Sector 07 mounts 3 rooftop CIWS turrets on the Pinwheel wings. Launch an EMP missile or synchronized multi-silo salvo to punch through!',
      },
    ],
    hotkeys: [
      { key: 'E', label: 'Select Warhead Type' },
      { key: 'Tab', label: '02 Map → Launch ICBM' },
    ],
    relatedBuildings: ['missile_silo'],
    proTip: 'Tactical Fission impacts leave temporary fallout radiation zones — equip a Hazard Suit before marching infantry through ground zero.',
  },

  // 17. Toxic Gas, Radiation & Runner Gear
  {
    id: 'guide_hazards_gear',
    code: 'HAZ-03',
    category: 'exploration',
    title: 'Environmental Hazards & Runner Gear',
    subtitle: 'Toxic Gas Spires, Isotope Radiation & Body Slots',
    accentColor: '#a3e635',
    toastSummary: 'Hazardous zone detected! Equip Gas Mask (HEAD) or Hazard Suit (BODY) in [Tab] → 01 INVENTORY & GEAR.',
    steps: [
      {
        badge: '01',
        heading: 'Blighted Gas Marsh (Toxic Spires)',
        body: 'Erupting Toxic Gas Spires deal rapid toxin damage inside 14m. Craft & equip a Gas Mask in your HEAD slot (or Hazard Suit in BODY) for 100% immunity.',
      },
      {
        badge: '02',
        heading: 'Isotope Radiation & Fallout Zones',
        body: 'Nuclear ore, waste, and fission blasts emit ionizing radiation. Equip the Runner Hazard Suit in BODY to work safely around Fission Reactors.',
      },
      {
        badge: '03',
        heading: 'Mobility & Traversal Gear',
        body: 'Craft the Thruster Pack (BACK slot, 2× Space to fly on fuel) and Line-Zipper (75m ziplines) at the Runner Shell Armory (SA-04).',
      },
    ],
    hotkeys: [
      { key: 'Tab', label: '01 Inventory & Body Slots' },
      { key: '2× Space', label: 'Thruster Pack Hover' },
    ],
    relatedBuildings: ['shell_armory'],
    proTip: 'Natural out-of-combat health regen only restores +20 HP above your post-hit floor — keep Bio-Patch Kits stocked for deep expeditions.',
  },

  // 18. Endgame Fission & Quantum Looms
  {
    id: 'guide_endgame_fission_quantum',
    code: 'END-08',
    category: 'logistics',
    title: 'Fission Power & Oscillating Megawatt Loads',
    subtitle: 'FR-2500 Reactors, Synchrotrons & Quantum Looms',
    accentColor: '#d946ef',
    toastSummary: 'Endgame Megawatt tier unlocked! Plan extra MW headroom for Synchrotron & Quantum Loom power surges.',
    steps: [
      {
        badge: '01',
        heading: 'Oscillating Power Surges',
        body: 'Synchrotrons (250–1,500 MW) and Quantum Looms (0–2,000 MW) spike dramatically mid-cycle. Build grid capacity for peak surge, not average draw.',
      },
      {
        badge: '02',
        heading: '2,500 MW Fission & Waste Reprocessing',
        body: 'Fission Reactors require 240 m³/min Water + Fuel Rods and eject radioactive waste — belt waste into reprocessing or isolated storage far from spawn.',
      },
      {
        badge: '03',
        heading: 'Closed-Loop Endgame Recycling',
        body: 'Cetinite Coolant Water and Quantum Loom Dark-Space Residue loop back into inputs — merge recycled outputs cleanly ahead of fresh extractors.',
      },
    ],
    hotkeys: [{ key: 'C', label: 'Trace Endgame Chains' }],
    relatedBuildings: ['fission_reactor', 'synchrotron', 'transmuter', 'quantum_loom'],
    proTip: 'Completing Orbital Phase 5 launches the Slipspace Charter — or destroy UESC Sector 07 Command Core (HQ-07) for Military Victory!',
  },
];

export const TUTORIAL_CARDS_BY_ID: Record<string, TutorialCardDef> = Object.fromEntries(
  TUTORIAL_CARDS.map((c) => [c.id, c])
);

/** Pull-based War-Effort Unit & Defense Matchup Cards archived in 05 FIELD MANUAL */
export const COMBAT_MATCHUP_CARDS: CombatMatchupCardDef[] = [
  {
    id: 'matchup_skitter',
    code: 'SK-01',
    name: 'Recon Skitter Drone (Allied)',
    role: 'Fast Friendly Swarm & Flanker',
    accentColor: '#b8e617',
    strengths: 'High speed, cheap UF-01 production, flanks behind shielded Heavy Troopers effortlessly.',
    counteredBy: 'UESC DT-01 perimeter turrets and concentrated Trooper volleys.',
    tacticalNote: 'Send SK-01 packs around the flanks of UESC-HVY Heavy Shield Troopers to bypass their front shields!',
  },
  {
    id: 'matchup_trooper',
    code: 'UESC-02',
    name: 'UESC Security Trooper / FG-02 Strider',
    role: 'Base Ranged Infantry',
    accentColor: '#38bdf8',
    strengths: 'Patrols outposts and raids in squads; targets turrets and factory buildings from medium range.',
    counteredBy: 'DT-01 / DT-02 Turrets behind AR-08 ballistic glass, MIDA Pulse Rifle, Arc Stun Baton.',
    tacticalNote: 'Glass AR-08 fences let your turrets fire cleanly while soaking incoming Base Trooper volleys.',
  },
  {
    id: 'matchup_heavy_trooper',
    code: 'UESC-HVY',
    name: 'UESC Heavy Shield Trooper',
    role: 'Armored Hard-Light Phalanx Guard',
    accentColor: '#6366f1',
    strengths: 'Deploys a full-width frontal energy shield (Blue → Magenta → Red) and fires heavy suppression bursts through its gun slot.',
    counteredBy: 'Flanking shots from behind, Arc Stun Baton / DT-02 Rail shock stun (drops shield!), Cluster Charges, HT-155 Artillery.',
    tacticalNote: 'Watch the shield shift Blue → Magenta → Red as it weakens, or shock-stun it to drop its shield immediately!',
  },
  {
    id: 'matchup_walker',
    code: 'SB-05',
    name: 'Siege Breacher Walker',
    role: 'Armored Heavy Assault (Phase 3+)',
    accentColor: '#f97316',
    strengths: 'Heavy armor plating and high structural damage against perimeter walls.',
    counteredBy: 'DT-02 Heavy Rail Turret (shock stun!), HT-155 Artillery, Cluster Charges.',
    tacticalNote: 'DT-02 Rail Turrets briefly shock-stun Walkers on impact, giving allied units free damage windows.',
  },
  {
    id: 'matchup_apex',
    code: 'AM-08',
    name: 'Compiler Apex Mech',
    role: 'Apex Endgame Titan (Phase 4+)',
    accentColor: '#e62e4d',
    strengths: 'Massive HP pool and devastating firepower capable of breaching unshielded lines.',
    counteredBy: 'SG-01 Dome Shield + DT-02 Rail Batteries + Friendly SB-05/AM-08 Squads + MS-01 Strikes.',
    tacticalNote: 'Pair EMP Artillery/Missiles with Rail Turrets to lock down Apex Mechs before they close distance.',
  },
  {
    id: 'matchup_iads',
    code: 'IADS',
    name: 'Aerial Barrages & ICBMs',
    role: 'Artillery Shells & Strategic Missiles',
    accentColor: '#18d8c0',
    strengths: 'Long-range parabolic strikes that bypass perimeter walls completely.',
    counteredBy: 'RD-01 Radar + Elevated CIWS-01 Batteries (155m smart-split) + SG-01 Dome Shield.',
    tacticalNote: 'CIWS-01 intercepts shells mid-air; SG-01 catches anything that slips past your flak screen.',
  },
];

// =========================================================================
// TIER 0 SEQUENTIAL ONBOARDING STEPS (6 Hands-On Steps)
// =========================================================================

export interface Tier0TaskStatus {
  label: string;
  done: boolean;
  progress?: string;
}

export interface Tier0StepDef {
  id: Tier0MilestoneId;
  stepNum: number;
  title: string;
  hint: string;
  guideCardId: string;
  evaluate: (state: WorldState, playerId: string) => Tier0TaskStatus[];
}

function countPlayerBuildings(state: WorldState, types: BuildingType[]): number {
  let n = 0;
  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'player') continue;
    if (types.includes(b.type)) n++;
  }
  return n;
}

function countPlayerStructures(state: WorldState, types: string[]): number {
  let n = 0;
  for (const s of Object.values(state.structures)) {
    if ((s.teamId ?? 'player') !== 'player') continue;
    if (types.includes(s.type)) n++;
  }
  return n;
}

function hasAnyPoweredPlayerMachine(state: WorldState): boolean {
  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'player') continue;
    if (b.type === 'biomass_burner' && b.fuelBurnRemaining > 0) return true;
    if (b.powerStatus === 'powered' && (b.type === 'miner' || b.type === 'smelter' || b.type === 'constructor')) {
      return true;
    }
  }
  return false;
}

function hasPlayerPowerWire(state: WorldState): boolean {
  for (const line of state.powerLines) {
    const a = state.buildings[line.fromKey];
    const b = state.buildings[line.toKey];
    if (a && b && (a.teamId ?? 'player') === 'player' && (b.teamId ?? 'player') === 'player') {
      return true;
    }
  }
  return false;
}

function countActiveTutorialProbeEnemies(state: WorldState): number {
  let n = 0;
  for (const e of Object.values(state.enemies)) {
    if ((e.teamId ?? 'uesc') === 'uesc' && e.hp > 0 && e.guardLabel === 'UESC Recon Probe') {
      n++;
    }
  }
  return n;
}

export const TIER0_STEPS: Tier0StepDef[] = [
  {
    id: 't0_scan_mine',
    stepNum: 1,
    title: 'Survey & Harvest',
    hint: 'Press [V] to scan ore nodes, hold LMB on an ore deposit & harvest flora.',
    guideCardId: 'guide_drop_in',
    evaluate: (state, playerId) => {
      const p = state.players[playerId];
      const flags = state.progression.tutorial?.trackedFlags ?? {};
      const oreHeld =
        (p?.inventory.ore_ferrite ?? 0) +
        (p?.inventory.ore_cuprite ?? 0) +
        (p?.inventory.ore_regolith ?? 0) +
        (p?.inventory.ingot_ferrite ?? 0);
      const bioHeld =
        (p?.inventory.bio_raw ?? 0) +
        (p?.inventory.bio_sparkleaf ?? 0) +
        (p?.inventory.bio_unstable ?? 0) +
        (p?.inventory.fuel_biocell ?? 0);
      return [
        { label: 'Fire Telemetry Pulse Scan [V]', done: !!flags.scannedNode },
        {
          label: 'Mine raw ore (LMB on node)',
          done: !!flags.handMinedOre || oreHeld >= 6,
          progress: `${Math.min(6, oreHeld)}/6`,
        },
        {
          label: 'Harvest Bio-Fuel flora',
          done: !!flags.harvestedFlora || bioHeld >= 12,
          progress: `${Math.min(12, bioHeld)}/12`,
        },
      ];
    },
  },
  {
    id: 't0_basic_power',
    stepNum: 2,
    title: 'First Power Grid',
    hint: 'Open [Q], place Biomass Burner (G-01) + Power Pole (P-01), load bio-fuel [E] & wire [7].',
    guideCardId: 'guide_power_grid',
    evaluate: (state) => {
      const burners = countPlayerBuildings(state, ['biomass_burner', 'solar_panel', 'coal_generator']);
      const poles = countPlayerBuildings(state, ['power_pole', 'power_pole_mk2', 'power_pole_mk3']);
      const wired = hasPlayerPowerWire(state);
      const fueled = hasAnyPoweredPlayerMachine(state);
      return [
        { label: 'Place Biomass Burner (G-01)', done: burners >= 1, progress: `${Math.min(1, burners)}/1` },
        { label: 'Place Power Pole (P-01) & Wire [7]', done: poles >= 1 && wired },
        { label: 'Load fuel via [E] to energize grid', done: fueled },
      ];
    },
  },
  {
    id: 't0_first_line',
    stepNum: 3,
    title: 'First Automated Line',
    hint: 'Place Extractor Mk.1 on a node → Belt → Thermal Kiln (S-09) → Auto-Fabricator (C-35).',
    guideCardId: 'guide_first_automation',
    evaluate: (state) => {
      const miners = countPlayerBuildings(state, ['miner', 'miner_mk2', 'miner_mk3']);
      const belts = countPlayerBuildings(state, ['belt', 'belt_mk2', 'belt_mk3', 'belt_mk4', 'belt_mk5']);
      const smelters = countPlayerBuildings(state, ['smelter', 'foundry']);
      const constructors = countPlayerBuildings(state, ['constructor', 'assembler']);
      return [
        { label: 'Place Extractor Mk.1 on an ore node', done: miners >= 1, progress: `${Math.min(1, miners)}/1` },
        { label: 'Place Thermal Kiln (S-09)', done: smelters >= 1, progress: `${Math.min(1, smelters)}/1` },
        { label: 'Place Auto-Fabricator (C-35)', done: constructors >= 1, progress: `${Math.min(1, constructors)}/1` },
        { label: 'Connect with Conveyor Belts', done: belts >= 2, progress: `${Math.min(2, belts)}/2` },
      ];
    },
  },
  {
    id: 't0_architecture',
    stepNum: 4,
    title: 'Foundations & 100% Refund',
    hint: 'Place a Foundation Deck (AR-01) and press [F] (or Hold [X]) to dismantle 1 item for 100% refund.',
    guideCardId: 'guide_architecture_refund',
    evaluate: (state) => {
      const flags = state.progression.tutorial?.trackedFlags ?? {};
      const foundations = countPlayerStructures(state, ['foundation', 'ramp', 'glass_foundation', 'wall']);
      return [
        { label: 'Snap a Foundation / Ramp (AR-01/02)', done: foundations >= 1, progress: `${Math.min(1, foundations)}/1` },
        { label: 'Test 100% Dismantle Refund ([F] / Hold X)', done: !!flags.dismantledAny },
      ];
    },
  },
  {
    id: 't0_scripted_breach',
    stepNum: 5,
    title: 'First Contact: Automated Defense',
    hint: 'Place a DT-01 Kinetic Auto-Turret (wire + load/belt Kinetic Spikes) and clear the UESC Recon Probe!',
    guideCardId: 'guide_base_defense',
    evaluate: (state) => {
      const flags = state.progression.tutorial?.trackedFlags ?? {};
      const turrets = countPlayerBuildings(state, ['turret_kinetic', 'turret_rail']);
      const activeProbe = countActiveTutorialProbeEnemies(state);
      const probeCleared = !!flags.probeCleared || (!!flags.probeSpawned && activeProbe === 0);
      return [
        { label: 'Place Kinetic Auto-Turret (DT-01)', done: turrets >= 1, progress: `${Math.min(1, turrets)}/1` },
        { label: 'Neutralize UESC Recon Probe', done: probeCleared },
      ];
    },
  },
  {
    id: 't0_orbital_uplink',
    stepNum: 6,
    title: 'Orbital Charter Online',
    hint: 'Build the Orbital DCON Uplink (DCON-01) to open Paired Tiers 1–2 & begin Phase 1!',
    guideCardId: 'guide_milestones_dcon',
    evaluate: (state) => {
      const uplinks = countPlayerBuildings(state, ['orbital_uplink']);
      return [
        { label: 'Build Orbital DCON Uplink (DCON-01)', done: uplinks >= 1, progress: `${Math.min(1, uplinks)}/1` },
      ];
    },
  },
];

export function createInitialTutorialState(mode: GameMode): TutorialProgressState {
  const isSurvival = mode === 'survival';
  return {
    onboardingStepIndex: isSurvival ? 0 : TIER0_MILESTONE_IDS.length,
    onboardingSkipped: !isSurvival,
    popupsEnabled: isSurvival,
    seenCardIds: isSurvival ? ['guide_drop_in'] : [],
    queuedCardIds: isSurvival ? ['guide_drop_in'] : [],
    unreadCardIds: isSurvival ? ['guide_drop_in'] : [],
    discoveredFactions: [],
    trackedFlags: {},
  };
}

/** Ensures `state.progression.tutorial` exists and returns it cleanly. */
export function ensureTutorialState(state: WorldState): TutorialProgressState {
  if (!state.progression.tutorial) {
    const mode: GameMode = state.gameMode ?? (state.progression.sandboxUnlockAll ? 'sandbox' : 'survival');
    state.progression.tutorial = createInitialTutorialState(mode);
  }
  const t = state.progression.tutorial;
  if (!Array.isArray(t.seenCardIds)) t.seenCardIds = [];
  if (!Array.isArray(t.queuedCardIds)) t.queuedCardIds = [];
  if (!Array.isArray(t.unreadCardIds)) t.unreadCardIds = [];
  if (!Array.isArray(t.discoveredFactions)) t.discoveredFactions = [];
  if (!t.trackedFlags || typeof t.trackedFlags !== 'object') t.trackedFlags = {};
  return t;
}

/**
 * Queues an Explanation Card once (idempotent — never spams a card already seen in this run).
 * Returns true if the card was newly unlocked & queued.
 */
export function queueTutorialCard(state: WorldState, cardId: string): boolean {
  if (!TUTORIAL_CARDS_BY_ID[cardId]) return false;
  const tut = ensureTutorialState(state);
  if (tut.seenCardIds.includes(cardId)) return false;
  tut.seenCardIds.push(cardId);
  if (!tut.unreadCardIds.includes(cardId)) tut.unreadCardIds.push(cardId);
  if (!tut.queuedCardIds.includes(cardId)) tut.queuedCardIds.push(cardId);
  return true;
}

/** Marks a card as dismissed from the live popup banner (and optionally read in the Field Manual). */
export function acknowledgeTutorialCard(state: WorldState, cardId: string, markRead = false): void {
  const tut = ensureTutorialState(state);
  tut.queuedCardIds = tut.queuedCardIds.filter((id) => id !== cardId);
  if (markRead) {
    tut.unreadCardIds = tut.unreadCardIds.filter((id) => id !== cardId);
  }
}

export interface TutorialEvalCallbacks {
  spawnReconProbe: (targetX: number, targetZ: number) => void;
}

/**
 * Evaluates Tier 0 sequential onboarding steps, discovery-gated Cradle specimens,
 * and first-use contextual triggers deterministically on the simulation tick.
 */
export function evaluateTutorialTriggers(
  state: WorldState,
  playerId: string,
  cb?: TutorialEvalCallbacks
): void {
  const player = state.players[playerId];
  if (!player) return;
  const tut = ensureTutorialState(state);

  // 1. Discovery-gated Cradle Telemetry Lab specimen detection (always active so Survival players discover trees organically)
  const factions: CradleFaction[] = ['CYBERACME', 'ARACHNE', 'MIDA', 'SEKIGUCHI'];
  for (const fac of factions) {
    if (tut.discoveredFactions.includes(fac)) continue;
    const specimens = CRADLE_DISCOVERY_ITEMS[fac];
    const hasSpecimen = specimens.some((id) => (player.inventory[id] ?? 0) > 0);
    if (hasSpecimen) {
      tut.discoveredFactions.push(fac);
      queueTutorialCard(state, 'guide_cradle_discovery');
    }
  }

  // 2. First-use contextual building triggers (solves Fluids, Trains, Shields, Refineries, IADS, Silos, Endgame cliffs)
  const contextualBuildingCards: Array<[BuildingType[], string]> = [
    [['fluid_extractor', 'pipe', 'coal_generator'], 'guide_fluids_thermal'],
    [['train_track', 'train_station', 'train_locomotive'], 'guide_maglev_trains'],
    [['unit_fabricator'], 'guide_robot_army'],
    [['artillery_battery'], 'guide_artillery'],
    [['shield_generator'], 'guide_dome_shield'],
    [['refinery', 'fuel_generator'], 'guide_petro_byproducts'],
    [['point_defense'], 'guide_iads_air_defense'],
    [['missile_silo'], 'guide_missile_silo'],
    [['fission_reactor', 'synchrotron', 'quantum_loom'], 'guide_endgame_fission_quantum'],
  ];

  for (const [types, cardId] of contextualBuildingCards) {
    if (tut.seenCardIds.includes(cardId)) continue;
    if (countPlayerBuildings(state, types) > 0) {
      queueTutorialCard(state, cardId);
    }
  }

  // 3. Environmental hazard exposure trigger
  if (tut.trackedFlags.enteredToxicGas || tut.trackedFlags.enteredRadiation) {
    queueTutorialCard(state, 'guide_hazards_gear');
  }

  // 4. Tier 0 Sequential Hands-On Onboarding Progression (Survival / non-skipped only)
  if (isOnboardingComplete(state)) return;

  const stepIdx = Math.max(0, Math.min(TIER0_STEPS.length - 1, tut.onboardingStepIndex));
  const step = TIER0_STEPS[stepIdx];
  if (!step) return;

  // Step 0.5 ("First Contact"): spawn a gentle, low-risk 2-Skitter UESC Recon Probe once the player places DT-01 (or after 4s on step 5)
  if (step.id === 't0_scripted_breach' && !tut.trackedFlags.probeSpawned) {
    const turrets = countPlayerBuildings(state, ['turret_kinetic', 'turret_rail']);
    if (turrets >= 1 && cb) {
      tut.trackedFlags.probeSpawned = true;
      cb.spawnReconProbe(player.x, player.z);
    }
  } else if (step.id === 't0_scripted_breach' && tut.trackedFlags.probeSpawned && !tut.trackedFlags.probeCleared) {
    if (countActiveTutorialProbeEnemies(state) === 0) {
      tut.trackedFlags.probeCleared = true;
    }
  }

  const tasks = step.evaluate(state, playerId);
  const allDone = tasks.every((t) => t.done);
  if (allDone) {
    const mId = step.id;
    if (!state.progression.unlockedMilestones.includes(mId)) {
      state.progression.unlockedMilestones.push(mId);
    }
    const mDef = HUB_MILESTONES_BY_ID[mId];
    if (mDef?.guideCardId) {
      queueTutorialCard(state, mDef.guideCardId);
    }
    tut.onboardingStepIndex = stepIdx + 1;
    // Once Tier 0 completes, ensure guide_milestones_dcon is queued & pin default Tier 1 milestone if none selected
    if (tut.onboardingStepIndex >= TIER0_MILESTONE_IDS.length) {
      queueTutorialCard(state, 'guide_milestones_dcon');
      if (!state.progression.activeMilestoneId) {
        state.progression.activeMilestoneId = 'tier1_bio_processing';
      }
    }
  }
}

/** Completes all remaining Tier 0 steps immediately (for returning Survival veterans). */
export function skipTier0Onboarding(state: WorldState): void {
  const tut = ensureTutorialState(state);
  tut.onboardingSkipped = true;
  tut.onboardingStepIndex = TIER0_MILESTONE_IDS.length;
  for (const mId of TIER0_MILESTONE_IDS) {
    if (!state.progression.unlockedMilestones.includes(mId)) {
      state.progression.unlockedMilestones.push(mId);
    }
  }
  queueTutorialCard(state, 'guide_milestones_dcon');
  if (!state.progression.activeMilestoneId) {
    state.progression.activeMilestoneId = 'tier1_bio_processing';
  }
}
