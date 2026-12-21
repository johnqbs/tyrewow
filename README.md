# Tyrewow clickable prototype

A clickable prototype of the Tyrewow used-tyre platform for client demos: the customer website, the trade,
provider and installer portals, admin, the driver app and two reference pages. Static HTML, CSS and plain
JavaScript: no backend and no network calls. All data is sample data kept in the browser.

## Run it on your computer

Unzip the folder and double-click `index.html`, the demo control page. It opens straight from disk, with no
server. This was tested in Chrome; Edge works the same way. If another browser does not keep the demo state
from one page to the next when opened from disk, use a local server or the online preview instead.

To run it from a local server, from this folder:

```
npx serve .
```

or, with Python:

```
python3 -m http.server 8080
```

Then open the address it prints (for example http://localhost:3000 or http://localhost:8080). The first page,
`index.html`, is the demo control page.

One check in `tests.html` (the scan of customer and trade pages for grades, providers and "DOT") needs the
server. Opened from disk it is skipped and says so.

## Put it online

Any static host works, with no changes and no build settings:

- **Netlify Drop**: drag this whole folder onto https://app.netlify.com/drop. The site opens at the control page.
- **GitHub Pages** (this repository): in the repository's Settings > Pages, set Source to "Deploy from a
  branch", pick `main` and `/ (root)`, and save. After a minute or two the site opens at
  https://johnqbs.github.io/tyrewow/ (the control page). Every push to `main` updates it.
- **Other hosts** (Cloudflare Pages, an S3 bucket): upload the folder as it is. All links are
  relative, so it also works from a sub-folder.

`BRIEF.md`, `NOTES.md` and `README.md` are not needed online and can be left out.

## Running a demo

1. Open the control page (`index.html`).
2. **Portals**: pick a person and press Open (new tab) or Open in phone frame.
3. **Scenarios**: press Start on any of S1 to S21. The demo data resets to that scenario's starting state and
   its first screen opens. A step guide ("Step 3 of 7", Back and Next) then shows on every page, above the Demo
   button. Every scenario also works by clicking through without the guide.
4. **Demo button** (bottom right of every page): switch person, follow the step guide, use the demo tools
   (clock, sell a tyre to someone else, expire a hold, next payment outcome, provider events, faulty tyre claim,
   approve trade applications, export, import and reset) and see the Outbox of simulated emails and texts.
   Press View on any message to see the email (and the text) as the person gets it.
5. **Options**: the client's open design choices (Home option A or B, tyre page photos, prices, private
   delivery, Afterpay). Every page follows them at once.
6. **Device preview**: open any screen on a desktop, or in a tablet (820 px) or phone (390 px) frame.
7. **Presentation mode** (top of the control page) hides the demo bar, the step guide and the Sample data
   badges for client sessions. Turn it off on the control page to use them again.

The demo state is shared by every tab in the same browser, so an action in one portal shows in the others
straight away. **Reset demo data** on the control page restores the sample data. **Export state** saves a
prepared demo as a JSON file and **Import state** loads it back, for example on the presenting laptop.

## Files

- `index.html` control page, `frame.html` device preview, `tests.html` tests (open it to run them).
- `site/` customer website, `trade/` trade, provider and installer portals, `admin/` admin, `driver/` driver app,
  `reference/` the workflow map (F0), the buying flow (F1) and every email and text with when it is sent (E1).
- `js/data/` the seed data, `js/logic/` every business rule (tested in `tests.html`), `js/pages/` one module per
  page, `js/ui/` shells and shared parts, `js/demo/` scenarios and demo tools.
- `css/` design tokens, components and page styles; `css/fonts.css` holds the fonts. `assets/` images and the
  font files.
- `js/bundle.js` is what the pages load: every module in `js/` joined into one plain script, so the pages also
  open straight from disk (browsers block ES modules there). It is built from the modules, see below.
- `NOTES.md` lists the data decisions and where the boards disagree, milestone by milestone.

## Changing the sample data

The sample data is built by `js/data/seed.js`. After changing it (or `js/data/templates.js`), raise
`SEED_VERSION` in `seed.js`: browsers holding an older demo state then start again from the new seed.

## After changing any JavaScript

The pages load `js/bundle.js`, not the modules, so rebuild it after editing anything in `js/` (Node 18 or later;
the first run downloads esbuild):

```
node tools/build.mjs
```

It rebuilds `js/bundle.js` and `css/fonts.css` (the fonts in `assets/fonts/` as data URLs, which browsers allow
from disk) and keeps every page's script tag pointing at the bundle. `tools/.build/` is a scratch folder it
makes; it can be deleted.
