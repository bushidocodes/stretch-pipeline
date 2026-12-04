import { commit, formatInsn, validateProgram, type ArchState, type Insn, type Program } from "./isa";
import {
  IBM7090_CYCLE_NS,
  IBM7090_FIXED_NS,
  IBM7090_FP_ADD_NS,
  IBM7090_FP_MUL_NS,
  STRETCH_BANKS,
} from "./timing";
import type { BankView, MachineView, RunSummary, TokenSnap } from "./types";

/**
 * Non-overlapped timing model with 7090 published instruction times.
 * Same toy instructions as Stretch — this is not a 7090 ISA emulator.
 * One instruction is in the machine at a time. No lookahead, no guess.
 */
export class IBM7090Machine {
  readonly mode = "ibm7090" as const;
  timeNs = 0;
  retired = 0;
  acc = 0;
  readonly index: number[] = Array.from({ length: 16 }, () => 0);
  readonly data = new Map<number, number>();
  pc = 0;
  halted = false;
  private current: {
    ins: Insn;
    pc: number;
    total: number;
    left: number;
    id: number;
  } | null = null;
  private nextId = 1;

  constructor(private readonly program: Program) {
    validateProgram(program);
    for (const [k, v] of Object.entries(program.memory)) this.data.set(Number(k), v);
  }

  stepNs(ns: number): void {
    let left = ns;
    while (left > 0 && !this.halted) {
      if (!this.current) this.begin();
      if (!this.current || this.halted) break;
      const use = Math.min(left, this.current.left);
      this.current.left -= use;
      this.timeNs += use;
      left -= use;
      if (this.current.left === 0) this.finish();
    }
  }

  runToHalt(limitNs = 60_000_000_000): RunSummary {
    let guard = 0;
    while (!this.halted && this.timeNs < limitNs && guard++ < 100_000) {
      this.stepNs(this.current?.left ?? IBM7090_FIXED_NS);
    }
    if (!this.halted) throw new Error("7090-style machine did not halt");
    return this.summary();
  }

  summary(): RunSummary {
    const cycles = this.timeNs / IBM7090_CYCLE_NS;
    const memory: Record<number, number> = {};
    for (const [k, v] of this.data) memory[k] = v;
    return {
      mode: "ibm7090",
      timeNs: this.timeNs,
      clocks: cycles,
      retired: this.retired,
      ipc: cycles > 0 ? this.retired / cycles : 0,
      flushCount: 0,
      discarded: 0,
      acc: this.acc,
      index: [...this.index],
      memory,
      halted: this.halted,
    };
  }

  view(): MachineView {
    const cycles = this.timeNs / IBM7090_CYCLE_NS;
    const tokens: TokenSnap[] = [];
    const banks: BankView[] = [];
    for (let i = 0; i < STRETCH_BANKS; i++) {
      banks.push({
        index: i,
        enabled: i === 0,
        busy: i === 0 && this.current != null,
        progress: this.current ? 1 - this.current.left / this.current.total : 0,
        addr: i === 0 && this.current ? this.current.pc : null,
        kind: i === 0 && this.current ? "ifetch" : null,
      });
    }
    if (this.current) {
      const fetchFrac = Math.min(0.42, IBM7090_CYCLE_NS / this.current.total);
      const p = 1 - this.current.left / this.current.total;
      const inFetch = p < fetchFrac;
      tokens.push({
        id: this.current.id,
        op: this.current.ins.op,
        pc: this.current.pc,
        text: formatInsn(this.current.ins),
        stage: inFetch ? "fetch" : "exe",
        slot: 0,
        bank: 0,
        progress: inFetch ? p / fetchFrac : (p - fetchFrac) / (1 - fetchFrac),
        speculative: false,
        ea: null,
      });
    }
    return {
      mode: "ibm7090",
      clocks: cycles,
      timeNs: this.timeNs,
      retired: this.retired,
      ipc: cycles > 0 ? this.retired / cycles : 0,
      acc: this.acc,
      index: [...this.index],
      fetchPc: this.pc,
      halted: this.halted,
      flushCount: 0,
      discarded: 0,
      flushSerial: 0,
      banks,
      tokens,
      motes: [],
      laHolds: [],
      event: this.halted ? "HALT" : this.current ? this.current.ins.op : "IDLE",
      predicting: false,
      lookaheadOccupied: 0,
    };
  }

  private begin(): void {
    if (this.pc >= this.program.instructions.length) {
      this.halted = true;
      return;
    }
    const ins = this.program.instructions[this.pc];
    const total = duration(ins);
    this.current = { ins, pc: this.pc, total, left: total, id: this.nextId++ };
  }

  private finish(): void {
    if (!this.current) return;
    const state: ArchState = {
      acc: this.acc,
      x: this.index,
      mem: this.data,
      pc: this.current.pc,
      halted: false,
    };
    commit(this.current.ins, state);
    this.acc = state.acc;
    this.pc = state.pc;
    this.retired += 1;
    this.current = null;
    if (state.halted) this.halted = true;
  }
}

function duration(ins: Insn): number {
  if (ins.op === "FADD") return IBM7090_FP_ADD_NS;
  if (ins.op === "FMUL") return IBM7090_FP_MUL_NS;
  return IBM7090_FIXED_NS;
}
