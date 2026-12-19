// ============================================================================
//  DATA — factions, unit types, weapons, formations, ships, production, roles
// ============================================================================
const REP = 'REP', CIS = 'CIS';
const SIDES = [REP, CIS];
const enemyOf = s => s === REP ? CIS : REP;

const FAC = {
  REP: { name: 'Galactic Republic', short: 'Republic', army: 'Grand Army of the Republic', abbr: 'GAR',
    col: '#4fa3ff', fill: '#9fcdf7', fillDim: '#5d7f9f', dark: '#14324f', bolt: '#9be7ff', text: '#bfe0ff' },
  CIS: { name: 'Confederacy of Independent Systems', short: 'Separatists', army: 'Separatist Droid Army', abbr: 'CIS',
    col: '#ff6a4d', fill: '#f5a593', fillDim: '#9a6a5e', dark: '#4f1a10', bolt: '#ff5c4d', text: '#ffc6b8' },
};

// ---------------------------------------------------------------------------
// Weapons (tactical). rng/sight in tiles, rof in seconds between shots.
// at: anti-armour weapon; splash: radius in tiles; sdmg: splash damage to infantry
// ---------------------------------------------------------------------------
const WPN = {
  rifle:       { rng: 22, acc: 0.38, dmg: 45,  rof: 0.95, sup: 0.06 },
  rotary:      { rng: 22, acc: 0.22, dmg: 26,  rof: 0.20, sup: 0.09, heavy: 1 },
  rocket:      { rng: 24, acc: 0.55, dmg: 340, rof: 6.0,  sup: 0.40, at: 1, splash: 0.8, sdmg: 40 },
  e5:          { rng: 18, acc: 0.27, dmg: 34,  rof: 1.05, sup: 0.05 },
  wrist:       { rng: 16, acc: 0.30, dmg: 32,  rof: 0.50, sup: 0.09 },
  twin:        { rng: 18, acc: 0.26, dmg: 30,  rof: 0.26, sup: 0.10, heavy: 1 },
  mass:        { rng: 36, acc: 0.45, dmg: 380, rof: 5.0,  sup: 0.50, at: 1, splash: 1.6, sdmg: 38 },
  atteGun:     { rng: 24, acc: 0.33, dmg: 40,  rof: 0.45, sup: 0.12, heavy: 1 },
  aatCannon:   { rng: 30, acc: 0.42, dmg: 260, rof: 4.2,  sup: 0.45, at: 1, splash: 1.5, sdmg: 35 },
  aatLaser:    { rng: 22, acc: 0.22, dmg: 34,  rof: 0.55, sup: 0.10, heavy: 1 },
  spiderCannon:{ rng: 28, acc: 0.38, dmg: 180, rof: 3.0,  sup: 0.35, at: 1, splash: 1.2, sdmg: 40 },
  laatGun:     { rng: 20, acc: 0.35, dmg: 45,  rof: 0.15, sup: 0.15, heavy: 1 },
  saber:       { rng: 2.4, acc: 0.85, dmg: 120, rof: 1.35, sup: 0.25, melee: 1 },
  saber2:      { rng: 2.4, acc: 0.85, dmg: 120, rof: 1.2, sup: 0.25, melee: 1 },   // a Sith's red blade (quicker, fiercer cuts)
  pistols:     { rng: 18, acc: 0.42, dmg: 40,  rof: 0.55, sup: 0.07 },
  // ---- squad specialists ----
  // lob: an arcing round that bursts where it lands (cover helps less); min: can't fire closer than this
  launcher:    { rng: 26, min: 3, acc: 0.5,  dmg: 50,  rof: 4.5,  sup: 0.38, splash: 1.6, sdmg: 40, lob: 1, absMul: 2.6, heavy: 1 },
  launcherB:   { rng: 22, min: 3, acc: 0.38, dmg: 45,  rof: 5.0,  sup: 0.32, splash: 1.5, sdmg: 36, lob: 1, absMul: 2.6, heavy: 1 },
  // flame: burns everything in a cone each tick, cover barely helps, shakes the nerve
  flame:       { rng: 6.5, acc: 0.9, dmg: 5.5, rof: 0.25, sup: 0.22, flame: 1, cone: 0.42, absMul: 0.8, heavy: 1 },
  flameB:      { rng: 6,  acc: 0.85, dmg: 5,   rof: 0.28, sup: 0.2,  flame: 1, cone: 0.4,  absMul: 0.8, heavy: 1 },
  // snipe: one aimed shot; base is its own hit chance (it isn't massed fire), much better standing still
  sniper:      { rng: 42, acc: 0.95, dmg: 85,  rof: 3.6,  sup: 0.2,  snipe: 1, base: 0.16, absMul: 1.4 },
  sniperB:     { rng: 36, acc: 0.7,  dmg: 70,  rof: 4.0,  sup: 0.16, snipe: 1, base: 0.11, absMul: 1.4 },
  carbine:     { rng: 18, acc: 0.42, dmg: 40,  rof: 0.95, sup: 0.05 },
  rocketB:     { rng: 22, acc: 0.45, dmg: 300, rof: 6.5,  sup: 0.35, at: 1, splash: 0.8, sdmg: 35, absArm: 0.4 },
  vibro:       { rng: 2.2, acc: 0.7, dmg: 30,  rof: 0.9,  sup: 0.2,  melee: 1, base: 0.45, absMul: 0.35 },
  // ---- more vehicles ----
  atrtGun:     { rng: 22, acc: 0.28, dmg: 32,  rof: 0.28, sup: 0.11, heavy: 1 },
  atrtMortar:  { rng: 26, min: 5, acc: 0.45, dmg: 45, rof: 6.5, sup: 0.35, splash: 1.5, sdmg: 38, lob: 1, absMul: 2.0 },
  saberCannon: { rng: 32, acc: 0.45, dmg: 240, rof: 3.4,  sup: 0.42, at: 1, splash: 1.3, sdmg: 34 },
  saberLaser:  { rng: 22, acc: 0.24, dmg: 32,  rof: 0.4,  sup: 0.10, heavy: 1 },
  // deploy: the walker has to stop and plant its third leg before the big gun will fire
  atapCannon:  { rng: 46, min: 6, acc: 0.5, dmg: 460, rof: 6.5, sup: 0.6, at: 1, splash: 2.4, sdmg: 55, deploy: 1 },
  atapGun:     { rng: 22, acc: 0.26, dmg: 34,  rof: 0.45, sup: 0.10, heavy: 1 },
  stapGun:     { rng: 18, acc: 0.26, dmg: 30,  rof: 0.32, sup: 0.09, heavy: 1 },
  // salvo: missiles per launch; atDmg: what each does to a vehicle it lands on
  hailfire:    { rng: 40, min: 7, acc: 0.42, dmg: 60, rof: 8.0, sup: 0.45, splash: 1.8, sdmg: 46, lob: 1, salvo: 3, atDmg: 300, absMul: 1.5 },
  og9Laser:    { rng: 44, acc: 0.5, dmg: 520, rof: 5.5,  sup: 0.55, at: 1, splash: 1.5, sdmg: 50 },
  og9Gun:      { rng: 24, acc: 0.28, dmg: 36,  rof: 0.5,  sup: 0.10, heavy: 1 },
};

// Global lethality scale (tuned so a battalion fight lasts minutes, not seconds)
const ACC_SCALE = 0.034, ACC_SCALE_AT = 0.16; // AT weapons against vehicles use the second scale

// Unit types (tactical). spd in tiles/s. armor: H heavy, M medium.
const UT = {
  cloneSgt: { side: REP, name: 'Clone sergeant', short: 'SGT', hp: 110, spd: 1.6, sight: 28, inf: 1, w: 'rifle', glyph: 'S', leader: 1 },
  clone:    { side: REP, name: 'Clone trooper', short: 'TRP', hp: 100, spd: 1.6, sight: 26, inf: 1, w: 'rifle', glyph: '' },
  cloneH:   { side: REP, name: 'Clone heavy gunner', short: 'HVY', hp: 110, spd: 1.45, sight: 24, inf: 1, w: 'rotary', glyph: 'H' },
  cloneAT:  { side: REP, name: 'Clone AT trooper', short: 'AT', hp: 100, spd: 1.5, sight: 26, inf: 1, w: 'rocket', glyph: 'A' },
  oom:      { side: CIS, name: 'Commander droid', short: 'CMD', hp: 60, spd: 1.1, sight: 24, inf: 1, droid: 1, w: 'e5', glyph: 'C', leader: 1, relay: 11 },
  b1:       { side: CIS, name: 'B1 battle droid', short: 'B1', hp: 40, spd: 1.1, sight: 22, inf: 1, droid: 1, w: 'e5', glyph: '' },
  b2:       { side: CIS, name: 'B2 super battle droid', short: 'B2', hp: 170, spd: 0.95, sight: 22, inf: 1, droid: 1, w: 'wrist', glyph: '2', sigRes: 1 },
  dk:       { side: CIS, name: 'Droideka', short: 'DKA', hp: 220, shield: 320, spd: 2.8, sight: 24, inf: 1, droid: 1, w: 'twin', glyph: 'D' },
  atte:     { side: REP, name: 'AT-TE walker', short: 'AT-TE', hp: 1500, armor: 'H', spd: 0.85, sight: 32, veh: 1, w: 'mass', w2: 'atteGun', size: 1.9 },
  aat:      { side: CIS, name: 'AAT battle tank', short: 'AAT', hp: 950, armor: 'H', spd: 1.35, sight: 30, veh: 1, droid: 1, w: 'aatCannon', w2: 'aatLaser', size: 1.6, sigRes: 1 },
  spider:   { side: CIS, name: 'Dwarf spider droid', short: 'SPDR', hp: 480, armor: 'M', spd: 0.85, sight: 28, veh: 1, droid: 1, w: 'spiderCannon', size: 1.2 },
  atrt:     { side: REP, name: 'AT-RT walker', short: 'AT-RT', hp: 300, armor: 'L', spd: 2.5, sight: 34, veh: 1, w: 'atrtGun', w2: 'atrtMortar', size: 1.0 },
  tx130:    { side: REP, name: 'TX-130 Saber tank', short: 'SABER', hp: 850, armor: 'H', spd: 1.7, sight: 30, veh: 1, w: 'saberCannon', w2: 'saberLaser', size: 1.5, hover: 1 },
  atap:     { side: REP, name: 'AT-AP walker', short: 'AT-AP', hp: 1250, armor: 'H', spd: 0.9, sight: 34, veh: 1, w: 'atapCannon', w2: 'atapGun', size: 1.8, deploy: 1 },
  stap:     { side: CIS, name: 'STAP', short: 'STAP', hp: 160, armor: 'L', spd: 3.0, sight: 30, veh: 1, droid: 1, w: 'stapGun', size: 0.9, hover: 1 },
  barc:     { side: REP, name: 'BARC speeder', short: 'BARC', hp: 220, armor: 'L', spd: 3.4, sight: 30, veh: 1, w: 'stapGun', size: 0.9, hover: 1 },
  hailfire: { side: CIS, name: 'Hailfire droid', short: 'HAIL', hp: 700, armor: 'M', spd: 1.4, sight: 28, veh: 1, droid: 1, w: 'hailfire', size: 1.4 },
  og9:      { side: CIS, name: 'OG-9 homing spider droid', short: 'OG-9', hp: 2300, armor: 'H', spd: 0.7, sight: 36, veh: 1, droid: 1, w: 'og9Laser', w2: 'og9Gun', size: 2.5, sigRes: 1 },
  relay:    { side: CIS, name: 'Droid control relay', short: 'RELAY', hp: 1700, armor: 'H', spd: 0, sight: 14, struct: 1, relay: 40, size: 1.8 },
  cp:       { side: REP, name: 'Forward command post', short: 'CP', hp: 1600, armor: 'H', spd: 0, sight: 18, struct: 1, size: 1.8 },
  jedi:     { side: REP, name: 'Jedi Knight', short: 'JEDI', hp: 430, spd: 2.3, sight: 38, inf: 1, w: 'saber', glyph: 'J', hero: 1, deflect: 0.6, force: 12 },
  cloneCmdr:{ side: REP, name: 'Clone commander', short: 'CMDR', hp: 170, spd: 1.7, sight: 30, inf: 1, w: 'pistols', glyph: 'K', leader: 1, aura: 1 },
  acolyte:  { side: CIS, name: 'Sith', short: 'SITH', hp: 440, spd: 2.25, sight: 38, inf: 1, w: 'saber2', glyph: 'X', hero: 1, deflect: 0.56, force: 12 },
  aagun:    { side: null, name: 'Anti-air emplacement', short: 'AA', hp: 1100, armor: 'M', spd: 0, sight: 22, struct: 1, size: 1.4, aa: 1 },
  mortarR:  { side: REP, name: 'Mortar pit', short: 'MORTAR', hp: 650, armor: 'M', spd: 0, sight: 12, struct: 1, size: 1.2, mortar: 1 },
  mortarC:  { side: CIS, name: 'Droid mortar pit', short: 'MORTAR', hp: 650, armor: 'M', spd: 0, sight: 12, struct: 1, size: 1.2, mortar: 1 },
  tactical: { side: CIS, name: 'Tactical droid', short: 'TAC', hp: 260, spd: 1.0, sight: 30, inf: 1, droid: 1, w: 'e5', glyph: 'T', leader: 1, relay: 18, aura: 1, sigRes: 1 },
  // ---- squad specialists (one or two in every squad) ----
  cloneGren:  { side: REP, name: 'Clone grenadier', short: 'GRN', hp: 100, spd: 1.5, sight: 26, inf: 1, w: 'launcher', glyph: 'G', cls: 'grenadier' },
  cloneMedic: { side: REP, name: 'Clone medic', short: 'MED', hp: 100, spd: 1.65, sight: 26, inf: 1, w: 'carbine', glyph: '+', medic: 1, cls: 'medic' },
  cloneFlame: { side: REP, name: 'Clone flametrooper', short: 'FLM', hp: 130, spd: 1.4, sight: 19, inf: 1, w: 'flame', glyph: 'F', cls: 'flame' },
  cloneJet:   { side: REP, name: 'Clone jet trooper', short: 'JET', hp: 95, spd: 1.75, sight: 28, inf: 1, w: 'rifle', glyph: 'J', jump: 15, cls: 'jet' },
  b1Gren:     { side: CIS, name: 'B1 grenadier droid', short: 'B1-G', hp: 40, spd: 1.05, sight: 22, inf: 1, droid: 1, w: 'launcherB', glyph: 'G', cls: 'grenadier' },
  b1Rocket:   { side: CIS, name: 'B1 rocket droid', short: 'B1-R', hp: 45, spd: 1.0, sight: 22, inf: 1, droid: 1, w: 'rocketB', glyph: 'A', cls: 'rocket' },
  repair:     { side: CIS, name: 'Battlefield repair droid', short: 'RPR', hp: 70, spd: 1.2, sight: 22, inf: 1, droid: 1, w: 'e5', glyph: '+', repair: 1, cls: 'repair' },
  b1Flame:    { side: CIS, name: 'B1 flame droid', short: 'B1-F', hp: 60, spd: 1.0, sight: 17, inf: 1, droid: 1, w: 'flameB', glyph: 'F', cls: 'flame' },
  b2Gren:     { side: CIS, name: 'B2 grenadier', short: 'B2-G', hp: 170, spd: 0.95, sight: 22, inf: 1, droid: 1, w: 'launcherB', glyph: 'G', sigRes: 1, cls: 'grenadier' },
  b2rp:       { side: CIS, name: 'B2-RP rocket droid', short: 'B2-RP', hp: 150, spd: 1.0, sight: 24, inf: 1, droid: 1, w: 'wrist', glyph: 'J', sigRes: 1, jump: 14, cls: 'jet' },
  // ---- special teams ----
  cloneSniper:{ side: REP, name: 'Clone sharpshooter', short: 'SNP', hp: 95, spd: 1.55, sight: 34, inf: 1, w: 'sniper', glyph: '', cls: 'sniper' },
  cloneScout: { side: REP, name: 'ARF scout trooper', short: 'ARF', hp: 90, spd: 1.9, sight: 34, inf: 1, w: 'carbine', glyph: 'R', stealth: 0.5, spotter: 1, cls: 'stealth' },
  b1Sniper:   { side: CIS, name: 'B1 marksman droid', short: 'B1-M', hp: 45, spd: 1.05, sight: 30, inf: 1, droid: 1, w: 'sniperB', glyph: '', cls: 'sniper' },
  bx:         { side: CIS, name: 'BX commando droid', short: 'BX', hp: 120, spd: 2.2, sight: 28, inf: 1, droid: 1, w: 'e5', w2: 'vibro', glyph: 'X', stealth: 0.55, sigRes: 1, cls: 'stealth' },
  infil:      { side: CIS, name: 'Infiltrator droid', short: 'INF', hp: 130, spd: 1.9, sight: 28, inf: 1, droid: 1, w: 'e5', w2: 'vibro', glyph: '', sigRes: 1, cls: 'stealth', look: 'clone' },
};

// The classes you can play as a single soldier (level 0), the squad that carries them, and their ability (E)
const PC_CLASSES = {
  REP: [['clone', 'Rifleman', 'clone_squad'], ['cloneH', 'Heavy gunner', 'clone_squad'], ['cloneAT', 'AT trooper', 'clone_squad'], ['cloneGren', 'Grenadier', 'clone_squad'],
        ['cloneMedic', 'Medic', 'clone_squad'], ['cloneFlame', 'Flametrooper', 'clone_squad'], ['cloneJet', 'Jet trooper', 'clone_squad'], ['cloneSniper', 'Sniper', 'sniper_team'], ['cloneScout', 'ARF scout', 'scout_team']],
  CIS: [['b1', 'B1 battle droid', 'b1_platoon'], ['b2', 'B2 super battle droid', 'b2_squad'], ['b1Gren', 'Grenadier droid', 'b1_platoon'], ['b1Rocket', 'Rocket droid', 'b1_platoon'],
        ['repair', 'Repair droid', 'b1_platoon'], ['b1Flame', 'Flame droid', 'b1_platoon'], ['b2rp', 'B2-RP rocket droid', 'b2_squad'], ['b1Sniper', 'Marksman', 'marksman_team'], ['bx', 'BX commando', 'bx_squad']],
};
const PC_ABILITY = {
  cloneSniper: { name: 'Steady aim', cd: 15, desc: 'For 6 s every shot is far more accurate and finds a weak point (+45% damage). Stand still.' },
  b1Sniper: { name: 'Steady aim', cd: 15, desc: 'For 6 s every shot is far more accurate and finds a weak point (+45% damage). Stand still.' },
  cloneScout: { name: 'Mark targets', cd: 14, desc: 'Marks every enemy you can see within 8 tiles of the cursor for 10 s: everyone hits them more often, and the guns land tighter.' },
  bx: { name: 'Cloak', cd: 20, desc: 'For 6 s the enemy only sees you from point-blank range.' },
  cloneMedic: { name: 'Patch up', cd: 6, desc: 'Gets a downed trooper next to you back on his feet, or patches up the most hurt one within 4 tiles.' },
  repair: { name: 'Repair', cd: 6, desc: 'Reactivates a fallen B1 next to you, or repairs the most damaged droid or tank within 4 tiles.' },
  cloneJet: { name: 'Jetpack jump', cd: 9, desc: 'Jump to the cursor (up to 15 tiles), over walls, cliffs and rivers.' },
  b2rp: { name: 'Rocket jump', cd: 9, desc: 'Fly to the cursor (up to 14 tiles), over walls, cliffs and rivers.' },
};

// Formation leaf groups. list = member order (members removed from the end).
const GK = {
  // (the battlefield shows half the men, from the front of the list: sergeant, riflemen, heavy gunner, AT trooper,
  //  grenadier, medic and one specialist — a flametrooper, or a jet trooper in every other squad)
  clone_squad: { side: REP, size: 20, label: 'Squad', ech: 1, sym: 'inf', fts: 4,
    list: ['cloneSgt', 'clone', 'clone', 'cloneH', 'cloneAT', 'cloneGren', 'cloneMedic', 'cloneFlame', 'clone', 'clone',
           'clone', 'clone', 'clone', 'cloneH', 'clone', 'clone', 'clone', 'clone', 'cloneAT', 'clone'] },
  b1_platoon: { side: CIS, size: 37, label: 'B1 Platoon', ech: 3, sym: 'inf', fts: 3,
    list: ['oom', 'b1', 'b1', 'b1Gren', 'b1Rocket', 'repair', 'b1Flame'].concat(Array(30).fill('b1')) },
  b2_squad: { side: CIS, size: 12, label: 'B2 Squad', ech: 1, sym: 'inf', fts: 2, list: ['b2', 'b2', 'b2Gren', 'b2rp', 'b2', 'b2'].concat(Array(6).fill('b2')) },
  // special teams: shown one for one
  sniper_team: { side: REP, size: 4, label: 'Sniper Team', ech: 1, sym: 'recon', fts: 2, role: 'sniper', list: Array(4).fill('cloneSniper') },
  scout_team: { side: REP, size: 4, label: 'ARF Scout Team', ech: 1, sym: 'recon', fts: 2, role: 'stealth', list: Array(4).fill('cloneScout') },
  marksman_team: { side: CIS, size: 4, label: 'Marksman Team', ech: 1, sym: 'recon', fts: 2, role: 'sniper', list: Array(4).fill('b1Sniper') },
  bx_squad: { side: CIS, size: 4, label: 'BX Commando Squad', ech: 1, sym: 'recon', fts: 2, role: 'stealth', list: Array(4).fill('bx') },
  infil_team: { side: CIS, size: 4, label: 'Infiltrator Team', ech: 1, sym: 'recon', fts: 1, role: 'stealth', list: Array(4).fill('infil') },
  turn_squad: { side: REP, size: 16, label: 'Reprogrammed B1 Squad', ech: 1, sym: 'inf', fts: 2, list: ['b1', 'b1', 'b1Rocket', 'b1', 'b1Gren', 'b1', 'b1', 'b1Rocket'].concat(Array(8).fill('b1')) },
  dk_squad: { side: CIS, size: 4, label: 'Droideka Team', ech: 1, sym: 'inf', fts: 1, list: Array(4).fill('dk') },
  atte_plt: { side: REP, size: 3, label: 'AT-TE Platoon', ech: 3, sym: 'armor', fts: 1, veh: 1, list: Array(3).fill('atte') },
  aat_plt: { side: CIS, size: 4, label: 'AAT Platoon', ech: 3, sym: 'armor', fts: 1, veh: 1, list: Array(4).fill('aat') },
  spider_sec: { side: CIS, size: 3, label: 'Spider Section', ech: 2, sym: 'armor', fts: 1, veh: 1, list: Array(3).fill('spider') },
  // raider: fast vehicles that hang off the enemy's flank and hit what's exposed; support: heavy guns that keep their distance
  atrt_sec: { side: REP, size: 4, label: 'AT-RT Section', ech: 2, sym: 'recon', fts: 2, veh: 1, role: 'raider', list: Array(4).fill('atrt') },
  tx130_plt: { side: REP, size: 3, label: 'Saber Tank Platoon', ech: 3, sym: 'armor', fts: 1, veh: 1, list: Array(3).fill('tx130') },
  atap_sec: { side: REP, size: 2, label: 'AT-AP Section', ech: 2, sym: 'arty', fts: 1, veh: 1, role: 'support', standoff: 34, list: Array(2).fill('atap') },
  stap_sec: { side: CIS, size: 4, label: 'STAP Squadron', ech: 2, sym: 'recon', fts: 2, veh: 1, role: 'raider', list: Array(4).fill('stap') },
  hailfire_sec: { side: CIS, size: 2, label: 'Hailfire Section', ech: 2, sym: 'arty', fts: 1, veh: 1, role: 'support', standoff: 30, list: Array(2).fill('hailfire') },
  og9_sec: { side: CIS, size: 1, label: 'Homing Spider Droid', ech: 2, sym: 'armor', fts: 1, veh: 1, list: ['og9'] },
  hq_rep: { side: REP, size: 3, label: 'Command Section', ech: 1, sym: 'inf', fts: 1, list: ['cloneCmdr', 'clone', 'clone'] },
  hq_cis: { side: CIS, size: 3, label: 'Tactical Command', ech: 1, sym: 'inf', fts: 1, list: ['tactical', 'b2', 'b2'] },
  jedi: { side: REP, size: 1, label: 'Jedi', ech: 1, sym: 'inf', fts: 1, hero: 1, list: ['jedi'] },
  acolyte: { side: CIS, size: 1, label: 'Sith', ech: 1, sym: 'inf', fts: 1, hero: 1, list: ['acolyte'] },
};
const ECH_MARK = ['', '•', '••', '•••', 'I', 'II', 'III', 'X', 'XX'];

// ---------------------------------------------------------------------------
// Abstract (statistical) values derived from the same tactical stats, so both
// resolution modes agree. ai = anti-infantry HP/s, aa = anti-armour HP/s,
// tough = effective HP per member. Calibrated by ABS_K (see calibration test).
// ---------------------------------------------------------------------------
const ABS = {};
for (const k in WPN) WPN[k].key = k;
(function deriveAbstract() {
  function wInf(w) { if (!w) return 0; const W = WPN[w]; let d = Math.min(W.dmg, 55); if (W.at) d = (W.sdmg || 40) * 0.45; return ACC_SCALE * W.acc * d / W.rof * (W.absMul || 1) * (W.salvo || 1); }
  function wArm(w) { if (!w) return 0; const W = WPN[w]; return (W.at ? ACC_SCALE_AT * W.acc * W.dmg / W.rof : W.atDmg ? ACC_SCALE_AT * W.acc * W.atDmg * (W.salvo || 1) / W.rof * 0.5 : ACC_SCALE * W.acc * W.dmg / W.rof * 0.06) * (W.absArm || 1); }
  for (const k in UT) {
    const T = UT[k];
    const ai = wInf(T.w) + wInf(T.w2) * 0.9;
    const aa = wArm(T.w) + wArm(T.w2) * 0.5;
    ABS[k] = { ai, aa, tough: T.hp + (T.shield || 0) * 0.6 };
  }
  for (const g in GK) {
    const K = GK[g]; let ai = 0, aa = 0, tough = 0;
    for (const m of K.list) { ai += ABS[m].ai; aa += ABS[m].aa; tough += ABS[m].tough; }
    const n = K.list.length;
    K.ai = ai / n; K.aa = aa / n; K.tough = tough / n;
    K.inf = K.veh ? 0 : 1;
  }
})();
const ABS_K = { inf: 0.2, arm: 0.06, front: 0.016, cloneCover: 1.6, droidCover: 1.0 };
// how many clones one droid is worth in rough force comparisons (square-law equivalent of the battalion mix)
const DROID_EQ = 0.6;

// ---------------------------------------------------------------------------
// Ships
// ---------------------------------------------------------------------------
const SHIP = {
  venator:    { side: REP, name: 'Venator-class Star Destroyer', short: 'VEN', fp: 12, hull: 1200, shield: 800, fighters: 4, cargo: 1, cost: 500, build: 220, cls: 'capital' },
  acclamator: { side: REP, name: 'Acclamator assault ship', short: 'ACC', fp: 4, hull: 650, shield: 320, fighters: 0, cargo: 2, cost: 240, build: 140, cls: 'transport' },
  arquitens:  { side: REP, name: 'Arquitens light cruiser', short: 'ARQ', fp: 5, hull: 380, shield: 260, fighters: 0, cargo: 0, cost: 160, build: 110, cls: 'escort' },
  lucrehulk:  { side: CIS, name: 'Lucrehulk droid control ship', short: 'LUC', fp: 11, hull: 2400, shield: 500, fighters: 6, cargo: 3, cost: 620, build: 280, cls: 'capital', control: 1 },
  munificent: { side: CIS, name: 'Munificent-class frigate', short: 'MUN', fp: 6, hull: 520, shield: 230, fighters: 0, cargo: 0, cost: 190, build: 120, cls: 'escort', relay: 1 },
  recusant:   { side: CIS, name: 'Recusant-class destroyer', short: 'REC', fp: 6, hull: 540, shield: 200, fighters: 1, cargo: 1, cost: 210, build: 130, cls: 'escort' },
};

// ---------------------------------------------------------------------------
// Production (galactic level)
// ---------------------------------------------------------------------------
const PROD = {
  REP: [
    { id: 'bn', name: 'Clone battalion', desc: '4 rifle companies + AT-TE platoon, with an Acclamator to carry it. Kamino-trained: slow, costly, superb.', cost: 450, time: 190 },
    { id: 'armor', name: 'AT-TE platoon', desc: '3 walkers, sent to the weakest battalion in the sector you follow in detail.', cost: 120, time: 80 },
    { id: 'venator', name: 'Venator Star Destroyer', desc: 'Capital ship and carrier. Wins orbits.', cost: 500, time: 220 },
    { id: 'arquitens', name: 'Arquitens cruiser', desc: 'Escort warship. Cheap firepower.', cost: 160, time: 110 },
    { id: 'acclamator', name: 'Acclamator assault ship', desc: 'Troop transport, 2 battalions.', cost: 240, time: 140 },
  ],
  CIS: [
    { id: 'bn', name: 'Droid battalion', desc: '~500 droids + AATs and spiders, delivered by transport. Foundry-built: cheap and fast.', cost: 230, time: 85 },
    { id: 'armor', name: 'AAT platoon', desc: '4 AATs, sent to the weakest droid battalion.', cost: 90, time: 55 },
    { id: 'lucrehulk', name: 'Lucrehulk control ship', desc: 'Battleship and droid control ship: relays the command signal from orbit.', cost: 620, time: 280 },
    { id: 'munificent', name: 'Munificent frigate', desc: 'Escort warship.', cost: 190, time: 120 },
    { id: 'recusant', name: 'Recusant destroyer', desc: 'Escort warship, can carry one battalion.', cost: 210, time: 130 },
  ],
};

// ---------------------------------------------------------------------------
// Levels, roles, delays
// ---------------------------------------------------------------------------
const LEVELS = [
  { n: 0, name: 'Soldier', scene: 'iso' },
  { n: 1, name: 'Squad', scene: 'iso' },
  { n: 2, name: 'Company', scene: 'iso' },
  { n: 3, name: 'Battalion', scene: 'iso' },
  { n: 4, name: 'Theater', scene: 'planet' },
  { n: 5, name: 'Planetary', scene: 'planet' },
  { n: 6, name: 'Orbital', scene: 'orbit' },
  { n: 7, name: 'Sector', scene: 'star' },
  { n: 8, name: 'Galactic', scene: 'star' },
];
// seconds for an order issued AT level L to reach level L-1
const ORDER_DELAY = { 0: 0, 1: 0.2, 2: 0.8, 3: 1.6, 4: 6, 5: 12, 6: 4, 7: 20, 8: 35 };
// age of the picture (reports) available at level L
const REPORT_DELAY = { 0: 0, 1: 0, 2: 0.4, 3: 2, 4: 8, 5: 20, 6: 3, 7: 40, 8: 80 };
// estimation error on enemy strength at level L (fraction)
const INTEL_NOISE = { 0: 0, 1: 0, 2: 0, 3: 0.15, 4: 0.22, 5: 0.3, 6: 0.1, 7: 0.25, 8: 0.25 };

const ROLES = {
  REP: [
    { lvl: 0, cap: true, title: 'Jedi Knight', cmd: 'One Jedi · lightsaber and the Force', desc: 'Fight as a Jedi in the battle line: WASD to move, click to strike (or leap at an enemy up to 8 tiles away), F Force push, G deflection stance. You can block bolts from one direction — crossfire, rockets and tank shells get through, and you heal slowly. Jedi can die, and the Council has few to spare: a fallen Jedi shakes the whole army.' },
    { lvl: 0, title: 'Clone Trooper', cmd: 'One soldier · just you', desc: 'For fun: you are one trooper in a fireteam. WASD to move, click to shoot, F for cover. The war goes on around you.' },
    { lvl: 1, title: 'Clone Sergeant', cmd: 'Squad · ~20 troopers', desc: 'Direct control of four fireteams on the isometric map. Cover, line of sight and suppression decide who lives.' },
    { lvl: 2, title: 'Clone Captain', cmd: 'Company · 6 squads, ~120', desc: 'Maneuver squads, insert and extract them by LAAT/i gunship, request fire support from battalion.' },
    { lvl: 3, title: 'Clone Commander', cmd: 'Battalion · 4 companies + armor', desc: 'Assign companies to fronts, commit AT-TE walkers, call artillery, gunship strikes and orbital fire.' },
    { lvl: 4, title: 'General', cmd: 'A theater, then the whole world', desc: 'Several battles at once: move battalions between objectives, commit reserves, keep supply lines open. Take a theater and your command grows into the next. You also run the campaign for the whole planet (level 5): theater postures and the main effort, landing zones, sieges, orbital bombardment requests and more troops.' },
    { lvl: 6, cap: true, title: 'Ship Captain', cmd: 'One warship · its bridge', desc: 'Command a single ship in the fleet: split power between shields, weapons and engines, send damage-control teams to fires and breaches, pick targets, launch bombers, maneuver, and jump out if it goes badly. The admiral above you is AI.' },
    { lvl: 6, title: 'Admiral', cmd: 'Fleet in orbit', desc: 'Fight for orbit: range, focus fire, bomber strikes, screens, the planetary guns and emergency jumps. Whoever holds orbit controls bombardment, reinforcement and the blockade.' },
    { lvl: 7, title: 'Sector Command', cmd: 'One sector · 3 systems', desc: 'Move fleets along hyperspace lanes and decide which fights matter.' },
    { lvl: 8, title: 'Supreme Chancellor', cmd: 'The Republic', desc: 'Budget, production, Senate approval and grand strategy across every front.' },
  ],
  CIS: [
    { lvl: 0, cap: true, title: 'Sith', cmd: 'A dark-side warrior · a red blade and the Force', desc: 'Fight as one of the Sith, on the Separatist side: WASD to move, click to strike (or leap at a clone up to 8 tiles away), F Force lightning (arcs into every clone in front of you), G deflection stance. You can block bolts from one direction — crossfire, rockets and walker cannons get through. The Sith can die, and only so many will be sent.' },
    { lvl: 0, title: 'B1 Battle Droid', cmd: 'One droid · roger roger', desc: 'For fun: you are a single B1 in a section. Cheap, numerous, expendable. WASD, click to shoot, F for cover.' },
    { lvl: 1, title: 'Droid Sergeant (OOM)', cmd: 'B1 platoon · 37 droids', desc: 'Three droid sections and a commander unit. No morale, no fear — but no signal, no fight.' },
    { lvl: 2, title: 'Droid Company Commander', cmd: 'Droid company · ~130', desc: 'Platoons, B2 squads and droidekas. Deploy reserve platoons by MTT.' },
    { lvl: 3, title: 'Tactical Droid', cmd: 'Droid battalion + armor', desc: 'Throw waves at the clone line, keep the control relay alive, use AATs and Hailfire bombardment.' },
    { lvl: 4, title: 'Separatist General', cmd: 'A theater, then the whole world', desc: 'Garrisons, counterattacks and supply lines from the foundry, over several battles at once; take a theater and your command grows into the next. You also run the campaign for the whole planet (level 5): theater postures and the main effort, where to land reinforcements, sieges, orbital fire and more troops.' },
    { lvl: 6, cap: true, title: 'Droid Ship Captain', cmd: 'One warship · its bridge', desc: 'Command a single Separatist ship: power, damage control, targets, bombers, maneuvers and the emergency jump. Keep it alive; the droid admiral above you is AI.' },
    { lvl: 6, title: 'Separatist Admiral', cmd: 'Fleet in orbit', desc: 'Keep the droid control ship alive and the Republic out of orbit: range, focus fire, vulture swarms, screens and the planetary guns.' },
    { lvl: 7, title: 'Sector Command', cmd: 'One sector · 3 systems', desc: 'Fleets, foundries and which worlds to hold.' },
    { lvl: 8, title: 'Head of State', cmd: 'The Confederacy', desc: 'Separatist Council confidence, foundry output, the Banking Clan, grand strategy.' },
  ],
};

const RANK_AI = { // name of the AI commander at each level
  REP: { 0: 'Trooper', 1: 'Sgt', 2: 'Capt.', 3: 'Cmdr.', 4: 'Gen.', 5: 'Senior Gen.', 6: 'Adm.', 7: 'Sector Cmd', 8: 'Chancellor' },
  CIS: { 0: 'B1', 1: 'OOM', 2: 'Droid Cmdr', 3: 'Tactical Droid', 4: 'TX Droid', 5: 'Sep. Gen.', 6: 'Sep. Adm.', 7: 'Sector Cmd', 8: 'Head of State' },
};

const CLONE_NICK = ['Hatch', 'Dagger', 'Torque', 'Brick', 'Lucky', 'Vex', 'Kip', 'Grit', 'Static', 'Boomer', 'Rook', 'Stitch', 'Wrench', 'Sandy', 'Flint', 'Tally',
  'Hammer', 'Dune', 'Spark', 'Mako', 'Cinder', 'Patch', 'Crank', 'Viper', 'Ash', 'Rivet', 'Quill', 'Bolt', 'Taps', 'Nails', 'Gauge', 'Skid'];
const DROID_NICK = ['Rusty', 'Clank', 'Scrapper', 'Dent', 'Servo', 'Sprocket', 'Tinpot', 'Fuse', 'Gasket', 'Ratchet', 'Widget', 'Ohm', 'Kettle', 'Ticker', 'Pistonhead', 'Lugnut'];
const OBJ_NAMES = [['ALPHA', 'DELTA', 'GOLF'], ['BRAVO', 'ECHO', 'HOTEL'], ['CHARLIE', 'FOXTROT', 'INDIA']];
const LANE_NAMES = ['Left', 'Center', 'Right'];

function roleOf(side, lvl, cap) {
  const r = ROLES[side].find(r => r.lvl === lvl && !!r.cap === !!cap) || ROLES[side][0];
  // a soldier of a chosen class: name the class
  if (lvl === 0 && !cap && typeof PL !== 'undefined' && PL.cls && UT[PL.cls] && UT[PL.cls].side === side && PL.cls !== 'clone' && PL.cls !== 'b1') return Object.assign({}, r, { title: UT[PL.cls].name.replace(/^./, c => c.toUpperCase()) });
  return r;
}
