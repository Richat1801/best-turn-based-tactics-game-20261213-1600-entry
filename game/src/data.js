// Emberfall Tactics — static game data: terrain, unit classes, abilities, maps.
// Every name, place and creature here is invented for this game.

export const COLS = 14;
export const ROWS = 10;
export const TILE = 60;

// Terrain legend used by the ASCII maps below.
// cost: movement points to enter. def: damage soaked. eva: hit-chance penalty
// for attackers shooting into it. blocks: stops line of sight. flyOnly: only
// flying units may enter.
export const TERRAIN = {
  '.': { name: 'Ashen grass', cost: 1, def: 0, eva: 0 },
  'f': { name: 'Cinderwood', cost: 2, def: 2, eva: 20 },
  'h': { name: 'High ground', cost: 2, def: 1, eva: 10, high: true },
  '~': { name: 'Blackwater', cost: 99, def: 0, eva: 0, flyOnly: true },
  '#': { name: 'Ruined wall', cost: 99, def: 0, eva: 0, blocks: true, solid: true },
  'e': { name: 'Ember vent', cost: 1, def: 0, eva: 0, ember: true },
  's': { name: 'Wayshrine', cost: 1, def: 1, eva: 0, shrine: true },
  'b': { name: 'Stone bridge', cost: 1, def: 0, eva: 0, bridge: true },
  'r': { name: 'Old road', cost: 1, def: 0, eva: 0, road: true },
};

// A class is a silhouette, a stat line and two abilities. range is [min, max]
// in Manhattan tiles. spd decides initiative order. glyph is drawn on the
// unit's banner and in the turn-order chips.
export const CLASSES = {
  warden: {
    name: 'Warden', glyph: 'W', color: '#4c9be8', hp: 34, atk: 11, def: 4,
    move: 4, range: [1, 1], spd: 5, hit: 90,
    blurb: 'Tower shield and oath-blade. Holds the line so others can work.',
    abilities: ['shieldwall', 'sunder'],
  },
  lancer: {
    name: 'Lancer', glyph: 'L', color: '#39c2a5', hp: 28, atk: 12, def: 2,
    move: 5, range: [1, 2], spd: 7, hit: 88,
    blurb: 'Long ash spear. Strikes over allies; charges hit like a falling gate.',
    abilities: ['charge', 'skewer'],
  },
  longbow: {
    name: 'Longbow', glyph: 'B', color: '#7ac74f', hp: 22, atk: 11, def: 1,
    move: 4, range: [2, 4], spd: 6, hit: 86,
    blurb: 'Yew bow taller than she is. Deadly from a hill, helpless up close.',
    abilities: ['volley', 'pinning'],
  },
  pyreling: {
    name: 'Pyreling', glyph: 'P', color: '#ff7a3c', hp: 21, atk: 13, def: 0,
    move: 4, range: [1, 3], spd: 6, hit: 84,
    blurb: 'Carries a caged ember that whispers. Fire ignores armour and cover.',
    abilities: ['cinderburst', 'kindle'],
  },
  mendicant: {
    name: 'Mendicant', glyph: 'M', color: '#e8d44c', hp: 24, atk: 7, def: 1,
    move: 4, range: [1, 2], spd: 5, hit: 85,
    blurb: 'Walks the battlefield barefoot, stitching the living back together.',
    abilities: ['mend', 'sanctuary'],
  },
  skirmisher: {
    name: 'Skirmisher', glyph: 'S', color: '#b07ae0', hp: 24, atk: 10, def: 1,
    move: 6, range: [1, 1], spd: 9, hit: 92,
    blurb: 'Twin knives, no banner. Flanked foes rarely see the second blade.',
    abilities: ['backstab', 'smokestep'],
  },
  husk: {
    name: 'Ash Husk', glyph: 'h', color: '#9a8f7d', hp: 20, atk: 9, def: 1,
    move: 4, range: [1, 1], spd: 4, hit: 82,
    blurb: 'A soldier the vale kept. It remembers marching, nothing else.',
    abilities: [],
  },
  brute: {
    name: 'Cinder Brute', glyph: 'C', color: '#c25e3a', hp: 40, atk: 14, def: 3,
    move: 3, range: [1, 1], spd: 3, hit: 80,
    blurb: 'Fused plate and furnace-heart. Slow, and that is the only mercy.',
    abilities: ['sunder'],
  },
  spitter: {
    name: 'Gloam Spitter', glyph: 'g', color: '#6a9a4c', hp: 19, atk: 10, def: 0,
    move: 4, range: [2, 3], spd: 6, hit: 84,
    blurb: 'Its throat is a bellows of blackwater and spite.',
    abilities: ['pinning'],
  },
  hexer: {
    name: 'Hexer', glyph: 'x', color: '#8a4ce0', hp: 20, atk: 12, def: 0,
    move: 4, range: [1, 3], spd: 6, hit: 84,
    blurb: 'Reads names off the wind and crosses them out.',
    abilities: ['cinderburst'],
  },
  wraith: {
    name: 'Vale Wraith', glyph: 'v', color: '#7ad4e0', hp: 18, atk: 11, def: 0,
    move: 6, range: [1, 1], spd: 8, hit: 88, fly: true,
    blurb: 'Flies over river and wall alike. Cold where it passes.',
    abilities: ['backstab'],
  },
  regent: {
    name: 'The Ashen Regent', glyph: 'R', color: '#e05252', hp: 58, atk: 15, def: 4,
    move: 4, range: [1, 2], spd: 6, hit: 88,
    blurb: 'He taxed the vale in ash and means to collect.',
    abilities: ['cinderburst', 'sunder'], boss: true,
  },
};

// Ability definitions. kind: damage | heal | buff | move. aoe is a radius in
// tiles around the target tile. cd is rounds of cooldown after use.
export const ABILITIES = {
  shieldwall: {
    name: 'Shieldwall', kind: 'buff', cd: 3, range: [0, 0], target: 'self',
    desc: '+4 DEF and taunt until your next turn. Adjacent allies +2 DEF.',
  },
  sunder: {
    name: 'Sunder', kind: 'damage', cd: 3, range: [1, 1], power: 1.3,
    desc: 'Heavy blow: 130% damage and −3 DEF on the foe for 2 rounds.',
  },
  charge: {
    name: 'Gatefall Charge', kind: 'damage', cd: 3, range: [1, 2], power: 1.0,
    desc: '+3 damage for every tile moved this turn (max +12).',
  },
  skewer: {
    name: 'Skewer', kind: 'damage', cd: 3, range: [1, 2], power: 0.9, pierce: true,
    desc: 'Pierces through: the foe behind your target takes half.',
  },
  volley: {
    name: 'Ember Volley', kind: 'damage', cd: 4, range: [2, 4], power: 0.75, aoe: 1,
    desc: 'Arrows rain on a 3×3 patch at 75% damage. Friendly fire!',
  },
  pinning: {
    name: 'Pinning Shot', kind: 'damage', cd: 3, range: [2, 4], power: 0.7,
    desc: '70% damage and the foe is rooted: −3 MOVE next turn.',
  },
  cinderburst: {
    name: 'Cinderburst', kind: 'damage', cd: 4, range: [1, 3], power: 1.0, aoe: 1, magic: true,
    desc: 'Fire blooms in a 3×3 patch, ignoring DEF. Sets foes burning.',
  },
  kindle: {
    name: 'Kindle', kind: 'damage', cd: 2, range: [1, 3], power: 0.6, magic: true,
    desc: '60% fire damage, ignoring DEF, and the foe burns for 2 rounds.',
  },
  mend: {
    name: 'Mend', kind: 'heal', cd: 2, range: [0, 3], power: 14,
    desc: 'Restore 14 HP to an ally within 3 tiles.',
  },
  sanctuary: {
    name: 'Sanctuary', kind: 'buff', cd: 4, range: [0, 0], target: 'self',
    desc: 'Allies within 2 tiles heal 6 and gain +2 DEF for a round.',
  },
  backstab: {
    name: 'Second Blade', kind: 'damage', cd: 3, range: [1, 1], power: 1.0,
    desc: 'Double damage if an ally stands opposite the foe (flanked).',
  },
  smokestep: {
    name: 'Smokestep', kind: 'move', cd: 3, range: [1, 3], target: 'tile',
    desc: 'Vanish and reappear up to 3 tiles away, ignoring terrain.',
  },
};

// The squad that marches through all three maps. Names are ours.
export const SQUAD = [
  { cls: 'warden', name: 'Bram', x: 1, y: 4 },
  { cls: 'lancer', name: 'Sella', x: 1, y: 6 },
  { cls: 'longbow', name: 'Wren', x: 0, y: 2 },
  { cls: 'pyreling', name: 'Ivo', x: 0, y: 7 },
  { cls: 'mendicant', name: 'Pell', x: 0, y: 5 },
  { cls: 'skirmisher', name: 'Nix', x: 1, y: 3 },
];

// Three hand-built maps. The campaign is won map by map; each map ends when
// its enemy force is defeated (or the squad falls).
export const MAPS = [
  {
    id: 'vale', name: 'I · The Ashen Vale', stars: 1,
    objective: 'Defeat the ash patrol',
    brief: 'Husks hold the old road through the cinderwood. Take the hill, '
      + 'mind the ember vents, and break them before the Regent notices you.',
    rows: [
      '....ff....f...',
      '.f...f..h..f..',
      '...r....hh....',
      '..f.r..f......',
      '.s..rr....#f..',
      '....rr..f.#...',
      '..f..r....e...',
      '.....rr..f..e.',
      '.f....r....f..',
      '....f..r......',
    ],
    squad: [[1, 4], [1, 6], [0, 2], [0, 7], [0, 5], [1, 3]],
    foes: [
      { cls: 'husk', name: 'Husk', x: 10, y: 3 },
      { cls: 'husk', name: 'Husk', x: 11, y: 5 },
      { cls: 'husk', name: 'Husk', x: 9, y: 6 },
      { cls: 'spitter', name: 'Spitter', x: 12, y: 2 },
      { cls: 'brute', name: 'Brute', x: 12, y: 6 },
      { cls: 'hexer', name: 'Hexer', x: 13, y: 4 },
    ],
  },
  {
    id: 'ford', name: 'II · The Flooded Ford', stars: 2,
    objective: 'Force the river crossing',
    brief: 'Blackwater splits the vale. Two bridges, wraiths over the flood, '
      + 'and a brute who has decided the far bank is his. Cross and clear it.',
    rows: [
      '...f.~~....f..',
      '.f...~~..h....',
      '.....~~.f...f.',
      '..h..bb....#..',
      '.....~~..f....',
      '.s...~~....e..',
      '....f~~..f....',
      '..f..bb....f..',
      '.....~~..h....',
      '.f...~~....f..',
    ],
    squad: [[1, 4], [1, 6], [0, 2], [0, 7], [0, 5], [2, 3]],
    foes: [
      { cls: 'husk', name: 'Husk', x: 8, y: 3 },
      { cls: 'husk', name: 'Husk', x: 8, y: 7 },
      { cls: 'wraith', name: 'Wraith', x: 6, y: 1 },
      { cls: 'wraith', name: 'Wraith', x: 6, y: 8 },
      { cls: 'spitter', name: 'Spitter', x: 11, y: 2 },
      { cls: 'hexer', name: 'Hexer', x: 12, y: 5 },
      { cls: 'brute', name: 'Brute', x: 10, y: 6 },
      { cls: 'husk', name: 'Husk', x: 12, y: 8 },
    ],
  },
  {
    id: 'crown', name: 'III · The Ember Crown', stars: 3,
    objective: 'Defeat the Ashen Regent',
    brief: 'The Regent holds his ruined court above the vents. Walls break '
      + 'sight-lines, the shrine mends, and he does not fight alone. End it.',
    rows: [
      '..f..#....#f..',
      '....f..hh.....',
      '.#....h..h..#.',
      '...f......f...',
      '.s..#..ee..#..',
      '....#..ee.....',
      '..f......f..f.',
      '.#..h....h..#.',
      '....f..hh..f..',
      '..f..#....#...',
    ],
    squad: [[1, 4], [1, 6], [0, 2], [0, 7], [0, 5], [1, 3]],
    foes: [
      { cls: 'regent', name: 'Ashen Regent', x: 11, y: 4 },
      { cls: 'brute', name: 'Brute', x: 10, y: 6 },
      { cls: 'hexer', name: 'Hexer', x: 12, y: 2 },
      { cls: 'spitter', name: 'Spitter', x: 12, y: 7 },
      { cls: 'wraith', name: 'Wraith', x: 9, y: 1 },
      { cls: 'husk', name: 'Husk', x: 9, y: 4 },
      { cls: 'husk', name: 'Husk', x: 9, y: 8 },
      { cls: 'hexer', name: 'Hexer', x: 13, y: 5 },
    ],
  },
];

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', foeHp: 0.85, foeAtk: 0 },
  { id: 'tactician', name: 'Tactician', foeHp: 1.0, foeAtk: 0 },
  { id: 'ashen', name: 'Ashen', foeHp: 1.15, foeAtk: 2 },
];
