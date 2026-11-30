import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { AnimatePresence } from "motion/react";
import { Plus, Waveform } from "@phosphor-icons/react";
import type {
  LibraryFilter,
  RoutingStatus,
  Settings,
  ShortcutConflict,
  ShortcutMode,
  ShortcutState,
  Sound,
} from "./types";
import { getBridge, isDesktop } from "./lib/bridge";
import { SoundEngine, analyzeAudio } from "./lib/audio";
import { VirtualMicMixer } from "./lib/mixer";
import {
  formatClock,
  pluralize,
} from "./lib/format";
import {
  isTypingTarget,
  matchesLocalHotkey,
  modifiersMatch,
} from "./lib/hotkeys";
import { Sidebar } from "./components/Sidebar";
import { Titlebar } from "./components/Titlebar";
import { SoundCard } from "./components/SoundCard";
import { TransportBar } from "./components/TransportBar";
import { EditSoundModal } from "./components/EditSoundModal";
import { SettingsModal } from "./components/SettingsModal";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { ConfirmDeleteModal } from "./components/ConfirmDeleteModal";
import { ContextMenu } from "./components/ContextMenu";
import { ToastStack, type ToastItem, type ToastTone } from "./components/ToastStack";
import { DropOverlay } from "./components/DropOverlay";
import { RoutingBanner } from "./components/RoutingBanner";
import { ShortcutModeModal } from "./components/ShortcutModeModal";

const bridge = getBridge();
const platform = bridge.platform;
const isLinux = platform === "linux";
const usesAppMixer =
  platform === "darwin" ||
  platform === "win32" ||
  Boolean(bridge.forceAppMixer);

const initialSettings: Settings = {
  masterVolume: 0.82,
  outputDeviceId: "default",
  monitorDeviceId: "default",
  voiceDeviceId: "",
  micDeviceId: "default",
  monitor: true,
  voiceChat: false,
  micSource: "",
  shortcutMode: null,
  reduceMotion: false,
};

type SortKey = "library" | "recent" | "plays" | "name";
type ModalState =
  | { type: "edit"; id: string }
  | { type: "settings" }
  | { type: "shortcuts" }
  | { type: "delete"; id: string }
  | null;

type ContextState = {
  sound: Sound;
  x: number;
  y: number;
};

function findSinkDevice(devices: MediaDeviceInfo[]) {
  return devices.find(
    (device) =>
      device.kind === "audiooutput" && /sidetone/i.test(device.label),
  );
}

function findVirtualDevices(devices: MediaDeviceInfo[], platformId: string) {
  const outputs = devices.filter(
    (device) => device.kind === "audiooutput" && device.label,
  );
  const inputs = devices.filter(
    (device) => device.kind === "audioinput" && device.label,
  );

  if (platformId === "darwin") {
    return {
      output: outputs.find((device) => /blackhole/i.test(device.label)),
      input: inputs.find((device) => /blackhole/i.test(device.label)),
    };
  }
  if (platformId === "win32") {
    return {
      output: outputs.find((device) =>
        /CABLE Input|VoiceMeeter Input/i.test(device.label),
      ),
      input: inputs.find((device) =>
        /CABLE Output|VoiceMeeter Output/i.test(device.label),
      ),
    };
  }
  return {
    output: findSinkDevice(devices),
    input: devices.find(
      (device) =>
        device.kind === "audioinput" && /sidetone.*monitor/i.test(device.label),
    ),
  };
}

export default function App() {
  const [sounds, setSounds] = useState<Sound[]>([]);
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [conflicts, setConflicts] = useState<ShortcutConflict[]>([]);
  const [shortcutState, setShortcutState] = useState<ShortcutState | null>(null);
  const [shortcutBusy, setShortcutBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>({ kind: "all" });
  const [sort, setSort] = useState<SortKey>("library");
  const [routing, setRouting] = useState<RoutingStatus | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [selectedSource, setSelectedSource] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [voiceSinkId, setVoiceSinkId] = useState<string | null>(null);
  const [playingCounts, setPlayingCounts] = useState<Record<string, number>>(
    {},
  );
  const playingRef = useRef<Record<string, number>>({});
  const [playTokens, setPlayTokens] = useState<Record<string, number>>({});
  const [nowPlaying, setNowPlaying] = useState<Sound | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [contextMenu, setContextMenu] = useState<ContextState | null>(null);
  const [dragging, setDragging] = useState(false);

  const engineRef = useRef<SoundEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SoundEngine();
  const mixerRef = useRef<VirtualMicMixer | null>(null);
  if (!mixerRef.current) mixerRef.current = new VirtualMicMixer();

  const soundsRef = useRef<Sound[]>([]);
  const settingsRef = useRef<Settings>(initialSettings);
  const routingRef = useRef<RoutingStatus | null>(null);
  const devicesRef = useRef<MediaDeviceInfo[]>([]);
  const shortcutStateRef = useRef<ShortcutState | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const toastTimers = useRef<Map<number, number>>(new Map());
  const settingsTimer = useRef<number | null>(null);

  useEffect(() => {
    soundsRef.current = sounds;
  }, [sounds]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    routingRef.current = routing;
  }, [routing]);

  useEffect(() => {
    shortcutStateRef.current = shortcutState;
  }, [shortcutState]);

  useEffect(() => {
    devicesRef.current = devices;
  }, [devices]);

  useEffect(() => {
    playingRef.current = playingCounts;
  }, [playingCounts]);

  const pushToast = useCallback(
    (input: {
      title: string;
      message?: string;
      tone?: ToastTone;
      duration?: number;
    }) => {
      const id = Date.now() + Math.floor(Math.random() * 10000);
      const item: ToastItem = {
        id,
        title: input.title,
        message: input.message,
        tone: input.tone ?? "info",
      };
      setToasts((previous) => [...previous.slice(-2), item]);
      const timer = window.setTimeout(
        () => {
          setToasts((previous) => previous.filter((toast) => toast.id !== id));
          toastTimers.current.delete(id);
        },
        input.duration ?? 5200,
      );
      toastTimers.current.set(id, timer);
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimers.current.get(id);
    if (timer) window.clearTimeout(timer);
    toastTimers.current.delete(id);
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const syncGnomeShortcuts = useCallback(async () => {
    if (!shortcutStateRef.current?.gnomeInstalled) return;
    const result = await bridge.installGnomeShortcuts();
    if (result.ok) {
      setShortcutState(result.state);
    } else {
      pushToast({
        title: "Could not update GNOME shortcut",
        message:
          result.message ||
          "GNOME rejected the new key combination. Try a different shortcut.",
        tone: "warn",
        duration: 7000,
      });
    }
  }, [pushToast]);

  const installGnomeShortcuts = useCallback(async () => {
    setShortcutBusy(true);
    const result = await bridge.installGnomeShortcuts();
    setShortcutState(result.state);
    setShortcutBusy(false);
    if (result.ok) {
      pushToast({
        title: "GNOME shortcuts installed",
        message:
          "They now live under Settings > Keyboard > Custom Shortcuts. Keep Sidetone running so they can fire.",
        tone: "success",
        duration: 7000,
      });
    } else {
      pushToast({
        title: "Could not install GNOME shortcuts",
        message: result.message || "GNOME rejected the keybindings.",
        tone: "error",
      });
    }
  }, [pushToast]);

  const removeGnomeShortcuts = useCallback(async () => {
    setShortcutBusy(true);
    const result = await bridge.removeGnomeShortcuts();
    setShortcutState(result.state);
    setShortcutBusy(false);
    if (result.ok) {
      pushToast({
        title: "GNOME shortcuts removed",
        message: "Sidetone's entries are gone from GNOME custom shortcuts.",
        tone: "info",
      });
    } else {
      pushToast({
        title: "Could not remove GNOME shortcuts",
        message: result.message || "GNOME rejected the change.",
        tone: "error",
      });
    }
  }, [pushToast]);

  const patchSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(() => {
      void bridge.saveSettings(next);
    }, 220);
  }, []);

  const chooseShortcutMode = useCallback(
    (mode: ShortcutMode) => {
      patchSettings({ shortcutMode: mode });
      if (mode === "hold") {
        pushToast({
          title: "Hold mode is on",
          message:
            "Hold works while Sidetone is focused. Use Toggle if you want system-wide start and stop.",
          tone: "info",
          duration: 7000,
        });
      } else if (mode === "toggle") {
        pushToast({
          title: "Toggle mode is on",
          message: "Press a shortcut to start. Press it again to stop.",
          tone: "success",
        });
      }
    },
    [patchSettings, pushToast],
  );

  useEffect(() => {
    return () => {
      if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
    };
  }, []);

  const refreshDevices = useCallback(async (requestPermission = false) => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    if (requestPermission) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        for (const track of stream.getTracks()) track.stop();
      } catch {
        // Device labels may stay hidden; playback still works on the default.
      }
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const analyzeSound = useCallback(async (sound: Sound) => {
    try {
      const analysis = await analyzeAudio(sound.url);
      setSounds((previous) =>
        previous.map((item) =>
          item.id === sound.id
            ? { ...item, duration: analysis.duration, peaks: analysis.peaks }
            : item,
        ),
      );
      await bridge.saveAnalysis({
        id: sound.id,
        duration: analysis.duration,
        peaks: analysis.peaks,
      });
    } catch {
      // Keep the generated fallback waveform when decoding is not possible.
    }
  }, []);

  const startAppMixer = useCallback(
    async (outputId?: string, list?: MediaDeviceInfo[]) => {
      const mixer = mixerRef.current;
      if (!mixer) throw new Error("The virtual mic mixer is not available.");
      const available = list ?? (await refreshDevices(true));
      const virtual = findVirtualDevices(available, platform);
      const id =
        outputId ||
        virtual.output?.deviceId ||
        settingsRef.current.voiceDeviceId;
      if (!id) {
        throw new Error(
          "The virtual audio device was not found. Install it, refresh devices, or reboot.",
        );
      }
      const current = settingsRef.current;
      await mixer.start(id, {
        masterVolume: current.masterVolume,
        monitor: current.monitor,
        monitorDeviceId: current.monitorDeviceId,
        micDeviceId: current.micDeviceId,
      });
      mixer.preload(soundsRef.current);
      setVoiceSinkId(id);
      patchSettings({ voiceDeviceId: id });
      return {
        outputId: id,
        inputLabel:
          virtual.input?.label ||
          routingRef.current?.virtualInputLabel ||
          "the virtual input",
      };
    },
    [patchSettings, refreshDevices],
  );

  const playSound = useCallback(
    (sound: Sound) => {
      const callbacks = {
        onStart: () => {
          setNowPlaying(sound);
          setPlayingCounts((previous) => ({
            ...previous,
            [sound.id]: (previous[sound.id] ?? 0) + 1,
          }));
          setPlayTokens((previous) => ({
            ...previous,
            [sound.id]: (previous[sound.id] ?? 0) + 1,
          }));
          setSounds((previous) =>
            previous.map((item) =>
              item.id === sound.id
                ? {
                    ...item,
                    lastPlayed: Date.now(),
                    plays: item.plays + 1,
                  }
                : item,
            ),
          );
          void bridge.markPlayed(sound.id);
        },
        onEnd: () => {
          setPlayingCounts((previous) => {
            const current = previous[sound.id] ?? 0;
            if (current <= 1) {
              const next = { ...previous };
              delete next[sound.id];
              return next;
            }
            return { ...previous, [sound.id]: current - 1 };
          });
        },
        onError: (message: string) => {
          pushToast({
            title: "Playback issue",
            message,
            tone: "warn",
          });
        },
      };

      if (
        usesAppMixer &&
        settingsRef.current.voiceChat &&
        mixerRef.current?.isRunning()
      ) {
        void mixerRef.current.play(sound, callbacks);
      } else {
        void engineRef.current?.play(sound, callbacks);
      }
    },
    [pushToast],
  );

  const stopAll = useCallback(() => {
    engineRef.current?.stopAll();
    mixerRef.current?.stopAll();
    setPlayingCounts({});
  }, []);

  const stopSound = useCallback((soundId: string) => {
    engineRef.current?.stopSound(soundId);
    mixerRef.current?.stopSound(soundId);
  }, []);

  const handleShortcut = useCallback(
    (soundId: string) => {
      const sound = soundsRef.current.find((item) => item.id === soundId);
      if (!sound) return;
      if (
        settingsRef.current.shortcutMode === "toggle" &&
        (playingRef.current[soundId] ?? 0) > 0
      ) {
        stopSound(soundId);
        return;
      }
      playSound(sound);
    },
    [playSound, stopSound],
  );

  useEffect(() => {
    let alive = true;

    const bootstrap = async () => {
      try {
        const data = await bridge.loadLibrary();
        if (!alive) return;
        soundsRef.current = data.sounds;
        settingsRef.current = data.settings;
        setSounds(data.sounds);
        setSettings(data.settings);
        setConflicts(data.conflicts ?? []);
        setLoading(false);
        engineRef.current?.preload(data.sounds);
        engineRef.current?.configure({
          masterVolume: data.settings.masterVolume,
          outputDeviceId: data.settings.outputDeviceId,
          monitorDeviceId: data.settings.monitorDeviceId,
          monitor: data.settings.monitor,
          voiceChat: isLinux ? data.settings.voiceChat : false,
          voiceSinkId: isLinux ? data.settings.voiceDeviceId || null : null,
        });

        for (const sound of data.sounds) {
          if (!sound.peaks?.length) void analyzeSound(sound);
        }

        const shortcut = await bridge.shortcutState();
        if (!alive) return;
        setShortcutState(shortcut);

        const taken = (data.conflicts ?? []).filter((item) => !item.ok);
        if (shortcut.portalFailed && shortcut.gnomeInstalled === 0) {
          pushToast({
            title: shortcut.gnomeAvailable
              ? "Global shortcuts need a hand"
              : "Global shortcuts are blocked",
            message: shortcut.gnomeAvailable
              ? "This desktop blocked app-level shortcuts. Open Shortcuts and install the GNOME keybindings."
              : "This desktop session did not grant global shortcuts. Clicks still work while Sidetone is focused.",
            tone: "warn",
            duration: 8000,
          });
        } else if (taken.length && shortcut.gnomeInstalled === 0) {
          pushToast({
            title: "Some shortcuts are taken",
            message: `${taken.length} shortcut${taken.length === 1 ? "" : "s"} could not be registered. Open Shortcuts to see which.`,
            tone: "warn",
            duration: 7000,
          });
        }

        void refreshDevices(false);
        let status = await bridge.routingStatus();
        if (!alive) return;
        setRouting(status);
        routingRef.current = status;

        if (data.settings.voiceChat) {
          if (isLinux) {
            if (status.supported && !status.active) {
              const result = await bridge.enableRouting(
                data.settings.micSource || undefined,
              );
              if (result.ok && result.status) {
                status = result.status;
                setRouting(status);
                routingRef.current = status;
              }
            }

            if (status.active) {
              const list = await refreshDevices(true);
              if (!alive) return;
              const sink = findSinkDevice(list);
              const sinkId = sink?.deviceId || data.settings.voiceDeviceId;
              if (sinkId) {
                setVoiceSinkId(sinkId);
                if (sink) patchSettings({ voiceDeviceId: sink.deviceId });
              } else {
                patchSettings({ voiceChat: false });
                pushToast({
                  title: "Voice chat needs a quick reset",
                  message:
                    "The Sidetone Bus is running, but the app could not find it as an output. Open Routing, refresh devices, then turn Voice chat on again.",
                  tone: "warn",
                  duration: 7500,
                });
              }
            } else {
              patchSettings({ voiceChat: false });
              pushToast({
                title: "Voice chat is not routed",
                message:
                  "PipeWire did not have the Sidetone Bus. Open Routing and enable it again.",
                tone: "warn",
              });
            }
          } else if (usesAppMixer) {
            if (!status.active) {
              patchSettings({ voiceChat: false });
              pushToast({
                title: "Install the virtual audio device",
                message:
                  "Voice chat was on, but the virtual device is missing. Open Routing and install it once.",
                tone: "warn",
                duration: 7500,
              });
            } else {
              const list = await refreshDevices(true);
              if (!alive) return;
              const virtual = findVirtualDevices(list, platform);
              if (!virtual.output) {
                patchSettings({ voiceChat: false });
                pushToast({
                  title: "Virtual device not visible yet",
                  message:
                    "The driver is installed, but the output is not visible. Refresh devices, or reboot if the installer asked.",
                  tone: "warn",
                  duration: 7500,
                });
              } else {
                try {
                  await startAppMixer(virtual.output.deviceId, list);
                } catch (error) {
                  mixerRef.current?.stop();
                  patchSettings({ voiceChat: false });
                  pushToast({
                    title: "Could not start virtual mic",
                    message:
                      error instanceof Error
                        ? error.message
                        : "The mixer could not start.",
                    tone: "error",
                    duration: 7500,
                  });
                }
              }
            }
          } else {
            patchSettings({ voiceChat: false });
          }
        }
      } catch (error) {
        if (!alive) return;
        setLoading(false);
        pushToast({
          title: "Could not load the library",
          message:
            error instanceof Error ? error.message : "Unknown startup error.",
          tone: "error",
        });
      }
    };

    void bootstrap();
    return () => {
      alive = false;
    };
  }, [analyzeSound, patchSettings, pushToast, refreshDevices, startAppMixer]);

  useEffect(() => {
    return bridge.onHotkey((id) => {
      if (modal) return;
      if (!settingsRef.current.shortcutMode) return;
      if (isTypingTarget(document.activeElement)) return;
      if (settingsRef.current.shortcutMode === "hold") return;
      handleShortcut(id);
    });
  }, [handleShortcut, modal]);

  useEffect(() => {
    return bridge.onControlStop(stopAll);
  }, [stopAll]);

  useEffect(() => {
    if (
      isDesktop ||
      !settings.shortcutMode ||
      settings.shortcutMode === "hold"
    ) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || modal || isTypingTarget(event.target)) return;
      const sound = soundsRef.current.find((item) =>
        matchesLocalHotkey(event, item.hotkey),
      );
      if (sound) {
        event.preventDefault();
        handleShortcut(sound.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleShortcut, modal, settings.shortcutMode]);

  useEffect(() => {
    if (settings.shortcutMode !== "hold") return;
    const held = new Set<string>();

    const stopHeld = () => {
      for (const id of held) stopSound(id);
      held.clear();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || modal || isTypingTarget(event.target)) return;
      const sound = soundsRef.current.find((item) =>
        matchesLocalHotkey(event, item.hotkey),
      );
      if (!sound || held.has(sound.id)) return;
      event.preventDefault();
      held.add(sound.id);
      playSound(sound);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      for (const id of [...held]) {
        const sound = soundsRef.current.find((item) => item.id === id);
        if (!sound) continue;
        if (
          matchesLocalHotkey(event, sound.hotkey) ||
          !modifiersMatch(event, sound.hotkey)
        ) {
          held.delete(id);
          stopSound(id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", stopHeld);
    return () => {
      stopHeld();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", stopHeld);
    };
  }, [modal, playSound, settings.shortcutMode, stopSound]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices) return;
    const onChange = () => {
      void refreshDevices(false);
    };
    mediaDevices.addEventListener("devicechange", onChange);
    return () => mediaDevices.removeEventListener("devicechange", onChange);
  }, [refreshDevices]);

  useEffect(() => {
    engineRef.current?.configure({
      masterVolume: settings.masterVolume,
      outputDeviceId: settings.outputDeviceId,
      monitorDeviceId: settings.monitorDeviceId,
      monitor: settings.monitor,
      voiceChat: isLinux ? settings.voiceChat : false,
      voiceSinkId: isLinux ? voiceSinkId : null,
    });
    mixerRef.current?.configure({
      masterVolume: settings.masterVolume,
      monitor: settings.monitor,
      monitorDeviceId: settings.monitorDeviceId,
      micDeviceId: settings.micDeviceId,
    });
  }, [
    settings.masterVolume,
    settings.outputDeviceId,
    settings.monitorDeviceId,
    settings.monitor,
    settings.voiceChat,
    settings.micDeviceId,
    voiceSinkId,
  ]);

  useEffect(() => {
    document.body.classList.toggle("reduce-motion", settings.reduceMotion);
  }, [settings.reduceMotion]);

  useEffect(() => {
    if (
      !isLinux ||
      !settings.voiceChat ||
      !routing?.active ||
      voiceSinkId
    ) {
      return;
    }
    const sink = findSinkDevice(devices);
    if (sink) {
      setVoiceSinkId(sink.deviceId);
      patchSettings({ voiceDeviceId: sink.deviceId });
    } else if (settings.voiceDeviceId) {
      setVoiceSinkId(settings.voiceDeviceId);
    }
  }, [
    devices,
    patchSettings,
    routing?.active,
    settings.voiceChat,
    settings.voiceDeviceId,
    voiceSinkId,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (
        event.key === "/" &&
        !isTypingTarget(event.target) &&
        !(event.target as HTMLElement).closest("button, a")
      ) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (
        event.code === "Space" &&
        !modal &&
        !isTypingTarget(event.target) &&
        !(event.target as HTMLElement).closest(
          "button, a, input, textarea, select, [role='button']",
        )
      ) {
        event.preventDefault();
        stopAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, stopAll]);

  useEffect(() => {
    return () => {
      engineRef.current?.stopAll();
      mixerRef.current?.stop();
    };
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      const result = await bridge.importFiles(files);
      if (result.ok && result.added?.length) {
        setSounds((previous) => [...previous, ...result.added!]);
        soundsRef.current = [...soundsRef.current, ...result.added];
        engineRef.current?.preload(result.added);
        pushToast({
          title: `Added ${pluralize(result.added.length, "sound")}`,
          message:
            result.added.length === 1
              ? "Right click it to rename, file it, or set a shortcut."
              : "They are all in Unsorted for now.",
          tone: "success",
        });
        for (const sound of result.added) {
          if (!sound.peaks?.length) void analyzeSound(sound);
        }
        void syncGnomeShortcuts();
      }
      if (result.rejected?.length) {
        pushToast({
          title: "Skipped some files",
          message: `${result.rejected.join(", ")} did not import.`,
          tone: "warn",
        });
      }
      if (!result.ok && result.message) {
        pushToast({
          title: "Nothing imported",
          message: result.message,
          tone: "error",
        });
      }
    },
    [analyzeSound, pushToast, syncGnomeShortcuts],
  );

  const saveSound = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<Sound, "name" | "category" | "hotkey" | "volume" | "favorite">
      >,
    ) => {
      const result = await bridge.updateSound(id, patch);
      if (!result.ok) {
        pushToast({
          title: "Could not save",
          message: "The sound may have been removed.",
          tone: "error",
        });
        return false;
      }
      const updated = result.sound;
      if (updated) {
        setSounds((previous) =>
          previous.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...updated,
                  peaks: updated.peaks.length ? updated.peaks : item.peaks,
                }
              : item,
          ),
        );
      } else {
        setSounds((previous) =>
          previous.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        );
      }
      if (result.conflicts) setConflicts(result.conflicts);
      const failure = result.conflicts?.find(
        (item) => item.id === id && !item.ok,
      );
      if (failure && !shortcutStateRef.current?.gnomeInstalled) {
        pushToast({
          title: "Shortcut not registered",
          message: failure.reason,
          tone: "warn",
        });
      }
      void syncGnomeShortcuts();
      return true;
    },
    [pushToast, syncGnomeShortcuts],
  );

  const toggleFavorite = useCallback(
    async (sound: Sound) => {
      const favorite = !sound.favorite;
      setSounds((previous) =>
        previous.map((item) =>
          item.id === sound.id ? { ...item, favorite } : item,
        ),
      );
      const result = await bridge.updateSound(sound.id, { favorite });
      if (!result.ok) {
        setSounds((previous) =>
          previous.map((item) =>
            item.id === sound.id ? { ...item, favorite: !favorite } : item,
          ),
        );
      }
    },
    [],
  );

  const performDelete = useCallback(
    async (sound: Sound) => {
      const result = await bridge.deleteSound(sound.id);
      if (!result.ok) {
        pushToast({
          title: "Could not delete",
          message: result.message || "The sound could not be removed.",
          tone: "error",
        });
        return;
      }
      engineRef.current?.stopSound(sound.id);
      engineRef.current?.forget(sound.id);
      mixerRef.current?.stopSound(sound.id);
      mixerRef.current?.forget(sound.id);
      setSounds((previous) => previous.filter((item) => item.id !== sound.id));
      setPlayingCounts((previous) => {
        const next = { ...previous };
        delete next[sound.id];
        return next;
      });
      if (nowPlaying?.id === sound.id) setNowPlaying(null);
      setModal(null);
      void syncGnomeShortcuts();
      pushToast({
        title: "Sound deleted",
        message: `"${sound.name}" was removed.`,
        tone: "success",
      });
    },
    [nowPlaying?.id, pushToast, syncGnomeShortcuts],
  );

  const handleInstallDriver = useCallback(async () => {
    if (routeBusy) return;
    setRouteBusy(true);
    const result = await bridge.installRoutingDriver();
    if (result.status) {
      setRouting(result.status);
      routingRef.current = result.status;
    }
    if (result.ok) {
      const list = await refreshDevices(true);
      const virtual = findVirtualDevices(list, platform);
      if (virtual.output) {
        setVoiceSinkId(virtual.output.deviceId);
        patchSettings({ voiceDeviceId: virtual.output.deviceId });
      }
      pushToast({
        title: result.needsRestart
          ? "Driver installed, reboot needed"
          : "Virtual audio device ready",
        message:
          result.message ||
          (result.needsRestart
            ? "Reboot, then refresh devices and turn Voice chat on."
            : "Turn Voice chat on, then select the virtual input in your call app."),
        tone: result.needsRestart ? "warn" : "success",
        duration: 8000,
      });
    } else {
      pushToast({
        title: "Could not install the virtual device",
        message: result.message || "The installer did not finish.",
        tone: "error",
        duration: 8000,
      });
    }
    setRouteBusy(false);
  }, [
    patchSettings,
    pushToast,
    refreshDevices,
    routeBusy,
  ]);

  const handleMicDeviceChange = useCallback(
    (deviceId: string) => {
      patchSettings({ micDeviceId: deviceId });
      if (!usesAppMixer || !settingsRef.current.voiceChat) return;
      const list = devicesRef.current.length
        ? devicesRef.current
        : undefined;
      void startAppMixer(undefined, list).catch((error) => {
        mixerRef.current?.stop();
        patchSettings({ voiceChat: false });
        pushToast({
          title: "Could not switch microphone",
          message:
            error instanceof Error
              ? error.message
              : "The virtual mic mixer could not restart.",
          tone: "error",
          duration: 7000,
        });
      });
    },
    [patchSettings, pushToast, startAppMixer],
  );

  const handleEnableRouting = useCallback(
    async (source?: string) => {
      if (routeBusy) return;
      setRouteBusy(true);
      const result = await bridge.enableRouting(
        source || settingsRef.current.micSource || undefined,
      );
      if (!result.ok) {
        pushToast({
          title: "Routing failed",
          message: result.message || "PipeWire did not accept the setup.",
          tone: "error",
          duration: 7000,
        });
        setRouteBusy(false);
        return;
      }
      if (result.status) {
        setRouting(result.status);
        routingRef.current = result.status;
        if (result.status.sourceName) {
          setSelectedSource(result.status.sourceName);
          patchSettings({ micSource: result.status.sourceName });
        }
      }
      const list = await refreshDevices(true);
      const sink = findSinkDevice(list);
      const sinkId = sink?.deviceId || settingsRef.current.voiceDeviceId;
      if (sinkId) {
        setVoiceSinkId(sinkId);
        if (sink) patchSettings({ voiceDeviceId: sink.deviceId });
        pushToast({
          title: "Routing is ready",
          message:
            "Pick Monitor of Sidetone_Bus as the input in Discord, then flip Voice chat on.",
          tone: "success",
          duration: 6500,
        });
      } else {
        pushToast({
          title: "Bus created",
          message:
            "The app could not see the bus as an output yet. Refresh devices in Routing, then turn Voice chat on.",
          tone: "warn",
          duration: 7000,
        });
      }
      setRouteBusy(false);
    },
    [patchSettings, pushToast, refreshDevices, routeBusy],
  );

  const handleDisableRouting = useCallback(async () => {
    if (!isLinux) {
      mixerRef.current?.stop();
      setVoiceSinkId(null);
      patchSettings({ voiceChat: false });
      setRouteBusy(false);
      pushToast({
        title: "Virtual mic off",
        message: `${routingRef.current?.driverName || "The virtual device"} stays installed for next time.`,
        tone: "info",
      });
      return;
    }

    setRouteBusy(true);
    const result = await bridge.disableRouting();
    if (result.status) {
      setRouting(result.status);
      routingRef.current = result.status;
    } else {
      const status = await bridge.routingStatus();
      setRouting(status);
      routingRef.current = status;
    }
    setVoiceSinkId(null);
    patchSettings({ voiceChat: false, voiceDeviceId: "" });
    setRouteBusy(false);
    pushToast({
      title: "Routing disabled",
      message: "The virtual bus and mic loopback were removed.",
      tone: "info",
    });
  }, [patchSettings, pushToast]);

  const handleRefreshRouting = useCallback(async () => {
    const status = await bridge.routingStatus();
    setRouting(status);
    routingRef.current = status;
    if (!status.active) {
      setVoiceSinkId(null);
    }
    const list = await refreshDevices(status.active);
    if (usesAppMixer && status.active) {
      const virtual = findVirtualDevices(list, platform);
      if (virtual.output) {
        setVoiceSinkId(virtual.output.deviceId);
        patchSettings({ voiceDeviceId: virtual.output.deviceId });
      }
    }
  }, [patchSettings, refreshDevices]);

  const openSettings = useCallback(() => {
    const status = routingRef.current;
    setSelectedSource(
      status?.sourceName ||
        settingsRef.current.micSource ||
        status?.sources.find((source) => source.isDefault)?.name ||
        status?.sources[0]?.name ||
        "",
    );
    setModal({ type: "settings" });
  }, []);

  const handleToggleVoiceChat = useCallback(async () => {
    if (!isDesktop) {
      pushToast({
        title: "Desktop app required",
        message:
          "Virtual mic routing runs in the Sidetone desktop app. This browser preview can still play sounds locally.",
        tone: "info",
      });
      return;
    }
    if (routeBusy) return;

    if (settingsRef.current.voiceChat) {
      mixerRef.current?.stop();
      patchSettings({ voiceChat: false });
      pushToast({
        title: "Voice chat off",
        message: "Sounds play through the system output again.",
        tone: "info",
      });
      return;
    }

    if (usesAppMixer) {
      setRouteBusy(true);
      const current = routingRef.current;
      if (!current?.active) {
        pushToast({
          title: "Install the virtual audio device",
          message:
            "Open Routing and install it once. After that, voice chat is a single toggle.",
          tone: "warn",
          duration: 7000,
        });
        openSettings();
        setRouteBusy(false);
        return;
      }

      try {
        const list = await refreshDevices(true);
        const virtual = findVirtualDevices(list, platform);
        if (!virtual.output) {
          throw new Error(
            "The virtual audio device is not visible yet. Refresh devices, or reboot if the installer asked.",
          );
        }
        const info = await startAppMixer(virtual.output.deviceId, list);
        patchSettings({
          voiceChat: true,
          voiceDeviceId: virtual.output.deviceId,
          monitor: true,
        });
        setRouteBusy(false);
        pushToast({
          title: "Voice chat is live",
          message: `In Discord, choose ${info.inputLabel} as input and turn off noise suppression.`,
          tone: "success",
          duration: 7000,
        });
      } catch (error) {
        mixerRef.current?.stop();
        setRouteBusy(false);
        pushToast({
          title: "Could not start virtual mic",
          message:
            error instanceof Error
              ? error.message
              : "The virtual mic mixer could not start.",
          tone: "error",
          duration: 7500,
        });
      }
      return;
    }

    setRouteBusy(true);
    let current = routingRef.current;
    if (!current?.active) {
      const result = await bridge.enableRouting(
        settingsRef.current.micSource || undefined,
      );
      if (!result.ok) {
        pushToast({
          title: "Could not start routing",
          message: result.message || "Check the Routing panel.",
          tone: "error",
        });
        setRouteBusy(false);
        return;
      }
      current = result.status ?? current;
      if (current) {
        setRouting(current);
        routingRef.current = current;
      }
    }

    const list = await refreshDevices(true);
    const sink = findSinkDevice(list);
    const sinkId = sink?.deviceId || settingsRef.current.voiceDeviceId;
    if (!sinkId) {
      pushToast({
        title: "Sidetone Bus not found",
        message:
          "The bus is live, but the app could not select it. Open Routing, refresh devices, then try again.",
        tone: "warn",
        duration: 7500,
      });
      setRouteBusy(false);
      return;
    }

    setVoiceSinkId(sinkId);
    patchSettings({
      voiceChat: true,
      voiceDeviceId: sinkId,
      monitor: true,
    });
    setRouteBusy(false);
    pushToast({
      title: "Voice chat is live",
      message:
        "In Discord, choose Monitor of Sidetone_Bus as your input and turn off noise suppression.",
      tone: "success",
      duration: 7000,
    });
  }, [
    openSettings,
    patchSettings,
    pushToast,
    refreshDevices,
    routeBusy,
    startAppMixer,
  ]);

  const filteredSounds = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let list = sounds.filter((sound) => {
      if (filter.kind === "favorites" && !sound.favorite) return false;
      if (filter.kind === "recent" && !sound.lastPlayed) return false;
      if (
        filter.kind === "category" &&
        sound.category.toLowerCase() !== filter.category.toLowerCase()
      ) {
        return false;
      }
      if (!needle) return true;
      return (
        sound.name.toLowerCase().includes(needle) ||
        sound.category.toLowerCase().includes(needle)
      );
    });

    let key: SortKey = sort;
    if (filter.kind === "recent" && sort === "library") key = "recent";

    list = [...list];
    if (key === "recent") {
      list.sort((a, b) => b.lastPlayed - a.lastPlayed);
    } else if (key === "plays") {
      list.sort((a, b) => b.plays - a.plays || b.createdAt - a.createdAt);
    } else if (key === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [filter, query, sort, sounds]);

  const categories = useMemo(
    () => Array.from(new Set(sounds.map((sound) => sound.category))).filter(Boolean),
    [sounds],
  );

  const title =
    filter.kind === "all"
      ? "All sounds"
      : filter.kind === "favorites"
        ? "Favorites"
        : filter.kind === "recent"
          ? "Recently played"
          : filter.category;

  const totalDuration = filteredSounds.reduce(
    (sum, sound) => sum + (sound.duration || 0),
    0,
  );
  const playingCount = Object.values(playingCounts).reduce(
    (sum, count) => sum + count,
    0,
  );
  const voiceLive = Boolean(settings.voiceChat && routing?.active);
  const usingGnomeShortcuts = (shortcutState?.gnomeInstalled ?? 0) > 0;
  const conflictCount = usingGnomeShortcuts
    ? 0
    : shortcutState?.portalFailed
      ? shortcutState.total
      : conflicts.filter((item) => !item.ok).length;

  const onDragEnter = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDragging(false);
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    void handleFiles(Array.from(event.dataTransfer.files));
  };

  const editingSound =
    modal?.type === "edit"
      ? sounds.find((sound) => sound.id === modal.id)
      : undefined;
  const deletingSound =
    modal?.type === "delete"
      ? sounds.find((sound) => sound.id === modal.id)
      : undefined;

  return (
    <div
      className="app-shell"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <Sidebar
        sounds={sounds}
        filter={filter}
        onFilterChange={(next) => {
          setFilter(next);
          setQuery("");
        }}
        routing={routing}
        voiceChat={settings.voiceChat}
        onOpenSettings={openSettings}
        onOpenShortcuts={() => setModal({ type: "shortcuts" })}
        conflictCount={conflictCount}
      />

      <div className="app-main">
        <Titlebar
          query={query}
          onQueryChange={setQuery}
          onAdd={() => fileInputRef.current?.click()}
          onSettings={openSettings}
          onShortcuts={() => setModal({ type: "shortcuts" })}
          conflictCount={conflictCount}
          searchRef={searchRef}
        />

        <main className="library">
          <div className="library-inner">
            <div className="library-head">
              <div>
                <div className="library-kicker">
                  <span className={`status-dot ${voiceLive ? "live" : ""}`} />
                  {voiceLive ? "Live to voice chat" : "Sound library"}
                </div>
                <h1 className="library-title">{title}</h1>
                <div className="library-sub">
                  {loading ? (
                    <span>Loading your board</span>
                  ) : (
                    <>
                      <span>
                        {query
                          ? `${pluralize(filteredSounds.length, "result")} for “${query}”`
                          : pluralize(filteredSounds.length, "sound")}
                      </span>
                      <span className="sep" />
                      <span>{formatClock(totalDuration)} total</span>
                      {filter.kind === "all" && !query ? (
                        <>
                          <span className="sep" />
                          <span>{pluralize(categories.length, "collection")}</span>
                        </>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              <div className="library-tools">
                {voiceLive ? (
                  <button className="live-chip" onClick={openSettings}>
                    <span className="status-dot live" />
                    {routing?.platform === "linux"
                      ? "Sidetone Bus"
                      : routing?.driverName || "Virtual mic"}
                  </button>
                ) : null}
                <select
                  className="sort-select"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortKey)}
                  aria-label="Sort sounds"
                >
                  <option value="library">Library order</option>
                  <option value="recent">Recently played</option>
                  <option value="plays">Most played</option>
                  <option value="name">Name A-Z</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="skeleton-grid" aria-label="Loading sounds">
                {Array.from({ length: 8 }, (_, index) => (
                  <div className="skeleton-card" key={index} />
                ))}
              </div>
            ) : filteredSounds.length ? (
              <>
                <div className="sound-grid">
                  {filteredSounds.map((sound, index) => (
                    <SoundCard
                      key={sound.id}
                      sound={sound}
                      index={index}
                      playing={Boolean(playingCounts[sound.id])}
                      playToken={playTokens[sound.id] ?? 0}
                      onPlay={playSound}
                      onFavorite={toggleFavorite}
                      onMenu={(item, x, y) =>
                        setContextMenu({ sound: item, x, y })
                      }
                    />
                  ))}
                </div>
                {filter.kind === "all" && !query ? (
                  <RoutingBanner
                    routing={routing}
                    voiceLive={voiceLive}
                    onOpenSettings={openSettings}
                  />
                ) : null}
              </>
            ) : sounds.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <Waveform size={28} weight="bold" />
                </div>
                <h2 className="empty-title">Drop sounds here</h2>
                <p className="empty-copy">
                  Add WAV, MP3, OGG, FLAC, or M4A files. Each one gets a global
                  shortcut you can fire from any app.
                </p>
                <div className="empty-actions">
                  <button
                    className="button-primary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus size={14} weight="bold" />
                    Choose files
                  </button>
                </div>
                <div className="empty-hint">
                  or drag files anywhere in this window
                </div>
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <Waveform size={28} weight="bold" />
                </div>
                <h2 className="empty-title">Nothing matches</h2>
                <p className="empty-copy">
                  Try a different search, or clear the filters to see the rest of
                  your board.
                </p>
                <div className="empty-actions">
                  <button
                    className="button-secondary"
                    onClick={() => {
                      setQuery("");
                      setFilter({ kind: "all" });
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>

        <TransportBar
          nowPlaying={nowPlaying}
          playingCount={playingCount}
          settings={settings}
          devices={devices}
          routing={routing}
          routeBusy={routeBusy}
          onStopAll={stopAll}
          onVolumeChange={(value) => patchSettings({ masterVolume: value })}
          onToggleMonitor={() => patchSettings({ monitor: !settings.monitor })}
          onToggleVoiceChat={() => void handleToggleVoiceChat()}
          onOutputDeviceChange={(value) =>
            patchSettings({ outputDeviceId: value })
          }
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.wav,.mp3,.ogg,.oga,.flac,.m4a,.aac,.opus,.webm"
        style={{ display: "none" }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void handleFiles(files);
        }}
      />

      <AnimatePresence>{dragging ? <DropOverlay /> : null}</AnimatePresence>

      <AnimatePresence>
        {modal?.type === "edit" && editingSound ? (
          <EditSoundModal
            key={`edit-${editingSound.id}`}
            sound={editingSound}
            sounds={sounds}
            conflicts={usingGnomeShortcuts ? [] : conflicts}
            onClose={() => setModal(null)}
            onSave={saveSound}
            onDelete={(sound) => setModal({ type: "delete", id: sound.id })}
            onPreview={playSound}
          />
        ) : null}
        {modal?.type === "settings" ? (
          <SettingsModal
            key="settings"
            routing={routing}
            devices={devices}
            settings={settings}
            routeBusy={routeBusy}
            isDesktop={isDesktop}
            platform={platform}
            voiceLive={voiceLive}
            onClose={() => setModal(null)}
            onEnableRouting={(source) => void handleEnableRouting(source)}
            onDisableRouting={() => void handleDisableRouting()}
            onInstallDriver={() => void handleInstallDriver()}
            onRefreshRouting={() => void handleRefreshRouting()}
            onRefreshDevices={() => void refreshDevices(true)}
            onChangeSettings={patchSettings}
            onChangeMicDevice={handleMicDeviceChange}
            onOpenShortcuts={() => setModal({ type: "shortcuts" })}
            selectedSource={selectedSource}
            onSelectedSourceChange={setSelectedSource}
          />
        ) : null}
        {modal?.type === "shortcuts" ? (
          <ShortcutsModal
            key="shortcuts"
            sounds={sounds}
            conflicts={conflicts}
            shortcutState={shortcutState}
            shortcutMode={settings.shortcutMode ?? "press"}
            shortcutBusy={shortcutBusy}
            onInstallGnome={installGnomeShortcuts}
            onRemoveGnome={removeGnomeShortcuts}
            onClose={() => setModal(null)}
            onPlay={playSound}
            onEdit={(sound) => setModal({ type: "edit", id: sound.id })}
          />
        ) : null}
        {modal?.type === "delete" && deletingSound ? (
          <ConfirmDeleteModal
            key={`delete-${deletingSound.id}`}
            sound={deletingSound}
            onClose={() => setModal(null)}
            onConfirm={() => void performDelete(deletingSound)}
          />
        ) : null}
      </AnimatePresence>

      {contextMenu ? (
        <ContextMenu
          sound={contextMenu.sound}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onPlay={playSound}
          onEdit={(sound) => setModal({ type: "edit", id: sound.id })}
          onFavorite={toggleFavorite}
          onDelete={(sound) => setModal({ type: "delete", id: sound.id })}
        />
      ) : null}

      {!loading && settings.shortcutMode === null ? (
        <ShortcutModeModal
          sessionType={bridge.sessionType}
          onSelect={chooseShortcutMode}
        />
      ) : null}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
