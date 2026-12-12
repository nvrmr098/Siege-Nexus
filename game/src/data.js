// Static game data: factions, buildings, worlds, commanders, shop.

export const FACTIONS = {
  neutral: { name: 'Neutral', color: 0x8b93a1, css: '#8b93a1', dark: 0x5c6370 },
  player: { name: 'Azure Command', color: 0x2f7bff, css: '#3d8bff', dark: 0x1a4bb0 },
  iron: { name: 'Iron Legion', color: 0xe23b3b, css: '#ff4b4b', dark: 0x8f1d1d, motto: 'Steel never yields.' },
  ember: { name: 'Ember Order', color: 0xff8a1f, css: '#ff9a35', dark: 0xa84d07, motto: 'Burn the old world down.' },
  frost: { name: 'Frost Clan', color: 0xa56bff, css: '#b383ff', dark: 0x5a2fb0, motto: 'Winter is patient.' },
};

// cap per level, production per second, defense multiplier, link slots per level
export const BTYPES = {
  barracks: { name: 'Barracks', cap: [24, 42, 64, 80], prod: [1.425, 1.95, 2.55, 3], def: 1.0, desc: 'Trains infantry. Upgrade for more troops and routes.' },
  tower: { name: 'Watchtower', cap: [16, 24, 32, 40], prod: [0.525, 0.675, 0.825, 0.975], def: 1.2, range: [4.2, 4.8, 5.4, 5.8], fire: [0.95, 0.8, 0.68, 0.58], desc: 'Shoots enemy troops inside its range ring.' },
  factory: { name: 'Factory', cap: [24, 40, 56, 70], prod: [1.2, 1.575, 2.025, 2.4], def: 1.1, desc: 'Builds tanks. Slow, armored and hit harder on capture.' },
  mine: { name: 'Gold Mine', cap: [16, 24, 32, 40], prod: [0.675, 0.825, 0.975, 1.125], def: 1.0, desc: 'Boosts all your production by 15% and earns bonus gold.' },
  fortress: { name: 'Fortress', cap: [60, 80, 100, 120], prod: [1.875, 2.25, 2.7, 3.15], def: 1.45, range: [3.6, 4, 4.4, 4.8], fire: [1.05, 0.9, 0.78, 0.7], desc: 'Massive walls. Attackers need 45% more troops.' },
  artillery: { name: 'Artillery', cap: [18, 26, 34, 40], prod: [0.525, 0.675, 0.825, 0.9], def: 1.1, range: [10, 11, 12, 13], fire: [7.5, 6.5, 5.5, 5], desc: 'Shells the nearest enemy building from long range.' },
  titan: { name: 'Titan Citadel', cap: [400, 400, 400, 400], prod: [3.3, 3.3, 3.3, 3.3], def: 1.35, range: [5.5, 5.5, 5.5, 5.5], fire: [0.45, 0.45, 0.45, 0.45], desc: 'A walking fortress. Bombards everything nearby.' },
};
export const UPGRADE_COST = [12, 22, 34];
export const MAX_LEVEL = 3; // index 0..3 (shown as 1..4)

export const WORLDS = [
  { id: 0, name: 'Verdant Frontier', short: 'Grassland', enemies: ['iron'], palette: 'grass', hazard: null,
    weather: ['clear', 'clear', 'fog'], mech: 'routes', blurb: 'The Iron Legion has crossed the border. Hold the green valleys.' },
  { id: 1, name: 'Scorchwind Canyon', short: 'Desert', enemies: ['ember'], palette: 'desert', hazard: 'tunnels',
    weather: ['clear', 'sandstorm', 'clear'], mech: 'tunnels', blurb: 'Ember raiders move through ancient tunnels under the dunes.' },
  { id: 2, name: 'Frostfall Expanse', short: 'Frozen Lake', enemies: ['frost'], palette: 'ice', hazard: 'ice',
    weather: ['snow', 'clear', 'snow', 'fog'], mech: 'merge', blurb: 'The ice is thin. The Frost Clan knows every crack.' },
  { id: 3, name: 'Cinder Throne', short: 'Volcano', enemies: ['iron', 'ember'], palette: 'volcano', hazard: 'lava',
    weather: ['clear', 'storm', 'clear'], mech: 'evolve', blurb: 'Two armies, one burning mountain. Let them bleed each other.' },
  { id: 4, name: 'Neon Bastion', short: 'Night City', enemies: ['iron', 'ember', 'frost'], palette: 'city', hazard: 'night',
    weather: ['night', 'storm', 'night', 'fog'], mech: 'night', blurb: 'The last city. All three factions want it. Only one leaves.' },
];

export const WEATHER = {
  clear: { name: 'Clear Skies', desc: 'Normal conditions.' },
  fog: { name: 'Dense Fog', desc: 'Enemy troop counts are hidden outside your commander\'s aura.' },
  sandstorm: { name: 'Sandstorm', desc: 'Tower range reduced by 40%. Troops move 15% slower.' },
  snow: { name: 'Blizzard', desc: 'Troops move 30% slower. Tanks crawl.' },
  storm: { name: 'Thunderstorm', desc: 'Lightning knocks out random towers for a few seconds.' },
  night: { name: 'Nightfall', desc: 'Enemy counts are hidden in the dark. Switch your lights off to hide yours.' },
};

export const MECH_TIPS = {
  routes: { title: 'Open Routes', text: 'Drag from your building to any building to open a route. Troops stream along it. Upgrading adds more routes and faster sending. Swipe across a route to cut it.' },
  commander: { title: 'Your Commander', text: 'Tap the ground to move your commander. Your buildings in the golden aura produce x2. Enemy buildings in it are under siege: 40% weaker defense and their towers stop firing.' },
  weather: { title: 'Weather Shifts', text: 'Weather changes during battle. Fog hides enemy numbers unless your commander is close.' },
  tunnels: { title: 'Tunnels', text: 'Dashed tunnels connect distant buildings. Routes through a tunnel are faster and towers cannot shoot troops underground.' },
  merge: { title: 'Merge Troops', text: 'A building that receives reinforcements from another one sends merged elite units: double strength, half tower damage.' },
  evolve: { title: 'Evolving Buildings', text: 'Hold a building for 40 seconds and it evolves one level for free. Capture evolved enemy buildings to keep their upgrades.' },
  night: { title: 'Lights Out', text: 'At night, tap your building and switch its lights off. The enemy cannot see its strength, but it produces 30% slower.' },
  boss: { title: 'Titan Citadel', text: 'A walking fortress with 400 troop capacity. It bombards everything in range. Starve it of allies, then strike together.' },
};

export const COMMANDERS = [
  { id: 'vanguard', name: 'Vanguard Rhea', ability: 'Airstrike', cd: 24, price: null, color: '#ffcf4a',
    desc: 'Calls a bomber run on a target. Wipes troops and deals 10 damage to a building.' },
  { id: 'warden', name: 'Warden Kael', ability: 'Shield Wall', cd: 30, price: { gold: 6000 }, color: '#5ee7ff',
    desc: 'Makes one of your buildings invulnerable for 8 seconds.' },
  { id: 'frost', name: 'Frostbinder Ysolde', ability: 'Ice Storm', cd: 28, price: { gems: 250 }, color: '#b7a2ff',
    desc: 'Freezes enemy troops and production in a wide area for 5 seconds.' },
  { id: 'ember', name: 'Marshal Ignis', ability: 'Rally', cd: 30, price: { gold: 18000 }, color: '#ff7a3d',
    desc: 'All your routes flow twice as fast for 8 seconds.' },
];

export const UPGRADES = [
  { id: 'prod', name: 'Production Line', desc: '+5% troop production', base: 400, max: 10 },
  { id: 'atk', name: 'Combat Training', desc: '+4% troop strength', base: 450, max: 10 },
  { id: 'def', name: 'Fortification', desc: '+5% building defense', base: 450, max: 10 },
  { id: 'tower', name: 'Tower Optics', desc: '+8% tower fire rate', base: 380, max: 10 },
  { id: 'tank', name: 'Tank Armor', desc: '+6% tank power', base: 500, max: 10 },
  { id: 'start', name: 'Starting Army', desc: '+3 troops at your base', base: 350, max: 10 },
  { id: 'cd', name: 'Command Uplink', desc: '-4% ability cooldown', base: 600, max: 10 },
  { id: 'aura', name: 'Aura Range', desc: '+6% commander aura radius', base: 520, max: 10 },
];
export const upgradeCost = (u, lvl) => Math.round(u.base * Math.pow(1.62, lvl) / 10) * 10;

export const SKINS = [
  { id: 'azure', name: 'Azure Command', color: 0x2f7bff, css: '#3d8bff', price: null },
  { id: 'gold', name: 'Royal Gold', color: 0xffc233, css: '#ffc233', price: { gems: 120 } },
  { id: 'neon', name: 'Neon Pulse', color: 0x00f0d0, css: '#19ffe0', price: { gems: 180 } },
  { id: 'crystal', name: 'Crystal', color: 0xd9f3ff, css: '#d9f3ff', price: { gems: 220 } },
  { id: 'obsidian', name: 'Obsidian', color: 0x3a3f5c, css: '#7b84c9', price: { gold: 40000 } },
];
export const TROOP_SKINS = [
  { id: 'soldier', name: 'Standard Issue', price: null },
  { id: 'carrot', name: 'Carrot Corps', price: { gems: 300 }, secret: true },
];

export const BOOSTS = [
  { id: 'gold2', name: 'Double Gold', desc: 'Next victory pays double gold.', price: { gems: 25 } },
  { id: 'army', name: 'Extra Army', desc: '+15 troops at your base next battle.', price: { gold: 900 } },
  { id: 'drop', name: 'Reinforcement Drop', desc: 'Once per battle: drop 20 troops on any of your buildings.', price: { gold: 1200 } },
];

export const CHESTS = [
  { id: 'bronze', name: 'Supply Crate', price: { gold: 1500 }, odds: [['Gold x1-3k', 70], ['Gems x10-30', 25], ['Boost', 5]] },
  { id: 'silver', name: 'War Chest', price: { gems: 60 }, odds: [['Gold x4-10k', 55], ['Gems x40-90', 35], ['Boost x2', 10]] },
  { id: 'gold', name: 'Titan Vault', price: { gems: 200 }, odds: [['Gold x15-40k', 45], ['Gems x150-300', 40], ['Skin or 400 gems', 15]] },
];

export const CODES = { xylof: { gold: 100_000_000 }, plof: { gems: 100_000_000 } };

export const DIFFICULTY = {
  medium: { name: 'Medium', prod: 1.0, think: 1.1, margin: 1.15, start: 1.0 },
  hard: { name: 'Hard', prod: 1.15, think: 0.85, margin: 1.05, start: 1.15 },
  brutal: { name: 'Brutal', prod: 1.32, think: 0.6, margin: 0.95, start: 1.3 },
};
