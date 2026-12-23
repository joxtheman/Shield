/* The Legend Of Black Crystal - story and balance data. Edit numbers and text here. */
'use strict';

// Every planet has six shields. These numbers belong to the slot (key 1-6), the rest to the planet.
// range = "shield units" from the planet surface
const SLOTS = [
  { cost: 100, duration: 10, cooldown: 30, range: 4 }, { cost: 200, duration: 15, cooldown: 60, range: 5 },
  { cost: 400, duration: 20, cooldown: 90, range: 6 }, { cost: 600, duration: 30, cooldown: 120, range: 8 },
  { cost: 1000, duration: 35, cooldown: 150, range: 7 }, { cost: 2000, duration: 40, cooldown: 180, range: 9 },
];

// what a shield does
const KINDS = {
  barrier: { effect: 'A wall that stops asteroids and crumbles them', look: 'Interwoven lines of particles' },
  teleport: { effect: 'Sends whatever touches it to another dimension', look: 'A pure stream of fragments' },
  reflect: { effect: 'Reverses the direction of asteroids', look: 'A violent stream of magical mist' },
  zap: { effect: 'Electrocutes and destroys nearby asteroids in an instant', look: 'Hidden jagged spikes' },
  burn: { effect: 'A searing aura that burns asteroids away', look: 'Flickering embers' },
  slow: { effect: 'Bends time, so every asteroid crawls', look: 'A slow, heavy haze' },
  vortex: { effect: 'Opens a whirlpool high above that swallows asteroids', look: 'A spinning eye of light' },
  freeze: { instant: true, effect: 'Instantly freezes every asteroid on screen', look: 'Invisible' },
  destroy: { instant: true, effect: 'Instantly destroys every asteroid on screen', look: 'Invisible' },
  push: { instant: true, effect: 'A shockwave that hurls every asteroid back into space', look: 'A ring of force' },
  volley: { instant: true, effect: 'Looses a homing missile at every asteroid on screen', look: 'A burst of spears' },
};

const sh = (name, kind, color) => ({ name, kind, color });

// Fragments of every planet: found at these populations, with these upgrades
const CRYSTALS = [
  { at: 100e6, powers: [] },
  { at: 200e6, powers: ['Fire rate +0.1'], fire: 0.1 },
  { at: 300e6, powers: ['Laser pointer', 'Fire rate +0.1'], fire: 0.1 },
  { at: 400e6, powers: ['Guardian speed +50', 'Fire rate +0.1'], fire: 0.1, speed: 50 },
  { at: 500e6, powers: ['Exploding missile', 'Guardian speed +50'], speed: 50 },
  { at: 600e6, powers: ['Seeking missile (pierces)', 'Guardian speed +50', 'Fire rate +0.1'], fire: 0.1, speed: 50 },
];

const CORE_AT = 1e9;

const GUARDIANS = [
  { name: 'Maelon, the Forsaken Guardian', planet: 'Naboo', ship: 'Yird', galaxy: 'Andromeda Galaxy', enemy: 'Prarb', color: '#ffffff', x: 17, y: 17, fallen: true },
  { name: 'Dralix, the Red Guardian', planet: 'Tarantulon', ship: 'Varun', galaxy: 'Tadpole Galaxy', enemy: 'Murosam', color: '#ff3030', x: 52, y: 7 },
  { name: 'Procyon, the Blue Guardian', planet: 'Gallifrey', ship: 'Dal', galaxy: 'Triangulum Galaxy', enemy: 'Ozarox', color: '#2a7fff', x: 69, y: 27 },
  { name: 'Arhanatos, the Green Guardian', planet: 'Endor', ship: 'Warinot', galaxy: 'Shield Cloud Galaxy', enemy: 'Gaembahl and Ronzun', color: '#4a7a3a', x: 34, y: 42 },
  { name: 'Alaister, the Purple Guardian', planet: 'Wormulon', ship: 'Bain', galaxy: 'Sombrero Galaxy', enemy: 'Vokrar and Bulesor', color: '#b455ff', x: 62, y: 60 },
  { name: 'Jorf, the Yellow Guardian', planet: 'Earth', ship: 'Marsas', galaxy: 'Milky Way Galaxy', enemy: 'Malug', color: '#ffd21e', x: 12, y: 68 },
  { name: 'Andmari, the Turquoise Guardian', planet: 'Zenla', ship: 'Adunon', galaxy: 'Sagitta Astraeus Galaxy', enemy: 'Goadal and Matfiezur', color: '#2a8a88', x: 42, y: 82 },
];

// The seven playable planets. 0 is Earth; 1-6 use LOOKS[index - 1].
// enemy style: how it fights - vokrar (soaks life), bulesor (hurls rocks), malug (both)
const WORLDS = [
  { g: 5, core: { name: 'Lumeo', color: '#ffe14a' }, master: 'Scorem Perfecortus',
    shields: [sh('Depriate Annoesco', 'barrier', '#6fd64a'), sh('Severula Infectucio', 'teleport', '#ffc61e'), sh('Extingium Dragori', 'reflect', '#ff3b4a'), sh('Immunulsi Persoucio', 'zap', '#3b82ff'), sh('Ignitempra Consilicum', 'freeze', '#b455ff'), sh('Defenactus Agoeum', 'destroy', '#35d6d0')],
    enemies: [{ name: 'Vokrar, soaker of life', color: '#ff2d55', style: 'vokrar', hp: 45, size: 1.1 }, { name: 'Bulesor, hurler of worlds', color: '#ff8a1e', style: 'bulesor', hp: 70, size: 1.35 }, { name: 'Malug', color: '#c02cff', style: 'malug', hp: 260, size: 1.8 }] },
  { g: 0, core: { name: 'Ertumal', color: '#ffffff' }, master: 'Aeternum Candidus',
    shields: [sh('Lacus Murum', 'barrier', '#9fe8ff'), sh('Aurora Fugare', 'push', '#d8f4a0'), sh('Tempus Lentum', 'slow', '#bcd0ff'), sh('Lancea Lucis', 'volley', '#ffe6f4'), sh('Porta Alba', 'teleport', '#e6e0ff'), sh('Oculus Caeli', 'vortex', '#a0ffd8')],
    enemies: [{ name: 'Prarb, keeper of the Black Crystal', color: '#8a2cff', style: 'malug', hp: 900, size: 1.9, final: true }] },
  { g: 1, core: { name: 'Regeum', color: '#ff2b2b' }, master: 'Imperium Sanguinis',
    shields: [sh('Cinis Vallum', 'burn', '#ff8a3a'), sh('Magma Repellere', 'push', '#ff5a1e'), sh('Speculum Ignis', 'reflect', '#ff3b6a'), sh('Flamma Sagitta', 'volley', '#ffb02a'), sh('Vorago Rubra', 'vortex', '#d9201e'), sh('Ira Draconis', 'destroy', '#ffd45a')],
    enemies: [{ name: 'Murosam', color: '#ff3030', style: 'bulesor', hp: 120, size: 1.45 }] },
  { g: 2, core: { name: 'Alteram', color: '#1f8cff' }, master: 'Aevum Infinitum',
    shields: [sh('Horologium Morae', 'slow', '#7fc8ff'), sh('Arcus Voltaicus', 'zap', '#4a7bff'), sh('Glacies Subita', 'freeze', '#a8ecff'), sh('Annulus Aureus', 'barrier', '#ffcf6a'), sh('Saltus Temporis', 'teleport', '#8a9cff'), sh('Stellae Cadentes', 'volley', '#5ae0ff')],
    enemies: [{ name: 'Ozarox', color: '#2a7fff', style: 'vokrar', hp: 120, size: 1.4 }] },
  { g: 4, core: { name: 'Traior', color: '#d24cff' }, master: 'Regnum Venenum',
    shields: [sh('Lutum Tenax', 'slow', '#b8e05a'), sh('Acidum Halitus', 'burn', '#9cff3a'), sh('Membrana Viva', 'barrier', '#e070e0'), sh('Gurges Paludis', 'vortex', '#a05aff'), sh('Spina Volans', 'volley', '#ff70c8'), sh('Pestis Ultima', 'destroy', '#d8ff70')],
    enemies: [{ name: 'Vokrar', color: '#ff2d8a', style: 'vokrar', hp: 70, size: 1.2 }, { name: 'Bulesor', color: '#ff8a1e', style: 'bulesor', hp: 110, size: 1.4 }] },
  { g: 3, core: { name: 'Lagerio', color: '#7dff4a' }, master: 'Silva Immortalis',
    shields: [sh('Radix Murus', 'barrier', '#8fcf5a'), sh('Folium Acutum', 'volley', '#c8f06a'), sh('Ventus Silvae', 'push', '#7affc0'), sh('Spiritus Reditus', 'reflect', '#4ad87a'), sh('Fulgur Viride', 'zap', '#a8ff3a'), sh('Somnus Nemoris', 'freeze', '#d8ffd0')],
    enemies: [{ name: 'Gaembahl', color: '#7dff4a', style: 'bulesor', hp: 80, size: 1.4 }, { name: 'Ronzun', color: '#b6ff2a', style: 'vokrar', hp: 110, size: 1.3 }] },
  { g: 6, core: { name: 'Silecto', color: '#4fe0e0' }, master: 'Glacies Aeterna',
    shields: [sh('Pruina Lenta', 'slow', '#c8ffff'), sh('Crystallum Speculum', 'reflect', '#70f0e0'), sh('Nix Mordax', 'burn', '#9ad8ff'), sh('Fulmen Marinum', 'zap', '#2affd0'), sh('Unda Borealis', 'push', '#6ab8ff'), sh('Zero Absolutum', 'freeze', '#e8ffff')],
    enemies: [{ name: 'Goadal', color: '#4fe0e0', style: 'bulesor', hp: 90, size: 1.5 }, { name: 'Matfiezur', color: '#2affc8', style: 'malug', hp: 140, size: 1.6 }] },
];

// How each rescue planet and its sky look (WORLDS 1-6)
const LOOKS = [
  { // Naboo: emerald plains full of lakes, under a blue spiral
    seed: 11, scale: 2.6, sea: 0.5, seaColor: [12, 110, 150], land: [[70, 150, 80], [130, 190, 90], [200, 205, 160]], cap: 0, city: [180, 255, 230],
    clouds: { color: '#ffffff', amount: 0.9, stretch: 2 }, atmo: '#4fe8ff', moons: [{ x: -10, y: -1, r: 0.7, color: '#c8d4e8' }],
    sky: { shape: 'spiral', base: '#020615', a: [90, 130, 255], b: [230, 130, 220], star: [200, 220, 255] }, light: '#eaf4ff', ambient: '#2c4a80' },
  { // Tarantulon: black crust split by a web of lava
    seed: 23, scale: 2.2, sea: 0.43, seaColor: [150, 34, 6], land: [[34, 16, 16], [70, 24, 20], [105, 48, 38]], cap: 0, cracks: { color: [255, 110, 20], width: 0.05 },
    clouds: { color: '#3a2020', amount: 0.8, stretch: 3 }, atmo: '#ff3a22', moons: [{ x: 11, y: -3, r: 0.5, color: '#7a3428' }],
    sky: { shape: 'tail', base: '#0c0203', a: [255, 90, 50], b: [255, 180, 90], star: [255, 210, 190] }, light: '#ffc4a8', ambient: '#5a2020' },
  { // Gallifrey: burnt orange land and silver mountains inside a golden ring
    seed: 37, scale: 2.0, sea: 0.4, seaColor: [110, 70, 40], land: [[190, 90, 34], [230, 150, 60], [225, 225, 232]], cap: 0.86, capColor: [236, 232, 225], city: [255, 225, 150],
    clouds: { color: '#ffe0b0', amount: 0.55, stretch: 4 }, atmo: '#ffa53a', ring: { color: '#ffcf80', inner: 1.28, outer: 1.62 },
    sky: { shape: 'loose', base: '#030716', a: [50, 110, 230], b: [255, 160, 90], star: [255, 236, 200] }, light: '#fff0c8', ambient: '#4a3a50' },
  { // Wormulon: banded purple swamp with glowing slime
    seed: 41, scale: 3.0, sea: 0.47, seaColor: [110, 190, 40], land: [[90, 30, 130], [160, 60, 170], [230, 130, 200]], cap: 0, bands: 0.16, city: [200, 255, 90],
    clouds: { color: '#e4a8ff', amount: 0.7, stretch: 7 }, atmo: '#c04cff', moons: [{ x: -11, y: -4, r: 0.9, color: '#8a5ab0' }, { x: 9.5, y: 0, r: 0.4, color: '#b8d070' }],
    sky: { shape: 'sombrero', base: '#090312', a: [190, 110, 255], b: [255, 225, 190], star: [230, 205, 255] }, light: '#f0d8ff', ambient: '#48286a' },
  { // Endor: deep forests and winding rivers
    seed: 53, scale: 2.4, sea: 0.45, seaColor: [20, 66, 74], land: [[14, 62, 26], [34, 100, 40], [120, 126, 80]], cap: 0.92, capColor: [200, 220, 210], city: [255, 190, 90], rivers: [46, 120, 130],
    clouds: { color: '#d8f0d8', amount: 0.65, stretch: 2.5 }, atmo: '#6aff8a', moons: [{ x: 12, y: 4, r: 2.2, color: '#5a7a5a' }],
    sky: { shape: 'clouds', base: '#010a06', a: [50, 190, 110], b: [170, 220, 80], star: [215, 255, 220] }, light: '#e8ffe0', ambient: '#1e5036' },
  { // Zenla: cracked turquoise ice with a ring of frost
    seed: 67, scale: 1.8, sea: 0.46, seaColor: [20, 130, 140], land: [[110, 205, 205], [180, 236, 236], [245, 255, 255]], cap: 0.7, capColor: [240, 255, 255], cracks: { color: [30, 110, 130], width: 0.03, cold: true }, city: [120, 255, 240],
    clouds: { color: '#e0ffff', amount: 0.5, stretch: 3 }, atmo: '#35f0e0', ring: { color: '#bff8ff', inner: 1.34, outer: 1.5 },
    sky: { shape: 'aurora', base: '#01080c', a: [40, 220, 200], b: [90, 130, 255], star: [200, 255, 250] }, light: '#e0fcff', ambient: '#1a4c5a' },
];

const LEGEND = [
  '<em>“Maelon was deceived and prevented from activating Ertumal on time… and all was lost!”</em>',
  'From the beginning of time every planet with life on it was given one immortal guardian… Indeed immortals they were before <b class="y">Maelon</b>…',
  'These guardians rose from the constellation Xenopus, made up of fourteen stars, in the Shield Cloud galaxy. The constellation itself, as well as the galaxy, was seen as the representation of the god of duty, which is how it received the name still used today. A guardian’s task was to protect the planets from dangerous and evil things from distant space until those planets can be safe forever. Can it really be safe forever?',
  'Where there’s life, there’s death, and where there’s light, there’s darkness.',
  'Guardians’ true powers come from <b class="g">6 crystal fragments</b> from the planet’s core. Story says that only planets with life have these powerful crystals, that life itself emerged from them, and only with life can those crystals be raised from the core! With all fragments collected, a guardian can finally activate the timeless master shield which protects the planet for generations, and the guardian could finally be free. But no guardian so far was able to break free. So it was believed…',
  'There are stories about a 7th mighty crystal, the <b class="v">Black Crystal</b>, who could only emerge from one spark of dark matter, with powers beyond comprehension. The legend says that only with all core crystals from all planets combined into crystal beams can that spark be created… It is also believed that the 7th crystal ended the big Andromeda battle in ancient times…',
  'But those are only stories… or aren’t they?',
  '<b class="y">Can you become the greatest guardian of all time?</b>',
];

const BRIEFING = [
  'You are <b class="y">Jorf, the Yellow Guardian</b>, protector of planet Earth. Your companion is <b class="y">Marsas</b>. Ancient ship, very fast, extremely sturdy and very fuel-efficient. Your task is protecting the planet from millions of asteroids with course and speed unpredictable… and other things… be extremely prepared for the… big ones! I mean asteroids… BIG asteroids!… They are tricky! The small ones cannot hurt <b class="y">Marsas</b>…',
  'At first <b class="g">life</b> must be <b class="g">formed</b> of course, and each time you lose all of the <b class="g">population</b>, life must be formed once again. During that time all shields are disabled and Earth must not be hit, otherwise life cannot be formed. To activate your shields you must have enough shield points, and shield points can be earned when at least one shield is available. You will also lose some shield points if Earth gets hit. Be aware.',
  'I will give you some advice: save your shield points for when you really need them! All other points are added to shield points. Collect crystal fragments to unlock powerful shields and upgrades. The key to become a true guardian is in them. When found, every crystal fragment instantly heals your lost population and Earth hits…',
  'Now report on the… well… so far no sight of <b class="r">Malug</b>, but there are rumors that <b class="r">Vokrar</b> has been seen in the Milky Way galaxy looking for life to soak! It is impossible!!! No one can travel to another galaxy since the big Andromeda battle and Maelon. Since the ancient guardians have used the… it is impossible… unless… with… Be on guard! I will check the rumors.',
  '<span class="sig">The Forsaken Guardian</span>',
];
