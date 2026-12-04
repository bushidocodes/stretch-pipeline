# IBM 7030 Stretch — lookahead

A console for the machine that looked ahead.

Stretch (1961) fetched before it executed. Four core banks took turns. Four lookahead levels held instructions the arithmetic unit had not reached yet. An arithmetic branch was predicted not taken. When the branch was taken, the levels rolled back. Buchholz’s index calls that rollback housecleaning mode. The fast unit waited.

This is a teaching model of that pipe, with a 7090-style machine beside it that never overlaps anything. It is not a cycle-accurate 7030. The clocks it does use are the published ones. Sources and the list of simplifications are in [docs/HISTORY.md](docs/HISTORY.md).

![Stretch lookahead console, mid-loop](docs/media/hero.png)

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints. `npm run build` typechecks and writes `dist/`.

| URL | What you get |
| --- | --- |
| `/` | Interactive console. Space runs, → steps, R resets, M switches machine, D plays the film, W opens the note. |
| `/?demo=1` | About a minute, no controls. Captions carry it. Made to be recorded. |
| `/?aspect=square` | 1080×1080 framing. Combine with `?demo=1`. |
| `/?program=arithmetic` | Floating-point stream, no branches. |
| `/?program=branches` | A chain of taken arithmetic branches. |

The film, in order:

1. The console powers up.
2. Instructions flow. Memory banks light in turn. Lookahead fills.
3. An index count-branch closes the loop in the instruction unit. No guess.
4. An arithmetic branch is predicted not taken. The fall-through path turns speculative.
5. The branch is taken. Housecleaning, in slow motion. The pipe is empty.
6. What went wrong: the 100× goal, the 30–40× result, the May 1961 price cut, and this run’s own times against the 7090-style machine.

Sound is off until you press Sound. Esc leaves the film.

## Record it

```bash
npm run build
npx playwright install chromium
npm run record
```

`scripts/record-demo.mjs` starts `vite preview` if nothing is already on port 4173, plays `?demo=1` at 1920×1080, and writes:

- `docs/media/stretch-demo.mp4` — the whole film
- `docs/media/stretch-flush.gif` — the mispredict, seven seconds
- `docs/media/hero.png`, `flow.png`, `predict.png`, `flush.png`, `epilogue.png`
- `docs/media/square.png` — the same film in a square frame

ffmpeg is used for the mp4 and the gif. `PORT=` changes the preview port.

![Housecleaning](docs/media/flush.png)

![The mispredict, seven seconds](docs/media/stretch-flush.gif)

## The two machines

**Stretch.** 300 ns index clock. 2.1 µs core cycle, four banks. Four lookahead levels. Floating add 1.5 µs, floating multiply 2.7 µs. Index branches resolve in the instruction unit. Arithmetic branches are predicted not taken.

**7090-style.** The same toy program, no overlap. 2.18 µs cycle, floating add 14.0 µs, floating multiply 24.0 µs, everything else 4.4 µs. One instruction in the machine at a time. The lookahead bay is dark on purpose.

On the inner-loop program the model finishes in 60.0 µs on Stretch and 245.2 µs in the 7090 style. That ratio is this program in this model. It is not Meagher’s 1961 measurement, and it is not “100 times a 704.”

## In brief, what happened

IBM set out to beat the 704 by a hundred times. The 7030 that arrived at Los Alamos in April 1961 was the fastest computer in the world, and on the work it was built for it was nearer 30 to 40 times a 704. Taken arithmetic branches were a known part of that gap: the guess was “not taken,” loops usually were taken, and rolling the lookahead back was expensive. In May 1961 the price was cut from $13.5 million to $7.78 million and the product was withdrawn.

The full citations — Bloch’s 1959 paper, Buchholz, Bashe, Johnson, Palmer and Pugh, Smotherman’s organization sketch, the 7090 manual — are in [docs/HISTORY.md](docs/HISTORY.md).

![What went wrong](docs/media/epilogue.png)
