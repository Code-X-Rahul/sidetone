const { contextBridge, ipcRenderer, webUtils } = require("electron");

const api = {
  isElectron: true,
  platform: process.platform,
  sessionType: process.env.XDG_SESSION_TYPE || "",
  forceAppMixer: process.env.SIDETONE_FORCE_APP_MIXER === "1",
  loadLibrary: () => ipcRenderer.invoke("library:load"),
  importFiles: (files) => {
    const paths = Array.from(files)
      .map((file) => {
        try {
          return webUtils.getPathForFile(file);
        } catch {
          return "";
        }
      })
      .filter(Boolean);
    return ipcRenderer.invoke("sound:import", paths);
  },
  updateSound: (id, patch) => ipcRenderer.invoke("sound:update", id, patch),
  deleteSound: (id) => ipcRenderer.invoke("sound:delete", id),
  markPlayed: (id) => ipcRenderer.invoke("sound:played", id),
  saveAnalysis: (payload) => ipcRenderer.invoke("sound:analyzed", payload),
  saveSettings: (patch) => ipcRenderer.invoke("settings:save", patch),
  routingStatus: () => ipcRenderer.invoke("routing:status"),
  enableRouting: (sourceName) =>
    ipcRenderer.invoke("routing:enable", sourceName),
  disableRouting: () => ipcRenderer.invoke("routing:disable"),
  installRoutingDriver: () => ipcRenderer.invoke("routing:install-driver"),
  shortcutState: () => ipcRenderer.invoke("shortcuts:state"),
  installGnomeShortcuts: () =>
    ipcRenderer.invoke("shortcuts:install-gnome"),
  removeGnomeShortcuts: () =>
    ipcRenderer.invoke("shortcuts:remove-gnome"),
  onHotkey: (callback) => {
    const handler = (_event, id) => callback(id);
    ipcRenderer.on("hotkey:play", handler);
    return () => ipcRenderer.removeListener("hotkey:play", handler);
  },
  onControlStop: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("control:stop", handler);
    return () => ipcRenderer.removeListener("control:stop", handler);
  },
  window: {
    minimize: () => ipcRenderer.invoke("window:minimize"),
    toggleMaximize: () => ipcRenderer.invoke("window:toggleMaximize"),
    close: () => ipcRenderer.invoke("window:close"),
    isMaximized: () => ipcRenderer.invoke("window:isMaximized"),
    onMaximized: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on("window:maximized", handler);
      return () => ipcRenderer.removeListener("window:maximized", handler);
    },
  },
};

contextBridge.exposeInMainWorld("sidetone", api);
