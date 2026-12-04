import type { TokenSnap } from "../core/types";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface JewelSpec {
  x: number;
  y: number;
  label: string;
  key: string;
}

export interface NixieSpec {
  rect: Rect;
  label: string;
  key: "clocks" | "retired" | "ipc" | "us";
}

export interface Layout {
  aspect: "wide" | "square";
  w: number;
  h: number;
  crt: Rect;
  memory: Rect;
  banks: Rect[];
  fetch: Rect;
  index: Rect;
  lookahead: Rect;
  laSlots: Rect[];
  execute: Rect;
  tape: Rect;
  caption: Rect;
  jewels: JewelSpec[];
  nixies: NixieSpec[];
  tapeCount: number;
}

export function layoutFor(aspect: "wide" | "square"): Layout {
  return aspect === "square" ? square() : wide();
}

function wide(): Layout {
  const memory: Rect = { x: 72, y: 196, w: 1776, h: 132 };
  const fetch: Rect = { x: 72, y: 352, w: 292, h: 236 };
  const index: Rect = { x: 392, y: 352, w: 292, h: 236 };
  const lookahead: Rect = { x: 712, y: 352, w: 736, h: 236 };
  const execute: Rect = { x: 1476, y: 352, w: 372, h: 236 };
  const nixieW = 156;
  const nixieH = 70;
  const nixieY = 36;
  const keys = ["clocks", "retired", "ipc", "us"] as const;
  const labels = ["CLOCKS", "RETIRED", "IPC", "MICROSEC"];
  const nixies: NixieSpec[] = keys.map((key, i) => ({
    key,
    label: labels[i],
    rect: { x: 1148 + i * (nixieW + 10), y: nixieY, w: nixieW, h: nixieH },
  }));
  const jewelY = 128;
  const jewelLabels: [string, string][] = [
    ["PWR", "power"],
    ["READY", "ready"],
    ["I-UNIT", "iunit"],
    ["LOOK", "look"],
    ["ARITH", "arith"],
    ["PREDICT", "predict"],
    ["HOUSE", "house"],
  ];
  return {
    aspect: "wide",
    w: 1920,
    h: 1080,
    crt: { x: 48, y: 168, w: 1824, h: 876 },
    memory,
    banks: splitRow(memory, 4, 40, 12),
    fetch,
    index,
    lookahead,
    laSlots: splitRow(lookahead, 4, 40, 12),
    execute,
    tape: { x: 72, y: 608, w: 1776, h: 118 },
    caption: { x: 72, y: 742, w: 1776, h: 268 },
    jewels: jewelLabels.map(([label, key], i) => ({ x: 78 + i * 118, y: jewelY, label, key })),
    nixies,
    tapeCount: 8,
  };
}

function square(): Layout {
  const memory: Rect = { x: 36, y: 168, w: 1008, h: 108 };
  const fetch: Rect = { x: 36, y: 292, w: 492, h: 148 };
  const index: Rect = { x: 552, y: 292, w: 492, h: 148 };
  const lookahead: Rect = { x: 36, y: 456, w: 1008, h: 132 };
  const execute: Rect = { x: 36, y: 604, w: 1008, h: 108 };
  const nixieW = 118;
  const keys = ["clocks", "retired", "ipc", "us"] as const;
  const labels = ["CLOCKS", "RETIRED", "IPC", "µs"];
  const nixies: NixieSpec[] = keys.map((key, i) => ({
    key,
    label: labels[i],
    rect: { x: 560 + i * (nixieW + 6), y: 28, w: nixieW, h: 52 },
  }));
  const jewelLabels: [string, string][] = [
    ["PWR", "power"],
    ["I-UNIT", "iunit"],
    ["LOOK", "look"],
    ["ARITH", "arith"],
    ["PREDICT", "predict"],
    ["HOUSE", "house"],
  ];
  return {
    aspect: "square",
    w: 1080,
    h: 1080,
    crt: { x: 24, y: 148, w: 1032, h: 908 },
    memory,
    banks: splitRow(memory, 4, 34, 10),
    fetch,
    index,
    lookahead,
    laSlots: splitRow(lookahead, 4, 32, 8),
    execute,
    tape: { x: 36, y: 726, w: 1008, h: 78 },
    caption: { x: 36, y: 816, w: 1008, h: 220 },
    jewels: jewelLabels.map(([label, key], i) => ({ x: 40 + i * 86, y: 118, label, key })),
    nixies,
    tapeCount: 4,
  };
}

function splitRow(host: Rect, n: number, padTop: number, gap: number): Rect[] {
  const padX = 14;
  const w = (host.w - padX * 2 - gap * (n - 1)) / n;
  const y = host.y + padTop;
  const h = host.h - padTop - 12;
  return Array.from({ length: n }, (_, i) => ({
    x: host.x + padX + i * (w + gap),
    y,
    w,
    h,
  }));
}

export function center(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function tokenAnchor(layout: Layout, token: TokenSnap): { x: number; y: number } {
  switch (token.stage) {
    case "fetch":
      return lerp(center(layout.banks[token.bank] ?? layout.banks[0]), center(layout.fetch), ease(token.progress));
    case "buffer": {
      const f = layout.fetch;
      return {
        x: f.x + f.w * (0.38 + token.slot * 0.24),
        y: f.y + f.h * (0.58 + token.slot * 0.16),
      };
    }
    case "index":
      return { x: layout.index.x + layout.index.w / 2, y: layout.index.y + layout.index.h * 0.58 };
    case "la":
      return center(layout.laSlots[token.slot] ?? layout.laSlots[0]);
    case "exe":
      return { x: layout.execute.x + layout.execute.w / 2, y: layout.execute.y + layout.execute.h * 0.56 };
    case "store":
      return lerp(
        center(layout.laSlots[token.slot] ?? layout.lookahead),
        center(layout.banks[token.bank] ?? layout.banks[0]),
        ease(token.progress),
      );
    default:
      return center(layout.fetch);
  }
}

export function moteAnchor(layout: Layout, bank: number, slot: number, progress: number): { x: number; y: number } {
  return lerp(center(layout.banks[bank] ?? layout.banks[0]), center(layout.laSlots[slot] ?? layout.lookahead), ease(progress));
}

function lerp(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function ease(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
