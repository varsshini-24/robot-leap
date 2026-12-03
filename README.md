# Robot Leap (G0045)

**Robot Leap** is an easy 2D charge-jump platformer built with HTML, CSS, vanilla JavaScript, and HTML5 Canvas. You control **Unit G0045**, a small repair robot equipped with a charge-powered jump module, crossing three handcrafted test chambers to reach the exit terminal—and unlocking Endless Mode once the campaign is complete.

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
- **Three Campaign Chambers**:
  1. **Training Bay** — Safe practice zone with a first-visit hint, low/medium/high charge jumps, and an optional high-ledge battery.
  2. **Conveyor Room** — Introduces a moving shuttle platform and a patrolling spark drone, with safe observation spots to read timing.
  3. **Core Chamber** — Combines varied platform heights, a switching hazard with a clear `! WARN` cue, a halfway checkpoint platform, and a final long jump.
- **Endless Mode**: Unlocks after clearing Level 3. Generates an infinite sequence of tested single-screen rooms with gradually scaling gaps and hazard timing, saving best room count and best score in `localStorage`.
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
