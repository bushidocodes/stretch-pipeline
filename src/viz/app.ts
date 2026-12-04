import { IBM7090Machine } from "../core/ibm7090";
import type { Program } from "../core/isa";
import { allPrograms, programById } from "../core/programs";
import { StretchMachine } from "../core/stretch";
import { STRETCH_CLOCK_NS } from "../core/timing";
import type { MachineView, Mode, RunSummary, TokenSnap } from "../core/types";
import { ConsoleAudio } from "./audio";
import { DemoDirector } from "./demo";
import { drawScene } from "./draw";
import { explainHtml } from "./explain";
import { FlushFx, type BurstToken } from "./fx";
import { Glide } from "./ghosts";
import { layoutFor, tokenAnchor } from "./layout";
import { OP_COLOR } from "./theme";

interface Hook {
  phase: string;
  caption: string;
  lookahead: number;
  flushCount: number;
  halted: boolean;
  clocks: number;
  mode: string;
  retired: number;
}

declare global {
  interface Window {
    __STRETCH__?: Hook;
  }
}

const SPEEDS = [0.25, 1, 2, 4];

export function startApp(): void {
  const params = new URLSearchParams(location.search);
  const aspect = params.get("aspect") === "square" ? "square" : "wide";
  const canvas = document.querySelector<HTMLCanvasElement>("#screen");
  const controls = document.querySelector<HTMLElement>("#controls");
  const explain = document.querySelector<HTMLElement>("#explain");
  const live = document.querySelector<HTMLElement>("#live");
  if (!canvas || !controls || !explain || !live) throw new Error("missing page nodes");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");

  let program = programById(params.get("program") ?? "inner-loop");
  let mode: Mode = "stretch";
  let stretch = new StretchMachine(program);
  let plain = new IBM7090Machine(program);
  let summaries = runBoth(program);
  let director: DemoDirector | null = params.get("demo") === "1" ? new DemoDirector(summaries.stretch, summaries.ibm) : null;
  let speed = 1;
  let running = false;
  let flushHold = 0;
  let simAccum = 0;
  const audio = new ConsoleAudio();
  const fx = new FlushFx();
  const glide = new Glide();
  const motes = new Glide();
  let layout = layoutFor(aspect);

  buildControls();
  explain.innerHTML = explainHtml();
  explain.querySelector("#explain-close")?.addEventListener("click", () => {
    explain.hidden = true;
  });
  explain.addEventListener("click", (event) => {
    if (event.target === explain) explain.hidden = true;
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      explain.hidden = true;
      if (director) exitDemo();
      return;
    }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.key === " ") {
      event.preventDefault();
      if (!director) toggleRun();
    } else if (event.key === "ArrowRight") {
      if (!director) stepOnce();
    } else if (event.key === "r" || event.key === "R") reset();
    else if (event.key === "m" || event.key === "M") setMode(mode === "stretch" ? "ibm7090" : "stretch");
    else if (event.key === "d" || event.key === "D") enterDemo();
    else if (event.key === "w" || event.key === "W") explain.hidden = !explain.hidden;
  });

  let last = performance.now();
  let liveAccum = 0;
  const frame = (now: number) => {
    const dt = Math.min(48, now - last);
    last = now;
    const machine = mode === "stretch" ? stretch : plain;

    if (director) {
      const clocks = director.update(dt, stretch.clocks);
      for (let i = 0; i < clocks; i++) {
        const info = stretch.stepClock();
        plain.stepNs(STRETCH_CLOCK_NS);
        if (info.quietDrop.length) burst(info.quietDrop, false);
        if (info.flushed) {
          burst(info.discardedTokens, true);
          audio.flush();
          director.onFlush();
          break;
        }
      }
      if (stretch.halted) director.onHalt();
    } else if (running && flushHold <= 0) {
      simAccum += dt;
      const interval = 1000 / (24 * speed);
      let n = 0;
      while (simAccum >= interval && n < 4) {
        simAccum -= interval;
        n += 1;
      }
      for (let i = 0; i < n; i++) {
        if (machine.halted) {
          running = false;
          break;
        }
        if (mode === "stretch") {
          const info = stretch.stepClock();
          if (info.quietDrop.length) burst(info.quietDrop, false);
          if (info.flushed) {
            burst(info.discardedTokens, true);
            audio.flush();
            flushHold = 3200;
            break;
          }
        } else {
          plain.stepNs(STRETCH_CLOCK_NS);
        }
      }
    } else if (flushHold > 0) {
      flushHold -= dt;
    }

    fx.update(dt);
    const view = machine.view();
    paint(ctx, view, dt, now);
    publish(view);
    liveAccum += dt;
    if (liveAccum > 700) {
      liveAccum = 0;
      const phase = director?.phase ?? "interactive";
      live.textContent = `${phase}. ${view.retired} instructions retired, ${Math.round(view.timeNs / 1000)} microseconds.`;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function paint(context: CanvasRenderingContext2D, view: MachineView, dtMs: number, now: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas!.clientWidth;
    const cssH = canvas!.clientHeight;
    if (cssW < 2 || cssH < 2) return;
    const bw = Math.max(1, Math.floor(cssW * dpr));
    const bh = Math.max(1, Math.floor(cssH * dpr));
    if (canvas!.width !== bw || canvas!.height !== bh) {
      canvas!.width = bw;
      canvas!.height = bh;
    }
    const scale = Math.min(cssW / layout.w, cssH / layout.h);
    const ox = (cssW - layout.w * scale) / 2;
    const oy = (cssH - layout.h * scale) / 2;
    context.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
    context.fillStyle = "#05070a";
    context.fillRect(-ox / scale, -oy / scale, cssW / scale, cssH / scale);
    drawScene(context, {
      view,
      layout,
      program,
      glide,
      motes,
      fx,
      demo: director ? director.frame() : null,
      now,
      dtMs,
      compare: {
        stretchUs: (summaries.stretch.timeNs / 1000).toFixed(1),
        ibmUs: (summaries.ibm.timeNs / 1000).toFixed(1),
      },
    });
  }

  function burst(tokens: TokenSnap[], violent: boolean): void {
    const bits: BurstToken[] = tokens.map((token) => {
      const g = glide.get(token.id);
      const at = g ?? tokenAnchor(layout, token);
      return { x: at.x, y: at.y, text: token.text, color: OP_COLOR[token.op] };
    });
    fx.burst(bits, violent);
  }

  function publish(view: MachineView): void {
    document.body.dataset.demo = director ? "1" : "0";
    window.__STRETCH__ = {
      phase: director?.phase ?? "interactive",
      caption: director?.frame().caption.title ?? "",
      lookahead: view.lookaheadOccupied,
      flushCount: view.flushCount,
      halted: view.halted,
      clocks: view.clocks,
      mode: view.mode,
      retired: view.retired,
    };
  }

  function reset(): void {
    stretch = new StretchMachine(program);
    plain = new IBM7090Machine(program);
    glide.clear();
    motes.clear();
    fx.clear();
    flushHold = 0;
    summaries = runBoth(program);
    if (director) director = new DemoDirector(summaries.stretch, summaries.ibm);
    syncControls();
  }

  function enterDemo(): void {
    running = false;
    explain!.hidden = true;
    mode = "stretch";
    stretch = new StretchMachine(program);
    plain = new IBM7090Machine(program);
    glide.clear();
    motes.clear();
    fx.clear();
    summaries = runBoth(program);
    director = new DemoDirector(summaries.stretch, summaries.ibm);
    syncControls();
  }

  function exitDemo(): void {
    director = null;
    running = false;
    reset();
  }

  function toggleRun(): void {
    if (active().halted) reset();
    running = !running;
    audio.click();
    syncControls();
  }

  function stepOnce(): void {
    running = false;
    if (mode === "stretch") {
      const info = stretch.stepClock();
      if (info.flushed) {
        burst(info.discardedTokens, true);
        audio.flush();
      } else if (info.quietDrop.length) burst(info.quietDrop, false);
    } else plain.stepNs(STRETCH_CLOCK_NS);
    syncControls();
  }

  function setMode(next: Mode): void {
    mode = next;
    running = false;
    glide.clear();
    audio.click(0.02);
    syncControls();
  }

  function setProgram(next: Program): void {
    program = next;
    director = null;
    running = false;
    reset();
  }

  function active(): { halted: boolean } {
    return mode === "stretch" ? stretch : plain;
  }

  function buildControls(): void {
    controls!.innerHTML = "";
    const run = button("Run", () => toggleRun());
    run.dataset.role = "run";
    const step = button("Step", () => stepOnce());
    const resetBtn = button("Reset", () => {
      director = null;
      running = false;
      reset();
    });
    controls!.append(run, step, resetBtn);
    for (const value of SPEEDS) {
      const b = button(`${value}×`, () => {
        speed = value;
        syncControls();
      });
      b.dataset.speed = String(value);
      controls!.append(b);
    }
    const stretchBtn = button("Stretch", () => setMode("stretch"));
    stretchBtn.dataset.role = "stretch";
    const plainBtn = button("7090-style", () => setMode("ibm7090"));
    plainBtn.dataset.role = "7090";
    controls!.append(stretchBtn, plainBtn);
    const select = document.createElement("select");
    select.ariaLabel = "Program";
    for (const item of allPrograms()) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.title;
      select.append(option);
    }
    select.value = program.id;
    select.addEventListener("change", () => setProgram(programById(select.value)));
    controls!.append(select);
    const sound = button("Sound", () => {
      audio.setMuted(!audio.muted);
      syncControls();
    });
    sound.dataset.role = "sound";
    const why = button("What went wrong", () => {
      explain!.hidden = !explain!.hidden;
    });
    const demoBtn = button("Demo", () => enterDemo());
    const compare = document.createElement("div");
    compare.className = "compare";
    compare.dataset.role = "compare";
    controls!.append(sound, why, demoBtn, compare);
    syncControls();
  }

  function syncControls(): void {
    const root = controls!;
    const run = root.querySelector<HTMLButtonElement>('[data-role="run"]');
    if (run) run.textContent = running ? "Pause" : "Run";
    root.querySelectorAll<HTMLButtonElement>("[data-speed]").forEach((b) => {
      b.classList.toggle("active", b.dataset.speed === String(speed));
    });
    root.querySelector<HTMLButtonElement>('[data-role="stretch"]')?.setAttribute("aria-pressed", mode === "stretch" ? "true" : "false");
    root.querySelector<HTMLButtonElement>('[data-role="7090"]')?.setAttribute("aria-pressed", mode === "ibm7090" ? "true" : "false");
    const sound = root.querySelector<HTMLButtonElement>('[data-role="sound"]');
    if (sound) sound.setAttribute("aria-pressed", audio.muted ? "false" : "true");
    const compare = root.querySelector<HTMLElement>('[data-role="compare"]');
    if (compare) {
      compare.textContent = `Whole program  Stretch ${us(summaries.stretch)} µs   7090-style ${us(summaries.ibm)} µs`;
    }
  }

  function button(label: string, onClick: () => void): HTMLButtonElement {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
  }
}

function runBoth(program: Program): { stretch: RunSummary; ibm: RunSummary } {
  return {
    stretch: new StretchMachine(program).runToHalt(),
    ibm: new IBM7090Machine(program).runToHalt(),
  };
}

function us(summary: RunSummary): string {
  return (summary.timeNs / 1000).toFixed(1);
}
