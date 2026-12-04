import type { RunSummary } from "../core/types";

export type Phase = "title" | "flow" | "predict" | "flush" | "recover" | "epilogue" | "end";

export interface Caption {
  kicker: string;
  title: string;
  body: string;
}

export interface DemoFrame {
  phase: Phase;
  boot: number;
  caption: Caption;
  captionAlpha: number;
  stampAlpha: number;
  overlay: "title" | "epilogue" | null;
  dim: number;
  flash: number;
  stretchUs: string;
  ibmUs: string;
}

const INTERLEAVE: Caption = {
  kicker: "INTERLEAVED CORE",
  title: "Four banks, one cycle each.",
  body: "Every core cycle is 2.1 microseconds. While one bank recovers, the next address can use another.",
};

const LEVELS: Caption = {
  kicker: "LOOKAHEAD",
  title: "Four levels stay full.",
  body: "Fetch, index, lookahead, execute. The arithmetic unit takes operands from the levels, not straight from memory.",
};

const INDEX: Caption = {
  kicker: "INDEX UNIT",
  title: "This loop does not guess.",
  body: "A count-branch is resolved here. The instruction unit already knows which way the index test went.",
};

const PREDICT: Caption = {
  kicker: "ARITHMETIC BRANCH",
  title: "Predicted not taken.",
  body: "The accumulator decides this one. Stretch keeps fetching down the fall-through path.",
};

const FLUSH_A: Caption = {
  kicker: "HOUSECLEANING",
  title: "The branch was taken.",
  body: "Speculative instructions are thrown out. Index values saved in lookahead are restored.",
};

const FLUSH_B: Caption = {
  kicker: "EMPTY PIPE",
  title: "The fast unit has nothing to do.",
  body: "Memory has to fill the levels again before the overlap earns its keep.",
};

const RECOVER: Caption = {
  kicker: "TRUE PATH",
  title: "Fetch restarts at the target.",
  body: "The arithmetic was real work. The mispredict is the tax on top of it.",
};

export class DemoDirector {
  phase: Phase = "title";
  private phaseMs = 0;
  private accum = 0;
  private shown: Caption = {
    kicker: "1961",
    title: "The computer that looked ahead.",
    body: "A simplified console for the IBM 7030 Stretch.",
  };
  private pending: Caption = this.shown;
  private alpha = 1;
  private fading = false;

  readonly stretchUs: string;
  readonly ibmUs: string;

  constructor(stretch: RunSummary, ibm: RunSummary) {
    this.stretchUs = (stretch.timeNs / 1000).toFixed(1);
    this.ibmUs = (ibm.timeNs / 1000).toFixed(1);
  }

  onFlush(): void {
    if (this.phase === "flush" || this.phase === "recover" || this.phase === "epilogue" || this.phase === "end") {
      return;
    }
    this.goto("flush");
  }

  onHalt(): void {
    if (this.phase === "recover") this.goto("epilogue");
  }

  /** Returns how many Stretch clocks to advance this frame. */
  update(dtMs: number, clocks: number): number {
    this.phaseMs += dtMs;
    this.pick(clocks);
    this.tickFade(dtMs);

    if (this.phase === "title" && this.phaseMs >= 4400) this.goto("flow");
    if (this.phase === "flow" && clocks >= 150) this.goto("predict");
    if (this.phase === "flush" && this.phaseMs >= 8600) this.goto("recover");
    if (this.phase === "recover" && this.phaseMs >= 6400) this.goto("epilogue");
    if (this.phase === "epilogue" && this.phaseMs >= 10000) this.goto("end");

    if (this.phase === "flow") return this.take(dtMs, 10);
    if (this.phase === "predict") return this.take(dtMs, 2.4);
    if (this.phase === "recover") return this.take(dtMs, 8);
    return 0;
  }

  frame(): DemoFrame {
    const title = this.phase === "title";
    const epilogue = this.phase === "epilogue" || this.phase === "end";
    let stampAlpha = 0;
    if (this.phase === "flush") {
      const t = this.phaseMs;
      if (t < 220) stampAlpha = t / 220;
      else if (t < 3600) stampAlpha = 1;
      else if (t < 4600) stampAlpha = 1 - (t - 3600) / 1000;
    }
    const flash = this.phase === "flush" && this.phaseMs < 200 ? 1 - this.phaseMs / 200 : 0;
    return {
      phase: this.phase,
      boot: title ? Math.min(1, this.phaseMs / 2600) : 1,
      caption: this.shown,
      captionAlpha: this.alpha,
      stampAlpha,
      overlay: title ? "title" : epilogue ? "epilogue" : null,
      dim: title ? 0.45 : epilogue ? 0.62 : 0,
      flash,
      stretchUs: this.stretchUs,
      ibmUs: this.ibmUs,
    };
  }

  private take(dtMs: number, perSec: number): number {
    this.accum += dtMs;
    const interval = 1000 / perSec;
    let n = 0;
    while (this.accum >= interval && n < 2) {
      this.accum -= interval;
      n += 1;
    }
    return n;
  }

  private goto(phase: Phase): void {
    this.phase = phase;
    this.phaseMs = 0;
    this.accum = 0;
  }

  private pick(clocks: number): void {
    let next = this.shown;
    if (this.phase === "title") {
      next = {
        kicker: "1961",
        title: "The computer that looked ahead.",
        body: "A simplified console for the IBM 7030 Stretch.",
      };
    } else if (this.phase === "flow" && clocks < 45) next = INTERLEAVE;
    else if (this.phase === "flow" && clocks < 95) next = LEVELS;
    else if (this.phase === "flow") next = INDEX;
    else if (this.phase === "predict") next = PREDICT;
    else if (this.phase === "flush" && this.phaseMs < 3600) next = FLUSH_A;
    else if (this.phase === "flush") next = FLUSH_B;
    else if (this.phase === "recover") next = RECOVER;
    else if (this.phase === "epilogue" || this.phase === "end") {
      next = {
        kicker: "SAME PROGRAM",
        title: `Stretch ${this.stretchUs} µs  ·  7090-style ${this.ibmUs} µs`,
        body: "The arithmetic still wins. The flush is the tax.",
      };
    }
    if (next.title !== this.pending.title) {
      this.pending = next;
      this.fading = true;
    }
  }

  private tickFade(dtMs: number): void {
    const step = dtMs / 260;
    if (this.fading) {
      this.alpha = Math.max(0, this.alpha - step);
      if (this.alpha === 0) {
        this.shown = this.pending;
        this.fading = false;
      }
    } else if (this.alpha < 1) {
      this.alpha = Math.min(1, this.alpha + step);
    }
  }
}
