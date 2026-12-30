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
 * The only sound engine. Whatever the source (wind, microphone, file), it goes through
 * the same analyser; sky, paper and fuse only read the result of `frame()`.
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
      // Disconnecting a node that is not connected throws; the outcome is the same.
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
        wind.setVolume(0); // Keep the speakers from feeding back into the microphone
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

  /** Called once per frame. */
  frame(dt: number): Bands {
    if (this.status.source === "off" || !this.analyser || !this.ctx) return this.leveler.push(SILENCE, dt);
    this.analyser.getByteFrequencyData(this.freq);
    return this.leveler.push(readBands(this.freq, this.ctx.sampleRate), dt);
  }

  /** Current waveform, -1..1. null while sound is off. */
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
}

function describe(e: unknown, source: SoundSource) {
  const name = e instanceof DOMException ? e.name : "";
  if (source === "mic") {
    if (name === "NotAllowedError") return "Microphone access was denied. You can allow it from the address bar.";
    if (name === "NotFoundError") return "No microphone is connected.";
    if (name === "NotSupportedError") return "This browser cannot use the microphone.";
    return "The microphone did not open. Another app may be using it.";
  }
  if (source === "file") return "This file did not play. Try MP3, WAV or OGG.";
  return "Sound did not start. Click the page once and try again.";
}

export const sound = new SoundEngine();
