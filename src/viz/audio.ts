/** Optional console hum and a falling tone on housecleaning. Muted until the operator asks. */
export class ConsoleAudio {
  muted = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && !this.ctx) return;
    this.ensure();
    const now = this.ctx!.currentTime;
    const gain = this.master!.gain;
    gain.cancelScheduledValues(now);
    gain.linearRampToValueAtTime(muted ? 0 : 0.85, now + 0.06);
    if (!muted && this.ctx!.state === "suspended") void this.ctx!.resume();
  }

  flush(): void {
    if (this.muted) return;
    this.ensure();
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(196, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.85);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(gain).connect(this.master!);
    osc.start(now);
    osc.stop(now + 0.95);
    this.click(0.04);
  }

  click(level = 0.03): void {
    if (this.muted) return;
    this.ensure();
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * 0.03);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(this.master!);
    src.start(now);
  }

  private ensure(): void {
    if (this.ctx) return;
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const hum = ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 58;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.012;
    hum.connect(humGain).connect(master);
    hum.start();
    this.ctx = ctx;
    this.master = master;
  }
}
