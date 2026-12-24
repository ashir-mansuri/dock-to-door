# Dock to Door

A warehouse simulation for business and supply chain students. You run the distribution center of Larkfield Supply Co., a fictional hardware wholesaler in Kansas City, for one working week. The game follows the steps, documents and transaction codes of SAP Extended Warehouse Management (EWM), and you post every document yourself.

| Day | What happens |
| --- | --- |
| Training | Six short lessons and a quiz. Eight of ten correct answers start the week |
| Exercises | Twelve single processes in a practice warehouse. Each step ticks when the right document is posted. They don't change the scored week |
| Monday | Receive one trailer, step by step |
| Tuesday | Three trailers and a rack that is nearly full |
| Wednesday | Six customer orders on three trucks, each with a latest departure |
| Thursday | Count bins, find five hidden errors and explain each one |
| Friday | Receive and ship at the same time, without help. Then the scorecard |

The game keeps two records: what the system says and what is really on the shelf. If you confirm the wrong bin or quantity, the two drift apart, and the shift report tells you.

Two PDF guides are linked on the start page: a [quick start guide](public/Dock-to-Door-Quick-Start.pdf) (3 pages) and the [Standard Operating Procedures](public/Dock-to-Door-SOPs.pdf) (11 pages, 12 procedures). A code lookup explains every transaction, exception code and short form. None of them gives away the answers to the week.

Everyone who types the same class number gets the same week. Teachers can use `docs/instructor-guide.pdf`. It contains all answers, so don't share it with students.

## Screens

| Area | SAP codes |
| --- | --- |
| Receiving | `/SCWM/PRDI`, `/SCWM/TU`, `/SCWM/UNLOAD`, `/SCWM/DCONS`, `/SCWM/TODLV_I` |
| Shipping | `/SCWM/PRDO`, `/SCWM/WAVE`, `/SCWM/REPL`, `/SCWM/PACK`, `/SCWM/LOAD` |
| Counting | `/SCWM/PI_CC_CREATE`, `/SCWM/PI_CREATE`, `/SCWM/PI_COUNT`, `/SCWM/PI_PROCESS`, `/SCWM/DIFF_ANALYZER` |
| Warehouse tasks | `/SCWM/RFUI` (handheld scanner), `/SCWM/TO_CONF`, `/SCWM/ADPROD` |
| Stock and monitoring | `/SCWM/LS03`, `/SCWM/MON` |

## Run it on your computer

You need Node.js 22.18 or later.

```sh
npm ci --legacy-peer-deps
npm run dev
npm run lint   # style and type checks
npm test       # plays 100 different weeks and every exercise, plus random clicks and refusals
```

## Publish it

Push to the `main` branch with **Settings > Pages > Source** set to **GitHub Actions**. The workflow runs the checks, builds the game and publishes it.

If the repository is public, students can find the instructor guide in `docs/`. Remove that folder first if this matters to you.

## Where things are

| Path | What it holds |
| --- | --- |
| `index.html`, `src/front/` | The front page: text, styles and script |
| `play.html` | The page that loads the game |
| `legal.html`, `404.html` | Privacy and terms, and the page for wrong addresses |
| `public/` | The icon, the pictures on the front page and the two PDF guides |
| `src/engine/` | The rules. `index.ts` runs one action at a time, `setup.ts` creates the stock and hides the errors, `report.ts` holds the shift report and the score |
| `src/data/` | Bins, products, trailers, orders, the story, the training, the exercises and the code lookup |
| `src/screens/` | The SAP screens |
| `src/pages/` | Start page, training, exercises, code lookup, memos, reports and scorecard |
| `test/` | A careful student who plays every shift, and the tests |
| `docs/` | The instructor guide, as HTML and PDF, and the HTML of the two student guides. To change a guide, edit the HTML, print it to PDF from the browser and replace the file in `public/` |
| `tools/oxlint/anti-slop/` | Lint rules copied from another project, with their own licence |

To change orders, trailers or departure times, edit `src/data/trailers.ts` and run the tests. They fail if a careful student can no longer score 100.

## Licence and trademarks

MIT, see `LICENSE`. The front page uses the Manrope typeface (`src/front/fonts/LICENSE.txt`). The game shows its license and the credits for React, Tailwind CSS and the Inter typeface at the bottom of the start page. SAP is a trademark of SAP SE. This project is not affiliated with or endorsed by SAP. All companies, people and data in the game are fictional.
