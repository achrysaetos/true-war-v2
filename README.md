# True War

Sixteen ancient battles, from Marathon to the Teutoburg Forest, on a paper map. You draw a plan by clicking and dragging, press Fight, and watch it happen. Once the battle has begun, you give no more orders.

![Javelins fly at Cannae, the Romans charge into the Gauls and Iberians, and the camera rises until both armies fill the plain](docs/media/cannae.webp)

This is Cannae with more than 125,000 men on the field, every one of them drawn.

## Draw a plan

![One drag sends the Numidian cavalry round the Roman army, and another lays out the Gauls and Iberians in a wider front](docs/media/plan.webp)

Every battle opens with the plan its commander used. Fight it as it is, or change it:

| To do this | Do that |
|---|---|
| Send men somewhere | Drag from them to where they should go |
| Attack an enemy | End the arrow on him |
| Lay out a front | Click the men, then right-drag along the line they should hold |
| Give ground slowly | Drag backwards: they stand until they are struck, then draw back |
| Pick several groups | Hold Shift and click, or drag a box round them |
| Move the map | WASD, the arrow keys or the middle mouse button. The wheel zooms |

On a Mac, Control-drag is a right-drag. On a touch screen, hold for a moment before you drag.

Your men do what you drew. Beyond that they follow a few fixed habits, the same for both sides: they fight whoever stands in their way, for example, and once they have finished their march and broken their enemy, they go for the nearest one left. There is no luck. The same plan against the same enemy always ends the same way, so when you lose, the plan is what has to change.

## Find out why it ended that way

![The end of a battle at Cannae, with the moments that decided it marked on the map](docs/media/ending.webp)

After a battle the game shows the moments that decided it. You can watch any of them again, or go back to one, give new orders from there, and lay the two tries over each other. Here a lost Cannae is taken back to 1:06, Hasdrubal's cavalry is sent round behind the legions, and Hannibal wins.

![A defeat at Cannae is wound back, the cavalry gets a new order and charges the Romans from behind, and the battle is won](docs/media/replay.webp)

## The battles

![The atlas, with the sixteen battles on a map of the Mediterranean](docs/media/atlas.webp)

| | |
|---|---|
| ![Persian Medes in blue run into Spartans in red on the grass beside the sea](docs/media/thermopylae.webp) | ![Carthaginian elephants push through Roman skirmishers while the legions wait behind](docs/media/zama.webp) |
| Thermopylae, 480 BC | Zama, 202 BC |
| ![Gauls with blue shields crowd against Caesar's palisade and towers](docs/media/alesia.webp) | ![Germans come out of the trees and meet the Roman column](docs/media/teutoburg.webp) |
| Alesia, 52 BC | The Teutoburg Forest, AD 9 |

Each battle is fought on a map made from the real heights of its country.

There is more than one way to play:

- **Lead the other side.** In seven of the battles you can command either army against the computer. In the other nine, one side is too easy to win with, so you can lead it only against a friend.
- **Fight a beaten general again.** After many of your victories he comes back with a different plan.
- **Hannibal's war.** Lead one army through the Trebia, Lake Trasimene, Cannae and Zama. The men you lose stay lost, and you choose which units get the few recruits.
- **Your own battle.** Pick two armies and a battlefield. The computer works out a plan for the enemy.
- **Play a friend.** Send a link with a sealed plan, or dare someone to beat your result. There is no server and no account.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
git clone https://github.com/achrysaetos/true-war-v2.git
cd true-war-v2
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

The soldiers are drawn with WebGPU. Current Chrome and Edge have it, and so do Firefox on Windows and Mac and Safari from version 26. In other browsers the game still plays, but each unit is a block on the map. So far the soldiers have been seen only in Chromium.

## For developers

The game is written in TypeScript and has no runtime libraries apart from two fonts. `simulate(scenario, plans)` in `src/rules` fights a whole battle in a fraction of a second and returns a recording, which every screen reads. The preview on the planning screen is the same function, run again as you drag.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run check` | Checks the types |
| `npm run unused` | Lists code that nothing uses |
| `npm run build` | Writes the finished page to `dist` |
| `npm run try -- cannae` | Fights every trial plan of a battle, also with small errors in the drawing |
| `npm run hunt` | Fights hundreds of random plans and reports units that behave oddly |
| `npm run films` | Checks what the camera shows in each battle |

[AGENTS.md](AGENTS.md) says what each folder holds and which rules the code keeps to.

## Credits

The terrain heights come from [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) and the rivers from [Natural Earth](https://www.naturalearthdata.com/). The rivers around Pharsalus and the Asopus at Plataea are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The typefaces are Libre Caslon Text and Alegreya Sans. The full list, with licences, is on the Credits page in the game.

## License

Copyright © 2026–2027 achrysaetos. True War is free software under the [GNU General Public License, version 3](LICENSE), and comes without any warranty. The terrain heights, rivers and typefaces named under Credits came from others and keep their own licenses.
