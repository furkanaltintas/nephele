import { LAST_BEAT, restZone, sceneAt, scene, SCENES, type SceneId } from "./timeline";

/** Bir ekran boyu tekerlek hareketi kaç vuruş eder */
const WHEEL = 0.95;
const TOUCH = 1.7;
const IDLE = 0.55;

const clampBeat = (b: number) => Math.min(LAST_BEAT, Math.max(0, b));
const inside = (t: EventTarget | null, selector: string) => t instanceof Element && !!t.closest(selector);

/** Küçük ekranda içi taşan kâğıt varsa önce o kayar */
function scrolls(t: EventTarget | null, d: number) {
  const el = t instanceof Element ? t.closest(".tek-ekran") : null;
  return !!el && (d > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 0);
}

/**
 * Sayfa kaymaz; tekerlek, parmak ve tuşlar hikâyedeki yeri değiştirir.
 * Hareket durunca yer, yazının tam okunduğu en yakın durağa kendiliğinden oturur.
 */
export class Journey {
  goal = 0;
  private idle = 99;
  private dir = 1;
  private touchY: number | null = null;
  private speed = 0;
  private abort = new AbortController();

  constructor(target: HTMLElement) {
    const { signal } = this.abort;
    target.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || scrolls(e.target, e.deltaY)) return; // Yakınlaştırma tarayıcının işi
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1;
        const d = Math.max(-0.32, Math.min(0.32, ((e.deltaY || e.deltaX) * unit * WHEEL) / 800));
        this.move(d);
      },
      { signal, passive: false },
    );
    target.addEventListener(
      "touchstart",
      (e) => {
        this.touchY = e.touches.length === 1 && !inside(e.target, "input, [data-own-drag]") ? e.touches[0].clientY : null;
        this.speed = 0;
      },
      { signal, passive: true },
    );
    target.addEventListener(
      "touchmove",
      (e) => {
        if (this.touchY === null) return;
        const y = e.touches[0].clientY;
        const d = ((this.touchY - y) / innerHeight) * TOUCH;
        this.touchY = y;
        if (scrolls(e.target, d)) return;
        this.speed = this.speed * 0.6 + d * 0.4;
        this.move(d);
      },
      { signal, passive: true },
    );
    target.addEventListener(
      "touchend",
      () => {
        if (this.touchY !== null) this.move(this.speed * 9);
        this.touchY = null;
      },
      { signal, passive: true },
    );
    addEventListener("keydown", (e) => this.key(e), { signal });
    const hash = () => {
      if (location.hash !== "#ses") return;
      this.go("ocak");
      history.replaceState(history.state, "", location.pathname);
    };
    addEventListener("hashchange", hash, { signal });
    hash();
  }

  dispose() {
    this.abort.abort();
  }

  move(d: number) {
    if (!d) return;
    this.dir = Math.sign(d);
    this.idle = 0;
    this.goal = clampBeat(this.goal + d);
  }

  seek(beat: number) {
    this.dir = Math.sign(beat - this.goal) || 1;
    this.idle = 0;
    this.goal = clampBeat(beat);
  }

  go(id: SceneId) {
    const [a, b] = restZone(scene(id));
    this.goal = (a + b) / 2;
    this.idle = 99;
  }

  step(by: 1 | -1) {
    const i = SCENES.indexOf(sceneAt(this.goal));
    this.go(SCENES[Math.min(SCENES.length - 1, Math.max(0, i + by))].id);
    this.dir = by;
  }

  /** Her karede çağrılır */
  settle(dt: number, instant: boolean) {
    this.idle += dt;
    if (this.touchY !== null || this.idle < IDLE) return;
    const now = sceneAt(this.goal);
    const [lo, hi] = restZone(now);
    const i = SCENES.indexOf(now);
    let to = this.goal;
    if (this.goal < lo) to = this.dir < 0 && i > 0 ? restZone(SCENES[i - 1])[1] : lo;
    else if (this.goal > hi) to = this.dir > 0 && i < SCENES.length - 1 ? restZone(SCENES[i + 1])[0] : hi;
    const d = to - this.goal;
    if (d) this.goal = instant || Math.abs(d) < 0.002 ? to : this.goal + d * (1 - Math.exp(-dt * 3.2));
  }

  private key(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || inside(e.target, "input, textarea")) return;
    const onControl = inside(e.target, "button, a");
    const act: Record<string, () => void> = {
      ArrowDown: () => this.step(1),
      ArrowRight: () => this.step(1),
      PageDown: () => this.step(1),
      ArrowUp: () => this.step(-1),
      ArrowLeft: () => this.step(-1),
      PageUp: () => this.step(-1),
      Home: () => this.go("acilis"),
      End: () => this.go("ocak"),
    };
    if (!onControl) act[" "] = () => this.step(e.shiftKey ? -1 : 1);
    const fn = act[e.key];
    if (!fn) return;
    e.preventDefault();
    fn();
  }
}
