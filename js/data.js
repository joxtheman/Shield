/* The Legend Of Black Crystal - story and balance data. Edit numbers and text here. */
'use strict';

// range = "shield units" from the planet surface
const SHIELDS = [
  { key: 1, id: 'green', color: '#6fd64a', name: 'Depriate Annoesco', effect: 'Creates a magical barrier that stops everything from passing in', look: 'An interwoven, green line of particles', range: 4, cost: 100, duration: 10, cooldown: 30 },
  { key: 2, id: 'yellow', color: '#ffd21e', name: 'Severula Infectucio', effect: 'Teleports affected objects to a different dimension', look: 'A pure, golden stream of fragments', range: 5, cost: 200, duration: 15, cooldown: 60 },
  { key: 3, id: 'red', color: '#ff2b2b', name: 'Extingium Dragori', effect: 'Reverses the direction of affected objects', look: 'A violent, red stream of magical mist', range: 6, cost: 400, duration: 20, cooldown: 90 },
  { key: 4, id: 'blue', color: '#2277ff', name: 'Immunulsi Persoucio', effect: 'A shield of frosty energy that destroys everything within', look: 'Hidden jagged electrical spikes', range: 8, cost: 600, duration: 30, cooldown: 120 },
  { key: 5, id: 'purple', color: '#c04cff', name: 'Ignitempra Consilicum', effect: 'Freeze blast', look: 'Invisible', range: 10, cost: 1000, duration: 0, cooldown: 150 },
  { key: 6, id: 'turquoise', color: '#35d6d0', name: 'Defenactus Agoeum', effect: 'Devastating destruction', look: 'Invisible', range: 20, cost: 2000, duration: 0, cooldown: 180 },
  { key: 7, id: 'lumeo', color: '#fff2a8', name: 'Scorem Perfecortus', effect: 'The timeless master shield', look: 'Living golden light', range: 7, cost: 1500, duration: 30, cooldown: 90 },
];

const CRYSTALS = [
  { id: 'green', color: '#6fd64a', title: 'Green crystal fragment', at: 100e6, powers: ['Depriate Annoesco'] },
  { id: 'yellow', color: '#ffc61e', title: 'Yellow crystal fragment', at: 200e6, powers: ['Severula Infectucio', 'Fire rate +0.1'], fire: 0.1 },
  { id: 'red', color: '#ff3b4a', title: 'Red crystal fragment', at: 300e6, powers: ['Extingium Dragori', 'Laser pointer', 'Fire rate +0.1'], fire: 0.1 },
  { id: 'blue', color: '#3b82ff', title: 'Blue crystal fragment', at: 400e6, powers: ['Immunulsi Persoucio', 'Guardian speed +50', 'Fire rate +0.1'], fire: 0.1, speed: 50 },
  { id: 'purple', color: '#b455ff', title: 'Purple crystal fragment', at: 500e6, powers: ['Ignitempra Consilicum', 'Purple missile (explodes)', 'Guardian speed +50'], speed: 50 },
  { id: 'turquoise', color: '#35d6d0', title: 'Turquoise crystal fragment', at: 600e6, powers: ['Defenactus Agoeum', 'Turquoise missile (seeks and pierces)', 'Guardian speed +50', 'Fire rate +0.1'], fire: 0.1, speed: 50 },
];

const LUMEO_AT = 1e9;

const CORE_CRYSTALS = [
  { name: 'Lumeo', color: '#ffe14a' }, { name: 'Regeum', color: '#ff2b2b' }, { name: 'Alterem', color: '#1f8cff' },
  { name: 'Traior', color: '#d24cff' }, { name: 'Silecto', color: '#4fe0e0' }, { name: 'Lagerio', color: '#7dff4a' },
];

const GUARDIANS = [
  { name: 'Edek, the White Guardian', planet: 'Naboo', ship: 'Yird', galaxy: 'Andromeda Galaxy', enemy: 'Prarb', color: '#ffffff', x: 17, y: 17 },
  { name: 'Dralix, the Red Guardian', planet: 'Tarantulon', ship: 'Varun', galaxy: 'Tadpole Galaxy', enemy: 'Murosam', color: '#ff3030', x: 52, y: 7 },
  { name: 'Procyon, the Blue Guardian', planet: 'Gallifrey', ship: 'Dal', galaxy: 'Triangulum Galaxy', enemy: 'Ozarox', color: '#2a7fff', x: 69, y: 27 },
  { name: 'Arhanatos, the Green Guardian', planet: 'Endor', ship: 'Warinot', galaxy: 'Shield Cloud Galaxy', enemy: 'Gaembahl and Ronzun', color: '#4a7a3a', x: 34, y: 42, fallen: true },
  { name: 'Alaister, the Purple Guardian', planet: 'Wormulon', ship: 'Bain', galaxy: 'Sombrero Galaxy', enemy: 'Vokrar and Bulesor', color: '#b455ff', x: 62, y: 60 },
  { name: 'Jorf, the Yellow Guardian', planet: 'Earth', ship: 'Marsas', galaxy: 'Milky Way Galaxy', enemy: 'Malug', color: '#ffd21e', x: 12, y: 68 },
  { name: 'Andmari, the Turquoise Guardian', planet: 'Zenla', ship: 'Adunon', galaxy: 'Sagitta Astraeus Galaxy', enemy: 'Goadal and Matfiezur', color: '#2a8a88', x: 42, y: 82, fallen: true },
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
