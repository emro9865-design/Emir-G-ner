/**
 * Browser Web Audio helpers for Gemini Live API:
 * - 16kHz mono Int16 PCM capture with base64 encoding
 * - 24kHz mono Int16 PCM gapless scheduled playback
 * - Analyser amplitude sampling for the reactive neural core
 */

export function float32ToBase64Pcm16(input: Float32Array): string {
  const bytes = new Uint8Array(input.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.length / 2);
  const output = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    output[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return output;
}

export class PcmAudioPlayer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: 24000 });
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.72;
      this.analyser.connect(this.ctx.destination);
      this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playPcmChunk(base64Pcm: string): void {
    const ctx = this.ensureContext();
    const samples = base64Pcm16ToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples.slice(), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (this.analyser) {
      source.connect(this.analyser);
    } else {
      source.connect(ctx.destination);
    }

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(source);
    this.onSpeakingChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false);
      }
    };
    source.start(startAt);
  }

  async playWavBase64(base64Wav: string): Promise<void> {
    const ctx = this.ensureContext();
    const binary = atob(base64Wav);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    if (this.analyser) {
      source.connect(this.analyser);
    } else {
      source.connect(ctx.destination);
    }
    this.stopAll();
    this.activeSources.add(source);
    this.onSpeakingChange?.(true);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false);
      }
    };
    source.start();
  }

  stopAll(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
    this.onSpeakingChange?.(false);
  }

  getEnergy(): number {
    if (!this.analyser || this.activeSources.size === 0) return 0;
    this.analyser.getByteFrequencyData(this.dataArray);
    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      sum += this.dataArray[i];
    }
    return Math.min(1, sum / (this.dataArray.length * 140));
  }

  getSpectrum(bars = 32): number[] {
    if (!this.analyser || this.activeSources.size === 0) {
      return Array(bars).fill(0);
    }
    this.analyser.getByteFrequencyData(this.dataArray);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(this.dataArray.length / bars));
    for (let i = 0; i < bars; i++) {
      const idx = Math.min(this.dataArray.length - 1, i * step);
      out.push(this.dataArray[idx] / 255);
    }
    return out;
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.analyser = null;
    }
  }
}

export class MicStreamer {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));
  private muted = false;

  async start(onPcmBase64: (base64: string) => void): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.ctx = new AudioContext({ sampleRate: 16000 });
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.72;
    this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    // ScriptProcessor is broadly supported across headless & desktop Chromium without worklet bundling
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1);
    this.source.connect(this.analyser);
    this.source.connect(this.processor);
    this.processor.connect(this.ctx.destination);

    this.processor.onaudioprocess = (event) => {
      if (this.muted) return;
      const pcm = event.inputBuffer.getChannelData(0);
      onPcmBase64(float32ToBase64Pcm16(pcm));
    };
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getEnergy(): number {
    if (!this.analyser || this.muted) return 0;
    this.analyser.getByteFrequencyData(this.dataArray);
    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      sum += this.dataArray[i];
    }
    return Math.min(1, sum / (this.dataArray.length * 130));
  }

  stop(): void {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.analyser = null;
    }
  }
}

/**
 * Subtle Apple-minimal crystalline Web Audio chimes for background timers,
 * alarms, and focus completion (zero external audio assets).
 */
export function playChime(kind: 'timer' | 'alarm' | 'focus' = 'timer'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const sequences: Record<typeof kind, Array<{ freq: number; delay: number; dur: number; gain: number }>> = {
      timer: [
        { freq: 587.33, delay: 0, dur: 0.32, gain: 0.12 },
        { freq: 880, delay: 0.18, dur: 0.45, gain: 0.1 },
      ],
      alarm: [
        { freq: 659.25, delay: 0, dur: 0.25, gain: 0.14 },
        { freq: 987.77, delay: 0.16, dur: 0.28, gain: 0.12 },
        { freq: 659.25, delay: 0.42, dur: 0.25, gain: 0.14 },
        { freq: 987.77, delay: 0.58, dur: 0.5, gain: 0.12 },
      ],
      focus: [
        { freq: 440, delay: 0, dur: 0.65, gain: 0.09 },
        { freq: 659.25, delay: 0.22, dur: 0.75, gain: 0.08 },
      ],
    };

    const notes = sequences[kind];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.04);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Ignore audio context autoplay blocks
  }
}

