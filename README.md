# Varn Reach

**One Clone Wars campaign, simulated as a single war — from the Senate floor down to a single clone trooper.**
Pick a rank and command it. An AI holds every rank you don't, on both sides: orders flow down, reports flow up,
and the war keeps going while you look elsewhere.

### ▶ [Play it in your browser](https://YOUR-USERNAME.github.io/varn-reach/)

Free, nothing to install. **Works best on a computer with a mouse and keyboard** — it isn't made for phones or tablets.
Tested in Chrome and Safari.

![A battle at squad level](media/battle.jpg)

> **A fan game.** Varn Reach is free and non-commercial. It is not affiliated with, endorsed or sponsored by
> Lucasfilm Ltd. or Disney. Star Wars and related names are trademarks of Lucasfilm Ltd. The Varn Reach
> sector, its worlds, its characters and every 3D model in the game are the game's own.

## Nine levels of command, all running at once

| Level | Republic | Separatists |
|---|---|---|
| 8 · Galactic | Supreme Chancellor | Head of State |
| 7 · Sector | Sector Command | Sector Command |
| 6 · Orbital | Admiral, or one ship's captain | Separatist Admiral, or one ship's captain |
| 5 · Planetary | *(held by the General)* | *(held by the General)* |
| 4 · Theater | General: a theater, then more as he takes them, and his world's whole campaign | Separatist General: the same, for the droid army |
| 3 · Battalion | Clone Commander | Tactical Droid |
| 2 · Company | Clone Captain | Droid Company Commander |
| 1 · Squad | Clone Sergeant | Droid Sergeant |
| 0 · Soldier | A clone trooper of any class, or a Jedi | A battle droid of any class, or a Sith |

Scroll to zoom between the levels: keep scrolling past a level's limit and you're looking at the next one.
You only give orders at your own rank; everywhere else you watch the AI commanders carry out theirs.

## What's in it

- **One war, one simulation.** Production, politics and reinforcement votes, five sectors of worlds, fleets
  fighting for orbit, planetary campaigns, battles, companies, squads and single soldiers all run together —
  every sector in full detail, all the time, whether you're looking at it or not.
- **A new galaxy every campaign.** Varn Reach is the hand-made main campaign; the four other fronts (their names,
  worlds, hyperlanes, and which one is the hardest) are generated fresh each time. Add `?seed=1234` to the
  address to replay a particular galaxy.
- **Battles that play out for real.** Cover, suppression, morale, flanking, artillery, gunship strikes, walkers
  and tanks, smoke, night fighting, weather. Squads that break and run, sergeants who fall, medics who get
  the wounded back on their feet.
- **Be one soldier.** Nine classes a side (rifleman, heavy gunner, sniper, medic, flametrooper, jet trooper…),
  each with its own weapon, sight and ability. Die, and you take over the next soldier of your class.
- **Jedi and Sith.** Named heroes, each with a look and a blade colour of their own, who turn blaster bolts,
  leap, use the Force and fight hand to hand — and who can fall for good.
- **3D models with moving parts.** Troopers walk, run, aim, kneel in cover, go prone when pinned and fall the
  way the hit threw them. Walkers step on their own legs and leave footprints; turrets track their targets and
  kick back; bikes lean into turns. The **Models** button shows every one of them, turning, playing its moves,
  with its numbers: health, speed, sight, armour, each weapon's damage, rate of fire and range, its ability,
  and what it's good and weak against.
- **Veterans.** Soldiers who survive earn names, nicknames and medals, and the fallen go on a memorial wall.
- **More ways to play.** A campaign in four phases that react to how the war goes, **Last Stand** (hold a post
  against waves), **Observer** (watch the whole war run itself), a holotable to plan attacks, photo mode with
  highlight replays, and a campaign timeline.
- **Settings.** Difficulty (Recruit, Veteran, Legend), battle size (Small is about 30–40 a side, for slower
  computers), graphics quality, sound and chatter.

## Getting started

1. On the start screen, pick a side and where to start: **Soldier**, **Squad leader** or **General**. Every other
   rank is one click away.
2. The first time, leave **the guided first battle** ticked: about five minutes as one soldier, then leading his
   squad, then his company, with a card that says what to do next. Untick it, or skip it at any point, to go
   straight to the rank you picked.
3. **Space** pauses. Select with a left-click, give orders with a right-click.
4. Press **?** at any time for the full guide: every level, every key, and how the war works.

| Key | What it does |
|---|---|
| Mouse wheel | Zoom; keep scrolling past the limit to change level |
| Right-drag or arrows | Pan |
| Left-click / drag | Select |
| Right-click | Order at your level (Shift for an assault) |
| 0 – 8 | Jump to a level |
| Space | Pause |
| T | Campaign timeline |
| WASD, click | Move and fire, as a soldier |
| E · F · G | Class ability · take cover · grenade, as a soldier |
| B · P · V | Holotable · photo mode · veterans |
| U | Fold every panel away |

Your game saves in your browser (three slots and an autosave). **Save → Download save** keeps a copy as a file,
which you can load again with **Load from file** — worth doing now and then, since clearing your browser's data
also clears its saves.

## Screenshots

| | |
|---|---|
| ![One soldier's view](media/soldier.jpg) | ![Walkers on the march](media/walkers.jpg) |
| ![A battle at night](media/night.jpg) | ![The model viewer](media/models.jpg) |
| ![The war in a sector](media/sector.jpg) | ![The war on a planet](media/planet.jpg) |
| ![The start screen](media/start.jpg) | ![The guided first battle](media/guided.jpg) |
| ![Unit stats in the model viewer](media/stats.jpg) | ![Droids shut down by an ion strike](media/ion.jpg) |

## Building it yourself

The game is plain JavaScript and one HTML page, with no libraries and no install step. The source is written as
numbered pieces in `src/` (`00_util.js` … `40_tutorial.js`) plus the page template `src/index.html`;
`build.py` joins them into the playable page in `docs/`, which is what GitHub Pages serves.

```
python3 build.py              # writes docs/index.html
python3 -m http.server -d docs   # then open http://localhost:8000 (or just open docs/index.html)
python3 build.py --single     # also writes dist/varn-reach.html: one file with the music inside
```

Rough map of `src/`:

| Files | What's in them |
|---|---|
| `00`–`09` | The simulation: units and weapons, the world, battle maps, the tactical battle and soldiers' pathfinding (`04_nav.js`), the soldier you play, the strategic war, AI commanders, campaign, politics, the five sectors (`09_sectors.js`) and the generated fronts (`09_fronts.js`) |
| `10`–`23` | Drawing the maps and battles, the interface, input, the main loop, timeline and other windows |
| `24`, `33` | Sound effects and music |
| `25`–`32`, `34` | Graphics effects, terrain, the cinematic camera, Last Stand, holotable, photo mode, panel layout |
| `35`–`38` | The 3D models: a small software renderer that bakes each model into sprites from 16 sides (in background web workers when the browser allows), then the troopers and droids, vehicles and aircraft, and heroes |
| `39`, `40` | The model viewer and unit stats; the start screen's guided first battle |

**Tests.** `node test/checks.js` checks results, not just that nothing crashes: the five live sectors and switching
between them, orders reaching their own sector, the generated galaxy (no real Star Wars planet names, one hard
front), soldiers' pathfinding, a battle where both sides fight, the orbital ion strike, and a few days of war with
sane numbers. `node test/glitch_check.js` runs battles on their own and fails if soldiers step back and forth,
get stuck, or hold fire with an enemy in view. `node test/tac_test.js` (a battle), `node test/camp_test.js`
(whole campaigns) and the other `test/*_test.js` files run the simulation headless. They run on every push
(see `.github/workflows/test.yml`).
`test/*.py` drive the built game in a browser with Playwright (`pip install playwright`, then
`playwright install chromium`; build first).

## Credits and license

Music and fonts are credited in [CREDITS.md](CREDITS.md). The code is under the MIT license ([LICENSE](LICENSE)).
That license covers this project's own code and nothing else: the music keeps its own terms, and Star Wars names
and trademarks belong to Lucasfilm Ltd.

Found a bug or have an idea? [Open an issue](../../issues).
