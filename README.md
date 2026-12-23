# The Legend Of Black Crystal

> “Maelon was deceived and prevented from activating Ertumal on time… and all was lost!”

A 3D space defence game for the browser. Seven planets, seven guardians and seven ships. You begin as Jorf, the Yellow Guardian, flying Marsas around planet Earth.

## How to play

Download the project and open `index.html` in a browser. It needs an internet connection to load the 3D library and font.

| Action | Control |
|---|---|
| Move your ship | Mouse, or ← → / A D |
| Fire | Hold left mouse or Space |
| Shields | 1–6, or click them |
| Portal on/off (planet saved and beam lit) | 8 |
| Enter an open portal | E |
| Crystal beam on/off (needs the core crystal) | F or right click |
| Skip a cutscene | Click or Space |
| Test tools | T |
| Pause | P or Esc |
| Sound on/off | M |

- Life must form before the population can grow. Each time all life is lost, it has to form again.
- Small asteroids cannot hurt your ship. Bigger ones stun it.
- A planet survives only four hits, ever. The fifth blows it apart along with your ship, and the game is over. The hit streak never resets.
- On every planet a crystal fragment rises at each 100 million people, up to 600 million. Fly into it to collect it. It restores your lost population and clears the planet's hits, but not the hit streak.
- At 1 billion people, with all six fragments, the planet's core crystal rises.
- The core crystal awakens the **timeless master shield** (key 7). It is always on, shoots storms of missiles at every asteroid, and stays on whenever you come back.

## Seven planets

Save a planet, light its beam (F), open the portal (8), press **E** and choose where to help next, in any order. Each planet starts from the beginning with its own guardian, ship, six shields and core crystal, and keeps its progress while you are away.

| Planet | Guardian | Ship | Core crystal |
|---|---|---|---|
| Earth | Jorf, yellow | Marsas | Lumeo |
| Naboo (Andromeda) | Maelon, the Forsaken Guardian | Yird | Ertumal |
| Tarantulon | Dralix, red | Varun | Regeum |
| Gallifrey | Procyon, blue | Dal | Alteram |
| Wormulon | Alaister, purple | Bain | Traior |
| Endor | Arhanatos, green | Warinot | Lagerio |
| Zenla | Andmari, turquoise | Adunon | Silecto |

A planet is saved when it has its core crystal and its boss is defeated. Each planet has one boss, which arrives after the core crystal. **Main enemies** can only be destroyed by your ship's missiles.

**The ending:** Andromeda stays sealed until six beams are lit. Their meeting creates the deceiving Black Crystal, and Prarb awakens with it, keeping Maelon in prison. Jorf leads all the guardians into battle. Nothing harms Prarb until you collect Naboo's six fragments and raise Ertumal, creating the mighty White Crystal. Then defeat Prarb, free Maelon and keep exploring.

**Modes:** *Story* is the game above. *Endless* has slower growth, returning enemies, and ends after three extinctions. Progress is saved in your browser.

## Test tools

Press **T** (or use the pause menu) to speed up population growth (x2 to x10), jump to the next crystal, summon an enemy, make shields free, switch the master shield off and on, stop planets taking damage, or save the other six planets to try the ending. A run that uses them does not count towards the best score.

## The Legend

From the beginning of time every planet with life on it was given one immortal guardian… Indeed immortals they were before Maelon…

These guardians rose from the constellation Xenopus, made up of fourteen stars, in the Shield Cloud galaxy. The constellation itself, as well as the galaxy, was seen as the representation of the god of duty, which is how it received the name still used today. A guardian's task was to protect the planets from dangerous and evil things from distant space until those planets can be safe forever. Can it really be safe forever?

Where there's life, there's death, and where there's light, there's darkness.

Guardians' true powers come from 6 crystal fragments from the planet's core, each planet with a unique core crystal and each crystal fragment with its unique powers and shields. Story says that only planets with life have these powerful crystals, that life itself emerged from them, and only with life can those crystals be raised from the core! With all fragments collected, a guardian can finally activate the timeless master shield which protects the planet for generations, and the guardian could finally be free. But no guardian so far was able to break free. So it was believed…

There are stories about a 7th mighty crystal, the Black Crystal, who could only emerge from one spark of dark matter, with powers beyond comprehension. The legend says that only with all core crystals from all planets combined into crystal beams can that spark be created… It is also believed that the 7th crystal ended the big Andromeda battle in ancient times…

But those are only stories… or aren't they?

**Can you become the greatest guardian of all time?**

## Project files

| File | Contents |
|---|---|
| `index.html` | Page, HUD and styles |
| `js/data.js` | Story text, planets, shields, crystals and guardians |
| `js/game.js` | Game rules, input, bosses and menus |
| `js/world.js` | 3D scene and effects |
| `js/audio.js` | Generated sound and music |
