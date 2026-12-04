# Benjamin Park — Boston portfolio

A scroll-driven 3D page flythrough set in a stylized Boston. Portfolio content is laid out on the Charles River like a page, with raised project panels and standing titles, green parkland and riverside paths on the banks, and wireframe models of real landmarks for each area. Scrolling moves down the page. The river is flat and sits just below the banks, so every building stands on land. **Index** opens `/menu`, a straightforward reading view without 3D.

Landmarks by section: Boston Harbor (Custom House Tower, Faneuil Hall, Old North Church), the Charles River (Zakim Bridge, Massachusetts State House, Museum of Science, Longfellow Bridge), Back Bay (Prudential, John Hancock Tower, Trinity Church, MIT Great Dome, Harvard Bridge), Boston University (Center for Computing & Data Sciences, Citgo sign, Marsh Chapel, BU Bridge), and the Esplanade (Hatch Shell, Back Bay brownstones). Bridges cross the river between sections.

The city and route are artistic interpretations built with local Three.js geometry, not geographically exact maps. The visual reference is effect #2 (Shopify Editions 3D page flythrough) in the supplied Instagram reel; a separate reference review identified the physical page strip, high tilted camera, blueprint margins, and blue-to-violet section boundaries. No map provider, API keys, external fonts, tracking, or backend are required.

## Open and run in VS Code

Prerequisites: Node.js LTS and Git.

1. In VS Code choose **File → Open Folder → benanap-portfolio**.
2. Choose **Terminal → New Terminal**.
3. Run `npm install`.
4. Run `npm run dev` and open the localhost link it prints.
5. Save a content file to see the page update. Press Ctrl+C in that terminal to stop the server.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development site. |
| `npm run build` | Build production files into `dist`. |
| `npm run preview` | Preview the production build. |
| `npm test` | Test content validation and chapter/scroll alignment. |

## Using the portfolio

- **Opening:** on a fresh visit the camera starts straight above the harbor shore while a 3D cursor types the name, then settles into the flight view. A blinking cursor stands in while the 3D files download. Any scroll, click, or key press skips ahead; it does not play in Index, for links to a section, or with reduced motion.
- Scroll or swipe to fly down the page. The section tabs on the left, or a click on a section in the scene, fly the camera straight above that section so it reads like a flat page. Scroll, swipe, or press Escape to return to the angled flight.
- From above, select a project panel to open that project's page. Index shows the complete portfolio, including the full resume, as a plain page for reading and screen-reader access; its project rows open the same project pages. Escape or Close dismisses a project page. Galleries support the left and right arrow keys.
- **Index** switches to a simple reading layout; `/menu` works as a direct address.
- If the operating system's reduced-motion setting is on (or `startWithReducedMotion` is true in `settings.json`), the camera jumps straight to each scrolled position instead of gliding.
- If 3D is unavailable, all portfolio content remains accessible.

## Editing content

All personal descriptions, photos, projects, and links come from JSON in `content/`. Empty strings and lists are omitted. Invalid projects log warnings and are skipped. Detail panels show empty-field notes in development only.

| File | Controls |
| --- | --- |
| `site.json` | Required name; tagline (the floating home line), status (e.g. "Looking for opportunities"), handle, email, GitHub, LinkedIn, Instagram, and optional avatar. Email, LinkedIn, and GitHub are clickable in the 3D Contact section. |
| `about.json` | Heading, degree, photo, text (one line), highlights (e.g. Violinist), and optional `highlightLinks` such as `{ "Photographer": "https://..." }` to make a highlight clickable. |
| `projects.json` | Items with required unique `id` and `title`; optional summary, details, date, role, tools, photo, gallery, link, video, extra `links` (`[{ "label", "url", "download": true }]`, e.g. slide previews in `public/files/`), and featured flag. Featured items sort first; the first six float as cards on the river. |
| `resume.json` | Education, experience, leadership, skills, the PDF path, and `image` (a picture of the resume page shown floating on the river). Replace both `public/resume.pdf` and the image when the resume changes. |
| `settings.json` | `startWithReducedMotion` starts the site with reduced motion. |

### Add a photo

Copy the file into `public/images/projects/` (or `about/` or `misc/`). Set the corresponding JSON field to a path such as `"/images/projects/your-file.png"`. Leave out `public` from the URL. Images load lazily; missing files are removed rather than showing a broken icon.

### Add a project

Copy an item in `content/projects.json`, change its `id`, and fill in the fields. Keep the JSON valid: double quotes, commas between items, and no trailing comma. Projects appear automatically in the main work list and detail view.

### Replace the resume

Copy your PDF to `public/resume.pdf`, replacing it when necessary. The PDF download appears only when the file exists and is served as a PDF. The resume sections remain readable without it. For a different filename, update `pdf` in `content/resume.json`.

## Project layout

```
content/                 Owner-editable content
public/
  favicon.svg            Boston skyline icon
  images/                about/, projects/, misc/
  files/                 Downloadable files (the Nike x Cadillac slides)
  resume.pdf             Resume download
src/
  main.js                Page, navigation, dialogs, motion and index controls
  boston.js              Procedural Boston scene, camera flight, rendering
  journey.js             Flight stops and camera keyframes
  scroll-progress.js     Maps actual chapter offsets to flight progress
  panels.js              Project pages, resume, and galleries
  content.js             Loads and validates JSON
  styles.css             Responsive layout, city overlays, index, and panels
 tests/                  Automated checks
```

## Deploy to Vercel

Commit in VS Code's Source Control panel, then push to GitHub when you are ready. Vercel rebuilds after a push if the repository is connected. Use:

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |

`vercel.json` supports direct visits to `/menu`. Intended deployment address: `benanap.vercel.app`. Local development does not publish or push anything.

## Updating content

- When the resume changes, replace `public/resume.pdf`, update `public/images/misc/resume-page.jpg`, and update `content/resume.json`.
- Project pictures live in `public/images/projects/`.
