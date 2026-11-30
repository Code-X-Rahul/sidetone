export type Sound = {
  id: string;
  name: string;
  file: string;
  url: string;
  category: string;
  duration: number;
  peaks: number[];
  hotkey: string;
  volume: number;
  favorite: boolean;
  createdAt: number;
  lastPlayed: number;
  plays: number;
};

export type ShortcutMode = "press" | "toggle" | "hold";

export type Settings = {
  masterVolume: number;
  outputDeviceId: string;
  monitorDeviceId: string;
  voiceDeviceId: string;
  micDeviceId: string;
  monitor: boolean;
  voiceChat: boolean;
  micSource: string;
  shortcutMode: ShortcutMode | null;
  reduceMotion: boolean;
};

export type LibraryFilter =
  | { kind: "all" }
  | { kind: "favorites" }
  | { kind: "recent" }
  | { kind: "category"; category: string };

export type ShortcutConflict = {
  id: string;
  hotkey: string;
  ok: boolean;
  reason: string;
};

export type ShortcutState = {
  portalFailed: boolean;
  gnomeAvailable: boolean;
  gnomeInstalled: number;
  total: number;
  socketPath: string;
};

export type RoutingStatus = {
  platform: string;
  available: boolean;
  supported: boolean;
  active: boolean;
  sink: boolean;
  loopback: boolean;
  driverInstalled: boolean;
  driverName: string;
  canInstall: boolean;
  needsRestart?: boolean;
  virtualInputLabel?: string;
  virtualOutputLabel?: string;
  sinkName?: string;
  sinkDescription?: string;
  monitorSource?: string;
  sourceName?: string;
  message?: string;
  sinks: Array<{ name: string; description: string; isDefault?: boolean }>;
  sources: Array<{ name: string; description: string; isDefault?: boolean }>;
  modules: Array<{ id: string; name: string; args: string }>;
};

export type DriverInstallResult = {
  ok: boolean;
  message?: string;
  needsRestart?: boolean;
  status?: RoutingStatus;
};

export type LibraryPayload = {
  sounds: Sound[];
  settings: Settings;
  conflicts: ShortcutConflict[];
};

export type ImportResult = {
  ok: boolean;
  added?: Sound[];
  rejected?: string[];
  message?: string;
};

export type AnalyzePayload = {
  id: string;
  duration: number;
  peaks: number[];
};

export type SidetoneAPI = {
  isElectron: boolean;
  platform: string;
  sessionType: string;
  forceAppMixer?: boolean;
  loadLibrary: () => Promise<LibraryPayload>;
  importFiles: (files: File[]) => Promise<ImportResult>;
  updateSound: (
    id: string,
    patch: Partial<
      Pick<Sound, "name" | "category" | "hotkey" | "volume" | "favorite">
    >,
  ) => Promise<{ ok: boolean; sound?: Sound; conflicts?: ShortcutConflict[] }>;
  deleteSound: (id: string) => Promise<{ ok: boolean; message?: string }>;
  markPlayed: (id: string) => Promise<{ ok: boolean }>;
  saveAnalysis: (payload: AnalyzePayload) => Promise<{ ok: boolean }>;
  saveSettings: (
    patch: Partial<Settings>,
  ) => Promise<{ ok: boolean; settings: Settings }>;
  routingStatus: () => Promise<RoutingStatus>;
  enableRouting: (
    sourceName?: string,
  ) => Promise<{ ok: boolean; status?: RoutingStatus; message?: string }>;
  disableRouting: () => Promise<{ ok: boolean; status?: RoutingStatus }>;
  installRoutingDriver: () => Promise<DriverInstallResult>;
  shortcutState: () => Promise<ShortcutState>;
  installGnomeShortcuts: () => Promise<{
    ok: boolean;
    message?: string;
    state: ShortcutState;
  }>;
  removeGnomeShortcuts: () => Promise<{
    ok: boolean;
    message?: string;
    state: ShortcutState;
  }>;
  onHotkey: (callback: (id: string) => void) => () => void;
  onControlStop: (callback: () => void) => () => void;
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximized: (callback: (value: boolean) => void) => () => void;
  };
};

declare global {
  interface Window {
    sidetone?: SidetoneAPI;
  }
}
