# The Legend Of Black Crystal

> “Maelon was deceived and prevented from activating Ertumal on time… and all was lost!”

A 3D space defence game for the browser. You are Jorf, the Yellow Guardian, and with your ancient ship Marsas you protect planet Earth.

## How to play

Download the project and open `index.html` in a browser. It needs an internet connection to load the 3D library and font.

| Action | Control |
|---|---|
| Move Marsas | Mouse, or ← → / A D |
| Fire | Hold left mouse or Space |
| Shields | 1–7, or click them |
| Yellow crystal beam on/off (needs Lumeo) | F or right click |
| Portal on/off (only while the beam is on) | 8 |
| Enter an open portal | E |
| Test tools | T |
| Pause | P or Esc |
| Sound on/off | M |

- Life must form before the population can grow. Each time all life is lost, it has to form again.
- Small asteroids cannot hurt Marsas. Bigger ones stun it.
- A planet survives only four hits, ever. The fifth blows it apart along with Marsas, and the game is over. The hit streak never resets.
- A crystal fragment rises at every 100 million people, up to 600 million. Fly Marsas into it to collect it. It restores your lost population and clears your Earth hits, but not the hit streak.
- At 1 billion people, with all six fragments, Lumeo rises.

**Modes:** *Story* leads to the Black Crystal and the final fight with Malug, and you can keep playing afterwards. *Endless* ends after three extinctions. Progress is saved in your browser when you collect a crystal or defeat a boss.

## Other galaxies

Once you have Lumeo, switch on the beam (F), open the portal (8) and press **E**. Marsas flies into the portal and you choose which guardian to help. Defeat their enemies to save the planet. Two guardians are gone and their planets have no life; beating their enemies brings life back. Earth's numbers wait unchanged while you are away, and you return the same way (F, 8, E).

**Main enemies** can only be destroyed by Marsas's missiles. Shields protect against their attacks, but shields, the beam and the portal cannot harm them.

Each of those planets has its own look and sky, and keeps its own hit streak.

## Shields

| Key | Shield | Effect | Cost |
|---|---|---|---|
| 1 | Depriate Annoesco | Stops everything from passing in | 100 |
| 2 | Severula Infectucio | Teleports objects to a different dimension | 200 |
| 3 | Extingium Dragori | Reverses the direction of objects | 400 |
| 4 | Immunulsi Persoucio | Electrocutes and destroys nearby asteroids | 600 |
| 5 | Ignitempra Consilicum | Instantly freezes every asteroid on screen | 1000 |
| 6 | Defenactus Agoeum | Instantly destroys every asteroid on screen | 2000 |
| 7 | Scorem Perfecortus | Timeless master shield: clears the screen, then destroys all that touches it, until switched off | Free |

## Test tools

Press **T** (or use the pause menu) to speed up population growth (x2 to x10), jump to the next crystal, summon a boss, or make shields free with no cooldowns. A run that uses them does not count towards the best score.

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
| `js/data.js` | Story text, shields, crystals and guardians |
| `js/game.js` | Game rules, input, bosses and menus |
| `js/world.js` | 3D scene and effects |
| `js/audio.js` | Generated sound and music |
