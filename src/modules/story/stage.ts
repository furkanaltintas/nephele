import { sound } from "@/modules/audio/engine";
import type { Bands } from "@/modules/audio/bands";
import { PaperRenderer, type SheetDraw } from "@/modules/paper/renderer";
import { SkyRenderer } from "@/modules/sky/renderer";
import { KINGDOMS } from "@/modules/kingdoms";
import { Journey } from "./journey";
import type { StatueId } from "@/modules/statues/scenes";
import { LAST_BEAT, sampleStory, sceneAt, sceneText, type Frame, type SceneId } from "./timeline";

export interface StageElements {
  root: HTMLElement;
  sky: HTMLCanvasElement;
  paper: HTMLCanvasElement;
  fuse: HTMLCanvasElement;
  scenes: HTMLElement[];
}

/** The single frame loop: journey + sound → timeline → sky, paper, text, fuse. */
export class Stage {
  private raf = 0;
  private last = 0;
  private clock = 0;
  private beat = 0;
  private started = false;
  private pointer: [number, number] = [0, 0];
  private aim: [number, number] = [0, 0];
  private w = 1;
  private h = 1;
  private dprCap = 1.75;
  private frames = 0;
  private spent = 0;
  private before = 0;
  private settled = false;
  private lit = 0;
  private spoken = "";
  readonly journey: Journey;
  private flash = 0;
  /** Shortest pause before the next lightning, and the moment it strikes by itself */
  private calm = 0;
  private bolt = 0;
  private abort = new AbortController();
  private observer: ResizeObserver;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");

  /** Images arrive later; until then, or if they never do, the story runs on its text. */
  private sky: SkyRenderer | null = null;
  private paper: PaperRenderer | null = null;
  private voices: readonly (readonly number[])[] = [];

  constructor(private el: StageElements) {
    const { signal } = this.abort;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(el.sky);
    addEventListener(
      "pointermove",
      (e) => {
        this.aim = [((e.clientX / innerWidth) * 2 - 1) * this.view, 1 - (e.clientY / innerHeight) * 2];
      },
      { signal, passive: true },
    );
    this.journey = new Journey(el.root);
    this.resize();
    this.beat = this.journey.goal;
  }

  private get view() {
    return this.w / this.h;
  }

  /** Returns false if the graphics card cannot draw 3D. */
  async load(): Promise<boolean> {
    // Compiling the clouds takes long; the portrait does not wait for them
    const drawn = await Promise.all([this.loadPaper(), this.loadSky()]);
    return this.abort.signal.aborted || drawn.every(Boolean);
  }

  private async loadPaper() {
    const paper = await PaperRenderer.create(this.el.paper);
    if (!paper || this.abort.signal.aborted) {
      paper?.dispose();
      return false;
    }
    this.paper = paper;
    paper.setVoices(this.voices);
    this.resize();
    await paper.load("hera", innerWidth < 720 ? "hera-sm.webp" : "hera.webp");
    this.el.root.classList.add("is-torn");
    // The gods follow later and do not hold up the first screen
    void Promise.all(KINGDOMS.filter((k) => k.form === "paper").map((k) => paper.load(k.id))).catch(console.error);
    return true;
  }

  private async loadSky() {
    const sky = await SkyRenderer.create(this.el.sky);
    if (!sky || this.abort.signal.aborted) {
      sky?.dispose();
      return false;
    }
    this.sky = sky;
    this.resize();
    this.el.root.classList.add("is-drawn");
    void sky.load("/art/hera-sm.webp").catch(console.error);
    const statues = KINGDOMS.filter((k) => k.form === "statue").map((k) => k.id as StatueId);
    void sky.loadStatues(statues).catch((e) => this.abort.signal.aborted || console.error(e));
    void sky.loadEirene("/art/eirene.webp").catch(console.error);
    const warm = () => {
      if (!this.abort.signal.aborted && !sky.warmStep()) setTimeout(warm, 20);
    };
    setTimeout(warm, 300);
    return true;
  }

  start() {
    this.started = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  setVoices(envelopes: readonly (readonly number[])[]) {
    this.voices = envelopes;
    this.paper?.setVoices(envelopes);
  }

  dispose() {
    this.abort.abort();
    this.journey.dispose();
    this.observer.disconnect();
    cancelAnimationFrame(this.raf);
    this.sky?.dispose();
    this.paper?.dispose();
  }

  private resize() {
    this.w = Math.max(1, this.el.sky.clientWidth);
    this.h = Math.max(1, this.el.sky.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, this.dprCap);
    this.sky?.resize(this.w, this.h, dpr);
    this.paper?.resize(this.w, this.h, dpr);
    const t = this.el.fuse;
    t.width = Math.round(t.clientWidth * dpr);
    t.height = Math.round(t.clientHeight * dpr);
  }

  private tick = (now: number) => {
    if (!this.started) return;
    this.raf = requestAnimationFrame(this.tick);
    // The rAF timestamp can be older than start(); time must not run backwards
    const elapsed = Math.max(0, (now - this.last) / 1000);
    const dt = Math.min(0.05, elapsed);
    this.last = now;

    this.watchSpeed(elapsed);

    const motion = this.reduced.matches ? 0 : 1;
    this.clock += dt * (motion ? 1 : 0);
    this.journey.settle(Math.min(elapsed, 0.12), !motion);
    const { goal } = this.journey;
    if (motion) {
      // The camera is heavy: it takes its time to a near target and speeds up to a far one
      const step = (goal - this.beat) * (1 - Math.exp(-Math.min(elapsed, 0.12) * 5));
      const most = Math.max(1.15, Math.abs(goal - this.beat) * 2.4) * Math.min(elapsed, 0.12);
      this.beat += Math.max(-most, Math.min(most, step));
    } else this.beat = goal;
    if (Math.abs(goal - this.beat) < 0.0004) this.beat = goal;
    for (const i of [0, 1] as const)
      this.pointer[i] += ((motion ? this.aim[i] : 0) - this.pointer[i]) * (1 - Math.exp(-dt * 4));

    const heard = sound.frame(dt);
    const bands: Bands = motion ? heard : { low: heard.low * 0.25, mid: heard.mid * 0.25, high: heard.high * 0.25, level: heard.level * 0.25 };
    const frame = sampleStory(this.beat, this.view);
    const wave = sound.waveform();
    sound.setMix(frame.wind);
    this.followFire(frame.forge * (1 - Math.min(1, frame.hera.spread)));

    const { hera } = frame;
    const grow = 1 + 0.12 * frame.sky.portrait;
    // The face in the cloud appears exactly where it was on the paper
    this.flash = Math.max(0, this.flash - dt * 3.5);
    if (motion) this.strike(frame, bands);
    this.sky?.render(
      this.clock,
      {
        ...frame.sky,
        olympus: frame.olympus,
        statue: frame.statue,
        flash: this.flash,
        portraitRect: [hera.x / 2, hera.y / 2, 0.2 * hera.scale * grow, 0.25 * hera.scale * grow],
      },
      bands,
      this.pointer,
    );

    const draws: SheetDraw[] = frame.gods.map((k) => ({ sheet: k.id, pose: k.pose }));
    draws.push({ sheet: "hera", pose: hera, forge: frame.forge, burn: frame.burn });
    this.paper?.render(draws, { time: this.clock, bands, pointer: this.pointer, motion });

    this.writeScenes(frame.night);
    this.drawFuse(wave, bands, frame.night);
  };

  /** A loud sound sets off lightning; in the sky of Zeus it also strikes now and then in silence. */
  private strike(frame: Frame, bands: Bands) {
    if (this.flash > 0 || this.clock < this.calm) return;
    const zeus = frame.statue?.id === "zeus" && frame.statue.presence > 0.9;
    if (zeus && (bands.low > 0.6 || this.clock > this.bolt)) this.flash = 1;
    else if (frame.sky.rain > 0.6 && bands.level > 0.82) this.flash = 0.5;
    else return;
    this.calm = this.clock + 1.1;
    this.bolt = this.clock + 4 + Math.random() * 5;
  }

  private followFire(closed: number) {
    const n = Math.floor(closed * 24);
    if (n > this.lit) sound.pluck(n / 24);
    this.lit = n;
  }

  private writeScenes(night: boolean) {
    this.el.scenes.forEach((node) => {
      const s = sceneText(node.dataset.scene as SceneId, this.beat);
      node.style.setProperty("--enter", s.enter.toFixed(3));
      node.style.setProperty("--leave", s.leave.toFixed(3));
      node.style.setProperty("--t", s.t.toFixed(3));
      node.classList.toggle("is-live", s.visible);
      // The buttons of a hidden scene cannot be reached with the keyboard either
      node.inert = !s.visible;
    });
    const now = sceneAt(this.beat);
    if (now.label !== this.spoken) {
      this.spoken = now.label;
      this.el.fuse.parentElement?.setAttribute("aria-valuetext", now.label);
    }
    const percent = String(Math.round((this.beat / LAST_BEAT) * 100));
    const slider = this.el.fuse.parentElement;
    if (slider && slider.getAttribute("aria-valuenow") !== percent) slider.setAttribute("aria-valuenow", percent);
    this.el.root.classList.toggle("is-night", night);
  }

  /** The burnt part of the fuse trembles with the current sound, its tip glows like an ember. */
  private drawFuse(wave: Uint8Array | null, bands: Bands, night: boolean) {
    const c = this.el.fuse;
    const g = c.getContext("2d");
    if (!g || !c.width) return;
    const { width: w, height: h } = c;
    const dpr = w / Math.max(1, c.clientWidth);
    const mid = h * 0.62;
    g.clearRect(0, 0, w, h);
    const end = Math.max(5 * dpr, Math.min(w - 5 * dpr, (this.beat / LAST_BEAT) * w));
    g.lineCap = "round";
    g.strokeStyle = night ? "rgba(231,236,228,.42)" : "rgba(30,20,38,.42)";
    g.lineWidth = 1.5 * dpr;
    g.beginPath();
    g.moveTo(end, mid);
    g.lineTo(w, mid);
    g.stroke();

    const burnt = g.createLinearGradient(Math.max(0, end - 190 * dpr), 0, end, 0);
    burnt.addColorStop(0, night ? "rgba(231,236,228,.8)" : "rgba(30,20,38,.8)");
    burnt.addColorStop(0.55, "#a92c0a");
    burnt.addColorStop(1, "#ff9a2e");
    g.strokeStyle = burnt;
    g.lineWidth = 2.5 * dpr;
    g.beginPath();
    g.moveTo(0, mid);
    for (let x = 0; x <= end; x += 3 * dpr) {
      const u = x / w;
      const v = wave ? (wave[Math.floor(u * (wave.length - 1))] - 128) / 128 : 0;
      const y = mid + v * h * (0.45 + bands.level * 0.9) * Math.min(1, (end - x) / (40 * dpr));
      g.lineTo(x, Math.min(h - dpr, Math.max(dpr, y)));
    }
    g.stroke();
    const r = (9 + bands.level * 9 + Math.sin(this.clock * 9) * 1.2) * dpr;
    const glow = g.createRadialGradient(end, mid, 0, end, mid, r);
    glow.addColorStop(0, "rgba(255,236,170,1)");
    glow.addColorStop(0.25, "rgba(255,150,40,.95)");
    glow.addColorStop(1, "rgba(220,60,10,0)");
    g.fillStyle = glow;
    g.fillRect(end - r, mid - r, r * 2, r * 2);
  }

  /**
   * Lowers the resolution when frames take too long. If that did not help, the limit comes
   * from the browser and not the GPU; it goes back to the old resolution and never tries again.
   */
  private watchSpeed(elapsed: number) {
    const { sky } = this;
    if (!sky || !this.paper || this.settled || elapsed > 0.25) return;
    this.frames++;
    this.spent += elapsed;
    if (this.frames < 90) return;
    const mean = this.spent / this.frames;
    this.frames = 0;
    this.spent = 0;
    if (this.before && mean > this.before * 0.88) {
      this.dprCap = 1.75;
      sky.quality = 0.5;
      this.settled = true;
      this.resize();
    } else if (mean > 0.026 && this.dprCap > 0.75) {
      this.before = mean;
      this.dprCap = Math.max(0.75, Math.min(this.dprCap, devicePixelRatio || 1) * 0.75);
      sky.quality = Math.max(0.3, sky.quality * 0.75);
      this.resize();
    } else this.before = 0;
  }
}
