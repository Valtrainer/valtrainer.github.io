# valtrainer.github.io (valtrainer.dev)

The website of **ValTrainer**, a free aim, movement and utility trainer that plays with your own VALORANT settings:
**<https://valtrainer.dev/>**

- The app, its source code, releases and issues: <https://github.com/idoraz1/ValTrainer>
- This repository is the static site (plain HTML, CSS and JavaScript, no build step). Every push to `main` is published
  to GitHub Pages by `.github/workflows/pages.yml`.
- The tools (crosshair tester, spray chart, sens converter, warm-up timer) run in the browser: `js/xhair.js` reads and
  scores crosshair codes, `js/range.js` is the small first-person range, `js/guns.js` holds the recoil numbers as
  published by [valorant.gs](https://valorant.gs), and each page has its own `*-lab.js`. Nothing is sent anywhere.
- Preview locally: `py -m http.server 8000`, then open <http://127.0.0.1:8000/>.
- The download buttons ask GitHub for the app's latest release, so a new app release needs no change here.

ValTrainer is fan-made and is not endorsed by or affiliated with Riot Games. VALORANT is a trademark of Riot Games, Inc.
