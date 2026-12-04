import type { Op } from "../core/isa";

export const COL = {
  void: "#05070a",
  ivory: "#f4ecdc",
  ivoryDim: "rgba(244,236,220,0.72)",
  amber: "#ffb03a",
  phosphor: "#c6ff9a",
  phosphorDim: "#8fbf78",
  crt: "#03140c",
  crtLift: "#072616",
  etch: "rgba(176, 220, 170, 0.28)",
  danger: "#ff5a3c",
  metalEdge: "#d5dee6",
  ink: "#101418",
};

export const OP_COLOR: Record<Op, string> = {
  LOAD: "#7ee7ff",
  FADD: "#ffc14a",
  FMUL: "#ff8ad4",
  STORE: "#8dffb0",
  LIX: "#d5dbff",
  BCT: "#a9c0ff",
  BZ: "#ff5d40",
  NOP: "#d0d0d0",
  HALT: "#f4f4f4",
};

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}
