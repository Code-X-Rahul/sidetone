import type { Sound } from "../types";

type SinkCapableAudio = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export type MixerConfig = {
  masterVolume: number;
  monitor: boolean;
  monitorDeviceId: string;
  micDeviceId: string;
};

export type MixerCallbacks = {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
};

type ActiveSource = {
  id: number;
  soundId: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  ended: boolean;
  onEnd?: () => void;
};

const DEFAULT_CONFIG: MixerConfig = {
  masterVolume: 0.82,
  monitor: true,
  monitorDeviceId: "default",
  micDeviceId: "default",
};

export class VirtualMicMixer {
  private config: MixerConfig = { ...DEFAULT_CONFIG };
  private ctx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private soundMaster: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private monitorGain: GainNode | null = null;
  private virtualDest: MediaStreamAudioDestinationNode | null = null;
  private monitorDest: MediaStreamAudioDestinationNode | null = null;
  private virtualOut: SinkCapableAudio | null = null;
  private monitorOut: SinkCapableAudio | null = null;
  private decodeContext: OfflineAudioContext | null = null;
  private bufferCache = new Map<string, Promise<AudioBuffer>>();
  private active = new Map<number, ActiveSource>();
  private running = false;
  private nextId = 1;

  isRunning() {
    return this.running;
  }

  configure(patch: Partial<MixerConfig>) {
    this.config = { ...this.config, ...patch };
    if (this.soundMaster) {
      this.soundMaster.gain.setTargetAtTime(
        this.config.masterVolume,
        this.ctx?.currentTime ?? 0,
        0.015,
      );
    }
    if (this.monitorGain) {
      this.monitorGain.gain.setTargetAtTime(
        this.config.monitor ? 1 : 0,
        this.ctx?.currentTime ?? 0,
        0.02,
      );
    }
    if (this.monitorOut && this.monitorOut.setSinkId) {
      const target =
        this.config.monitorDeviceId === "default"
          ? "default"
          : this.config.monitorDeviceId;
      void this.monitorOut.setSinkId(target).catch(() => {});
    }
  }

  async start(virtualOutputId: string, config: MixerConfig) {
    this.stop();
    this.config = { ...config };

    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    try {
      await ctx.resume();
    } catch {
      // The context still works in most Electron builds without a gesture.
    }

    let stream: MediaStream;
    try {
      stream = await this.openMicrophone(config.micDeviceId);
    } catch (error) {
      await ctx.close().catch(() => {});
      this.ctx = null;
      throw error;
    }

    const micSource = ctx.createMediaStreamSource(stream);
    const micGain = ctx.createGain();
    micGain.gain.value = 1;

    const soundMaster = ctx.createGain();
    soundMaster.gain.value = config.masterVolume;

    const monitorGain = ctx.createGain();
    monitorGain.gain.value = config.monitor ? 1 : 0;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;

    const virtualDest = ctx.createMediaStreamDestination();
    const monitorDest = ctx.createMediaStreamDestination();

    micSource.connect(micGain);
    micGain.connect(limiter);
    soundMaster.connect(limiter);
    limiter.connect(virtualDest);
    soundMaster.connect(monitorGain);
    monitorGain.connect(monitorDest);

    const virtualOut = new Audio() as SinkCapableAudio;
    virtualOut.autoplay = true;
    virtualOut.volume = 1;
    virtualOut.srcObject = virtualDest.stream;

    try {
      if (!virtualOutputId) {
        throw new Error("No virtual audio output was selected.");
      }
      if (!virtualOut.setSinkId) {
        throw new Error("This build cannot select an audio output device.");
      }
      await virtualOut.setSinkId(virtualOutputId);
      await virtualOut.play();
    } catch (error) {
      for (const track of stream.getTracks()) track.stop();
      await ctx.close().catch(() => {});
      this.ctx = null;
      throw new Error(
        error instanceof Error && error.name === "NotFoundError"
          ? "The virtual audio device is not available yet. Refresh devices or reboot."
          : "The virtual audio device could not be opened.",
      );
    }

    const monitorOut = new Audio() as SinkCapableAudio;
    monitorOut.autoplay = true;
    monitorOut.volume = 1;
    monitorOut.srcObject = monitorDest.stream;
    if (config.monitorDeviceId !== "default" && monitorOut.setSinkId) {
      try {
        await monitorOut.setSinkId(config.monitorDeviceId);
      } catch {}
    }
    await monitorOut.play().catch(() => {});

    this.micStream = stream;
    this.micSource = micSource;
    this.micGain = micGain;
    this.soundMaster = soundMaster;
    this.limiter = limiter;
    this.monitorGain = monitorGain;
    this.virtualDest = virtualDest;
    this.monitorDest = monitorDest;
    this.virtualOut = virtualOut;
    this.monitorOut = monitorOut;
    this.running = true;
  }

  stop() {
    this.running = false;
    for (const playback of [...this.active.values()]) {
      playback.ended = true;
      playback.source.onended = null;
      try {
        playback.source.stop();
      } catch {}
      playback.source.disconnect();
      playback.gain.disconnect();
      playback.onEnd?.();
    }
    this.active.clear();

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) track.stop();
    }
    for (const node of [
      this.micSource,
      this.micGain,
      this.soundMaster,
      this.limiter,
      this.monitorGain,
      this.virtualDest,
      this.monitorDest,
    ]) {
      node?.disconnect();
    }
    if (this.virtualOut) {
      this.virtualOut.pause();
      this.virtualOut.srcObject = null;
    }
    if (this.monitorOut) {
      this.monitorOut.pause();
      this.monitorOut.srcObject = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }

    this.micStream = null;
    this.micSource = null;
    this.micGain = null;
    this.soundMaster = null;
    this.limiter = null;
    this.monitorGain = null;
    this.virtualDest = null;
    this.monitorDest = null;
    this.virtualOut = null;
    this.monitorOut = null;
    this.ctx = null;
  }

  preload(sounds: Sound[]) {
    for (const sound of sounds.slice(0, 24)) void this.bufferFor(sound);
  }

  forget(soundId: string) {
    this.bufferCache.delete(soundId);
  }

  async play(sound: Sound, callbacks: MixerCallbacks = {}) {
    if (!this.running || !this.ctx || !this.soundMaster) {
      callbacks.onError?.("Virtual mic mixing is not running.");
      return 0;
    }

    let buffer: AudioBuffer;
    try {
      buffer = await this.bufferFor(sound);
    } catch {
      callbacks.onError?.("That sound could not be decoded.");
      return 0;
    }

    if (!this.running || !this.ctx || !this.soundMaster) {
      return 0;
    }

    const id = this.nextId++;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = sound.volume;
    source.connect(gain);
    gain.connect(this.soundMaster);

    const playback: ActiveSource = {
      id,
      soundId: sound.id,
      source,
      gain,
      ended: false,
      onEnd: callbacks.onEnd,
    };
    this.active.set(id, playback);
    source.onended = () => this.finish(id);

    try {
      source.start();
      callbacks.onStart?.();
    } catch {
      this.finish(id, true);
      callbacks.onError?.("That sound could not be played.");
      return 0;
    }

    return id;
  }

  stopAll() {
    for (const id of [...this.active.keys()]) this.finish(id, true);
  }

  stopSound(soundId: string) {
    for (const playback of [...this.active.values()]) {
      if (playback.soundId === soundId) this.finish(playback.id, true);
    }
  }

  private finish(id: number, stop = false) {
    const playback = this.active.get(id);
    if (!playback || playback.ended) return;
    playback.ended = true;
    if (stop) {
      playback.source.onended = null;
      try {
        playback.source.stop();
      } catch {}
    }
    playback.source.disconnect();
    playback.gain.disconnect();
    this.active.delete(id);
    playback.onEnd?.();
  }

  private async openMicrophone(deviceId: string) {
    const base: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    };
    const attempts: MediaStreamConstraints[] = [];
    if (deviceId && deviceId !== "default") {
      attempts.push({ audio: { ...base, deviceId: { exact: deviceId } } });
    }
    attempts.push({ audio: base });
    let lastError: unknown;
    for (const constraints of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError instanceof Error && lastError.name === "NotAllowedError") {
      throw new Error(
        "Microphone access was denied. Allow Sidetone to use the microphone and try again.",
      );
    }
    throw new Error("No microphone was found. Connect one and try again.");
  }

  private bufferFor(sound: Sound) {
    const cached = this.bufferCache.get(sound.id);
    if (cached) return cached;
    if (!this.decodeContext) this.decodeContext = new OfflineAudioContext(1, 1, 48000);

    const promise = fetch(sound.url)
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load sound");
        const arrayBuffer = await response.arrayBuffer();
        return this.decodeContext!.decodeAudioData(arrayBuffer.slice(0));
      })
      .catch((error) => {
        this.bufferCache.delete(sound.id);
        throw error;
      });
    this.bufferCache.set(sound.id, promise);
    return promise;
  }
}
