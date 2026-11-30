import type { Sound } from "../types";

type SinkCapableAudio = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

type ActivePlayback = {
  id: number;
  soundId: string;
  volume: number;
  elements: SinkCapableAudio[];
  remaining: number;
  ended: boolean;
  onEnd?: () => void;
};

export type AudioConfig = {
  masterVolume: number;
  outputDeviceId: string;
  monitorDeviceId: string;
  voiceSinkId: string | null;
  voiceChat: boolean;
  monitor: boolean;
};

export type PlayCallbacks = {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
};

let nextPlaybackId = 1;

export class SoundEngine {
  private config: AudioConfig = {
    masterVolume: 0.82,
    outputDeviceId: "default",
    monitorDeviceId: "default",
    voiceSinkId: null,
    voiceChat: false,
    monitor: true,
  };

  private sourceCache = new Map<string, Promise<string>>();
  private objectUrls = new Set<string>();
  private active = new Map<number, ActivePlayback>();
  private lastSinkWarning = 0;

  configure(config: Partial<AudioConfig>) {
    this.config = { ...this.config, ...config };
    for (const playback of this.active.values()) {
      const volume = Math.min(1, this.config.masterVolume * playback.volume);
      for (const element of playback.elements) element.volume = volume;
    }
  }

  preload(sounds: Sound[]) {
    // Warm the first screen without holding an entire large library in memory.
    for (const sound of sounds.slice(0, 24)) void this.sourceFor(sound);
  }

  forget(id: string) {
    const cached = this.sourceCache.get(id);
    if (cached) {
      cached.then((url) => {
        if (url.startsWith("blob:")) {
          URL.revokeObjectURL(url);
          this.objectUrls.delete(url);
        }
      });
    }
    this.sourceCache.delete(id);
  }

  async play(sound: Sound, callbacks: PlayCallbacks = {}) {
    const playbackId = nextPlaybackId++;
    let source = sound.url;
    try {
      source = await this.sourceFor(sound);
    } catch {
      // Fall back to the original URL and let the media element surface failure.
    }

    const volume = Math.min(1, this.config.masterVolume * sound.volume);
    const elements: SinkCapableAudio[] = [];

    const mainTarget =
      this.config.voiceChat && this.config.voiceSinkId
        ? this.config.voiceSinkId
        : this.config.outputDeviceId !== "default"
          ? this.config.outputDeviceId
          : undefined;

    let startNotified = false;
    let errorNotified = false;
    const notifyStart = () => {
      if (startNotified) return;
      startNotified = true;
      callbacks.onStart?.();
    };
    const notifyError = (message: string) => {
      if (errorNotified) return;
      errorNotified = true;
      callbacks.onError?.(message);
    };

    if (this.config.voiceChat && !this.config.voiceSinkId) {
      const now = Date.now();
      if (now - this.lastSinkWarning > 8000) {
        this.lastSinkWarning = now;
        notifyError(
          "The Sidetone Bus output was not found. Playing locally instead.",
        );
      }
    }

    const mainElement = this.createElement(source, volume);
    elements.push(mainElement);
    if (mainTarget) {
      try {
        await mainElement.setSinkId?.(mainTarget);
      } catch {
        // Keep the default output rather than dropping the sound entirely.
      }
    }

    if (
      this.config.voiceChat &&
      this.config.voiceSinkId &&
      this.config.monitor
    ) {
      const monitor = this.createElement(source, volume);
      elements.push(monitor);
      if (this.config.monitorDeviceId !== "default") {
        try {
          await monitor.setSinkId?.(this.config.monitorDeviceId);
        } catch {}
      }
    }

    const playback: ActivePlayback = {
      id: playbackId,
      soundId: sound.id,
      volume: sound.volume,
      elements,
      remaining: elements.length,
      ended: false,
      onEnd: callbacks.onEnd,
    };
    this.active.set(playbackId, playback);

    for (const element of elements) {
      element.addEventListener(
        "ended",
        () => this.oneEnded(playbackId),
        { once: true },
      );
      element.addEventListener(
        "error",
        () => {
          notifyError("That sound could not be decoded.");
          this.oneEnded(playbackId);
        },
        { once: true },
      );
    }

    notifyStart();
    await Promise.all(
      elements.map(async (element) => {
        try {
          await element.play();
        } catch (error) {
          this.oneEnded(playbackId);
          if (error instanceof Error && error.name !== "AbortError") {
            notifyError(
              "Playback was blocked. Click the app once and try again.",
            );
          }
        }
      }),
    );

    return playbackId;
  }

  stopAll() {
    for (const playback of [...this.active.values()]) {
      for (const element of playback.elements) {
        element.pause();
        element.currentTime = 0;
      }
      this.finish(playback.id);
    }
  }

  stopSound(soundId: string) {
    for (const playback of [...this.active.values()]) {
      if (playback.soundId === soundId) this.stopPlayback(playback.id);
    }
  }

  stopPlayback(id: number) {
    const playback = this.active.get(id);
    if (!playback) return;
    for (const element of playback.elements) {
      element.pause();
      element.currentTime = 0;
    }
    this.finish(id);
  }

  activeCount() {
    return this.active.size;
  }

  private createElement(source: string, volume: number): SinkCapableAudio {
    const element = new Audio(source) as SinkCapableAudio;
    element.preload = "auto";
    element.volume = volume;
    element.preservesPitch = true;
    return element;
  }

  private oneEnded(playbackId: number) {
    const playback = this.active.get(playbackId);
    if (!playback || playback.ended) return;
    playback.remaining -= 1;
    if (playback.remaining <= 0) this.finish(playbackId);
  }

  private finish(playbackId: number) {
    const playback = this.active.get(playbackId);
    if (!playback || playback.ended) return;
    playback.ended = true;
    this.active.delete(playbackId);
    playback.onEnd?.();
  }

  private sourceFor(sound: Sound): Promise<string> {
    const existing = this.sourceCache.get(sound.id);
    if (existing) return existing;
    const promise = fetch(sound.url)
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load sound");
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        this.objectUrls.add(objectUrl);
        return objectUrl;
      })
      .catch(() => sound.url);
    this.sourceCache.set(sound.id, promise);
    return promise;
  }
}

export async function analyzeAudio(
  url: string,
  bars = 72,
): Promise<{ duration: number; peaks: number[] }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not fetch audio");
  const arrayBuffer = await response.arrayBuffer();
  const context = new OfflineAudioContext(1, 1, 48000);
  const buffer = await context.decodeAudioData(arrayBuffer.slice(0));
  const channels = Math.min(2, buffer.numberOfChannels);
  const length = buffer.length;
  const step = Math.max(1, Math.floor(length / bars));
  const peaks: number[] = [];

  for (let index = 0; index < bars; index += 1) {
    const start = index * step;
    const end = Math.min(length, start + step);
    let peak = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let sample = start; sample < end; sample += 1) {
        const value = Math.abs(data[sample]);
        if (value > peak) peak = value;
      }
    }
    peaks.push(peak);
  }

  const max = Math.max(...peaks, 0.001);
  return {
    duration: Math.round(buffer.duration * 100) / 100,
    peaks: peaks.map((peak) =>
      Math.max(0.04, Math.pow(Math.min(1, peak / max), 0.62)),
    ),
  };
}
