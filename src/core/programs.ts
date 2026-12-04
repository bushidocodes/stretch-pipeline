import type { Insn, Program } from "./isa";

/**
 * Inner loop in the spirit of the Stretch matrix kernel (index count-branch
 * resolved in the instruction unit), then a taken arithmetic branch.
 * Arithmetic branches on X-1 / K-1 were predicted not taken.
 */
export function innerLoopProgram(): Program {
  const memory: Record<number, number> = {};
  for (const x of [1, 2, 3, 4]) {
    memory[100 + x] = 2;
    memory[200 + x] = 3;
    memory[300 + x] = 4;
  }
  memory[500] = 0;
  memory[501] = 0;
  memory[502] = 99;
  memory[510] = 7;
  memory[511] = 1;

  const instructions: Insn[] = [
    { op: "LIX", x: 1, a: 4 },
    { op: "LOAD", a: 100, x: 1 },
    { op: "FADD", a: 200, x: 1 },
    { op: "FMUL", a: 300, x: 1 },
    { op: "STORE", a: 400, x: 1 },
    { op: "BCT", x: 1, a: 1 },
    { op: "LOAD", a: 500 },
    { op: "BZ", a: 12 },
    { op: "FMUL", a: 501 },
    { op: "FADD", a: 502 },
    { op: "STORE", a: 503 },
    { op: "LOAD", a: 504 },
    { op: "LOAD", a: 510 },
    { op: "FADD", a: 511 },
    { op: "STORE", a: 512 },
    { op: "HALT" },
  ];

  return {
    id: "inner-loop",
    title: "Inner loop, then a taken branch",
    blurb:
      "An index count-branch keeps the pipe full. The arithmetic branch is predicted not taken — and it is taken.",
    instructions,
    memory,
  };
}

/** Straight floating-point stream. No branches. Best case for lookahead. */
export function arithmeticProgram(): Program {
  const memory: Record<number, number> = {};
  const instructions: Insn[] = [];
  for (let i = 0; i < 8; i++) {
    memory[16 + i] = i + 1;
    memory[48 + i] = 2;
    instructions.push({ op: "LOAD", a: 16 + i });
    instructions.push({ op: "FMUL", a: 48 + i });
    instructions.push({ op: "STORE", a: 80 + i });
  }
  instructions.push({ op: "HALT" });
  return {
    id: "arithmetic",
    title: "Floating-point stream",
    blurb: "Loads, multiplies, and stores, spread across the memory banks. Nothing mispredicts.",
    instructions,
    memory,
  };
}

/**
 * A chain of taken accumulator-zero branches. The fall-through add is the
 * wrong path and must not retire.
 */
export function branchProgram(n = 6): Program {
  const memory: Record<number, number> = {};
  const instructions: Insn[] = [];
  for (let i = 0; i < n; i++) {
    const loadAddr = 80 + i * 4;
    memory[loadAddr] = 0;
    memory[loadAddr + 1] = 50;
    instructions.push({ op: "LOAD", a: loadAddr });
    instructions.push({ op: "BZ", a: i * 3 + 3 });
    instructions.push({ op: "FADD", a: loadAddr + 1 });
  }
  instructions.push({ op: "HALT" });
  return {
    id: "branches",
    title: "Taken arithmetic branches",
    blurb:
      "Every branch is taken. Stretch predicted the other way, so each one rolls the lookahead back.",
    instructions,
    memory,
  };
}

export function allPrograms(): Program[] {
  return [innerLoopProgram(), arithmeticProgram(), branchProgram()];
}

export function programById(id: string): Program {
  const found = allPrograms().find((p) => p.id === id);
  if (!found) throw new Error(`unknown program ${id}`);
  return found;
}
