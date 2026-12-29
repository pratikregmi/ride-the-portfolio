# Ride the portfolio

**The portfolio of Pratik Regmi, AI engineer in Kathmandu.** A 3D night city
you can scroll through, ride through on a superbike, or swing through on a web.
It runs in the browser, with no game engine and no downloaded 3D models.

![Pratik on the green superbike at night: the opening of the ride](docs/cover.jpg)

[Watch the 30-second reel](reel/pratik-portfolio-reel.mp4)

## Three pages

| | |
| --- | --- |
| ![The main page](public/og-image.jpg) | **`/` The portfolio.** The city follows your scroll. It opens with my work at a glance, then replays real runs of my video pipelines step by step, from their logs, refusals included. |
| ![The ride: filtering past a taxi on a wet street at night, a project tower on the left](docs/ride.jpg) | **`/ride/` Ride the portfolio.** Nine towers on a loop road, one for each project and my current role. Ride it yourself, or sit behind me on the guided tour. |
| ![Meet me in 3D](public/og-me.jpg) | **`/me/` Meet me in 3D.** My photo, given depth in a shader. It looks at you, and it answers typed questions from the portfolio's own content. |

**Web Explorer**, a small game, is on the main page too: swing across the
rooftops, collect skill badges and find the project towers. Taxis, microbuses and
buses stop at signals and keep left below, and you can ride on their roofs.

## How it is built

React 19, TypeScript, Vite, three.js through React Three Fiber, GSAP and Framer
Motion.

- **Everything is made in code.** The bike, the rider, the cars, the city and
  every sound are built or synthesized at run time.
- **Real riding physics.** Engine, brakes, reverse, leaning and collisions. The
  guided tour steers with the same physics and finds its way back if it leaves
  the route.
- **One source of content.** The pages, the game and the answers on `/me/` all
  read `src/content/profile.ts`.
- **Real data only.** Every step and time in the run replays comes from a log
  (`src/content/runs.ts`).
- **It works without the 3D.** Every section is normal HTML underneath.

## Run it

Needs Node 20.19 or newer.

```bash
npm install
npm run dev        # then open /, /ride/ and /me/
npm run build      # type-check, then build all three pages into dist/
npm run lint
npm run cv         # rebuild the CV PDF from cv/cv.html (needs Chrome)
```

## Settings (optional)

Copy `.env.example` to `.env` and fill in what you need:

| Variable | What it does |
| --- | --- |
| `VITE_CONTACT_ENDPOINT` | Where the contact form POSTs JSON `{ name, email, message }`, for example a Formspree form URL. |
| `VITE_SITE_URL` | Your public URL. At build time it makes the link-preview image absolute and adds canonical and `og:url` tags, so links shared on LinkedIn or X show a preview card. |

The contact form picks the best channel it has: the endpoint if set, then your
email if set, otherwise it copies the visitor's message and opens your LinkedIn.

## Ride controls

| Keyboard | Touch | Gamepad | Action |
| --- | --- | --- | --- |
| W or ↑ | Gas | Right trigger | Throttle |
| S or ↓ | Brake | Left trigger | Brake; keep holding once stopped to reverse |
| Space | | | Brake and hold still |
| A/D or ←/→ | Arrows on the left | Left stick | Lean into a turn |
| T | "Take the guided tour" | X | Guided tour (any riding key takes over) |
| C | Camera button | Y | Chase, passenger, helmet or roadside camera |
| H | | A | Horn |
| M | | | Minimap on or off |
| P or Esc | Pause button | Start | Pause and resume |
| R | | | Back on the nearest street, keeping left |

## Web Explorer controls

| Desktop | Touch | Action |
| --- | --- | --- |
| WASD or arrows | Left joystick | Run, or steer while swinging |
| Mouse | Drag on the right | Look around |
| Click, or E | Web | Shoot a web at the ring marker. Tap to stick and tap again to let go, or hold to swing and release to fly |
| Run into a wall | Joystick into a wall | Climb it. W/S (joystick up/down) climbs, A/D moves along the wall and round corners, and you step onto the roof at the top |
| Space | Jump | Jump, let go of the web, or leap off a wall |
| Shift | Zip | Zip along the web, then air dash; zip to a ledge to climb onto it. On a wall: climb faster |
| Esc | Pause button | Pause |

Collect every skill badge and find every project landmark to finish. Progress
is kept for the browser session and shows up in the Achievements section.

## Accessibility and fallbacks

- A normal page underneath: every section is real HTML with headings, so
  keyboard users, screen readers and search engines get all the content.
- Keyboard navigation, a skip link, visible focus, and dialogs with focus
  trapping and Escape (mobile menu, project details, game).
- `prefers-reduced-motion`: no camera fly-throughs, instant section jumps,
  reveals shown immediately, no auto-rotation.
- **Lite mode**: without WebGL, or by choice (the "3D city" toggle in the
  footer), the 3D city becomes an SVG skyline and the skills universe becomes
  a 2D orbit. Nothing is lost. Phones and low-power devices keep 3D but get
  a smaller city at a lower resolution.
- Without WebGL, `/ride/` lists every stop as a link and `/me/` shows a
  flat portrait card with the same sections. Both respect reduced motion.
- Phones get a burger menu, and the game gets a joystick plus Web, Jump and
  Zip buttons.

## Where things are

```
src/
  content/     all the words and facts, and the real runs
  sections/    the main page, section by section
  scene/       the main page's 3D city, the hero and the skills universe
  game/        Web Explorer: level, physics, traffic, street, input and HUD
  me/          the depth portrait, head and eye movement, question matching
  ride/        the ride: physics, traffic, autopilot, city, bike and rider
  lib/         sound, focus, capability checks and small helpers
cv/            the CV as HTML, and the script that prints it to PDF
tools/portrait/   makes the portrait files from a photo
tools/reel/       films the site frame by frame and builds the reel
```

## Contact

[rpratik.regmi@gmail.com](mailto:rpratik.regmi@gmail.com) ·
[CV](public/Pratik-Regmi-CV.pdf) · [GitHub](https://github.com/pratikregmi)
