import type { Op } from "./isa";

export type Mode = "stretch" | "ibm7090";

export type TokenStage = "fetch" | "buffer" | "index" | "la" | "exe" | "store";

export interface TokenSnap {
  id: number;
  op: Op;
  pc: number;
  text: string;
  stage: TokenStage;
  slot: number;
  bank: number;
  progress: number;
  speculative: boolean;
  ea: number | null;
}

export interface MoteSnap {
  id: number;
  bank: number;
  progress: number;
  toSlot: number;
  speculative: boolean;
  addr: number;
}

export interface BankView {
  index: number;
  enabled: boolean;
  busy: boolean;
  progress: number;
  addr: number | null;
  kind: "ifetch" | "operand" | "store" | null;
}

export interface LaHold {
  text: string;
  speculative: boolean;
  resident: "here" | "exe" | "store";
}

export interface MachineView {
  mode: Mode;
  clocks: number;
  timeNs: number;
  retired: number;
  ipc: number;
  acc: number;
  index: number[];
  fetchPc: number;
  halted: boolean;
  flushCount: number;
  discarded: number;
  flushSerial: number;
  banks: BankView[];
  tokens: TokenSnap[];
  motes: MoteSnap[];
  laHolds: LaHold[];
  event: string | null;
  predicting: boolean;
  lookaheadOccupied: number;
}

export interface StepInfo {
  flushed: boolean;
  flushSerial: number;
  discardedTokens: TokenSnap[];
  quietDrop: TokenSnap[];
  event: string | null;
}

export interface RunSummary {
  mode: Mode;
  timeNs: number;
  clocks: number;
  retired: number;
  ipc: number;
  flushCount: number;
  discarded: number;
  acc: number;
  index: number[];
  memory: Record<number, number>;
  halted: boolean;
}

export function emptyStep(): StepInfo {
  return {
    flushed: false,
    flushSerial: 0,
    discardedTokens: [],
    quietDrop: [],
    event: null,
  };
}
