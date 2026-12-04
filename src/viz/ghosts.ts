export class Glide {
  private map = new Map<number, { x: number; y: number; scale: number }>();

  sync(points: { id: number; x: number; y: number }[], dtMs: number): void {
    const k = 1 - Math.exp(-dtMs / 68);
    const seen = new Set<number>();
    for (const p of points) {
      seen.add(p.id);
      const g = this.map.get(p.id);
      if (!g) {
        this.map.set(p.id, { x: p.x, y: p.y, scale: 0.35 });
      } else {
        g.x += (p.x - g.x) * k;
        g.y += (p.y - g.y) * k;
        g.scale += (1 - g.scale) * k;
      }
    }
    for (const id of this.map.keys()) {
      if (!seen.has(id)) this.map.delete(id);
    }
  }

  get(id: number): { x: number; y: number; scale: number } | undefined {
    return this.map.get(id);
  }

  clear(): void {
    this.map.clear();
  }
}
