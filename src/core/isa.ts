export type Op =
  | "LOAD"
  | "FADD"
  | "FMUL"
  | "STORE"
  | "LIX"
  | "BCT"
  | "BZ"
  | "NOP"
  | "HALT";

/** Toy instruction. Addresses are word addresses. `x` is an index register 1–15. */
export interface Insn {
  op: Op;
  /** Memory address, branch target, or LIX immediate. */
  a?: number;
  /** Index register. Added to `a` for memory ops. Destination for LIX. Counter for BCT. */
  x?: number;
}

export interface Program {
  id: string;
  title: string;
  blurb: string;
  instructions: Insn[];
  memory: Record<number, number>;
}

export function writesAcc(op: Op): boolean {
  return op === "LOAD" || op === "FADD" || op === "FMUL";
}

export function readsAcc(op: Op): boolean {
  return op === "FADD" || op === "FMUL" || op === "STORE" || op === "BZ";
}

export function needsOperand(op: Op): boolean {
  return op === "LOAD" || op === "FADD" || op === "FMUL";
}

export function formatInsn(ins: Insn, ea?: number | null): string {
  switch (ins.op) {
    case "LOAD":
    case "FADD":
    case "FMUL":
    case "STORE":
      if (ea != null) return `${ins.op} ${ea}`;
      if (ins.x) return `${ins.op} ${ins.a ?? 0}(X${ins.x})`;
      return `${ins.op} ${ins.a ?? 0}`;
    case "LIX":
      return `LIX X${ins.x},${ins.a ?? 0}`;
    case "BCT":
      return `BCT X${ins.x}→${ins.a ?? 0}`;
    case "BZ":
      return `BZ ${ins.a ?? 0}`;
    default:
      return ins.op;
  }
}

export function validateProgram(program: Program): void {
  program.instructions.forEach((ins, i) => {
    const where = `${program.id} instruction ${i}`;
    if (ins.op === "LIX" || ins.op === "BCT") {
      if (ins.x == null || ins.x < 1 || ins.x > 15) {
        throw new Error(`${where} needs index register 1–15`);
      }
    }
    if ((ins.op === "BCT" || ins.op === "BZ") && ins.a == null) {
      throw new Error(`${where} needs a target`);
    }
  });
}

export interface ArchState {
  acc: number;
  x: number[];
  mem: Map<number, number>;
  pc: number;
  halted: boolean;
}

/** In-order architectural effect. Shared by the 7090-style machine. */
export function commit(ins: Insn, state: ArchState): void {
  const indexAdd =
    ins.op === "LOAD" || ins.op === "FADD" || ins.op === "FMUL" || ins.op === "STORE";
  const ea = (ins.a ?? 0) + (indexAdd && ins.x ? state.x[ins.x] : 0);
  switch (ins.op) {
    case "LOAD":
      state.acc = state.mem.get(ea) ?? 0;
      state.pc += 1;
      break;
    case "FADD":
      state.acc += state.mem.get(ea) ?? 0;
      state.pc += 1;
      break;
    case "FMUL":
      state.acc *= state.mem.get(ea) ?? 0;
      state.pc += 1;
      break;
    case "STORE":
      state.mem.set(ea, state.acc);
      state.pc += 1;
      break;
    case "LIX":
      state.x[ins.x!] = ins.a ?? 0;
      state.pc += 1;
      break;
    case "BCT": {
      const r = ins.x!;
      state.x[r] -= 1;
      state.pc = state.x[r] !== 0 ? ins.a! : state.pc + 1;
      break;
    }
    case "BZ":
      state.pc = state.acc === 0 ? ins.a! : state.pc + 1;
      break;
    case "NOP":
      state.pc += 1;
      break;
    case "HALT":
      state.halted = true;
      break;
    default: {
      const _never: never = ins.op;
      throw new Error(`unknown op ${_never}`);
    }
  }
}
