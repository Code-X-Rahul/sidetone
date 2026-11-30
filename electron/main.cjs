const {
  app,
  BrowserWindow,
  ipcMain,
  globalShortcut,
  protocol,
  net,
  shell,
  session,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const crypto = require("node:crypto");
const http = require("node:http");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { pathToFileURL } = require("node:url");

const execFileAsync = promisify(execFile);

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.setName("Sidetone");
app.setDesktopName("sidetone.desktop");
app.commandLine.appendSwitch("enable-features", "GlobalShortcutsPortal");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

const GNOME_MEDIA_KEYS = "org.gnome.settings-daemon.plugins.media-keys";
const GNOME_KEYBINDING_SCHEMA =
  "org.gnome.settings-daemon.plugins.media-keys.custom-keybinding";
const GNOME_CUSTOM_BASE =
  "/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/";

const AUDIO_EXTENSIONS = new Set([
  ".wav",
  ".mp3",
  ".ogg",
  ".oga",
  ".flac",
  ".m4a",
  ".aac",
  ".opus",
  ".webm",
]);
const SINK_NAME = "sidetone_bus";
const MAX_PEAKS = 72;
const IS_MAC = process.platform === "darwin";
const IS_WIN = process.platform === "win32";
const BLACKHOLE_PATH = "/Library/Audio/Plug-Ins/HAL/BlackHole2ch.driver";
const BLACKHOLE_NAME = "BlackHole 2ch";
const BLACKHOLE_URL =
  "https://existential.audio/downloads/BlackHole2ch-0.7.1.pkg";
const BLACKHOLE_SHA256 =
  "57b540f27a3e29c37e310e01bee0fdfab76733087e47f997ef9dccf851400dcf";
const VBCABLE_NAME = "VB-Cable";
const VBCABLE_OUTPUT = "CABLE Input";
const VBCABLE_INPUT = "CABLE Output";
const VBCABLE_URL =
  "https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack46.zip";
const VBCABLE_SHA256 =
  "bc44e8974191a5a2427d6c979e2dab08dbb09925f3f435dfa2f0ba3e45b6eb90";

const DEFAULT_SETTINGS = {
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

const DEMO_SOUNDS = [
  { file: "low-blow.wav", name: "Low Blow", category: "Stingers", duration: 1.2 },
  { file: "arcade.wav", name: "Arcade", category: "Reactions", duration: 0.47 },
  { file: "zap.wav", name: "Zap", category: "Stingers", duration: 0.55 },
  { file: "riser.wav", name: "Riser", category: "Textures", duration: 2.1 },
  { file: "ping.wav", name: "Ping", category: "Reactions", duration: 1.0 },
  { file: "impact.wav", name: "Impact", category: "Stingers", duration: 1.4 },
  { file: "stutter.wav", name: "Stutter", category: "Textures", duration: 1.1 },
  { file: "chime.wav", name: "Chime", category: "Reactions", duration: 1.62 },
];

let mainWindow = null;
let libraryPath = "";
let soundsDir = "";
let library = { version: 1, sounds: [], settings: { ...DEFAULT_SETTINGS } };
let writeQueue = Promise.resolve();
let controlServer = null;
let controlSocketPath = "";
let lastShortcutResults = [];
let useGnomeShortcuts = false;
let windowsDriverCache = { value: false, checkedAt: 0 };
let driverInstalling = false;

protocol.registerSchemesAsPrivileged([
  {
    scheme: "sidetone",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

function demoDir() {
  const packaged = path.join(process.resourcesPath, "demo");
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, "..", "resources", "demo");
}

function cleanSettings(input = {}) {
  return {
    masterVolume:
      typeof input.masterVolume === "number"
        ? Math.min(1, Math.max(0, input.masterVolume))
        : DEFAULT_SETTINGS.masterVolume,
    outputDeviceId:
      typeof input.outputDeviceId === "string"
        ? input.outputDeviceId
        : DEFAULT_SETTINGS.outputDeviceId,
    monitorDeviceId:
      typeof input.monitorDeviceId === "string"
        ? input.monitorDeviceId
        : DEFAULT_SETTINGS.monitorDeviceId,
    voiceDeviceId:
      typeof input.voiceDeviceId === "string"
        ? input.voiceDeviceId
        : DEFAULT_SETTINGS.voiceDeviceId,
    micDeviceId:
      typeof input.micDeviceId === "string"
        ? input.micDeviceId
        : DEFAULT_SETTINGS.micDeviceId,
    monitor:
      typeof input.monitor === "boolean"
        ? input.monitor
        : DEFAULT_SETTINGS.monitor,
    voiceChat:
      typeof input.voiceChat === "boolean"
        ? input.voiceChat
        : DEFAULT_SETTINGS.voiceChat,
    micSource:
      typeof input.micSource === "string"
        ? input.micSource
        : DEFAULT_SETTINGS.micSource,
    shortcutMode:
      input.shortcutMode === "press" ||
      input.shortcutMode === "toggle" ||
      input.shortcutMode === "hold"
        ? input.shortcutMode
        : null,
    reduceMotion:
      typeof input.reduceMotion === "boolean"
        ? input.reduceMotion
        : DEFAULT_SETTINGS.reduceMotion,
  };
}

function cleanPeaks(value) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_PEAKS)
    .map((n) => {
      const num = Number(n);
      return Number.isFinite(num) ? Math.min(1, Math.max(0.02, num)) : 0.02;
    });
}

function publicSound(sound) {
  return {
    ...sound,
    url: `sidetone://sounds/${encodeURIComponent(sound.file)}`,
  };
}

function publicLibrary() {
  return {
    sounds: library.sounds.map(publicSound),
    settings: { ...library.settings },
  };
}

async function writeLibrary() {
  const snapshot = JSON.stringify(library, null, 2);
  writeQueue = writeQueue
    .catch(() => {})
    .then(async () => {
      const tmp = `${libraryPath}.tmp`;
      await fsp.writeFile(tmp, snapshot, "utf8");
      await fsp.rename(tmp, libraryPath);
    });
  return writeQueue;
}

function nextHotkey() {
  const used = new Set(library.sounds.map((sound) => sound.hotkey).filter(Boolean));
  for (const modifier of ["CommandOrControl+Shift", "CommandOrControl+Alt"]) {
    for (let i = 1; i <= 9; i += 1) {
      const candidate = `${modifier}+${i}`;
      if (!used.has(candidate)) return candidate;
    }
  }
  return "";
}

function titleFromFile(filePath) {
  const base = path.basename(filePath, path.extname(filePath));
  return base
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, 60);
}

async function probeDuration(filePath) {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        filePath,
      ],
      { timeout: 4000 },
    );
    const value = Number.parseFloat(stdout.trim());
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  } catch {
    return 0;
  }
}

async function seedLibrary() {
  const seeds = [];
  const demo = demoDir();
  let index = 0;
  for (const item of DEMO_SOUNDS) {
    const source = path.join(demo, item.file);
    if (!fs.existsSync(source)) continue;
    const id = crypto.randomUUID();
    const file = `${id}.wav`;
    await fsp.copyFile(source, path.join(soundsDir, file));
    seeds.push({
      id,
      name: item.name,
      file,
      category: item.category,
      duration: item.duration,
      peaks: [],
      hotkey: `CommandOrControl+Shift+${index + 1}`,
      volume: 1,
      favorite: index === 1 || index === 4,
      createdAt: Date.now() + index,
      lastPlayed: 0,
      plays: 0,
    });
    index += 1;
  }
  library = { version: 1, sounds: seeds, settings: { ...DEFAULT_SETTINGS } };
  await writeLibrary();
}

async function loadLibrary() {
  soundsDir = path.join(app.getPath("userData"), "sounds");
  libraryPath = path.join(app.getPath("userData"), "library.json");
  await fsp.mkdir(soundsDir, { recursive: true });

  const freshInstall = !fs.existsSync(libraryPath);
  if (freshInstall) {
    await seedLibrary();
    return;
  }

  try {
    const raw = JSON.parse(await fsp.readFile(libraryPath, "utf8"));
    const sounds = Array.isArray(raw.sounds) ? raw.sounds : [];
    library = {
      version: 1,
      sounds: sounds
        .filter(
          (sound) =>
            sound &&
            typeof sound.id === "string" &&
            typeof sound.file === "string" &&
            fs.existsSync(path.join(soundsDir, sound.file)),
        )
        .map((sound) => ({
          id: sound.id,
          name: typeof sound.name === "string" ? sound.name : "Untitled",
          file: sound.file,
          category:
            typeof sound.category === "string" ? sound.category : "Unsorted",
          duration: Number(sound.duration) || 0,
          peaks: cleanPeaks(sound.peaks),
          hotkey: typeof sound.hotkey === "string" ? sound.hotkey : "",
          volume:
            typeof sound.volume === "number"
              ? Math.min(1, Math.max(0, sound.volume))
              : 1,
          favorite: Boolean(sound.favorite),
          createdAt: Number(sound.createdAt) || Date.now(),
          lastPlayed: Number(sound.lastPlayed) || 0,
          plays: Number(sound.plays) || 0,
        })),
      settings: cleanSettings(raw.settings),
    };
  } catch (error) {
    console.error("Could not read library, starting fresh.", error);
    library = { version: 1, sounds: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  if (useGnomeShortcuts) {
    lastShortcutResults = [];
    return [];
  }
  const results = [];
  for (const sound of library.sounds) {
    if (!sound.hotkey) continue;
    try {
      const registered = globalShortcut.register(sound.hotkey, () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("hotkey:play", sound.id);
        }
      });
      results.push({
        id: sound.id,
        hotkey: sound.hotkey,
        ok: registered,
        reason: registered ? "" : "Another app is using this shortcut",
      });
    } catch (error) {
      results.push({
        id: sound.id,
        hotkey: sound.hotkey,
        ok: false,
        reason: error instanceof Error ? error.message : "Invalid shortcut",
      });
    }
  }
  lastShortcutResults = results;
  return results;
}

function windowFromEvent(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

async function runCommand(command, args = []) {
  try {
    const { stdout } = await execFileAsync(command, args, {
      timeout: 6000,
      maxBuffer: 1024 * 1024 * 4,
    });
    return { ok: true, stdout: stdout.trim(), stderr: "" };
  } catch (error) {
    return {
      ok: false,
      stdout: error && error.stdout ? String(error.stdout).trim() : "",
      stderr: error && error.stderr ? String(error.stderr).trim() : "",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

function gnomeShortcutsAvailable() {
  return (
    process.platform === "linux" &&
    /gnome/i.test(process.env.XDG_CURRENT_DESKTOP || "") &&
    fs.existsSync("/usr/bin/gsettings") &&
    fs.existsSync("/usr/bin/curl")
  );
}

function portalShortcutsFailed() {
  if (process.env.SIDETONE_FORCE_PORTAL_FAILURE === "1") return true;
  return (
    process.platform === "linux" &&
    process.env.XDG_SESSION_TYPE === "wayland" &&
    lastShortcutResults.length > 0 &&
    lastShortcutResults.every((result) => !result.ok)
  );
}

function gnomeKeybindingPath(soundId) {
  return `${GNOME_CUSTOM_BASE}sidetone-${soundId}/`;
}

function gnomeBinding(accelerator) {
  const modifiers = {
    CommandOrControl: "<Control>",
    Control: "<Control>",
    Command: "<Super>",
    Super: "<Super>",
    Alt: "<Alt>",
    Shift: "<Shift>",
  };
  const keys = {
    Space: "space",
    Tab: "Tab",
    Return: "Return",
    Enter: "Return",
    Backspace: "BackSpace",
    Delete: "Delete",
    Insert: "Insert",
    Up: "Up",
    Down: "Down",
    Left: "Left",
    Right: "Right",
    Home: "Home",
    End: "End",
    PageUp: "Page_Up",
    PageDown: "Page_Down",
    Escape: "Escape",
    Plus: "plus",
    "-": "minus",
    "=": "equal",
    "[": "bracketleft",
    "]": "bracketright",
    "\\": "backslash",
    ";": "semicolon",
    "'": "apostrophe",
    ",": "comma",
    ".": "period",
    "/": "slash",
    "`": "grave",
  };
  const parts = accelerator.split("+");
  const key = parts.pop() || "";
  return `${parts.map((part) => modifiers[part] || part).join("")}${
    keys[key] || key
  }`;
}

function gnomeControlCommand(soundId) {
  const socket = controlSocketPath.replace(/'/g, "'\\''");
  return `curl -s --unix-socket '${socket}' 'http://localhost/play/${soundId}'`;
}

async function readGnomePaths() {
  const result = await runCommand("gsettings", [
    "get",
    GNOME_MEDIA_KEYS,
    "custom-keybindings",
  ]);
  if (!result.ok) return [];
  return [...result.stdout.matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

async function writeGnomePaths(paths) {
  const value = paths.length
    ? `[${paths.map((item) => `'${item}'`).join(", ")}]`
    : "@as []";
  return runCommand("gsettings", [
    "set",
    GNOME_MEDIA_KEYS,
    "custom-keybindings",
    value,
  ]);
}

async function shortcutState() {
  const available = gnomeShortcutsAvailable();
  const paths = available ? await readGnomePaths() : [];
  const installed = paths.filter((item) => item.includes("/sidetone-")).length;
  return {
    portalFailed: portalShortcutsFailed(),
    gnomeAvailable: available,
    gnomeInstalled: installed,
    total: library.sounds.filter((sound) => sound.hotkey).length,
    socketPath: controlSocketPath,
  };
}

async function installGnomeShortcuts() {
  if (!gnomeShortcutsAvailable()) {
    return {
      ok: false,
      message: "GNOME custom shortcuts are not available in this session.",
      state: await shortcutState(),
    };
  }
  if (!controlSocketPath) {
    return {
      ok: false,
      message: "The local shortcut listener is not running.",
      state: await shortcutState(),
    };
  }

  const existing = await readGnomePaths();
  const keep = existing.filter((item) => !item.includes("/sidetone-"));
  const ours = [];
  const desired = library.sounds.filter((sound) => sound.hotkey);

  for (const sound of desired) {
    const keyPath = gnomeKeybindingPath(sound.id);
    const schema = `${GNOME_KEYBINDING_SCHEMA}:${keyPath}`;
    const settings = [
      ["name", `Sidetone: ${sound.name}`],
      ["command", gnomeControlCommand(sound.id)],
      ["binding", gnomeBinding(sound.hotkey)],
    ];
    for (const [key, value] of settings) {
      const result = await runCommand("gsettings", [
        "set",
        schema,
        key,
        value,
      ]);
      if (!result.ok) {
        return {
          ok: false,
          message: `GNOME rejected the ${sound.name} shortcut.`,
          state: await shortcutState(),
        };
      }
    }
    ours.push(keyPath);
  }

  const written = await writeGnomePaths([...keep, ...ours]);
  if (!written.ok) {
    return {
      ok: false,
      message: "Could not write GNOME custom shortcuts.",
      state: await shortcutState(),
    };
  }
  useGnomeShortcuts = true;
  globalShortcut.unregisterAll();
  lastShortcutResults = [];
  return {
    ok: true,
    state: await shortcutState(),
  };
}

async function removeGnomeShortcuts() {
  if (!gnomeShortcutsAvailable()) {
    return {
      ok: false,
      message: "GNOME custom shortcuts are not available in this session.",
      state: await shortcutState(),
    };
  }

  const existing = await readGnomePaths();
  const ours = existing.filter((item) => item.includes("/sidetone-"));
  const keep = existing.filter((item) => !item.includes("/sidetone-"));
  await writeGnomePaths(keep);

  for (const keyPath of ours) {
    const schema = `${GNOME_KEYBINDING_SCHEMA}:${keyPath}`;
    for (const key of ["name", "command", "binding"]) {
      await runCommand("gsettings", ["reset", schema, key]);
    }
  }

  useGnomeShortcuts = false;
  registerHotkeys();
  return {
    ok: true,
    state: await shortcutState(),
  };
}

function startControlServer() {
  controlSocketPath = path.join(app.getPath("userData"), "control.sock");
  try {
    fs.unlinkSync(controlSocketPath);
  } catch {}

  controlServer = http.createServer((request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    let url;
    try {
      url = new URL(request.url || "/", "http://localhost");
    } catch {
      response.writeHead(400);
      response.end("Bad request");
      return;
    }

    if (url.pathname.startsWith("/play/")) {
      const id = decodeURIComponent(url.pathname.slice("/play/".length));
      const sound = library.sounds.find((item) => item.id === id);
      if (!sound) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("hotkey:play", id);
      }
      response.writeHead(204);
      response.end();
      return;
    }

    if (url.pathname === "/stop") {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("control:stop");
      }
      response.writeHead(204);
      response.end();
      return;
    }

    response.writeHead(404);
    response.end("Not found");
  });

  controlServer.on("error", (error) => {
    console.error("Local shortcut listener failed", error);
  });
  controlServer.listen(controlSocketPath, () => {
    try {
      fs.chmodSync(controlSocketPath, 0o600);
    } catch {}
  });
}

async function listPulseDevices() {
  const [sinksRaw, sourcesRaw, modulesRaw, defaultSink, defaultSource] =
    await Promise.all([
      runCommand("pactl", ["--format=json", "list", "sinks"]),
      runCommand("pactl", ["--format=json", "list", "sources"]),
      runCommand("pactl", ["list", "short", "modules"]),
      runCommand("pactl", ["get-default-sink"]),
      runCommand("pactl", ["get-default-source"]),
    ]);

  if (!sinksRaw.ok) {
    return { available: false, sinks: [], sources: [], modules: [] };
  }

  let sinks = [];
  let sources = [];
  try {
    sinks = JSON.parse(sinksRaw.stdout);
  } catch {}
  try {
    sources = JSON.parse(sourcesRaw.stdout);
  } catch {}

  const modules = modulesRaw.ok
    ? modulesRaw.stdout
        .split("\n")
        .filter((line) => /^\d+\t/.test(line))
        .map((line) => {
          const [id, name, ...rest] = line.split("\t");
          return { id, name, args: rest.join("\t") };
        })
    : [];

  return {
    available: true,
    defaultSink: defaultSink.ok ? defaultSink.stdout : "",
    defaultSource: defaultSource.ok ? defaultSource.stdout : "",
    sinks: sinks.map((sink) => ({
      name: sink.name,
      description: sink.description,
      isDefault: sink.name === defaultSink.stdout,
    })),
    sources: sources
      .filter((source) => !source.name.endsWith(".monitor"))
      .map((source) => ({
        name: source.name,
        description: source.description,
        isDefault: source.name === defaultSource.stdout,
      })),
    modules,
  };
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function powershellQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function downloadDriverFile(url, destination, expectedHash) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Driver download failed with HTTP ${response.status}.`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const hash = crypto.createHash("sha256").update(buffer).digest("hex");
  if (expectedHash && hash !== expectedHash) {
    throw new Error("Driver download checksum did not match.");
  }
  await fsp.writeFile(destination, buffer);
  return hash;
}

async function windowsVirtualDriverInstalled(refresh = false) {
  const now = Date.now();
  if (!refresh && now - windowsDriverCache.checkedAt < 2000) {
    return windowsDriverCache.value;
  }

  let installed = false;
  const script = [
    "$names = Get-PnpDevice -Class AudioEndpoint -Status OK -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FriendlyName;",
    "$names -join '|'",
  ].join(" ");
  const result = await runCommand("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    script,
  ]);
  if (result.ok) {
    installed = /CABLE Input|CABLE Output|VoiceMeeter Input|VoiceMeeter Output/i.test(
      result.stdout,
    );
  }

  if (!installed) {
    const registry = await runCommand("reg", [
      "query",
      "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Render",
      "/s",
      "/f",
      "CABLE Input",
    ]);
    installed = registry.ok && /CABLE Input/i.test(registry.stdout);
  }

  windowsDriverCache = { value: installed, checkedAt: now };
  return installed;
}

async function virtualDriverInstalled(refresh = false) {
  if (IS_MAC) return fs.existsSync(BLACKHOLE_PATH);
  if (IS_WIN) return windowsVirtualDriverInstalled(refresh);
  return process.platform === "linux";
}

async function installMacDriver() {
  const temp = await fsp.mkdtemp(
    path.join(app.getPath("temp"), "sidetone-driver-"),
  );
  const pkg = path.join(temp, "BlackHole2ch.pkg");
  const scriptPath = path.join(temp, "install.sh");

  try {
    await downloadDriverFile(BLACKHOLE_URL, pkg, BLACKHOLE_SHA256);
    const script = [
      "#!/bin/sh",
      "set -e",
      `/usr/sbin/installer -pkg ${shellQuote(pkg)} -target /`,
      "/usr/bin/killall coreaudiod >/dev/null 2>&1 || true",
      "",
    ].join("\n");
    await fsp.writeFile(scriptPath, script, { mode: 0o700 });
    const appleScript = `do shell script "/bin/sh ${shellQuote(scriptPath)}" with administrator privileges`;
    await execFileAsync("osascript", ["-e", appleScript], {
      timeout: 300000,
      maxBuffer: 1024 * 1024 * 4,
    });
    await new Promise((resolve) => setTimeout(resolve, 1600));
    return {
      ok: true,
      message: `${BLACKHOLE_NAME} is installed. Select it in your call app.`,
      status: await routingStatus(),
    };
  } finally {
    await fsp.rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}

async function installWindowsDriver() {
  const temp = await fsp.mkdtemp(
    path.join(app.getPath("temp"), "sidetone-driver-"),
  );
  const zip = path.join(temp, "VBCABLE_Driver_Pack46.zip");
  const extractDir = path.join(temp, "vbcable");

  try {
    await downloadDriverFile(VBCABLE_URL, zip, VBCABLE_SHA256);
    const expand = [
      `Expand-Archive -LiteralPath ${powershellQuote(zip)}`,
      `-DestinationPath ${powershellQuote(extractDir)} -Force`,
    ].join(" ");
    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", expand],
      { timeout: 120000 },
    );

    let setup = path.join(extractDir, "VBCABLE_Setup_x64.exe");
    if (!fs.existsSync(setup)) {
      setup = path.join(extractDir, "VBCABLE_Setup.exe");
    }
    if (!fs.existsSync(setup)) {
      throw new Error("The VB-Cable installer was not found in the package.");
    }

    const elevated = `Start-Process -FilePath ${powershellQuote(setup)} -Verb RunAs -Wait`;
    await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        elevated,
      ],
      { timeout: 600000, maxBuffer: 1024 * 1024 * 4 },
    );

    windowsDriverCache = { value: false, checkedAt: 0 };
    let installed = false;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      installed = await windowsVirtualDriverInstalled(true);
      if (installed) break;
    }
    return {
      ok: true,
      needsRestart: !installed,
      message: installed
        ? `${VBCABLE_NAME} is installed. Select ${VBCABLE_INPUT} in your call app.`
        : "The VB-Cable installer finished. Reboot if Windows asks, then refresh devices.",
      status: await routingStatus(),
    };
  } finally {
    await fsp.rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}

async function installVirtualDriver() {
  if (driverInstalling) {
    return {
      ok: false,
      message: "A virtual audio driver install is already running.",
      status: await routingStatus(),
    };
  }
  if (!IS_MAC && !IS_WIN) {
    return {
      ok: false,
      message: "This platform does not need a separate virtual audio driver.",
      status: await routingStatus(),
    };
  }

  driverInstalling = true;
  try {
    return IS_MAC ? await installMacDriver() : await installWindowsDriver();
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "The virtual audio driver could not be installed.",
      status: await routingStatus(),
    };
  } finally {
    driverInstalling = false;
  }
}

async function routingStatus() {
  if (IS_MAC || IS_WIN) {
    const installed = await virtualDriverInstalled();
    return {
      platform: process.platform,
      available: true,
      supported: true,
      active: installed,
      sink: installed,
      loopback: false,
      driverInstalled: installed,
      driverName: IS_MAC ? BLACKHOLE_NAME : VBCABLE_NAME,
      canInstall: !installed,
      virtualInputLabel: IS_MAC ? BLACKHOLE_NAME : VBCABLE_INPUT,
      virtualOutputLabel: IS_MAC ? BLACKHOLE_NAME : VBCABLE_OUTPUT,
      sinks: [],
      sources: [],
      modules: [],
      message: installed
        ? ""
        : "Install the virtual audio device once to route your mic and the board into any app.",
    };
  }

  if (process.platform !== "linux") {
    return {
      platform: process.platform,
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
      message: "Virtual mic routing is not implemented on this platform.",
    };
  }

  const pulse = await listPulseDevices();
  if (!pulse.available) {
    return {
      platform: "linux",
      available: false,
      supported: true,
      active: false,
      sink: false,
      loopback: false,
      driverInstalled: false,
      driverName: "PipeWire",
      canInstall: false,
      sinks: [],
      sources: [],
      modules: [],
      message: "pactl was not found or PipeWire is not running.",
    };
  }

  const sinkModule = pulse.modules.find(
    (mod) =>
      mod.name === "module-null-sink" &&
      mod.args.includes(`sink_name=${SINK_NAME}`),
  );
  const loopbackModule = pulse.modules.find(
    (mod) =>
      mod.name === "module-loopback" &&
      mod.args.includes(`sink=${SINK_NAME}`),
  );
  const sinkEntry = pulse.sinks.find((sink) => sink.name === SINK_NAME);
  const loopbackSourceMatch = loopbackModule
    ? loopbackModule.args.match(/source=([^\s]+)/)
    : null;

  return {
    platform: "linux",
    available: true,
    supported: true,
    active: Boolean(sinkModule && loopbackModule),
    sink: Boolean(sinkEntry),
    loopback: Boolean(loopbackModule),
    driverInstalled: Boolean(sinkModule),
    driverName: "PipeWire",
    canInstall: false,
    virtualInputLabel: `${SINK_NAME}.monitor`,
    virtualOutputLabel: sinkEntry ? sinkEntry.description : "Sidetone_Bus",
    sinkName: SINK_NAME,
    sinkDescription: sinkEntry ? sinkEntry.description : "Sidetone_Bus",
    monitorSource: `${SINK_NAME}.monitor`,
    sourceName: loopbackSourceMatch ? loopbackSourceMatch[1] : "",
    sinks: pulse.sinks,
    sources: pulse.sources,
    modules: pulse.modules.map(({ id, name, args }) => ({ id, name, args })),
  };
}

async function enableRouting(sourceName) {
  if (IS_MAC || IS_WIN) {
    const status = await routingStatus();
    if (!status.driverInstalled) {
      return {
        ok: false,
        message: "Install the virtual audio device first.",
        status,
      };
    }
    return { ok: true, status };
  }

  const pulse = await listPulseDevices();
  if (!pulse.available) {
    return {
      ok: false,
      message: "PipeWire / pactl is not available on this system.",
    };
  }

  const existing = await routingStatus();
  let source = sourceName || existing.sourceName || pulse.defaultSource;

  if (!source) {
    return { ok: false, message: "No microphone input was found." };
  }

  let sinkModule = pulse.modules.find(
    (mod) =>
      mod.name === "module-null-sink" &&
      mod.args.includes(`sink_name=${SINK_NAME}`),
  );
  if (!sinkModule) {
    const created = await runCommand("pactl", [
      "load-module",
      "module-null-sink",
      `sink_name=${SINK_NAME}`,
      "sink_properties=device.description=Sidetone_Bus",
    ]);
    if (!created.ok) {
      return {
        ok: false,
        message: created.stderr || "Could not create the Sidetone audio bus.",
      };
    }
  }

  const refresher = await listPulseDevices();
  const currentLoopback = refresher.modules.find(
    (mod) =>
      mod.name === "module-loopback" && mod.args.includes(`sink=${SINK_NAME}`),
  );
  const currentSourceMatch = currentLoopback
    ? currentLoopback.args.match(/source=([^\s]+)/)
    : null;
  const currentSource = currentSourceMatch ? currentSourceMatch[1] : "";

  if (currentLoopback && currentSource !== source) {
    await runCommand("pactl", ["unload-module", currentLoopback.id]);
  }

  if (!currentLoopback || currentSource !== source) {
    const created = await runCommand("pactl", [
      "load-module",
      "module-loopback",
      `source=${source}`,
      `sink=${SINK_NAME}`,
      "latency_msec=15",
      "source_dont_move=true",
      "sink_dont_move=true",
    ]);
    if (!created.ok) {
      return {
        ok: false,
        message:
          created.stderr ||
          "The Sidetone bus was created, but the microphone loopback failed.",
      };
    }
  }

  library.settings.micSource = source;
  await writeLibrary();
  return { ok: true, status: await routingStatus() };
}

async function disableRouting() {
  if (IS_MAC || IS_WIN) {
    return { ok: true, status: await routingStatus() };
  }

  const pulse = await listPulseDevices();
  if (!pulse.available) return { ok: true };

  const targets = pulse.modules.filter(
    (mod) =>
      (mod.name === "module-loopback" && mod.args.includes(`sink=${SINK_NAME}`)) ||
      (mod.name === "module-null-sink" &&
        mod.args.includes(`sink_name=${SINK_NAME}`)),
  );

  // Unload loopbacks first so the sink disappears cleanly.
  targets.sort((a, b) =>
    a.name === "module-loopback" && b.name !== "module-loopback" ? -1 : 1,
  );
  for (const mod of targets) {
    await runCommand("pactl", ["unload-module", mod.id]);
  }
  return { ok: true, status: await routingStatus() };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: "#0a0c09",
    title: "Sidetone",
    icon: app.isPackaged
      ? undefined
      : path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("maximize", () =>
    mainWindow.webContents.send("window:maximized", true),
  );
  mainWindow.on("unmaximize", () =>
    mainWindow.webContents.send("window:maximized", false),
  );
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

function registerIpc() {
  ipcMain.handle("library:load", async () => {
    const conflicts = registerHotkeys();
    return { ...publicLibrary(), conflicts };
  });

  ipcMain.handle("sound:import", async (_event, filePaths) => {
    if (!Array.isArray(filePaths) || filePaths.length === 0) {
      return { ok: false, message: "No files were selected." };
    }

    const added = [];
    const rejected = [];
    for (const filePath of filePaths) {
      try {
        const absolute = path.resolve(String(filePath));
        const extension = path.extname(absolute).toLowerCase();
        if (!AUDIO_EXTENSIONS.has(extension)) {
          rejected.push(path.basename(absolute));
          continue;
        }
        const stat = await fsp.stat(absolute);
        if (!stat.isFile()) {
          rejected.push(path.basename(absolute));
          continue;
        }
        const id = crypto.randomUUID();
        const file = `${id}${extension}`;
        await fsp.copyFile(absolute, path.join(soundsDir, file));
        const sound = {
          id,
          name: titleFromFile(absolute),
          file,
          category: "Unsorted",
          duration: await probeDuration(absolute),
          peaks: [],
          hotkey: nextHotkey(),
          volume: 1,
          favorite: false,
          createdAt: Date.now(),
          lastPlayed: 0,
          plays: 0,
        };
        library.sounds.push(sound);
        added.push(publicSound(sound));
      } catch (error) {
        console.error("Import failed", filePath, error);
        rejected.push(path.basename(String(filePath)));
      }
    }

    if (added.length) {
      await writeLibrary();
      registerHotkeys();
    }
    return {
      ok: added.length > 0,
      added,
      rejected,
      message:
        added.length === 0
          ? "Those files did not look like supported audio."
          : "",
    };
  });

  ipcMain.handle("sound:analyzed", async (_event, payload) => {
    const sound = library.sounds.find((item) => item.id === payload?.id);
    if (!sound) return { ok: false };
    const duration = Number(payload.duration);
    if (Number.isFinite(duration) && duration > 0) {
      sound.duration = Math.round(duration * 100) / 100;
    }
    const peaks = cleanPeaks(payload.peaks);
    if (peaks.length) sound.peaks = peaks;
    await writeLibrary();
    return { ok: true };
  });

  ipcMain.handle("sound:update", async (_event, id, patch) => {
    const sound = library.sounds.find((item) => item.id === id);
    if (!sound) return { ok: false, message: "Sound not found." };
    if (typeof patch?.name === "string") sound.name = patch.name.slice(0, 60);
    if (typeof patch?.category === "string") {
      sound.category = patch.category.trim().slice(0, 40) || "Unsorted";
    }
    if (typeof patch?.hotkey === "string") sound.hotkey = patch.hotkey;
    if (typeof patch?.volume === "number") {
      sound.volume = Math.min(1, Math.max(0, patch.volume));
    }
    if (typeof patch?.favorite === "boolean") sound.favorite = patch.favorite;
    await writeLibrary();
    const conflicts = registerHotkeys();
    return { ok: true, sound: publicSound(sound), conflicts };
  });

  ipcMain.handle("sound:delete", async (_event, id) => {
    const index = library.sounds.findIndex((item) => item.id === id);
    if (index === -1) return { ok: false, message: "Sound not found." };
    const [removed] = library.sounds.splice(index, 1);
    try {
      await fsp.unlink(path.join(soundsDir, removed.file));
    } catch {}
    await writeLibrary();
    registerHotkeys();
    return { ok: true };
  });

  ipcMain.handle("sound:played", async (_event, id) => {
    const sound = library.sounds.find((item) => item.id === id);
    if (!sound) return { ok: false };
    sound.lastPlayed = Date.now();
    sound.plays = (sound.plays || 0) + 1;
    await writeLibrary();
    return { ok: true };
  });

  ipcMain.handle("settings:save", async (_event, patch) => {
    library.settings = cleanSettings({ ...library.settings, ...patch });
    await writeLibrary();
    return { ok: true, settings: { ...library.settings } };
  });

  ipcMain.handle("routing:status", async () => routingStatus());
  ipcMain.handle("routing:enable", async (_event, sourceName) =>
    enableRouting(sourceName),
  );
  ipcMain.handle("routing:disable", async () => disableRouting());
  ipcMain.handle("routing:install-driver", async () => installVirtualDriver());

  ipcMain.handle("shortcuts:state", async () => shortcutState());
  ipcMain.handle("shortcuts:install-gnome", async () =>
    installGnomeShortcuts(),
  );
  ipcMain.handle("shortcuts:remove-gnome", async () => removeGnomeShortcuts());

  ipcMain.handle("window:minimize", (event) => {
    windowFromEvent(event)?.minimize();
  });
  ipcMain.handle("window:toggleMaximize", (event) => {
    const win = windowFromEvent(event);
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle("window:close", (event) => {
    windowFromEvent(event)?.close();
  });
  ipcMain.handle("window:isMaximized", (event) => {
    return windowFromEvent(event)?.isMaximized() ?? false;
  });
}

app.whenReady().then(async () => {
  await loadLibrary();
  startControlServer();

  if (gnomeShortcutsAvailable()) {
    const paths = await readGnomePaths();
    useGnomeShortcuts = paths.some((item) => item.includes("/sidetone-"));
    if (useGnomeShortcuts) await installGnomeShortcuts();
  }

  registerIpc();

  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      callback(
        permission === "media" ||
          permission === "mediaKeySystem" ||
          permission === "speaker-selection" ||
          permission === "audioCapture",
      );
    },
  );
  session.defaultSession.setPermissionCheckHandler(
    (_webContents, permission) => {
      return (
        permission === "media" ||
        permission === "speaker-selection" ||
        permission === "audioCapture"
      );
    },
  );

  protocol.handle("sidetone", async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== "sounds") {
        return new Response("Not found", { status: 404 });
      }
      const file = path.basename(decodeURIComponent(url.pathname));
      const absolute = path.join(soundsDir, file);
      if (!absolute.startsWith(soundsDir) || !fs.existsSync(absolute)) {
        return new Response("Not found", { status: 404 });
      }
      const response = await net.fetch(pathToFileURL(absolute).toString());
      const headers = new Headers(response.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cross-Origin-Resource-Policy", "cross-origin");
      headers.set("Cache-Control", "no-store");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });

  createWindow();
  registerHotkeys();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  if (controlServer) {
    controlServer.close();
    try {
      fs.unlinkSync(controlSocketPath);
    } catch {}
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
