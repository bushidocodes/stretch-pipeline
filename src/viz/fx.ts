import { rgba } from "./theme";

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  rot: number;
  vr: number;
  text: string;
  color: string;
  kind: "token" | "spark";
  violent: boolean;
}

export interface BurstToken {
  x: number;
  y: number;
  text: string;
  color: string;
}

/** Housecleaning particles. Violent bursts are the mispredict; gentle ones are index resteers. */
export class FlushFx {
  age = 0;
  violent = false;
  private bits: Bit[] = [];
  private violentAge = 0;

  /** Seconds since the last mispredict burst. */
  get sinceFlush(): number {
    return this.violent ? this.violentAge : 0;
  }

  get flash(): number {
    if (!this.violent || this.violentAge > 0.22) return 0;
    return 1 - this.violentAge / 0.22;
  }

  get stampAlpha(): number {
    if (!this.violent) return 0;
    const t = this.violentAge;
    if (t < 0.18) return t / 0.18;
    if (t < 3.4) return 1;
    if (t < 4.4) return 1 - (t - 3.4);
    return 0;
  }

  burst(tokens: BurstToken[], violent: boolean): void {
    if (tokens.length === 0) return;
    if (violent) {
      this.violent = true;
      this.violentAge = 0;
    }
    for (const token of tokens) {
      if (violent) {
        this.bits.push({
          x: token.x,
          y: token.y,
          vx: -70 - Math.random() * 50,
          vy: -18 + Math.random() * 36,
          life: 5.4,
          age: 0,
          rot: (Math.random() - 0.5) * 0.4,
          vr: -0.35 - Math.random() * 0.4,
          text: token.text,
          color: token.color,
          kind: "token",
          violent: true,
        });
      }
      const sparks = violent ? 14 : 4;
      for (let i = 0; i < sparks; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = violent ? 30 + Math.random() * 110 : 20 + Math.random() * 40;
        this.bits.push({
          x: token.x,
          y: token.y,
          vx: Math.cos(ang) * sp + (violent ? -40 : 0),
          vy: Math.sin(ang) * sp,
          life: violent ? 1.6 + Math.random() * 2.2 : 0.35,
          age: 0,
          rot: 0,
          vr: 0,
          text: "",
          color: token.color,
          kind: "spark",
          violent,
        });
      }
    }
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    this.age += dt;
    if (this.violent) this.violentAge += dt;
    for (const b of this.bits) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 18 * dt;
      b.vx *= 1 - dt * 0.15;
      b.rot += b.vr * dt;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    if (this.violent && this.violentAge > 6 && !this.bits.some((b) => b.violent)) {
      this.violent = false;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bits) {
      const fade = 1 - b.age / b.life;
      const alpha = Math.max(0, fade);
      if (b.kind === "spark") {
        ctx.beginPath();
        ctx.fillStyle = rgba(b.color, alpha * 0.9);
        ctx.arc(b.x, b.y, b.violent ? 2.4 : 1.6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(8, 4, 4, 0.9)";
      ctx.strokeStyle = rgba(b.color, 0.95);
      ctx.lineWidth = 2;
      round(ctx, -78, -24, 156, 48, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(b.color, 0.95);
      ctx.font = "600 16px 'IBM Plex Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.text, 0, 1);
      ctx.restore();
    }
  }

  clear(): void {
    this.bits = [];
    this.violent = false;
    this.violentAge = 0;
    this.age = 0;
  }
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
