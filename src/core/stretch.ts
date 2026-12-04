import {
  formatInsn,
  needsOperand,
  validateProgram,
  writesAcc,
  type Insn,
  type Op,
  type Program,
} from "./isa";
import {
  BRANCH_TICKS,
  FADD_TICKS,
  FMUL_TICKS,
  LOAD_TICKS,
  MEM_TICKS,
  STRETCH_BANKS,
  STRETCH_BUFFER_SLOTS,
  STRETCH_CLOCK_NS,
  STRETCH_LOOKAHEAD_LEVELS,
  bankOf,
} from "./timing";
import type {
  BankView,
  LaHold,
  MachineView,
  MoteSnap,
  RunSummary,
  StepInfo,
  TokenSnap,
  TokenStage,
} from "./types";

interface Decoded {
  id: number;
  pc: number;
  op: Op;
  raw: Insn;
  text: string;
  speculative: boolean;
  ea: number | null;
  operand: number | null;
  decodedAt: number;
  resolved: boolean;
}

interface MemOp {
  kind: "ifetch" | "operand" | "store";
  bank: number;
  addr: number;
  pc: number;
  instId: number;
  left: number;
  total: number;
  voided: boolean;
  speculative: boolean;
  storeValue: number | null;
  reportedVoid: boolean;
}

interface PendingOperand {
  instId: number;
  addr: number;
  bank: number;
  speculative: boolean;
}

interface LookLevel {
  inst: Decoded;
  started: boolean;
  operandReady: boolean;
  readyToRetire: boolean;
}

interface IndexSlot {
  inst: Decoded;
  ready: boolean;
}

interface ExecSlot {
  inst: Decoded;
  left: number;
  total: number;
}

interface Undo {
  id: number;
  reg: number;
  prev: number;
}

/**
 * Simplified Stretch lookahead.
 *
 * One instruction per 64-bit word. Four core banks, 2.1 µs cycle.
 * Four lookahead levels. Index branches (BCT) resolve in the instruction
 * unit. Arithmetic branches (BZ) are predicted not taken; a taken branch
 * discards younger instructions and restores index registers.
 * The arithmetic unit issues in order. Operand fetches start at indexing
 * so they overlap execution. One store may be outstanding.
 */
export class StretchMachine {
  readonly mode = "stretch" as const;
  clocks = 0;
  timeNs = 0;
  retired = 0;
  acc = 0;
  readonly index: number[] = Array.from({ length: 16 }, () => 0);
  readonly data = new Map<number, number>();
  flushCount = 0;
  discarded = 0;
  flushSerial = 0;
  event: string | null = null;
  indexBranches = 0;

  private nextId = 1;
  private fetchPc = 0;
  private haltRetired = false;
  private buffer: Decoded[] = [];
  private indexSlot: IndexSlot | null = null;
  private la: LookLevel[] = [];
  private exec: ExecSlot | null = null;
  private mem: MemOp[] = [];
  private pending: PendingOperand[] = [];
  private undo: Undo[] = [];
  private flushedThisClock = false;
  private lastDiscarded: TokenSnap[] = [];
  private quietDrop: TokenSnap[] = [];
  /** Held so the taken branch stays visible in execute after it retires. */
  private branchFlash: TokenSnap | null = null;

  constructor(private readonly program: Program) {
    validateProgram(program);
    for (const [k, v] of Object.entries(program.memory)) this.data.set(Number(k), v);
  }

  get halted(): boolean {
    return this.haltRetired;
  }

  stepClock(): StepInfo {
    if (this.haltRetired) {
      return {
        flushed: false,
        flushSerial: this.flushSerial,
        discardedTokens: [],
        quietDrop: [],
        event: this.event,
      };
    }

    this.clocks += 1;
    this.timeNs += STRETCH_CLOCK_NS;
    this.flushedThisClock = false;
    this.lastDiscarded = [];
    this.quietDrop = [];
    this.branchFlash = null;
    this.event = null;

    this.completeMemory();
    this.completeExec();
    this.drain();
    if (!this.flushedThisClock) {
      this.stepIndex();
      this.launchOperands();
      this.tryIssue();
      this.drain();
      this.tryFetch();
    }

    return {
      flushed: this.flushedThisClock,
      flushSerial: this.flushSerial,
      discardedTokens: this.lastDiscarded,
      quietDrop: this.quietDrop,
      event: this.event,
    };
  }

  runToHalt(limit = 50_000): RunSummary {
    let n = 0;
    while (!this.haltRetired && n < limit) {
      this.stepClock();
      n += 1;
    }
    if (!this.haltRetired) throw new Error("Stretch model did not halt");
    return this.summary();
  }

  summary(): RunSummary {
    const memory: Record<number, number> = {};
    for (const [k, v] of this.data) memory[k] = v;
    return {
      mode: "stretch",
      timeNs: this.timeNs,
      clocks: this.clocks,
      retired: this.retired,
      ipc: this.clocks > 0 ? this.retired / this.clocks : 0,
      flushCount: this.flushCount,
      discarded: this.discarded,
      acc: this.acc,
      index: [...this.index],
      memory,
      halted: this.haltRetired,
    };
  }

  view(): MachineView {
    const tokens: TokenSnap[] = [];
    const motes: MoteSnap[] = [];

    for (const m of this.mem) {
      if (m.voided || m.kind !== "ifetch") continue;
      const raw = this.program.instructions[m.pc];
      if (!raw) continue;
      tokens.push({
        id: m.instId,
        op: raw.op,
        pc: m.pc,
        text: formatInsn(raw),
        stage: "fetch",
        slot: 0,
        bank: m.bank,
        progress: 1 - m.left / m.total,
        speculative: m.speculative,
        ea: null,
      });
    }

    this.buffer.forEach((inst, slot) => {
      tokens.push(this.snap(inst, "buffer", slot, 1));
    });
    if (this.indexSlot) tokens.push(this.snap(this.indexSlot.inst, "index", 0, this.indexSlot.ready ? 1 : 0.45));

    const laHolds: LaHold[] = this.la.map((lv) => {
      const inExec = this.exec?.inst.id === lv.inst.id;
      const storing = lv.inst.op === "STORE" && lv.started && !lv.readyToRetire;
      return {
        text: lv.inst.text,
        speculative: lv.inst.speculative,
        resident: inExec ? "exe" : storing ? "store" : "here",
      };
    });

    this.la.forEach((lv, slot) => {
      if (this.exec?.inst.id === lv.inst.id && this.exec) {
        tokens.push(
          this.snap(lv.inst, "exe", slot, 1 - this.exec.left / this.exec.total),
        );
        return;
      }
      if (lv.inst.op === "STORE" && lv.started && !lv.readyToRetire) {
        const mop = this.mem.find((m) => m.kind === "store" && m.instId === lv.inst.id && !m.voided);
        tokens.push(this.snap(lv.inst, "store", slot, mop ? 1 - mop.left / mop.total : 0));
        return;
      }
      tokens.push(this.snap(lv.inst, "la", slot, lv.operandReady ? 1 : 0.2));
    });

    if (this.branchFlash) tokens.push(this.branchFlash);

    for (const m of this.mem) {
      if (m.voided || m.kind !== "operand") continue;
      const slot = this.la.findIndex((lv) => lv.inst.id === m.instId);
      motes.push({
        id: m.instId,
        bank: m.bank,
        progress: 1 - m.left / m.total,
        toSlot: Math.max(0, slot),
        speculative: m.speculative,
        addr: m.addr,
      });
    }

    const banks: BankView[] = [];
    for (let i = 0; i < STRETCH_BANKS; i++) {
      const mop = this.mem.find((m) => m.bank === i);
      banks.push({
        index: i,
        enabled: true,
        busy: Boolean(mop),
        progress: mop ? 1 - mop.left / mop.total : 0,
        addr: mop ? mop.addr : null,
        kind: mop ? mop.kind : null,
      });
    }

    return {
      mode: "stretch",
      clocks: this.clocks,
      timeNs: this.timeNs,
      retired: this.retired,
      ipc: this.clocks > 0 ? this.retired / this.clocks : 0,
      acc: this.acc,
      index: [...this.index],
      fetchPc: this.fetchPc,
      halted: this.haltRetired,
      flushCount: this.flushCount,
      discarded: this.discarded,
      flushSerial: this.flushSerial,
      banks,
      tokens,
      motes,
      laHolds,
      event: this.event,
      predicting: this.openBranch(),
      lookaheadOccupied: this.la.length,
    };
  }

  private snap(inst: Decoded, stage: TokenStage, slot: number, progress: number): TokenSnap {
    return {
      id: inst.id,
      op: inst.op,
      pc: inst.pc,
      text: inst.text,
      stage,
      slot,
      bank: inst.ea != null ? bankOf(inst.ea) : bankOf(inst.pc),
      progress,
      speculative: inst.speculative,
      ea: inst.ea,
    };
  }

  private completeMemory(): void {
    for (const m of this.mem) m.left -= 1;
    const done = this.mem.filter((m) => m.left <= 0);
    this.mem = this.mem.filter((m) => m.left > 0);
    const stores = done.filter((m) => m.kind === "store");
    const operands = done.filter((m) => m.kind === "operand");
    const fetches = done.filter((m) => m.kind === "ifetch").sort((a, b) => a.pc - b.pc);
    for (const m of stores) this.finishStore(m);
    for (const m of operands) this.finishOperand(m);
    for (const m of fetches) this.finishFetch(m);
  }

  private finishStore(m: MemOp): void {
    if (m.voided) return;
    this.data.set(m.addr, m.storeValue ?? 0);
    const lv = this.la.find((l) => l.inst.id === m.instId);
    if (lv) lv.readyToRetire = true;
    this.event = `STORE ${m.addr}`;
  }

  private finishOperand(m: MemOp): void {
    if (m.voided) return;
    const lv = this.la.find((l) => l.inst.id === m.instId);
    if (!lv) return;
    lv.operandReady = true;
    lv.inst.operand = this.data.get(m.addr) ?? 0;
  }

  private finishFetch(m: MemOp): void {
    if (m.voided) {
      if (!m.reportedVoid) {
        m.reportedVoid = true;
      }
      return;
    }
    const raw = this.program.instructions[m.pc];
    if (!raw) return;
    const decoded: Decoded = {
      id: m.instId,
      pc: m.pc,
      op: raw.op,
      raw,
      text: formatInsn(raw),
      speculative: m.speculative || this.openBranch(),
      ea: null,
      operand: null,
      decodedAt: this.clocks,
      resolved: false,
    };
    this.buffer.push(decoded);
    if (decoded.op === "BZ") this.markYoungerSpeculative(decoded.pc, decoded.id);
  }

  private markYoungerSpeculative(pc: number, id: number): void {
    for (const m of this.mem) {
      if (m.kind === "ifetch" && m.pc > pc) m.speculative = true;
    }
    for (const d of this.buffer) {
      if (d.id > id) d.speculative = true;
    }
    if (this.indexSlot && this.indexSlot.inst.id > id) this.indexSlot.inst.speculative = true;
  }

  private completeExec(): void {
    if (!this.exec) return;
    this.exec.left -= 1;
    if (this.exec.left > 0) return;
    const inst = this.exec.inst;
    const lv = this.la.find((l) => l.inst.id === inst.id);
    if (inst.op === "LOAD") this.acc = inst.operand ?? 0;
    else if (inst.op === "FADD") this.acc += inst.operand ?? 0;
    else if (inst.op === "FMUL") this.acc *= inst.operand ?? 0;
    else if (inst.op === "BZ") {
      inst.resolved = true;
      if (this.acc === 0) {
        this.branchFlash = this.snap(inst, "exe", 0, 1);
        this.mispredict(inst);
        this.event = "HOUSECLEANING";
      } else {
        this.event = "BRANCH NOT TAKEN";
        this.refreshSpeculative();
      }
    }
    if (lv) lv.readyToRetire = true;
    this.exec = null;
  }

  private mispredict(branch: Decoded): void {
    const doomed = this.collectYounger(branch.id);
    this.flushCount += 1;
    this.flushSerial += 1;
    this.flushedThisClock = true;
    this.discarded += doomed.length;
    this.lastDiscarded = doomed;

    this.buffer = this.buffer.filter((d) => d.id <= branch.id);
    if (this.indexSlot && this.indexSlot.inst.id > branch.id) this.indexSlot = null;
    this.la = this.la.filter((l) => l.inst.id <= branch.id);
    if (this.exec && this.exec.inst.id > branch.id) this.exec = null;
    this.pending = this.pending.filter((p) => p.instId <= branch.id);
    for (const m of this.mem) {
      if (m.instId > branch.id) m.voided = true;
    }
    for (let i = this.undo.length - 1; i >= 0; i--) {
      const u = this.undo[i];
      if (u.id > branch.id) this.index[u.reg] = u.prev;
    }
    this.undo = this.undo.filter((u) => u.id <= branch.id);
    this.fetchPc = branch.raw.a ?? branch.pc + 1;
  }

  private collectYounger(id: number): TokenSnap[] {
    const out: TokenSnap[] = [];
    for (const m of this.mem) {
      if (m.kind === "ifetch" && !m.voided && m.instId > id) {
        const raw = this.program.instructions[m.pc];
        if (!raw) continue;
        out.push({
          id: m.instId,
          op: raw.op,
          pc: m.pc,
          text: formatInsn(raw),
          stage: "fetch",
          slot: 0,
          bank: m.bank,
          progress: 1 - m.left / m.total,
          speculative: true,
          ea: null,
        });
      }
    }
    for (const d of this.buffer) if (d.id > id) out.push(this.snap(d, "buffer", 0, 1));
    if (this.indexSlot && this.indexSlot.inst.id > id) {
      out.push(this.snap(this.indexSlot.inst, "index", 0, 1));
    }
    this.la.forEach((lv, slot) => {
      if (lv.inst.id > id) out.push(this.snap(lv.inst, "la", slot, 1));
    });
    if (this.exec && this.exec.inst.id > id) out.push(this.snap(this.exec.inst, "exe", 0, 1));
    return out;
  }

  private refreshSpeculative(): void {
    const open = this.openBranchIds();
    const mark = (d: Decoded) => {
      d.speculative = open.some((id) => id < d.id);
    };
    for (const d of this.buffer) mark(d);
    if (this.indexSlot) mark(this.indexSlot.inst);
    for (const lv of this.la) mark(lv.inst);
    if (this.exec) mark(this.exec.inst);
    for (const m of this.mem) {
      if (m.kind === "ifetch") m.speculative = open.length > 0 && m.pc > this.youngestOpenPc(open);
    }
  }

  private youngestOpenPc(open: number[]): number {
    let pc = -1;
    const touch = (d: Decoded) => {
      if (open.includes(d.id)) pc = Math.max(pc, d.pc);
    };
    for (const d of this.buffer) touch(d);
    if (this.indexSlot) touch(this.indexSlot.inst);
    for (const lv of this.la) touch(lv.inst);
    if (this.exec) touch(this.exec.inst);
    return pc;
  }

  private openBranch(): boolean {
    return this.openBranchIds().length > 0;
  }

  private openBranchIds(): number[] {
    const ids: number[] = [];
    const consider = (d: Decoded) => {
      if (d.op === "BZ" && !d.resolved) ids.push(d.id);
    };
    for (const d of this.buffer) consider(d);
    if (this.indexSlot) consider(this.indexSlot.inst);
    for (const lv of this.la) consider(lv.inst);
    if (this.exec) consider(this.exec.inst);
    return ids;
  }

  private drain(): void {
    while (this.la[0]?.readyToRetire) {
      const lv = this.la.shift()!;
      this.retired += 1;
      if (lv.inst.op === "BCT") this.indexBranches += 1;
      if (lv.inst.op === "HALT") this.haltRetired = true;
    }
  }

  private stepIndex(): void {
    if (!this.indexSlot) {
      const next = this.buffer[0];
      if (next && next.decodedAt < this.clocks) {
        this.buffer.shift();
        this.indexSlot = { inst: next, ready: false };
      }
      return;
    }
    if (!this.indexSlot.ready) {
      this.performIndex(this.indexSlot.inst);
      this.indexSlot.ready = true;
    }
    if (this.la.length >= STRETCH_LOOKAHEAD_LEVELS) return;
    this.enterLookahead(this.indexSlot.inst);
    this.indexSlot = null;
  }

  private performIndex(inst: Decoded): void {
    if (inst.op === "LIX") {
      const r = inst.raw.x!;
      if (inst.speculative) this.undo.push({ id: inst.id, reg: r, prev: this.index[r] });
      this.index[r] = inst.raw.a ?? 0;
      this.event = inst.text;
      return;
    }
    if (inst.op === "BCT") {
      const r = inst.raw.x!;
      if (inst.speculative) this.undo.push({ id: inst.id, reg: r, prev: this.index[r] });
      this.index[r] -= 1;
      const taken = this.index[r] !== 0;
      this.fetchPc = taken ? inst.raw.a! : inst.pc + 1;
      this.dropWrongFetch(inst.id);
      this.event = taken ? `BCT TAKEN → ${inst.raw.a}` : "BCT FALL THROUGH";
      return;
    }
    if (needsOperand(inst.op) || inst.op === "STORE") {
      const base = inst.raw.a ?? 0;
      const add = inst.raw.x ? this.index[inst.raw.x] : 0;
      inst.ea = base + add;
      inst.text = formatInsn(inst.raw, inst.ea);
    }
  }

  /** Index branch: cancel anything already fetched after the branch. Not housecleaning. */
  private dropWrongFetch(branchId: number): void {
    const dropped: TokenSnap[] = [];
    for (const d of this.buffer) {
      if (d.id > branchId) dropped.push(this.snap(d, "buffer", 0, 1));
    }
    this.buffer = this.buffer.filter((d) => d.id <= branchId);
    for (const m of this.mem) {
      if (m.kind === "ifetch" && !m.voided && m.instId > branchId) {
        const raw = this.program.instructions[m.pc];
        if (raw) {
          dropped.push({
            id: m.instId,
            op: raw.op,
            pc: m.pc,
            text: formatInsn(raw),
            stage: "fetch",
            slot: 0,
            bank: m.bank,
            progress: 1 - m.left / m.total,
            speculative: false,
            ea: null,
          });
        }
        m.voided = true;
      }
    }
    this.quietDrop.push(...dropped);
  }

  private enterLookahead(inst: Decoded): void {
    this.la.push({
      inst,
      started: false,
      operandReady: !needsOperand(inst.op),
      readyToRetire: false,
    });
    if (needsOperand(inst.op) && inst.ea != null) {
      this.pending.push({
        instId: inst.id,
        addr: inst.ea,
        bank: bankOf(inst.ea),
        speculative: inst.speculative,
      });
    }
  }

  private launchOperands(): void {
    const still: PendingOperand[] = [];
    for (const req of this.pending) {
      if (this.storeBlocks(req.addr, req.instId) || !this.bankFree(req.bank)) {
        still.push(req);
        continue;
      }
      this.mem.push({
        kind: "operand",
        bank: req.bank,
        addr: req.addr,
        pc: -1,
        instId: req.instId,
        left: MEM_TICKS,
        total: MEM_TICKS,
        voided: false,
        speculative: req.speculative,
        storeValue: null,
        reportedVoid: false,
      });
    }
    this.pending = still;
  }

  private storeBlocks(addr: number, instId: number): boolean {
    return this.la.some(
      (l) => l.inst.op === "STORE" && l.inst.ea === addr && l.inst.id < instId && !l.readyToRetire,
    );
  }

  private tryIssue(): void {
    for (let i = 0; i < this.la.length; i++) {
      const lv = this.la[i];
      if (lv.started) continue;
      const op = lv.inst.op;
      if (op === "LIX" || op === "BCT" || op === "NOP") {
        lv.started = true;
        lv.readyToRetire = true;
        continue;
      }
      if (op === "HALT") {
        lv.started = true;
        lv.readyToRetire = true;
        continue;
      }
      if (!this.accSettled(i)) return;
      if (op === "STORE") {
        if (this.storeOutstanding()) return;
        const bank = bankOf(lv.inst.ea ?? 0);
        if (!this.bankFree(bank)) return;
        lv.started = true;
        this.mem.push({
          kind: "store",
          bank,
          addr: lv.inst.ea ?? 0,
          pc: lv.inst.pc,
          instId: lv.inst.id,
          left: MEM_TICKS,
          total: MEM_TICKS,
          voided: false,
          speculative: lv.inst.speculative,
          storeValue: this.acc,
          reportedVoid: false,
        });
        this.event = `STORE → BANK ${bank}`;
        continue;
      }
      if (this.exec) return;
      if (needsOperand(op) && !lv.operandReady) return;
      const total = op === "FMUL" ? FMUL_TICKS : op === "FADD" ? FADD_TICKS : op === "BZ" ? BRANCH_TICKS : LOAD_TICKS;
      lv.started = true;
      this.exec = { inst: lv.inst, left: total, total };
      this.event = op === "BZ" ? "TEST ACCUMULATOR" : op;
      return;
    }
  }

  private accSettled(indexInLa: number): boolean {
    for (let i = 0; i < indexInLa; i++) {
      const older = this.la[i];
      if (writesAcc(older.inst.op) && !older.readyToRetire) return false;
      if (older.inst.op === "BZ" && !older.readyToRetire) return false;
    }
    return true;
  }

  private storeOutstanding(): boolean {
    return this.mem.some((m) => m.kind === "store" && !m.voided);
  }

  private tryFetch(): void {
    if (this.fetchPc >= this.program.instructions.length) return;
    if (this.bctBlocking()) return;
    const inflight = this.mem.filter((m) => m.kind === "ifetch" && !m.voided).length;
    if (this.buffer.length + inflight >= STRETCH_BUFFER_SLOTS) return;
    const bank = bankOf(this.fetchPc);
    if (!this.bankFree(bank)) return;
    const pc = this.fetchPc;
    this.fetchPc += 1;
    const speculative = this.openBranch();
    this.mem.push({
      kind: "ifetch",
      bank,
      addr: pc,
      pc,
      instId: this.nextId++,
      left: MEM_TICKS,
      total: MEM_TICKS,
      voided: false,
      speculative,
      storeValue: null,
      reportedVoid: false,
    });
  }

  private bctBlocking(): boolean {
    if (this.buffer.some((d) => d.op === "BCT")) return true;
    if (this.indexSlot?.inst.op === "BCT" && !this.indexSlot.ready) return true;
    return false;
  }

  private bankFree(bank: number): boolean {
    return !this.mem.some((m) => m.bank === bank);
  }
}
