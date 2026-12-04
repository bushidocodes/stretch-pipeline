import { formatInsn, type Program } from "../core/isa";
import type { MachineView, TokenSnap } from "../core/types";
import type { DemoFrame } from "./demo";
import type { FlushFx } from "./fx";
import type { Glide } from "./ghosts";
import { center, moteAnchor, tokenAnchor, type Layout, type Rect } from "./layout";
import { COL, OP_COLOR, rgba } from "./theme";

export interface Scene {
  view: MachineView;
  layout: Layout;
  program: Program;
  glide: Glide;
  motes: Glide;
  fx: FlushFx;
  demo: DemoFrame | null;
  now: number;
  dtMs: number;
  compare: { stretchUs: string; ibmUs: string };
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { layout: L, view, demo, now } = scene;
  const boot = demo ? demo.boot : 1;
  ctx.clearRect(0, 0, L.w, L.h);
  room(ctx, L);
  chassis(ctx, L);
  header(ctx, L, view);
  nixies(ctx, L, view, now);
  jewels(ctx, L, view, scene.fx, boot, now);
  if (L.aspect === "wide") plateNote(ctx, L, view);

  ctx.save();
  clipRound(ctx, L.crt, 18);
  crtFill(ctx, L, now);
  wires(ctx, L, now);
  memoryBay(ctx, L, view);
  units(ctx, L, view, boot);
  tape(ctx, L, scene.program, view);
  if (boot > 0.02) {
    ctx.save();
    ctx.globalAlpha = boot;
    motes(ctx, scene);
    tokens(ctx, scene);
    ctx.restore();
  }
  if (demo?.stampAlpha) stamp(ctx, L, demo.stampAlpha);
  if (demo?.overlay) overlay(ctx, L, demo);
  else caption(ctx, L, scene);
  scanlines(ctx, L, demo);
  ctx.restore();

  bezel(ctx, L.crt);
  if (demo && demo.flash > 0) {
    ctx.fillStyle = `rgba(214, 255, 206, ${demo.flash * 0.55})`;
    ctx.fillRect(0, 0, L.w, L.h);
  } else if (scene.fx.flash > 0) {
    ctx.fillStyle = `rgba(255, 186, 140, ${scene.fx.flash * 0.45})`;
    ctx.fillRect(0, 0, L.w, L.h);
  }
  scene.fx.draw(ctx);
  vignette(ctx, L);
}

function room(ctx: CanvasRenderingContext2D, L: Layout): void {
  const g = ctx.createRadialGradient(L.w * 0.5, L.h * 0.2, 80, L.w * 0.5, L.h * 0.6, L.w * 0.7);
  g.addColorStop(0, "#1a232c");
  g.addColorStop(0.45, "#0c1014");
  g.addColorStop(1, "#05070a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);
}

function chassis(ctx: CanvasRenderingContext2D, L: Layout): void {
  const r: Rect = { x: 22, y: 16, w: L.w - 44, h: L.h - 32 };
  const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  g.addColorStop(0, "#aeb8c2");
  g.addColorStop(0.08, "#e7eef3");
  g.addColorStop(0.18, "#8d99a4");
  g.addColorStop(0.5, "#6d7882");
  g.addColorStop(0.82, "#8b969f");
  g.addColorStop(1, "#3c454d");
  round(ctx, r, 16);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  round(ctx, r, 16);
  ctx.clip();
  ctx.globalAlpha = 0.18;
  for (let y = r.y; y < r.y + r.h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? "rgba(255,255,255,0.25)" : "rgba(0,0,0,0.18)";
    ctx.fillRect(r.x, y, r.w, 1);
  }
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  round(ctx, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, 15);
  ctx.stroke();
  screw(ctx, r.x + 18, r.y + 18);
  screw(ctx, r.x + r.w - 18, r.y + 18);
  screw(ctx, r.x + 18, r.y + r.h - 18);
  screw(ctx, r.x + r.w - 18, r.y + r.h - 18);
}

function header(ctx: CanvasRenderingContext2D, L: Layout, view: MachineView): void {
  const stretch = view.mode === "stretch";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#1b242c";
  ctx.font = "500 13px 'IBM Plex Sans', sans-serif";
  ctx.fillText(stretch ? "IBM  POUGHKEEPSIE   ·   PROJECT STRETCH" : "IBM  7090   ·   NON-OVERLAPPED COMPARISON", 64, L.aspect === "wide" ? 40 : 22);
  ctx.font = "600 28px 'IBM Plex Sans', sans-serif";
  ctx.fillStyle = "#12181e";
  ctx.fillText(stretch ? "7030  INSTRUCTION LOOKAHEAD" : "7090-STYLE  ·  ONE INSTRUCTION AT A TIME", 64, L.aspect === "wide" ? 62 : 44);
}

function nixies(ctx: CanvasRenderingContext2D, L: Layout, view: MachineView, now: number): void {
  const flicker = 0.92 + Math.sin(now / 90) * 0.04;
  for (const n of L.nixies) {
    round(ctx, n.rect, 6);
    const g = ctx.createLinearGradient(n.rect.x, n.rect.y, n.rect.x, n.rect.y + n.rect.h);
    g.addColorStop(0, "#1a120c");
    g.addColorStop(1, "#070504");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#2a2118";
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 176, 58, 0.55)";
    ctx.font = "500 10px 'IBM Plex Sans', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(nixieLabel(n.key, view), n.rect.x + 8, n.rect.y + 6);
    ctx.fillStyle = rgba(COL.amber, flicker);
    ctx.font = `500 ${L.aspect === "wide" ? 26 : 18}px 'IBM Plex Mono', monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.shadowColor = COL.amber;
    ctx.shadowBlur = 12;
    ctx.fillText(nixieValue(n.key, view), n.rect.x + n.rect.w - 8, n.rect.y + n.rect.h - 6);
    ctx.shadowBlur = 0;
  }
}

function nixieLabel(key: string, view: MachineView): string {
  if (key === "clocks") return view.mode === "stretch" ? "CLOCKS  300 ns" : "CYCLES  2.18 µs";
  if (key === "ipc") return view.mode === "stretch" ? "INST / CLOCK" : "INST / CYCLE";
  if (key === "us") return "MICROSECONDS";
  return "RETIRED";
}

function nixieValue(key: string, view: MachineView): string {
  if (key === "clocks") {
    return view.mode === "stretch" ? pad(view.clocks, 5) : view.clocks.toFixed(1);
  }
  if (key === "retired") return pad(view.retired, 3);
  if (key === "ipc") return view.clocks > 0 ? view.ipc.toFixed(2) : "0.00";
  return (view.timeNs / 1000).toFixed(1);
}

function jewels(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  view: MachineView,
  fx: FlushFx,
  boot: number,
  now: number,
): void {
  const on: Record<string, number> = {
    power: boot > 0.15 ? 1 : boot / 0.15,
    ready: boot > 0.85 && !view.halted ? 1 : 0,
    iunit: view.tokens.some((t) => t.stage === "fetch" || t.stage === "buffer" || t.stage === "index") ? 1 : 0.15,
    look: view.lookaheadOccupied > 0 ? 1 : 0.12,
    arith: view.tokens.some((t) => t.stage === "exe") ? 1 : 0.12,
    predict: view.predicting ? 1 : 0.1,
    house: fx.violent ? 0.55 + Math.sin(now / 60) * 0.45 : 0.08,
  };
  const color: Record<string, string> = {
    power: "#ff4a3a",
    ready: "#7dff6a",
    iunit: "#7ee7ff",
    look: "#ffc14a",
    arith: "#ff8ad4",
    predict: "#ff5d40",
    house: "#ff2a2a",
  };
  for (const j of L.jewels) {
    const lit = (on[j.key] ?? 0) * (j.key === "power" ? 1 : boot);
    jewel(ctx, j.x, j.y, color[j.key] ?? COL.amber, lit, j.label, now + j.x);
  }
}

function jewel(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, lit: number, label: string, seed: number): void {
  const flicker = lit > 0.4 ? 0.85 + Math.sin(seed / 70) * 0.15 : 1;
  const level = Math.max(0, Math.min(1, lit * flicker));
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = "#1c2126";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#d5dee6";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = level > 0.05 ? rgba(color, 0.25 + level * 0.75) : "#2a3036";
  ctx.fill();
  if (level > 0.2) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * level;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = "#1c242c";
  ctx.font = "600 11px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 16, y + 1);
}

function plateNote(ctx: CanvasRenderingContext2D, L: Layout, view: MachineView): void {
  ctx.fillStyle = "rgba(20, 28, 34, 0.88)";
  ctx.font = "500 12px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const text =
    view.mode === "stretch"
      ? "30×6×5 FT  ·  21 kW  ·  TEACHING MODEL"
      : "2.18 µs CYCLE  ·  NO OVERLAP  ·  TEACHING MODEL";
  ctx.fillText(text, L.nixies[0].rect.x - 16, L.jewels[0].y);
}

function crtFill(ctx: CanvasRenderingContext2D, L: Layout, now: number): void {
  const { crt } = L;
  const g = ctx.createRadialGradient(crt.x + crt.w * 0.5, crt.y + crt.h * 0.4, 40, crt.x + crt.w / 2, crt.y + crt.h / 2, crt.w * 0.6);
  g.addColorStop(0, "#0a2a18");
  g.addColorStop(0.55, "#04160d");
  g.addColorStop(1, "#020a06");
  ctx.fillStyle = g;
  ctx.fillRect(crt.x, crt.y, crt.w, crt.h);
  ctx.globalAlpha = 0.04 + Math.sin(now / 400) * 0.01;
  ctx.fillStyle = "#c6ff9a";
  ctx.fillRect(crt.x, crt.y, crt.w, crt.h);
  ctx.globalAlpha = 1;
}

function memoryBay(ctx: CanvasRenderingContext2D, L: Layout, view: MachineView): void {
  plate(ctx, L.memory, "MEMORY");
  ctx.fillStyle = COL.phosphorDim;
  ctx.font = "500 13px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const label =
    view.mode === "stretch"
      ? "CORE   ·   2.1 µs CYCLE   ·   4-WAY INTERLEAVE   ·   64-BIT WORD + 8 CHECK BITS"
      : "7302 CORE STORAGE   ·   2.18 µs CYCLE   ·   ONE REFERENCE AT A TIME   ·   36-BIT WORD";
  ctx.fillText(label, L.memory.x + 16, L.memory.y + 10);
  view.banks.forEach((bank, i) => {
    const r = L.banks[i];
    const hot = bank.enabled && bank.busy;
    round(ctx, r, 8);
    ctx.fillStyle = bank.enabled ? "rgba(4, 20, 12, 0.85)" : "rgba(0, 0, 0, 0.35)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = hot ? COL.phosphor : COL.etch;
    ctx.stroke();
    if (hot) {
      ctx.shadowColor = COL.phosphor;
      ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.shadowBlur = 0;
      const glow = ctx.createRadialGradient(r.x + r.w / 2, r.y + r.h / 2, 4, r.x + r.w / 2, r.y + r.h / 2, r.w / 2);
      glow.addColorStop(0, "rgba(198,255,154,0.28)");
      glow.addColorStop(1, "rgba(198,255,154,0)");
      ctx.fillStyle = glow;
      ctx.fill();
    }
    ctx.fillStyle = bank.enabled ? COL.phosphor : "rgba(143,191,120,0.35)";
    ctx.font = "600 14px 'IBM Plex Sans', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(view.mode === "stretch" ? `BANK ${i}` : i === 0 ? "7302" : "—", r.x + 10, r.y + 8);
    ctx.font = "400 12px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COL.ivoryDim;
    if (!bank.enabled) ctx.fillText("OFF", r.x + 10, r.y + 30);
    else if (bank.busy && bank.addr != null) ctx.fillText(`${bank.kind ?? ""}  ${bank.addr}`, r.x + 10, r.y + 30);
    else ctx.fillText("IDLE", r.x + 10, r.y + 30);
    if (hot) {
      const bw = (r.w - 20) * bank.progress;
      ctx.fillStyle = COL.phosphor;
      ctx.fillRect(r.x + 10, r.y + r.h - 10, bw, 3);
    }
  });
}

function units(ctx: CanvasRenderingContext2D, L: Layout, view: MachineView, boot: number): void {
  unit(ctx, L.fetch, "FETCH", "INSTRUCTION BUFFER", boot);
  const x1 = view.index[1] ?? 0;
  unit(ctx, L.index, "INDEX", `X1  ${x1}`, boot);
  unit(ctx, L.lookahead, "LOOKAHEAD", view.mode === "stretch" ? "FOUR LEVELS" : "NOT FITTED", boot);
  unit(ctx, L.execute, "EXECUTE", `ACC  ${view.acc}`, boot);
  if (view.mode === "ibm7090") {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    round(ctx, inset(L.lookahead, 8), 8);
    ctx.fill();
    hatch(ctx, inset(L.lookahead, 8));
    ctx.fillStyle = COL.ivory;
    ctx.font = "600 18px 'IBM Plex Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("NO LOOKAHEAD", L.lookahead.x + L.lookahead.w / 2, L.lookahead.y + L.lookahead.h / 2);
    ctx.restore();
  } else {
    view.laHolds.forEach((hold, i) => {
      const r = L.laSlots[i];
      if (!r) return;
      ctx.strokeStyle = hold.speculative ? rgba(COL.danger, 0.8) : COL.etch;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(hold.resident === "here" ? [] : [4, 4]);
      round(ctx, inset(r, 4), 8);
      ctx.stroke();
      ctx.setLineDash([]);
      if (hold.resident !== "here") {
        ctx.fillStyle = COL.phosphorDim;
        ctx.font = "500 11px 'IBM Plex Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(hold.resident === "exe" ? "IN ARITH" : "STORING", r.x + r.w / 2, r.y + 8);
      }
    });
    for (let i = view.laHolds.length; i < 4; i++) {
      const r = L.laSlots[i];
      ctx.strokeStyle = "rgba(143,191,120,0.16)";
      round(ctx, inset(r, 4), 8);
      ctx.stroke();
      ctx.fillStyle = "rgba(143,191,120,0.35)";
      ctx.font = "500 12px 'IBM Plex Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`LA${i}`, r.x + r.w / 2, r.y + r.h / 2);
    }
  }
}

function unit(ctx: CanvasRenderingContext2D, r: Rect, title: string, sub: string, boot: number): void {
  plate(ctx, r, title);
  ctx.globalAlpha = 0.8 * boot + 0.2;
  ctx.fillStyle = COL.phosphorDim;
  ctx.font = "500 13px 'IBM Plex Mono', monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(sub, r.x + 12, r.y + 28);
  ctx.globalAlpha = 1;
}

function tape(ctx: CanvasRenderingContext2D, L: Layout, program: Program, view: MachineView): void {
  plate(ctx, L.tape, "INSTRUCTION STREAM");
  const pcs = tapeWindow(program, view, L.tapeCount);
  const gap = 8;
  const x0 = L.tape.x + 14;
  const w = (L.tape.w - 28 - gap * (pcs.length - 1)) / Math.max(1, pcs.length);
  const hot = new Set(view.tokens.filter((t) => !t.speculative).map((t) => t.pc));
  const spec = new Set(view.tokens.filter((t) => t.speculative).map((t) => t.pc));
  pcs.forEach((pc, i) => {
    const cell: Rect = { x: x0 + i * (w + gap), y: L.tape.y + 36, w, h: L.tape.h - 48 };
    const ins = program.instructions[pc];
    round(ctx, cell, 6);
    ctx.fillStyle = spec.has(pc) ? "rgba(80, 16, 10, 0.55)" : hot.has(pc) ? "rgba(20, 60, 30, 0.7)" : "rgba(0,0,0,0.25)";
    ctx.fill();
    ctx.strokeStyle = spec.has(pc) ? COL.danger : hot.has(pc) ? COL.phosphor : COL.etch;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "500 11px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COL.phosphorDim;
    ctx.fillText(pad(pc, 2), cell.x + 8, cell.y + 6);
    ctx.font = "600 13px 'IBM Plex Sans', sans-serif";
    ctx.fillStyle = spec.has(pc) ? "#ffb0a4" : COL.ivory;
    const label = ins ? formatInsn(ins) : "";
    ctx.fillText(fit(ctx, label, cell.w - 16), cell.x + 8, cell.y + 24);
  });
}

function wires(ctx: CanvasRenderingContext2D, L: Layout, now: number): void {
  ctx.save();
  ctx.strokeStyle = COL.etch;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 7]);
  ctx.lineDashOffset = -((now / 30) % 24);
  const busY = L.memory.y + L.memory.h + (L.fetch.y - (L.memory.y + L.memory.h)) / 2;
  ctx.beginPath();
  ctx.moveTo(L.banks[0].x + 20, busY);
  ctx.lineTo(L.banks[L.banks.length - 1].x + L.banks[L.banks.length - 1].w - 20, busY);
  ctx.stroke();
  for (const bank of L.banks) {
    const c = center(bank);
    ctx.beginPath();
    ctx.moveTo(c.x, bank.y + bank.h);
    ctx.lineTo(c.x, busY);
    ctx.stroke();
  }
  link(ctx, center(L.fetch), center(L.index));
  link(ctx, center(L.index), { x: L.lookahead.x, y: L.lookahead.y + L.lookahead.h / 2 });
  link(ctx, { x: L.lookahead.x + L.lookahead.w, y: L.lookahead.y + L.lookahead.h / 2 }, center(L.execute));
  ctx.restore();
}

function link(ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }): void {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function motes(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const pts = scene.view.motes.map((m) => ({
    id: m.id + 100000,
    ...moteAnchor(scene.layout, m.bank, m.toSlot, m.progress),
  }));
  scene.motes.sync(pts, scene.dtMs);
  for (const m of scene.view.motes) {
    const g = scene.motes.get(m.id + 100000);
    if (!g) continue;
    ctx.beginPath();
    ctx.fillStyle = m.speculative ? COL.danger : COL.amber;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.arc(g.x, g.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function tokens(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const pts = scene.view.tokens.map((t) => ({ id: t.id, ...tokenAnchor(scene.layout, t) }));
  scene.glide.sync(pts, scene.dtMs);
  for (const token of scene.view.tokens) {
    const g = scene.glide.get(token.id);
    if (!g) continue;
    const fadeBranch = token.op === "BZ" && token.stage === "exe" && scene.fx.sinceFlush > 1.6;
    const alpha = fadeBranch ? Math.max(0, 1 - (scene.fx.sinceFlush - 1.6) / 1.4) : 1;
    drawToken(ctx, g.x, g.y, token, g.scale, alpha);
  }
}

function drawToken(ctx: CanvasRenderingContext2D, x: number, y: number, token: TokenSnap, scale: number, alpha: number): void {
  const color = OP_COLOR[token.op];
  const w = 150;
  const h = 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  round(ctx, { x: -w / 2, y: -h / 2, w, h }, 10);
  ctx.fillStyle = "rgba(3, 14, 9, 0.92)";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = token.speculative ? COL.danger : color;
  ctx.stroke();
  if (token.speculative) {
    ctx.strokeStyle = rgba(color, 0.8);
    ctx.lineWidth = 1;
    round(ctx, { x: -w / 2 + 3, y: -h / 2 + 3, w: w - 6, h: h - 6 }, 8);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.font = "600 16px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(token.text, 0, token.speculative ? -6 : 1);
  if (token.speculative) {
    ctx.font = "500 10px 'IBM Plex Sans', sans-serif";
    ctx.fillStyle = "#ffb0a4";
    ctx.fillText("SPECULATIVE", 0, 12);
  }
  ctx.restore();
}

function caption(ctx: CanvasRenderingContext2D, L: Layout, scene: Scene): void {
  const cap = scene.demo?.caption;
  const alpha = scene.demo ? scene.demo.captionAlpha : 1;
  const r = scene.layout.caption;
  ctx.save();
  round(ctx, r, 10);
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fill();
  ctx.globalAlpha = alpha;
  if (cap) {
    drawCaption(ctx, r, cap.kicker, cap.title, cap.body, L.aspect);
  } else {
    const pred = scene.view.predicting ? "Predicting the branch will not be taken." : scene.view.event ?? "Idle.";
    drawCaption(
      ctx,
      r,
      scene.view.mode === "stretch" ? "STRETCH" : "7090-STYLE",
      pred,
      `Whole program · Stretch ${scene.compare.stretchUs} µs · 7090-style ${scene.compare.ibmUs} µs. Space runs · M switches machine · D plays the film.`,
      L.aspect,
    );
  }
  ctx.restore();
}

function drawCaption(ctx: CanvasRenderingContext2D, r: Rect, kicker: string, title: string, body: string, aspect: "wide" | "square"): void {
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = COL.amber;
  ctx.font = "600 13px 'IBM Plex Sans', sans-serif";
  ctx.fillText(kicker.toUpperCase(), r.x + 8, r.y + 8);
  ctx.fillStyle = COL.ivory;
  ctx.font = `600 ${aspect === "wide" ? 40 : 30}px 'IBM Plex Sans', sans-serif`;
  const titleLines = wrap(ctx, title, r.w - 16);
  titleLines.forEach((line, i) => ctx.fillText(line, r.x + 8, r.y + 32 + i * (aspect === "wide" ? 46 : 36)));
  ctx.fillStyle = "rgba(244,236,220,0.84)";
  ctx.font = `400 ${aspect === "wide" ? 24 : 18}px 'IBM Plex Sans', sans-serif`;
  const bodyY = r.y + 32 + titleLines.length * (aspect === "wide" ? 46 : 36) + 8;
  wrap(ctx, body, r.w - 16).slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, r.x + 8, bodyY + i * (aspect === "wide" ? 32 : 26));
  });
}

function stamp(ctx: CanvasRenderingContext2D, L: Layout, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(L.execute.x + L.execute.w / 2, L.execute.y - 8);
  ctx.rotate(-0.06);
  ctx.strokeStyle = COL.danger;
  ctx.lineWidth = 3;
  ctx.font = "700 28px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const text = "HOUSECLEANING";
  const w = ctx.measureText(text).width + 28;
  round(ctx, { x: -w / 2, y: -40, w, h: 44 }, 4);
  ctx.stroke();
  ctx.fillStyle = COL.danger;
  ctx.fillText(text, 0, -6);
  ctx.restore();
}

function overlay(ctx: CanvasRenderingContext2D, L: Layout, demo: DemoFrame): void {
  ctx.save();
  ctx.fillStyle = `rgba(2, 8, 5, ${demo.dim})`;
  ctx.fillRect(L.crt.x, L.crt.y, L.crt.w, L.crt.h);
  const cardW = Math.min(860, L.crt.w - 80);
  const cardH = demo.overlay === "title" ? 280 : 460;
  const card: Rect = {
    x: L.crt.x + (L.crt.w - cardW) / 2,
    y: L.crt.y + (demo.overlay === "title" ? 120 : 70),
    w: cardW,
    h: cardH,
  };
  round(ctx, card, 12);
  ctx.fillStyle = "rgba(3, 12, 8, 0.88)";
  ctx.fill();
  ctx.strokeStyle = COL.phosphor;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (demo.overlay === "title") {
    ctx.fillStyle = COL.phosphorDim;
    ctx.font = "500 16px 'IBM Plex Sans', sans-serif";
    ctx.fillText("INTERNATIONAL BUSINESS MACHINES", card.x + card.w / 2, card.y + 36);
    ctx.fillStyle = COL.ivory;
    ctx.font = "600 64px 'IBM Plex Sans', sans-serif";
    ctx.fillText("7030 STRETCH", card.x + card.w / 2, card.y + 78);
    ctx.font = "400 28px 'IBM Plex Sans', sans-serif";
    ctx.fillStyle = COL.phosphor;
    ctx.fillText("The computer that looked ahead", card.x + card.w / 2, card.y + 168);
    ctx.font = "400 18px 'IBM Plex Sans', sans-serif";
    ctx.fillStyle = COL.ivoryDim;
    ctx.fillText("1961   ·   instruction lookahead   ·   four memory banks", card.x + card.w / 2, card.y + 214);
  } else {
    ctx.fillStyle = COL.amber;
    ctx.font = "600 14px 'IBM Plex Sans', sans-serif";
    ctx.fillText("WHAT WENT WRONG", card.x + card.w / 2, card.y + 28);
    ctx.textAlign = "left";
    ctx.fillStyle = COL.ivory;
    ctx.font = "600 32px 'IBM Plex Sans', sans-serif";
    const lines = [
      "Built to be 100× a 704.",
      "On the programs that mattered, nearer 30–40×.",
      "",
      "A taken arithmetic branch emptied this pipe.",
      "In May 1961 the price was cut from",
      "$13.5 million to $7.78 million.",
    ];
    lines.forEach((line, i) => ctx.fillText(line, card.x + 48, card.y + 70 + i * 40));
    ctx.font = "500 20px 'IBM Plex Mono', monospace";
    ctx.fillStyle = COL.phosphor;
    ctx.fillText(`STRETCH  ${demo.stretchUs} µs     7090-STYLE  ${demo.ibmUs} µs`, card.x + 48, card.y + card.h - 48);
  }
  ctx.restore();
  captionBandOnly(ctx, L, demo);
}

function captionBandOnly(ctx: CanvasRenderingContext2D, L: Layout, demo: DemoFrame): void {
  ctx.save();
  round(ctx, L.caption, 10);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fill();
  ctx.globalAlpha = demo.captionAlpha;
  drawCaption(ctx, L.caption, demo.caption.kicker, demo.caption.title, demo.caption.body, L.aspect);
  ctx.restore();
}

function scanlines(ctx: CanvasRenderingContext2D, L: Layout, demo: DemoFrame | null): void {
  ctx.save();
  const heavy = demo?.phase === "flush" ? 0.22 : 0.1;
  ctx.fillStyle = `rgba(0, 0, 0, ${heavy})`;
  for (let y = L.crt.y; y < L.crt.y + L.crt.h; y += 4) ctx.fillRect(L.crt.x, y, L.crt.w, 1);
  const vg = ctx.createRadialGradient(
    L.crt.x + L.crt.w / 2,
    L.crt.y + L.crt.h / 2,
    L.crt.w * 0.2,
    L.crt.x + L.crt.w / 2,
    L.crt.y + L.crt.h / 2,
    L.crt.w * 0.62,
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(L.crt.x, L.crt.y, L.crt.w, L.crt.h);
  ctx.restore();
}

function bezel(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#1b2127";
  round(ctx, r, 18);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  round(ctx, { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 }, 22);
  ctx.stroke();
}

function vignette(ctx: CanvasRenderingContext2D, L: Layout): void {
  const g = ctx.createRadialGradient(L.w / 2, L.h / 2, L.w * 0.35, L.w / 2, L.h / 2, L.w * 0.72);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);
}

function plate(ctx: CanvasRenderingContext2D, r: Rect, title: string): void {
  round(ctx, r, 10);
  ctx.fillStyle = "rgba(2, 10, 6, 0.55)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = COL.etch;
  ctx.stroke();
  ctx.fillStyle = COL.phosphor;
  ctx.font = "600 12px 'IBM Plex Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(title, r.x + 12, r.y + 8);
}

function hatch(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.save();
  round(ctx, r, 8);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let x = r.x - r.h; x < r.x + r.w; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, r.y);
    ctx.lineTo(x + r.h, r.y + r.h);
    ctx.stroke();
  }
  ctx.restore();
}

function tapeWindow(program: Program, view: MachineView, count: number): number[] {
  const pcs = view.tokens.map((t) => t.pc);
  const focus = pcs.length ? Math.min(...pcs) : view.fetchPc;
  let start = Math.max(0, focus - 1);
  const last = program.instructions.length;
  if (start + count > last) start = Math.max(0, last - count);
  const out: number[] = [];
  for (let i = 0; i < count && start + i < last; i++) out.push(start + i);
  return out;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > max && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

function pad(n: number, w: number): string {
  const s = Math.max(0, Math.floor(n)).toString();
  return s.length >= w ? s : "0".repeat(w - s.length) + s;
}

function inset(r: Rect, n: number): Rect {
  return { x: r.x + n, y: r.y + n, w: r.w - n * 2, h: r.h - n * 2 };
}

function round(ctx: CanvasRenderingContext2D, r: Rect, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
}

function clipRound(ctx: CanvasRenderingContext2D, r: Rect, radius: number): void {
  round(ctx, r, radius);
  ctx.clip();
}

function screw(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#2c343b";
  ctx.fill();
  ctx.strokeStyle = "#c5d0d8";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 3, y);
  ctx.stroke();
}
