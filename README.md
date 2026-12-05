# Robot Leap (G0045)

**Robot Leap** is an easy 2D charge-jump platformer built with HTML, CSS, vanilla JavaScript, and HTML5 Canvas. You control **Unit G0045**, a small repair robot equipped with a charge-powered jump module, crossing ten handcrafted chambers from the indoor test bay out across station rooftops, orbital cargo docks, and the rescue beacon—and unlocking Endless Mode once the campaign is complete.

## Project Structure

```text
robot-leap/
├── index.html      # Menus, HUD, canvas stage, and touch controls
├── css/
│   └── style.css   # Workshop theme, responsive layout, focus & touch styles
├── js/
│   ├── levels.js   # Editable campaign chambers and Endless Mode room generator
│   └── game.js     # Physics, jump charging, collisions, HUD, and game states
└── README.md       # Project documentation
```

## Features

- **Charge-Jump Physics**: Hold Jump while grounded to compress and charge the jump module; release to leap. Watch the live color-changing meter beside the robot to judge low, medium, and high jumps.
- **Ten Campaign Chambers**:
  1. **Training Bay** — Workshop practice zone with a first-visit hint, low/medium/high charge jumps, an optional high-ledge battery, and a sliding workshop exit door.
  2. **Conveyor Room** — Introduces a moving shuttle platform and a patrolling spark drone, with safe observation spots to read timing.
  3. **Core Chamber** — Reactor chamber combining varied platform heights, a switching hazard with clear `SAFE` / `! WARN` / `! ACTIVE` cues, a halfway checkpoint, and a final long jump.
  4. **Assembly Line** — Factory chamber with a safe shuttle-boarding practice ledge, a halfway checkpoint, an optional side-platform battery, and a shuttle crossing paired with a patrolling drone.
  5. **Launch Bay** — Hangar chamber featuring a short jump under a low gantry beam, a checkpoint, a moving-platform crossing, and a final charged leap into the opening escape hatch leading outdoors.
  6. **Rooftop Relay** — Night skyline outside the escape hatch with rain and blinking antennas, combining a short hop under an overhang with a full-charge leap across a wide rooftop gap.
  7. **Sky Freight** — Suspended cargo yard introducing a predictable vertical freight lift from a safe boarding ledge, an optional side-platform battery, and a checkpoint before the final crossing.
  8. **Extraction Point** — Shuttle landing pad combining a timed hazard, moving platform, checkpoint, and final charged jump into the extraction shuttle for orbital liftoff.
  9. **Orbital Dock** — Interior orbital cargo bay overlooking Earth through a wide viewport, featuring a safe boarding ledge, a vertical cargo lift, an optional side battery, and a checkpoint before the final bay crossing.
  10. **Beacon Station** — Outer-station finale featuring a moving platform, a safe hazard observation ledge, a timed hazard, a checkpoint, and a full-charge leap to activate the Rescue Beacon.
- **Endless Mode**: Unlocks after clearing the campaign (and stays unlocked for returning players who already earned it). Generates an infinite sequence of tested single-screen rooms with gradually scaling gaps and hazard timing, saving best room count and best score in `localStorage`.
- **Lives, Scoring & Auto-Pause**: 3 lives per run, non-duplicating battery pickups (`+100`), level completion bonus (`+300`), and automatic pause when the browser tab loses focus.

## Controls

| Action | Keyboard | Touch / On-Screen |
| --- | --- | --- |
| Move Left / Right | `A` / `D` or `←` / `→` | `LEFT` / `RIGHT` buttons |
| Charge & Jump | Hold `Space`, release to leap | Hold `JUMP`, release to leap |
| Pause / Resume | `P` or `Esc` | `Pause` button |
| Restart Level | `R` | `Restart` button |

> **Tip:** On desktop browsers, you can toggle the on-screen touch buttons anytime using the **Touch Pad** button in the top HUD bar.

## Running Locally

Because Robot Leap uses pure static files with relative paths, you can open `index.html` directly or serve the folder with any local static web server:

```bash
# Option 1: Python 3
python -m http.server 8080

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

## Deploying to GitHub Pages

1. Push the `robot-leap` folder contents (`index.html`, `css/`, `js/`, `README.md`) to a GitHub repository.
2. Open the repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose your `main` branch and `/ (root)` folder, and click **Save**.
4. Wait a minute for GitHub Pages to publish your live URL.

## Credits

- Created by **Varsshini N S**
- Developed with AI assistance
