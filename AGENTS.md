# True War, version 2

A game, not a simulation. The player draws a plan by clicking and dragging, then watches it. Units do exactly what was
drawn, apart from a few fixed reflexes. There is no luck anywhere.

`simulate(scenario, plans)` returns a recording. Every screen reads the recording, and the planning preview is the real
battle run again at each step of a drag. So `simulate` must be pure and take a few milliseconds.

| Folder | Holds | Owner thread |
|---|---|---|
| `src/shared` | What the parts say to each other: `types.ts`, body shapes, reading a recording between frames | Build the first playable battle |
| `src/app` | The page, the loop from plan to battle and back, the common style | Build the first playable battle |
| `src/atlas` | `Atlas`: the map a battle is chosen from, and the way down to its field and back. A battle needs `battles/ID.ts` here and its two sheets; all sixteen have them | Bring back the atlas |
| `src/rules` | `simulate`: movement, reflexes, combat, morale | Make armies fight predictably |
| `src/ground` | The country each of the sixteen battles was fought in, from version 1 in real metres: heights, water, walls, field works, woods, springs and fog, and the areas the rules read. `groundOf` cuts a battle's field from it, round any place. Files in `lands` and `heights` are written by `npm run carry`, and a land's heights are fetched only when its battle opens; how a land looks is in `src/view/land/places` | Bring back the original battlefields |
| `src/plan` | `createPlanner`: marks and drags over the field, the preview | Plan battles by clicking and dragging |
| `src/view` | `createField`: soldiers, ground, camera, sound | Bring battles to life on paper |
| `src/view/sound` | What is heard, worked out from the recording and the camera | Make battles sound real |
| `src/end` | `createEnding`: who won, and the moments that decided it, drawn over the field. After a defeat `lesson.ts` picks what the commander's own plan did with the same men. Where a win leads, and why, is in `src/app/next.ts` | Show why a battle was won |
| `src/replay` | Rewind and branching: every attempt at a battle and how it grew from another, new orders from a moment (`standing`, `newOrders`), the tree of tries, two attempts laid over each other. A `Turn` in `src/shared` holds orders given in the middle of a battle | Bring back replay tools |
| `src/friends` | Challenges and sealed plans between two players, all of it in links. `plans.ts` and `letters.ts` pack a plan into the 128 characters that an address inside claude.ai hands on. `build.ts` puts the rules and battles of each build into `rules/NAME.js`, which the published page must keep for ever: an old link is fought by its old file | Challenge a friend |
| `src/own` | Battles of the player's own: the armies and soldiers of every battle in `all.ts`, raised to equal worth, and a general who fights out the plans he knows and picks one. A new battle's soldiers need a line in `soldiers.ts` (the type check asks for it). An open battlefield can be lent to others by a line in `fields.ts` | Let players build battles |
| `src/hunt` | `npm run hunt`: fights many plans, reports units that behave oddly and saves a small case of each | Hunt for armies behaving oddly |
| `src/war` | One army led through several battles: what its bodies keep, the screen between two battles, and `hannibal.ts`, which names the units each body fights as | Lead one army through a war |
| `src/battles` | One file per battle: ground, armies, both plans. `deploy` in `drawn-up.ts` places both armies and writes plans for them. `all.ts` lists them all | Make Cannae a battle worth winning |

- The rules and plans have metres, seconds and men of their own. `src/view` draws the real battle: `Scenario.scale` real
  metres to a metre and real seconds to a second, and every one of `Army.strength` men. Only `src/view/field.ts` and
  `ranks.ts` turn one into the other. Near the men `FieldView.pace` slows the battle to life.
- `src/view/drill.ts` moves the soldiers. `ranks.ts` says whose place is where, `arms.ts` holds blows and missiles, `nearby.ts`
  finds each man his opponent, and `men.ts` keeps what is true of each man.
- `src/app/ways.ts` lists what an address can open, such as `#cannae` and `#cannae/rome`. Everything that opens a battle hands
  `openBattle` a `Match`: the scenario as the player leads it, the name its plan is kept under, and further ways on from the ending.
- Side 0 is always the player's. `led` in `src/shared` turns a battle round, and the recording stays the same. `Scenario.other` gives whoever
  leads that side a goal or an enemy plan of its own where the battle needs one to be a puzzle, and `others` in `NAME.plans.ts` its trials.
- `src/battles/puzzles.ts` lists the sides that beat the computer without a thought. They are offered against a friend only, though their
  addresses still open. After changing a battle or the rules, `npm run rush` shows which could come back and which should join them.
- `src/battles/returns.ts` lists the plans with which a beaten general comes back, offered after a win (`src/app/returns.ts` picks which) and
  opened by `#cannae/2` or `#cannae/rome/2`. After a change to a battle or the rules, `returns.test.ts` beside it says which of them beat nobody
  any more or can no longer be beaten; give those another recipe there, or another answer in the test.
- Change files in your own folder. If `src/shared` lacks something, ask its owner or send a small change with the merge.
- Code under `src/rules`, `src/shared` and `src/battles` runs without a browser and imports with the `.ts` ending.
- No `Math.random`, no clocks and no iteration order that depends on anything but the scenario in `src/rules`.
- The same rules hold for both sides. A battle never gets a rule of its own.
- `Math.sin`, `cos`, `atan2`, `exp` and `pow` may differ between browsers, so `src/rules` brings its own.
- `src/rules/simulate.ts` runs the steps of a tick. Each step has a file of its own, and `battle.ts` holds what they share.
- `dev` holds tools run by hand, each explained at its top. They open their browser with `dev/browser.mjs`.
- Pages are built with `element` and `svg` in `src/app/dom.ts`. Places on the plane are added, turned and measured in `src/plan/geometry.ts`.
- Tests sit beside the code as `NAME.test.ts`.
- `src/app/credits.ts` names what came from others: heights, rivers, fonts. Whatever else is taken in needs a line there. Its page is `#credits`.

## What comes over from version 1

Formations, armies, battlefields and the look come over. The simulation does not: no engine, officers, messengers,
soldier-by-soldier combat, chance or written orders. If a part you copy needs one of these, cut that end off.

- Copy what a battle in `all.ts` uses, or one being added now, and leave the rest behind. Version 1's repository keeps it.
- Delete a replaced part in the change that replaces it. No second way of doing a thing stays "for now".
- One name means one thing. Before adding a type or helper, look in `src/shared` and your folder for one that does it.
- Read version 1's files once, when you bring something in. Nothing here reads its formats while the game runs.
- Notes, measurements, trial pictures and one-off scripts stay out of the repository. A tool that stays is named here
  or in `package.json`.
- Before handing work over, run `npm run unused`. It lists files, exports and packages nobody uses, and should list none.

`npm install`, then `npm run dev`, `npm run check`, `npm run unused`, `npm test`, `npm run build`.

After changing how something is drawn, `npm run build` and `npm run bench` time every picture of a battle in a real browser;
its choices stand at the top of `dev/bench/bench.mjs`. Pressing F in the game shows the same report. New or changed figures go
through `npm run pack`. A battle's ground is made in a worker (`src/view/land/country.ts`), so nothing there may touch the page.
