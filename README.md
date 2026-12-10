# Study Notes

A collection of my pages for classes: note readers, paper notes, apps, experiments, talks.
The home page shows one card per page, grouped by class.
Live: https://hengvichet123.github.io/study-notes/

## Add a new note

1. Create `src/notes/<short-name>.mdx`, for example `src/notes/seminar-40-4-homography.mdx`.
2. Start it with:

   ```mdx
   ---
   title: Homography
   course: M1 Seminar · Computer Vision
   section: 40.4
   chapter: 40 · Stereo vision
   date: 2026-10-20
   summary: One sentence shown in the list.
   ---
   ```

   `course` groups notes in the list (use the exact same text for every note of one class).
   `section` sorts them inside the course (`40.4`, `Lecture 3`, ...). `chapter` is optional.
3. Write Markdown. Math uses `$...$` and `$$...$$` (KaTeX).
4. Push to `main`. GitHub Actions builds and publishes it.

## Blocks you can use in any note (no import needed)

- `<Goal>` what this step is for
- `<KeyEq name="...">` a key equation
- `<SayIt>` a sentence to say to the professor
- `<Figure caption="...">` wraps a figure
- `<QAList>` + `<QA q="...">` tap-to-open questions
- Figures in `src/figures/` (add a new `.tsx` there and export it from `src/figures/index.ts`)

## Animation tools

- **3D scenes:** three.js + react-three-fiber + drei (`src/figures/Epipolar3D.tsx` is the example). Load them with `React.lazy`, so only the page that uses 3D downloads it.
- **2D figures:** plain SVG in React (see `src/figures/`). Animate with `requestAnimationFrame` and state; respect `prefers-reduced-motion`.

## Add a page to the home collection

Every card on the home page is one entry in `src/collection.ts` (`group` = the class, `kind` = Notes / Paper note / App / Talk / Page).

- A note: `to: '/<note-slug>'`. The seminar notes reader is `to: '/notes'`.
- A standalone app: put it in `public/apps/<name>/index.html` (copied as-is, served at
  `https://hengvichet123.github.io/study-notes/apps/<name>/`) and use `href: appUrl('<name>')`.
- Any other page: `href: 'https://...'`.

## Run locally

```sh
npm install
npm run dev
```

## Class pages (slides, reports, videos)

Each class has a generated page in `public/apps/<slug>/`, built from `tools/class_pages.json`
by `python tools/build_class_pages.py [slug ...]` (needs pdftoppm, ffmpeg, Pillow).
Section types: `video`, `deck` (slide strip from a PDF), `docs` (report cards), `gallery`, `clips`, `links`.
Add the page's card in `src/collection.ts` with `classPage(...)`.

Before a PDF or video goes in, remove the student ID and anyone else's personal data
(names, classmates' student numbers). The public copies in `files/` are the cleaned ones.

## Home page: the 3D room

`src/Room3D.tsx` (three.js via react-three-fiber, loaded only on `/`). The desk faces a window
over a city; objects carry AR overlays that lead to the site (`SPOTS` at the top of the file).
Light follows the visitor's clock. Debug URL params: `?hour=21` (time of day), `?spot=monitor`
(show one overlay), `?view=left|desk|right` (start in a side view). The view only changes
when the visitor clicks a side arrow (or presses the arrow keys); the pointer does not move it. All class material is on `#/projects`.

Furniture, plants, lamps, books and the floor, desk and wall textures are CC0 scans from
[Poly Haven](https://polyhaven.com), packed with `gltf-transform optimize --texture-compress webp
--texture-size 1024 --compress meshopt` into `public/room3d/` (about 6 MB). The monitor, laptop,
window, city and bed are built in code.
