/**
 * Published timings used by the model. Citations live in docs/HISTORY.md.
 *
 * Stretch index / lookahead clock: 300 ns.
 * Core cycle: 2.1 µs = 7 clocks. Floating add: 1.5 µs = 5 clocks.
 * Floating multiply: 2.7 µs = 9 clocks.
 * IBM 7090 basic cycle: 2.18 µs. Fixed-point add / logical: 4.4 µs.
 * 7090 floating add: 14.0 µs. Floating multiply: 24.0 µs.
 */

export const STRETCH_CLOCK_NS = 300;
export const STRETCH_MEMORY_NS = 2100;
export const STRETCH_FP_ADD_NS = 1500;
export const STRETCH_FP_MUL_NS = 2700;
export const STRETCH_LOOKAHEAD_LEVELS = 4;
export const STRETCH_BANKS = 4;
export const STRETCH_BUFFER_SLOTS = 2;

export const MEM_TICKS = STRETCH_MEMORY_NS / STRETCH_CLOCK_NS;
export const FADD_TICKS = STRETCH_FP_ADD_NS / STRETCH_CLOCK_NS;
export const FMUL_TICKS = STRETCH_FP_MUL_NS / STRETCH_CLOCK_NS;

/** Operand delivery into the accumulator once the word has arrived. Not a published figure. */
export const LOAD_TICKS = 1;
/** Arithmetic-branch resolution once the indicator is known. Not a published figure. */
export const BRANCH_TICKS = 1;

export const IBM7090_CYCLE_NS = 2180;
export const IBM7090_FIXED_NS = 4400;
export const IBM7090_FP_ADD_NS = 14000;
export const IBM7090_FP_MUL_NS = 24000;

export function bankOf(addr: number): number {
  return ((addr % STRETCH_BANKS) + STRETCH_BANKS) % STRETCH_BANKS;
}
