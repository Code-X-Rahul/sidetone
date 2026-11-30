# Sidetone

A local soundboard that can play into Discord, Zoom, or any other app that accepts a microphone.

Sidetone stores your sounds, gives each one a global shortcut, and mixes the board into a virtual microphone on Linux. The virtual mic carries both your real voice and the sound effects, so other people hear the board exactly when you fire it.

![Sidetone soundboard](docs/screenshot.png)

## What it does

- Stores WAV, MP3, OGG, FLAC, M4A, AAC, Opus, and WebM files locally
- Plays overlapping sounds with low latency
- Global shortcuts that work while another app is focused
- A GNOME custom-keybinding fallback for desktops that block app-level shortcuts
- Collections, favorites, search, recent plays, and per-sound volume
- Waveform previews generated from the actual audio
- A PipeWire virtual microphone that mixes your real mic with the board
- Optional local monitoring so you hear what the call hears
- No account, no cloud, no uploads

## Requirements

- Linux with PipeWire and `pactl` for virtual mic routing
- Node.js 22.12 or newer
- `ffprobe` is optional; it makes imported sound durations show up immediately

The soundboard itself runs anywhere Electron runs. The virtual mic feature is Linux/PipeWire only for now.

## Run it

```bash
npm install
npm run dev
```

The production build is:

```bash
npm run build
npm start
```

Build a Linux AppImage and Debian package with:

```bash
npm run dist
```

Or build an unpacked app without creating installers:

```bash
npm run dist:dir
```

To preview only the interface in a browser, without virtual mic support:

```bash
npm run dev:web
```

## Route it into Discord

1. Open **Routing** from the sidebar or the gear icon and click **Enable routing**.
   Sidetone creates a virtual sink called `Sidetone_Bus` and loops your microphone into it.
2. In Discord, open **Voice & Video** and set **Input Device** to **Monitor of Sidetone_Bus**.
3. Set **Input Profile** to **Custom**, then turn off noise suppression, echo cancellation, and automatic gain control. Discord's cleanup can swallow music.
4. Flip **Voice chat** on in the bottom dock.
5. Fire a sound with a global shortcut or by clicking a card.

Use headphones. If speakers are loud enough to reach your microphone, the call will hear the board twice.

## Shortcuts

The first eight sounds get `Ctrl+Shift+1` through `Ctrl+Shift+8` by default. Change a shortcut from a sound's edit panel or by right-clicking a sound.

Shortcuts are registered globally while Sidetone is running. If another app owns a shortcut, Sidetone reports the conflict in the shortcuts panel.

On Wayland, Electron asks the desktop's GlobalShortcuts portal for permission. Some GNOME sessions reject that request. When that happens, Sidetone offers a one-click fallback: it writes the shortcuts into GNOME's own custom keybindings under **Settings > Keyboard > Custom Shortcuts**. Those bindings call a small local socket, so they still work while Discord is focused. Remove them again from the Shortcuts panel. The app must be running for either shortcut method to fire.

Sidetone also has `SIDETONE_FORCE_PORTAL_FAILURE=1` for testing the GNOME fallback UI.

## How the routing works

Sidetone asks PipeWire for two modules:

- a null sink named `sidetone_bus`
- a loopback from your default microphone into that sink

The app plays sounds to `sidetone_bus` with `HTMLMediaElement.setSinkId()`. Discord captures `sidetone_bus.monitor`, which contains your microphone plus the board. When local monitoring is on, Sidetone also plays a second copy to your speakers or headphones.

Nothing is uploaded. All processing stays on the machine.

## Data

Library metadata and audio files live in:

```text
~/.config/Sidetone/
  library.json
  control.sock    local shortcut listener, only while the app is running
  sounds/
```

The app seeds eight original demo sounds on first launch. Deleting a sound removes its file from `sounds/`.

## Project layout

```text
electron/
  main.cjs        window, storage, global shortcuts, PipeWire routing
  preload.cjs     safe renderer bridge
src/
  App.tsx         application state and layout
  components/     sound cards, routing panel, modals, transport
  lib/audio.ts    playback, blob caching, waveform analysis
  lib/bridge.ts   Electron or browser adapter
resources/
  demo/           generated demo sounds
```

## Known limits

- Virtual mic routing is Linux/PipeWire only.
- Soundboard audio is stereo, not per-application routing.
- Hotkeys are global but assigned one sound at a time.
- There is no cloud sync or account system. The library is local by design.
