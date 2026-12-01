# benanap-portfolio

Benjamin Park's portfolio site. Visitors play a violin in a dim, first-person practice room, and each of three melodies opens a panel: About me, Projects, or Resume. A plain menu at `/menu` lists everything without playing.

Everything you see in the panels comes from the JSON files in `content/`. To change the text, photos, or links, edit those files. You never need to touch the code.

Live site: https://benanap.vercel.app

---

## 1. Open the project in VS Code

1. Open VS Code.
2. Choose **File → Open Folder…** and select the `benanap-portfolio` folder.
3. If VS Code asks whether you trust the authors, choose **Yes**.

## 2. Prerequisites (one time)

- **Node.js LTS**: download it from https://nodejs.org and choose the LTS button. This also installs `npm`.
- **Git**: download it from https://git-scm.com.

To check the install, open a terminal (next section) and run `node -v` and `git --version`. Both should print a version number.

## 3. Run the site on your computer

1. In VS Code, choose **Terminal → New Terminal**. A terminal opens at the bottom, already inside the project folder.
2. Install the packages (one time, or after pulling new changes):
   ```
   npm install
   ```
3. Start the development server:
   ```
   npm run dev
   ```
4. The terminal prints a link like `http://localhost:5173/`. Ctrl+click it to open the site.
5. Leave the terminal running while you work. When you save a JSON file, the page updates on its own.
6. To stop the server, click in the terminal and press **Ctrl+C**.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the production site into the `dist` folder. |
| `npm run preview` | Serves the `dist` build locally, so you can check it before deploying. |
| `npm test` | Runs the automated tests (key map, melody matching, content validation). |

### The development notes box

While `npm run dev` is running, a small dashed box in the corner of each panel lists every empty field and the file that controls it, for example `projects.json: items[0].photo is empty.` It is your to-do list. The box never appears on the live site.

Problems in the JSON, such as a project with no `id`, show as warnings in the browser console (press F12, then open the Console tab). The site skips the broken item instead of crashing.

---

## 4. Adding content

### What each file in `content/` controls

| File | Controls |
| --- | --- |
| `content/site.json` | Your name, handle, tagline, email, GitHub and LinkedIn links, and an optional avatar photo. Used in the menu and the Contact section. `name` is required. |
| `content/about.json` | The About me panel: `heading`, `photo`, `text`, and `highlights` (a list of short lines). |
| `content/projects.json` | The Projects panel. `items` is a list of projects. Each needs a unique `id` and a `title`. Optional: `summary`, `details`, `date`, `role`, `tools`, `photo` (card thumbnail), `gallery` (list of images), `link`, `video`, `featured` (true puts it first, with a badge). |
| `content/resume.json` | The Resume panel: `pdf` (path to the downloadable PDF), `education`, `experience`, `leadership`, and `skills` (`technical`, `creative`, `languages`, `interests`). |
| `content/melodies.json` | The three melodies: `title`, `key` (for example `"G major"`), `reveal` (`"about"`, `"projects"`, or `"resume"`), and `notes` (pitch names such as `"G4"` or `"F#5"`). `verified` and `note` are your own reminders; visitors never see them. |
| `content/settings.json` | `defaultKey` (key signature when the page opens), `revealIntensity` (`"subtle"`, `"normal"`, or `"strong"` particles and light rings), and `startWithReducedMotion` (`true` starts with motion reduced for everyone). |

Rules that apply everywhere:

- An empty string `""` or empty list `[]` shows nothing. No blank boxes or broken images.
- A panel with nothing in it shows a "Coming soon." card.
- JSON is strict: every string needs double quotes, and items in a list are separated by commas with no comma after the last one. If the dev server shows a red error after you save, check for a missing or extra comma.

### Adding a photo

1. Copy the image file into the right folder:
   - `public/images/projects/` for project photos
   - `public/images/about/` for your About me photo
   - `public/images/misc/` for anything else, such as an avatar
2. In the JSON, set the matching field to the path **starting with `/images/`** (leave out `public`). For example, for a project thumbnail:
   ```json
   "photo": "/images/projects/d-jay-title.png"
   ```
   For a gallery, list several:
   ```json
   "gallery": ["/images/projects/d-jay-1.png", "/images/projects/d-jay-2.png"]
   ```
3. Save. Use lowercase file names without spaces (`d-jay-title.png`, not `D-JAY Title.PNG`), because the live server is case sensitive.

Paths that do not start with `/images/` are ignored, with a console warning. If a path points to a file that does not exist, the image is quietly left out.

### Adding a project

1. Open `content/projects.json`.
2. Copy one whole item, from its `{` to its `}`, and paste it after the last item. Put a comma between the two items.
3. Change the `id` to something new and unique (lowercase with dashes, for example `"my-new-game"`).
4. Fill in `title` and any other fields. Leave fields you do not need as `""` or `[]`.
5. Save.

### Replacing the resume

Put your PDF at `public/resume.pdf`, replacing the old file if there is one, with exactly that name. The Download resume button appears once the file exists. To use a different file name, change `"pdf"` in `content/resume.json` to match, for example `"/resume-2027.pdf"`.

### Adding or fixing a melody

1. Open `content/melodies.json`.
2. Put the pitch names in `notes` in order, for example `["G5", "F#5", "E5"]`. Use `#` for sharp and `b` for flat (`"Bb4"`). Rhythm is ignored; only the order of pitches matters.
3. Set `key` (for example `"D minor"`) and `reveal` (`"about"`, `"projects"`, or `"resume"`).
4. When you have checked the notes against the score, set `"verified": true`.
5. Save, then play it in the room to test.

Every note must be playable in first position, G3 to A5. A melody with an empty `notes` list shows "Melody not yet added" and opens nothing. Notes that are not valid pitch names disable the melody, with a console warning.

---

## 5. How the violin works

| String | Keys | Notes |
| --- | --- | --- |
| G | `z x c v` | G3 A3 B3 C4 |
| D | `a s d f` | D4 E4 F4 G4 |
| A | `q w e r` | A4 B4 C5 D5 |
| E | `1 2 3 4` | E5 F5 G5 A5 |

- Hold a key with your left hand, then move the mouse sideways across the strings to bow. The pitch locks when the bow starts moving, and only that note sounds for the stroke.
- The key-signature dial sits at the lower right of the music stand. It is faint until you hover over it or focus it. Click it (Shift+click or right-click to go back), or press `[` and `]`. Choosing a melody with the arrows under the stand switches to that melody's key.
- Before a stroke, left-click lowers the next note a semitone and right-click raises it. On the sheet, ↓ marks a left click and ↑ a right click.
- Without a mouse, hold Space and press ← or → to bow.
- The toggles at the top right turn the key letters, reduced motion, and sound on and off.

Phones and tablets open on the menu, because the violin needs a keyboard and a mouse.

---

## 6. Deploying

The site is hosted on Vercel at benanap.vercel.app. Vercel rebuilds it every time you push to GitHub.

1. In VS Code, open the **Source Control** panel (the branch icon in the left sidebar, or Ctrl+Shift+G).
2. Type a short message, such as `Add D-JAY photos`, and click **Commit**. If VS Code asks whether to stage all changes, choose **Yes**.
3. Click **Sync Changes** (or **Push**) to send the commit to GitHub.
4. Vercel builds and publishes the new version within a minute or two.

Vercel project settings (first setup only):

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | default (`npm install`) |

`vercel.json` sends the `/menu` address to the app, so the plain menu works as a direct link.

---

## 7. Project layout

```
content/        JSON you edit (see the table above)
public/
  resume.pdf    your resume (you add this)
  images/       photos: about/, projects/, misc/
  fonts/        Caveat handwriting font and its OFL license
src/
  main.js       starts the app, routing, room controls
  scene.js      room, stand, window, lamp, lights
  violin.js     violin and bow geometry, string vibration
  audio.js      synthesized violin sound (Web Audio, no samples)
  input.js      keys, mouse bowing, clicks, Space + arrows
  notes.js      key map and pitch math
  keysig.js     key signatures
  melody.js     melody matching (order only, 4 seconds max between notes)
  sheet.js      draws the staff, notes and key letters
  reveal.js     the reveal overlay and its focus trap
  panels.js     renders About, Projects and Resume from JSON
  menu.js       the plain menu
  content.js    loads and validates the JSON
  styles.css
tests/          vitest tests
```

No backend, database, API keys, analytics, cookies, or external fonts. Sound is synthesized in the browser.

## Credits

Handwritten key letters use [Caveat](https://github.com/googlefonts/caveat) by The Caveat Project Authors, under the SIL Open Font License 1.1 (`public/fonts/Caveat-OFL.txt`).
