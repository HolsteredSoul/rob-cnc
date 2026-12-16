# Operation Vanguard

Build a base, mine ore and take control of three contested outposts in a browser RTS. Destroy the enemy command center in Foothold and Canyon Clash. In Air Superiority, every enemy structure must go.

**Fastest way to play (no install):** [holsteredsoul.github.io/rob-cnc](https://holsteredsoul.github.io/rob-cnc/)

Agents continuing this repo: read [`AGENTS.md`](AGENTS.md) first.

Use the [balance playtest plan](docs/balance-testing.md) for the six mission and difficulty combinations, outstanding manual checks and session records. The [briefing artwork notes](docs/briefing-art.md) document the three original backgrounds.

---

## Play a copy on your PC

You do **not** need Node, npm, or a game engine. The game is HTML/JS. A tiny Python server is only there so the browser can load the files (opening `index.html` as a file usually fails).

### 1. Get the files

**Option A — Download ZIP (no Git required)**

1. Open [github.com/HolsteredSoul/rob-cnc](https://github.com/HolsteredSoul/rob-cnc)
2. Click the green **Code** button → **Download ZIP**
3. Unzip it somewhere easy, e.g. `C:\Games\rob-cnc`
4. Open that folder. You should see `start_game.bat`, `server.py`, and `index.html`

**Option B — Git clone**

1. Install [Git for Windows](https://git-scm.com/download/win) if you do not have it
2. Open PowerShell or Command Prompt and run:

```bash
git clone https://github.com/HolsteredSoul/rob-cnc.git
cd rob-cnc
```

### 2. Install Python 3 (if you do not have it)

1. Download the installer from [python.org/downloads](https://www.python.org/downloads/)
2. Run it
3. Tick **Add python.exe to PATH** before you click Install
4. Finish the installer, then close and reopen any terminal windows

Check it worked:

```bash
python --version
```

If that fails, try:

```bash
py -3 --version
```

You want a 3.x version (3.10 or newer is fine).

### 3. Start the game (Windows)

1. Double-click **`start_game.bat`**
2. Leave that black window open
3. Your browser should open `http://127.0.0.1:8000/index.html`
4. In the lobby: pick a team, leave **Easy** and **Mission 1** selected, click **DEPLOY FORCES**

To quit: close the browser tab, then in the black window press `Ctrl+C` and any key.

If the browser did not open, go to [http://127.0.0.1:8000/index.html](http://127.0.0.1:8000/index.html) yourself.

### Mac / Linux

```bash
python3 server.py
```

Then open [http://127.0.0.1:8000/index.html](http://127.0.0.1:8000/index.html)

### If something goes wrong

| What you see | What to do |
| --- | --- |
| `'python' is not recognized` / `py` not found | Install Python 3 and tick **Add to PATH**, then retry in a **new** terminal |
| `Server error` / port already in use | Close other copies of the game, or anything else using port 8000, then run the `.bat` again |
| Black / empty map after Deploy | Hard-refresh (`Ctrl+F5`). Do not open `index.html` by double-clicking it — use the local server URL |
| Browser says the site cannot be reached | The black server window must stay open. Check it still says it is running on port 8000 |
| Clicking units does nothing | Click the **battlefield** (the 3D view, not the sidebar) to lock the mouse, then left-click a soldier and right-click the ground |

---

## Field operations

Pick **Blue Force** for 15% more ground unit health or **Red Force** for 15% more ground speed. Your opponent gets the other bonus. The choice affects harvesters too.

Start with map **0000** or shuffle the terrain. Type the same four digits on the same mission to replay a layout. The code controls the outposts, obstacles and landscape. AI decisions can still vary. Retry keeps your map and difficulty. Best victory times are saved in this browser by mission and difficulty, across map codes.

Try this opening in Foothold on map 0000. Choose **Plan opening → A · Depot**, then deploy. Place a power plant while your troops take the depot. Build a refinery near the gold crystals and decide whether to defend the depot or send troops to the workshop.

The planning map shows your HQ, ore fields in gold and three outposts. Choosing a site gives your starting army an attack-move order on deployment. **Hold at HQ** keeps the original start. Changing the mission or map clears the plan. The order applies to one deployment.

| Outpost | Benefit while held |
| --- | --- |
| Depot | Earn $12 per second |
| Workshop | Restore 4% of maximum health per second to friendly ground units in the ring |
| Relay | Add 80 MW to the power grid |

Keep ground troops in a ring for eight seconds. A second soldier or an engineer speeds up capture. Three soldiers take four seconds. Taking an occupied site requires a neutralization stage first. Opposing troops in the same ring suspend capture and benefits. Aircraft and harvesters cannot claim sites. All sites are optional.

Command points recharge at 0.4 per second plus 0.6 per secured outpost. Each powered Energy Storage building adds 0.2 per second and 25 capacity, up to two buildings. **Scan** costs 30 points and reveals the camera area for 14 seconds. **Airlift** costs 75 points and delivers two infantry after four seconds at the nearest secure outpost or HQ. An unsafe landing refunds the cost. A powered radar also enables one airstrike pass every 45 seconds.

**Drones** costs 45 command points. For 10 seconds, three drones restore 6% of maximum health per second to the most damaged ground units in your selected squad. Without a friendly ground selection, they cover your whole ground force. You can change selection while the flight stays with its original group.

Additional barracks and factories can train in parallel. Shift-click a unit card to order up to five with your available funds. Each goes to the producer with the shortest remaining workload. The production bar stays available across build tabs. Click an order to find the site, use **›** to cycle jobs or **×** to cancel and refund one unit. Queued work is refunded before an active job.

## Model hangar

Choose **Model hangar** in the lobby to inspect the 25 unit and building models. Your faction determines the paint scheme. Drag to orbit, scroll or use **+ / −** to zoom and use the arrows or dropdown to switch models. Toggle **Motion** for a moving unit. The buildings run their machinery automatically. **Back** or **Esc** returns to your deployment settings.

The battlefield camera also zooms closer. Infantry switch to the full rig details at close range.

## Controls

| Action | Input |
| --- | --- |
| Select | Left-click or drag a box |
| Move / attack | Right-click |
| Select all combat units | Q |
| Save / recall squads | Click an empty numbered slot to save, click again to recall. Shift-click to replace. Keyboard alternatives are Ctrl + 1–9 and 1–9 |
| Center on a selection | Focus |
| Call repair drones | V or Drones |
| Queue up to five units | Shift-click a unit card |
| Cycle box, line and column for the next move | F |
| View an outpost / send a selected squad | Click / right-click its letter in the operations panel |
| Attack-move | Shift + right-click on the field or minimap |
| Move on the minimap | Right-click |
| Build | Sidebar cards, then click the map |
| Camera | W/A/D or arrow keys, screen-edge pan, middle-button drag, minimap, mouse wheel zoom at the cursor |
| Stop units | `S` |
| Jump to HQ | `H` |
| Lock mouse in the window | Click the battlefield (Esc releases) |
| Locked cursor speed | Press `[` to slow down or `]` to speed up in 10% steps |
| Mouse controls | Open **Menu → Mouse controls** to adjust cursor and edge scrolling speeds separately. Set edge scrolling to **Off** to disable it. Both settings are saved in this browser. |
| Repair / sell | Sidebar mode buttons, then click a building |

Selected squads show dashed paths and destination markers. Mint indicates a move order and orange indicates attack-move. Placing or selecting a defensive tower shows its coverage. Red indicates invalid placement.

### Phones and tablets

Play in landscape. Tap a friendly unit to select it, then tap clear ground to move or a visible enemy to attack. Drag with one finger to pan; pinch with two fingers to zoom. **Select Area** makes the next drag select a squad instead. **More** contains army shortcuts, three Assign/Recall groups, stances, Escort, Rally, Return cargo, Repair, Sell, and Airstrike.

**Ops** opens the outpost and support controls. Tap a letter to focus the camera. Tap **Select army**, then **Send squad**. Choose a formation from **More**.

**Build** opens a scrollable drawer. Tap **Info** for costs and prerequisites, including on locked cards. Tap a structure card, tap the battlefield to preview, then **Place** or **Cancel**. Drag the preview to adjust it. Use two fingers to navigate during placement. Unit cards train one unit per tap. **Cancel one** cancels production. Selling asks for confirmation.

**Pause / Resume** and **1× / 0.5×** are available on desktop and mobile. Menus, switching away from the browser, and portrait rotation pause gameplay. Tap Resume when ready; selection and camera inspection remain available while paused. Spending and gameplay commands require Resume. Mobile uses reduced resolution and disables shadows. Production and repair remain manual.

The browser must stay open to retain a mission; this version does not save a session after the browser discards it. Real-device Safari/Android performance remains a release validation task; browser emulation is not a substitute.

Mission 1 on Easy is the tutorial: move, power plant, refinery (free harvester), barracks, train troops, then take the enemy HQ.

---

## Tests (optional, for developers)

Needs [Node.js](https://nodejs.org/) only for this part — not for playing.

```bash
npm test
npm run test:scripts
npm run test:resources
npm run test:mobile
npm run test:launch
npm run test:field
npm run test:hangar
npm run benchmark:entities
```

The launch, field and hangar tests use Playwright Chromium by default. To use an installed Chrome browser, set the environment variable `CNC_BROWSER_CHANNEL` to `chrome` before running them. The field test exercises desktop and emulated touch controls across all three missions and writes review images to `output/playwright/field`.

With the server running, open the [visual effects test page](http://127.0.0.1:8000/tests/visual_effects.html) to pause or slow effects and inspect resource counts. The entity benchmark measures CPU time for unit separation and targeting. Rendering and pathfinding are outside its scope.

After changing models, run `npm run build:portraits` to regenerate `assets/portraits.webp` from the in-game meshes for both teams.
The hangar test captures each model at 1536 × 960 in `output/playwright/closeups` and checks motion, framing, controls and deployment.

---

## License

Personal / hobby project. Command & Conquer is a trademark of its owners; this is an independent fan clone, not affiliated with EA.
