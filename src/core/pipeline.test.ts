import { describe, expect, it } from "vitest";
import { IBM7090Machine } from "./ibm7090";
import { arithmeticProgram, branchProgram, innerLoopProgram } from "./programs";
import { StretchMachine } from "./stretch";
import {
  FADD_TICKS,
  FMUL_TICKS,
  IBM7090_CYCLE_NS,
  IBM7090_FIXED_NS,
  IBM7090_FP_ADD_NS,
  IBM7090_FP_MUL_NS,
  MEM_TICKS,
  STRETCH_CLOCK_NS,
  STRETCH_FP_ADD_NS,
  STRETCH_FP_MUL_NS,
  STRETCH_LOOKAHEAD_LEVELS,
  STRETCH_MEMORY_NS,
  bankOf,
} from "./timing";
import type { Insn, Program } from "./isa";

function prog(instructions: Insn[], memory: Record<number, number> = {}): Program {
  return { id: "t", title: "t", blurb: "", instructions, memory };
}

describe("published timings", () => {
  it("divides the Stretch clock evenly", () => {
    expect(STRETCH_MEMORY_NS / STRETCH_CLOCK_NS).toBe(MEM_TICKS);
    expect(MEM_TICKS).toBe(7);
    expect(STRETCH_FP_ADD_NS / STRETCH_CLOCK_NS).toBe(FADD_TICKS);
    expect(FADD_TICKS).toBe(5);
    expect(STRETCH_FP_MUL_NS / STRETCH_CLOCK_NS).toBe(FMUL_TICKS);
    expect(FMUL_TICKS).toBe(9);
    expect(IBM7090_CYCLE_NS).toBe(2180);
  });

  it("maps consecutive words onto four banks", () => {
    expect([0, 1, 2, 3, 4, 5].map(bankOf)).toEqual([0, 1, 2, 3, 0, 1]);
  });
});

describe("Stretch lookahead", () => {
  it("keeps at most four lookahead levels and does fill them", () => {
    const m = new StretchMachine(innerLoopProgram());
    let max = 0;
    let steps = 0;
    while (!m.halted && steps < 20_000) {
      m.stepClock();
      max = Math.max(max, m.view().lookaheadOccupied);
      steps += 1;
    }
    expect(m.halted).toBe(true);
    expect(max).toBe(STRETCH_LOOKAHEAD_LEVELS);
  });

  it("retire a floating multiply four clocks after a floating add", () => {
    const add = new StretchMachine(
      prog(
        [
          { op: "FADD", a: 5 },
          { op: "HALT" },
        ],
        { 5: 3 },
      ),
    ).runToHalt();
    const mul = new StretchMachine(
      prog(
        [
          { op: "FMUL", a: 5 },
          { op: "HALT" },
        ],
        { 5: 3 },
      ),
    ).runToHalt();
    expect(mul.clocks - add.clocks).toBe(FMUL_TICKS - FADD_TICKS);
    expect(add.acc).toBe(3);
    expect(mul.acc).toBe(0);
  });

  it("overlaps different memory banks more than it overlaps one bank", () => {
    const conflict = new StretchMachine(
      prog(
        [
          { op: "LOAD", a: 4 },
          { op: "LOAD", a: 8 },
          { op: "HALT" },
        ],
        { 4: 1, 8: 2 },
      ),
    ).runToHalt();
    const spread = new StretchMachine(
      prog(
        [
          { op: "LOAD", a: 5 },
          { op: "LOAD", a: 6 },
          { op: "HALT" },
        ],
        { 5: 1, 6: 2 },
      ),
    ).runToHalt();
    expect(bankOf(4)).toBe(bankOf(8));
    expect(bankOf(5)).not.toBe(bankOf(6));
    expect(spread.timeNs).toBeLessThan(conflict.timeNs);
    expect(spread.acc).toBe(2);
    expect(conflict.acc).toBe(2);
  });

  it("resolves an index count-branch without housecleaning", () => {
    const summary = new StretchMachine(
      prog(
        [
          { op: "LIX", x: 1, a: 3 },
          { op: "FADD", a: 21 },
          { op: "BCT", x: 1, a: 1 },
          { op: "HALT" },
        ],
        { 21: 1 },
      ),
    ).runToHalt();
    expect(summary.flushCount).toBe(0);
    expect(summary.acc).toBe(3);
    expect(summary.index[1]).toBe(0);
  });

  it("does not flush a not-taken arithmetic branch", () => {
    const summary = new StretchMachine(
      prog(
        [
          { op: "LOAD", a: 10 },
          { op: "BZ", a: 4 },
          { op: "LIX", x: 1, a: 7 },
          { op: "HALT" },
          { op: "LIX", x: 1, a: 9 },
          { op: "HALT" },
        ],
        { 10: 4 },
      ),
    ).runToHalt();
    expect(summary.flushCount).toBe(0);
    expect(summary.index[1]).toBe(7);
    expect(summary.acc).toBe(4);
  });

  it("rolls back a taken arithmetic branch and restores index registers", () => {
    const summary = new StretchMachine(
      prog(
        [
          { op: "LIX", x: 1, a: 5 },
          { op: "LOAD", a: 10 },
          { op: "BZ", a: 6 },
          { op: "LIX", x: 1, a: 99 },
          { op: "LOAD", a: 11 },
          { op: "FADD", a: 12 },
          { op: "LOAD", a: 13 },
          { op: "HALT" },
        ],
        { 10: 0, 11: 50, 12: 1, 13: 3 },
      ),
    ).runToHalt();
    expect(summary.flushCount).toBe(1);
    expect(summary.discarded).toBeGreaterThan(0);
    expect(summary.index[1]).toBe(5);
    expect(summary.acc).toBe(3);
  });

  it("snapshots a store before a later arithmetic result changes the accumulator", () => {
    const summary = new StretchMachine(
      prog(
        [
          { op: "LOAD", a: 5 },
          { op: "STORE", a: 6 },
          { op: "FADD", a: 7 },
          { op: "HALT" },
        ],
        { 5: 9, 7: 1 },
      ),
    ).runToHalt();
    expect(summary.memory[6]).toBe(9);
    expect(summary.acc).toBe(10);
  });

  it("reports ipc as retired instructions per clock", () => {
    const summary = new StretchMachine(arithmeticProgram()).runToHalt();
    expect(summary.ipc).toBeCloseTo(summary.retired / summary.clocks, 10);
    expect(summary.flushCount).toBe(0);
  });
});

describe("7090-style machine", () => {
  it("never has more than one instruction in flight", () => {
    const m = new IBM7090Machine(innerLoopProgram());
    let steps = 0;
    while (!m.halted && steps < 100_000) {
      m.stepNs(300);
      expect(m.view().tokens.length).toBeLessThanOrEqual(1);
      expect(m.view().lookaheadOccupied).toBe(0);
      steps += 1;
    }
    expect(m.halted).toBe(true);
  });

  it("charges published floating-point times and 4.4 µs otherwise", () => {
    const add = new IBM7090Machine(
      prog(
        [
          { op: "FADD", a: 1 },
          { op: "HALT" },
        ],
        { 1: 4 },
      ),
    ).runToHalt();
    const mul = new IBM7090Machine(
      prog(
        [
          { op: "FMUL", a: 1 },
          { op: "HALT" },
        ],
        { 1: 4 },
      ),
    ).runToHalt();
    const load = new IBM7090Machine(
      prog(
        [
          { op: "LOAD", a: 1 },
          { op: "HALT" },
        ],
        { 1: 4 },
      ),
    ).runToHalt();
    expect(add.timeNs).toBe(IBM7090_FP_ADD_NS + IBM7090_FIXED_NS);
    expect(mul.timeNs).toBe(IBM7090_FP_MUL_NS + IBM7090_FIXED_NS);
    expect(load.timeNs).toBe(IBM7090_FIXED_NS * 2);
    expect(add.acc).toBe(4);
    expect(mul.acc).toBe(0);
  });
});

describe("the two machines on the same program", () => {
  it("agree on the inner loop, and Stretch spends less time", () => {
    const stretch = new StretchMachine(innerLoopProgram()).runToHalt();
    const plain = new IBM7090Machine(innerLoopProgram()).runToHalt();
    expect(stretch.acc).toBe(plain.acc);
    expect(stretch.acc).toBe(8);
    expect(stretch.index[1]).toBe(0);
    expect(stretch.memory[512]).toBe(8);
    expect(stretch.memory[503] ?? 0).toBe(0);
    for (const addr of [401, 402, 403, 404]) {
      expect(stretch.memory[addr]).toBe(20);
      expect(plain.memory[addr]).toBe(20);
    }
    expect(stretch.retired).toBe(plain.retired);
    expect(stretch.flushCount).toBe(1);
    expect(plain.flushCount).toBe(0);
    expect(stretch.timeNs).toBeLessThan(plain.timeNs);
  });

  it("agrees on a branch-free arithmetic stream, with Stretch ahead", () => {
    const stretch = new StretchMachine(arithmeticProgram()).runToHalt();
    const plain = new IBM7090Machine(arithmeticProgram()).runToHalt();
    expect(stretch.acc).toBe(plain.acc);
    expect(stretch.memory[80]).toBe(2);
    expect(stretch.memory[87]).toBe(16);
    expect(plain.memory[87]).toBe(16);
    expect(stretch.retired).toBe(plain.retired);
    expect(stretch.timeNs).toBeLessThan(plain.timeNs);
  });

  it("flushes once per taken arithmetic branch and still matches the 7090 result", () => {
    const program = branchProgram(6);
    const stretch = new StretchMachine(program).runToHalt();
    const plain = new IBM7090Machine(program).runToHalt();
    expect(stretch.flushCount).toBe(6);
    expect(stretch.acc).toBe(0);
    expect(plain.acc).toBe(0);
    expect(stretch.retired).toBe(plain.retired);
    for (const [addr, value] of Object.entries(plain.memory)) {
      expect(stretch.memory[Number(addr)] ?? 0).toBe(value);
    }
  });
});
