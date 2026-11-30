import type {
  ImportResult,
  LibraryPayload,
  RoutingStatus,
  Settings,
  SidetoneAPI,
  Sound,
} from "../types";

const STORAGE_KEY = "sidetone.web.library.v1";

const demoDefinitions = [
  { file: "low-blow.wav", name: "Low Blow", category: "Stingers", duration: 1.2 },
  { file: "arcade.wav", name: "Arcade", category: "Reactions", duration: 0.47 },
  { file: "zap.wav", name: "Zap", category: "Stingers", duration: 0.55 },
  { file: "riser.wav", name: "Riser", category: "Textures", duration: 2.1 },
  { file: "ping.wav", name: "Ping", category: "Reactions", duration: 1 },
  { file: "impact.wav", name: "Impact", category: "Stingers", duration: 1.4 },
  { file: "stutter.wav", name: "Stutter", category: "Textures", duration: 1.1 },
  { file: "chime.wav", name: "Chime", category: "Reactions", duration: 1.62 },
];

const defaultSettings: Settings = {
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

function demoLibrary(): LibraryPayload {
  const now = Date.now();
  return {
    sounds: demoDefinitions.map((demo, index) => ({
      id: `demo-${demo.file.replace(".wav", "")}`,
      name: demo.name,
      file: demo.file,
      url: `/demo/${demo.file}`,
      category: demo.category,
      duration: demo.duration,
      peaks: [],
      hotkey: `CommandOrControl+Shift+${index + 1}`,
      volume: 1,
      favorite: index === 1 || index === 4,
      createdAt: now + index,
      lastPlayed: 0,
      plays: 0,
    })),
    settings: { ...defaultSettings },
    conflicts: [],
  };
}

function readStore(): LibraryPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.sounds)) return null;
    return {
      sounds: parsed.sounds,
      settings: { ...defaultSettings, ...parsed.settings },
      conflicts: [],
    };
  } catch {
    return null;
  }
}

function writeStore(sounds: Sound[], settings: Settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sounds, settings }));
  } catch {
    // Web preview storage is best-effort; audio data URLs can exceed quota.
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function titleFromFile(file: File) {
  return file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, 60);
}

function nextHotkey(sounds: Sound[]) {
  const used = new Set(sounds.map((sound) => sound.hotkey).filter(Boolean));
  for (const modifier of ["CommandOrControl+Shift", "CommandOrControl+Alt"]) {
    for (let i = 1; i <= 9; i += 1) {
      const candidate = `${modifier}+${i}`;
      if (!used.has(candidate)) return candidate;
    }
  }
  return "";
}

const noRouting: RoutingStatus = {
  platform: "browser",
  available: false,
  supported: false,
  active: false,
  sink: false,
  loopback: false,
  driverInstalled: false,
  driverName: "",
  canInstall: false,
  sinks: [],
  sources: [],
  modules: [],
  message: "Virtual mic routing needs the Sidetone desktop app.",
};

export function createWebBridge(): SidetoneAPI {
  let state: LibraryPayload = readStore() ?? demoLibrary();

  const persist = () => writeStore(state.sounds, state.settings);

  return {
    isElectron: false,
    platform: "linux",
    sessionType: "browser",
    forceAppMixer: false,
    async loadLibrary() {
      state = readStore() ?? demoLibrary();
      return { ...state, conflicts: [] };
    },
    async importFiles(files: File[]): Promise<ImportResult> {
      const added: Sound[] = [];
      for (const file of files) {
        if (!file.type.startsWith("audio/") && !/\.(wav|mp3|ogg|flac|m4a|aac|opus)$/i.test(file.name)) {
          continue;
        }
        let url = URL.createObjectURL(file);
        if (file.size < 3_500_000) {
          try {
            url = await fileToDataUrl(file);
          } catch {
            // Keep the session-only object URL.
          }
        }
        const sound: Sound = {
          id: crypto.randomUUID(),
          name: titleFromFile(file),
          file: file.name,
          url,
          category: "Unsorted",
          duration: 0,
          peaks: [],
          hotkey: nextHotkey(state.sounds),
          volume: 1,
          favorite: false,
          createdAt: Date.now(),
          lastPlayed: 0,
          plays: 0,
        };
        state.sounds.push(sound);
        added.push(sound);
      }
      persist();
      return {
        ok: added.length > 0,
        added,
        rejected: files.filter((file) => !added.some((sound) => sound.file === file.name)).map((file) => file.name),
        message: added.length ? "" : "Those files did not look like supported audio.",
      };
    },
    async updateSound(id, patch) {
      const sound = state.sounds.find((item) => item.id === id);
      if (!sound) return { ok: false };
      Object.assign(sound, patch);
      persist();
      return { ok: true, sound, conflicts: [] };
    },
    async deleteSound(id) {
      state.sounds = state.sounds.filter((sound) => sound.id !== id);
      persist();
      return { ok: true };
    },
    async markPlayed(id) {
      const sound = state.sounds.find((item) => item.id === id);
      if (!sound) return { ok: false };
      sound.lastPlayed = Date.now();
      sound.plays += 1;
      persist();
      return { ok: true };
    },
    async saveAnalysis(payload) {
      const sound = state.sounds.find((item) => item.id === payload.id);
      if (!sound) return { ok: false };
      sound.duration = payload.duration;
      sound.peaks = payload.peaks;
      persist();
      return { ok: true };
    },
    async saveSettings(patch) {
      state.settings = { ...state.settings, ...patch };
      persist();
      return { ok: true, settings: state.settings };
    },
    async routingStatus() {
      return noRouting;
    },
    async enableRouting() {
      return { ok: false, message: noRouting.message };
    },
    async disableRouting() {
      return { ok: true, status: noRouting };
    },
    async installRoutingDriver() {
      return {
        ok: false,
        message: noRouting.message,
        status: noRouting,
      };
    },
    async shortcutState() {
      return {
        portalFailed: false,
        gnomeAvailable: false,
        gnomeInstalled: 0,
        total: state.sounds.filter((sound) => sound.hotkey).length,
        socketPath: "",
      };
    },
    async installGnomeShortcuts() {
      return {
        ok: false,
        message: "GNOME shortcuts are managed by the desktop app.",
        state: {
          portalFailed: false,
          gnomeAvailable: false,
          gnomeInstalled: 0,
          total: state.sounds.filter((sound) => sound.hotkey).length,
          socketPath: "",
        },
      };
    },
    async removeGnomeShortcuts() {
      return {
        ok: false,
        message: "GNOME shortcuts are managed by the desktop app.",
        state: {
          portalFailed: false,
          gnomeAvailable: false,
          gnomeInstalled: 0,
          total: state.sounds.filter((sound) => sound.hotkey).length,
          socketPath: "",
        },
      };
    },
    onHotkey() {
      return () => {};
    },
    onControlStop() {
      return () => {};
    },
    window: {
      async minimize() {},
      async toggleMaximize() {
        return false;
      },
      async close() {},
      async isMaximized() {
        return false;
      },
      onMaximized() {
        return () => {};
      },
    },
  };
}

