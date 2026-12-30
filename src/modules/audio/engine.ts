import { BandLeveler, readBands, SILENCE, type Bands } from "./bands";
import { Wind, type WindMix } from "./wind";

export type SoundSource = "off" | "wind" | "mic" | "file";

export interface SoundStatus {
  source: SoundSource;
  busy: boolean;
  error: string | null;
  fileName: string | null;
}

const IDLE: SoundStatus = { source: "off", busy: false, error: null, fileName: null };

/**
 * Tek ses motoru. Kaynak ne olursa olsun (rüzgâr, mikrofon, dosya) aynı
 * çözümleyiciden geçer; gökyüzü, kâğıt ve iplik yalnızca `frame()` sonucunu okur.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private wind: Wind | null = null;
  private stream: MediaStream | null = null;
  private inputNode: AudioNode | null = null;
  private media: HTMLAudioElement | null = null;
  private freq = new Uint8Array(0);
  private wave = new Uint8Array(0);
  private leveler = new BandLeveler();
  private status: SoundStatus = IDLE;
  private listeners = new Set<() => void>();
  private raw: Bands = SILENCE;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getStatus = () => this.status;
  getServerStatus = () => IDLE;

  private set(next: Partial<SoundStatus>) {
    this.status = { ...this.status, ...next };
    this.listeners.forEach((fn) => fn());
  }

  private async ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.6;
      this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.wave = new Uint8Array(this.analyser.fftSize);
      this.wind = new Wind(this.ctx);
      this.wind.output.connect(this.ctx.destination);
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
    return { ctx: this.ctx, analyser: this.analyser!, wind: this.wind! };
  }

  private release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.media) {
      this.media.pause();
      URL.revokeObjectURL(this.media.src);
      this.media = null;
    }
    this.inputNode?.disconnect();
    this.inputNode = null;
    if (this.analyser) this.wind?.output.disconnect(this.analyser);
  }

  private safeRelease() {
    try {
      this.release();
    } catch {
      // Bağlı olmayan düğümü ayırmak hata verir; sonuç aynıdır.
    }
  }

  async use(source: SoundSource, file?: File) {
    if (this.status.busy) return;
    this.set({ busy: true, error: null });
    try {
      if (source === "off") {
        this.safeRelease();
        this.wind?.setVolume(0);
        this.set({ source: "off", fileName: null });
        return;
      }
      if (source === "mic") {
        const stream = await this.openMic();
        const { ctx, analyser, wind } = await this.ensure();
        this.safeRelease();
        wind.setVolume(0); // Hoparlör mikrofona geri dönmesin
        this.stream = stream;
        this.inputNode = ctx.createMediaStreamSource(stream);
        this.inputNode.connect(analyser);
        this.set({ source, fileName: null });
        return;
      }
      const { ctx, analyser, wind } = await this.ensure();
      if (source === "file") {
        if (!file) return;
        const media = new Audio(URL.createObjectURL(file));
        media.loop = true;
        await media.play();
        this.safeRelease();
        wind.setVolume(0);
        this.media = media;
        this.inputNode = ctx.createMediaElementSource(media);
        this.inputNode.connect(analyser);
        this.inputNode.connect(ctx.destination);
        this.set({ source, fileName: file.name });
        return;
      }
      this.safeRelease();
      wind.output.connect(analyser);
      wind.setVolume(0.55);
      this.set({ source: "wind", fileName: null });
    } catch (e) {
      this.set({ error: describe(e, source) });
    } finally {
      this.set({ busy: false });
    }
  }

  private openMic() {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotSupportedError");
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  }

  /** Karede bir kez çağrılır. */
  frame(dt: number): Bands {
    if (this.status.source === "off" || !this.analyser || !this.ctx) {
      this.raw = SILENCE;
      return this.leveler.push(SILENCE, dt);
    }
    this.analyser.getByteFrequencyData(this.freq);
    this.raw = readBands(this.freq, this.ctx.sampleRate);
    return this.leveler.push(this.raw, dt);
  }

  /** Anlık dalga biçimi, -1..1. Ses kapalıyken null. */
  waveform(): Uint8Array | null {
    if (this.status.source === "off" || !this.analyser) return null;
    this.analyser.getByteTimeDomainData(this.wave);
    return this.wave;
  }

  setMix(mix: WindMix) {
    if (this.status.source === "wind") this.wind?.setMix(mix);
  }

  pluck(step: number) {
    if (this.status.source === "wind") this.wind?.pluck(step);
  }

  async playVoice(envelope: readonly number[], base: number, seconds = 2.4) {
    const { wind } = await this.ensure();
    if (this.status.source !== "wind") {
      wind.setVolume(0.5);
      window.setTimeout(() => this.status.source !== "wind" && wind.setVolume(0), seconds * 1000 + 300);
    }
    wind.playEnvelope(envelope, base, seconds);
  }

  /**
   * Bir sesi dinler ve yalnızca şiddet eğrisi ile bant toplamlarını döndürür.
   * Ham ses hiçbir yere yazılmaz.
   */
  async capture(seconds: number, onProgress: (t: number, level: number) => void, signal: AbortSignal) {
    if (this.status.source !== "mic") await this.use("mic");
    if (this.status.source !== "mic") throw new Error(this.status.error ?? "Mikrofon açılamadı.");
    const levels: number[] = [];
    const sum = { low: 0, mid: 0, high: 0 };
    const start = performance.now();
    return new Promise<{ levels: number[]; bands: typeof sum }>((resolve, reject) => {
      const tick = () => {
        if (signal.aborted) return reject(new DOMException("", "AbortError"));
        const t = (performance.now() - start) / 1000;
        const wave = this.waveform();
        let peak = 0;
        if (wave) for (let i = 0; i < wave.length; i += 2) peak = Math.max(peak, Math.abs(wave[i] - 128) / 128);
        levels.push(peak);
        sum.low += this.raw.low;
        sum.mid += this.raw.mid;
        sum.high += this.raw.high;
        onProgress(Math.min(1, t / seconds), peak);
        if (t >= seconds) resolve({ levels, bands: sum });
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
}

function describe(e: unknown, source: SoundSource) {
  const name = e instanceof DOMException ? e.name : "";
  if (source === "mic") {
    if (name === "NotAllowedError") return "Mikrofon izni verilmedi. Adres çubuğundaki izinlerden açabilirsin.";
    if (name === "NotFoundError") return "Bağlı bir mikrofon bulunamadı.";
    if (name === "NotSupportedError") return "Bu tarayıcı mikrofona erişemiyor.";
    return "Mikrofon açılamadı. Başka bir uygulama kullanıyor olabilir.";
  }
  if (source === "file") return "Bu dosya çalınamadı. MP3, WAV ya da OGG dene.";
  return "Ses başlatılamadı. Sayfaya bir kez tıklayıp yeniden dene.";
}

export const sound = new SoundEngine();
