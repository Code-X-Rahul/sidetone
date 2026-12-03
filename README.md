# Sidetone

A local soundboard that can play into Discord, Zoom, or any other app that accepts a microphone.

Sidetone stores your sounds, gives each one a global shortcut, and mixes the board into a virtual microphone. The virtual mic carries both your real voice and the sound effects, so other people hear the board exactly when you fire it.

Linux uses PipeWire. macOS uses BlackHole. Windows uses VB-Cable. On macOS and Windows the app captures your microphone and mixes it in itself, so there is no VoiceMeeter, no aggregate device, and no manual mic routing.

[Download](https://sidetone.evileyedev.in/) · [Latest release](https://github.com/Code-X-Rahul/sidetone/releases/latest)

![Sidetone soundboard](docs/screenshot.png)

## What it does

- Stores WAV, MP3, OGG, FLAC, M4A, AAC, Opus, and WebM files locally
- Plays overlapping sounds with low latency
- Global shortcuts that work while another app is focused
- A GNOME custom-keybinding fallback for desktops that block app-level shortcuts
- Collections, favorites, search, recent plays, and per-sound volume
- Waveform previews generated from the actual audio
- A virtual microphone that mixes your real mic with the board
- One-time guided virtual audio driver install on macOS and Windows
- Optional local monitoring so you hear what the call hears
- No account, no cloud, no uploads

## Requirements

- Linux with PipeWire and `pactl`
- macOS with BlackHole 2ch, installed from the Routing panel
- Windows 10/11 with VB-Cable, installed from the Routing panel
- Node.js 22.12 or newer for development
- `ffprobe` is optional; it makes imported sound durations show up immediately

The macOS and Windows driver links point at the official BlackHole and VB-Cable installers. Admin approval is required once.

- BlackHole 2ch, GPL-3.0: https://existential.audio/blackhole/
- VB-Cable, donationware: https://vb-audio.com/Cable/

VB-Cable's license does not permit integrating its package into another installer without permission from VB-Audio. Sidetone downloads the official package and opens the official installer rather than bundling or modifying it, but obtain permission from VB-Audio before distributing a commercial build.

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

Build for the current platform with:

```bash
npm run dist
```

On Linux, `npm run dist` creates an AppImage. Build a Debian package with:

```bash
npm run dist:deb
```

On Fedora, the Debian builder needs the `libxcrypt-compat` package. The AppImage has no such dependency.

Platform-specific packaging:

```bash
npm run dist:mac
npm run dist:win
```

Build macOS packages on macOS and Windows packages on Windows. Distribution builds should be signed and notarized; this repository does not include signing certificates.

Or build an unpacked app without creating installers:

```bash
npm run dist:dir
```

To preview only the interface in a browser, without virtual mic support:

```bash
npm run dev:web
```

## Website and releases

The landing page is live at https://sidetone.evileyedev.in/ and the source is in `docs/`. It links to the latest GitHub Release and offers direct downloads for Linux, Windows, and macOS.

Enable Pages in the repository under **Settings → Pages → Build and deployment → Source: GitHub Actions**. The custom domain is recorded in `docs/CNAME`. The `Deploy site` workflow publishes any change under `docs/`.

To publish a release, push a version tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The `Release` workflow builds Linux, Windows, and macOS packages, then creates a GitHub Release with:

```text
Sidetone-0.1.0.AppImage
Sidetone-0.1.0-win.exe
Sidetone-0.1.0-win.zip
Sidetone-0.1.0-mac.dmg
Sidetone-0.1.0-mac.zip
```

The macOS and Windows packages are unsigned unless signing credentials are added to the workflow. Sign and notarize before sharing them with non-technical users.

## Install the AppImage on Linux

The AppImage is portable. Running it does not install anything system-wide. The steps below add a per-user launcher and application-menu entry.

First, make it executable and install FUSE 2. Fedora 43 does not include it by default:

```bash
cd /path/to/sidetone/release
chmod +x Sidetone-0.1.0.AppImage
sudo dnf install fuse-libs
```

Run it:

```bash
./Sidetone-0.1.0.AppImage
```

If you do not want to install `fuse-libs`, launch it with the extract-and-run fallback:

```bash
./Sidetone-0.1.0.AppImage --appimage-extract-and-run
```

### Add it to the app menu

These commands install Sidetone for the current user only:

```bash
mkdir -p ~/.local/bin
mkdir -p ~/.local/share/applications
mkdir -p ~/.local/share/icons/hicolor/512x512/apps

cp release/Sidetone-0.1.0.AppImage ~/.local/bin/sidetone.AppImage
chmod 755 ~/.local/bin/sidetone.AppImage
ln -sf ~/.local/bin/sidetone.AppImage ~/.local/bin/sidetone

cp build/icon.png ~/.local/share/icons/hicolor/512x512/apps/sidetone.png

cat > ~/.local/share/applications/sidetone.desktop <<EOF
[Desktop Entry]
Name=Sidetone
Comment=Soundboard that routes into voice chat
Exec=$HOME/.local/bin/sidetone.AppImage
Icon=sidetone
Terminal=false
Type=Application
StartupNotify=true
StartupWMClass=Sidetone
Categories=AudioVideo;Audio;
Keywords=soundboard;audio;discord;microphone;
EOF

update-desktop-database ~/.local/share/applications
gtk-update-icon-cache -f -t ~/.local/share/icons/hicolor
```

Launch **Sidetone** from the GNOME applications menu, or run:

```bash
~/.local/bin/sidetone
```

If the menu entry does not appear immediately, log out and back in.

### Update

Replace the installed AppImage:

```bash
cp release/Sidetone-0.1.0.AppImage ~/.local/bin/sidetone.AppImage
chmod 755 ~/.local/bin/sidetone.AppImage
```

### Uninstall

```bash
rm ~/.local/bin/sidetone.AppImage ~/.local/bin/sidetone
rm ~/.local/share/applications/sidetone.desktop
rm ~/.local/share/icons/hicolor/512x512/apps/sidetone.png
update-desktop-database ~/.local/share/applications
```

Settings and sounds remain in `~/.config/Sidetone` and can be deleted separately.

## Route it into Discord

1. Open **Routing** from the sidebar or the gear icon.
2. Complete the one-time virtual device setup:
   - **Linux:** click **Enable routing**. Sidetone creates `Sidetone_Bus` and loops your mic into it.
   - **macOS:** click **Install virtual audio device**. Sidetone downloads BlackHole and installs it with an admin prompt.
   - **Windows:** click **Install virtual audio device**. Sidetone downloads VB-Cable and opens its installer. Approve the driver and reboot if Windows asks.
3. In Discord, open **Voice & Video** and set **Input Device** to:
   - Linux: **Monitor of Sidetone_Bus**
   - macOS: **BlackHole 2ch**
   - Windows: **CABLE Output**
4. Set **Input Profile** to **Custom**, then turn off noise suppression, echo cancellation, and automatic gain control. Discord's cleanup can swallow music.
5. Flip **Voice chat** on in the bottom dock.
6. Fire a sound with a global shortcut or by clicking a card.

On macOS and Windows, Sidetone captures your microphone itself and mixes it with the board. You do not need VoiceMeeter, an aggregate device, or a multi-output device.

Use headphones. If speakers are loud enough to reach your microphone, the call will hear the board twice.

## Shortcuts

The first eight sounds get `Ctrl+Shift+1` through `Ctrl+Shift+8` by default. Change a shortcut from a sound's edit panel or by right-clicking a sound.

Click the shortcut field and press any combination, just like a system shortcut setter. Letter and number shortcuts need Ctrl, Alt, or Super; F-keys can be used alone. The recorder rejects conflicts with other sounds and reports shortcuts the OS refuses to register.

On first launch, Sidetone asks how shortcuts should behave:

- **Press:** each shortcut press plays the entire sound. Works globally.
- **Toggle:** press once to start, press the same shortcut again to stop. Works globally.
- **Hold:** sound plays while the key is held. Key release is only exposed to the focused app on GNOME Wayland, so this mode works while Sidetone is focused.

The choice is remembered. Change it later under **Settings → Shortcut behavior**.

Shortcuts are registered globally while Sidetone is running. If another app owns a shortcut, Sidetone reports the conflict in the shortcuts panel.

On Wayland, Electron asks the desktop's GlobalShortcuts portal for permission. Some GNOME sessions reject that request. When that happens, Sidetone offers a one-click fallback: it writes the shortcuts into GNOME's own custom keybindings under **Settings > Keyboard > Custom Shortcuts**. Those bindings call a small local socket, so they still work while Discord is focused. Remove them again from the Shortcuts panel. The app must be running for either shortcut method to fire.

Sidetone also has `SIDETONE_FORCE_PORTAL_FAILURE=1` for testing the GNOME fallback UI.

## How the routing works

**Linux:** Sidetone asks PipeWire for a null sink named `sidetone_bus` and a loopback from your microphone into that sink. The app plays sounds to the sink. Discord captures `sidetone_bus.monitor`, which contains your mic plus the board.

**macOS and Windows:** Sidetone creates one Web Audio graph. Your microphone and the soundboard share a mix bus. The mixed stream is played to the virtual audio output (BlackHole 2ch or CABLE Input) and a monitor-only copy of the board is played to your headphones. The call app captures the virtual input (BlackHole 2ch or CABLE Output).

The virtual audio device is installed once. The mixer and all audio stay local. Nothing is uploaded.

## Platform notes

The macOS and Windows routing paths are implemented but could not be tested from this Linux workspace. Validate the BlackHole and VB-Cable installers, microphone permission prompts, and device names on the target OS before distributing builds.

On Linux, `SIDETONE_FORCE_APP_MIXER=1` makes the app use the macOS/Windows mic-mixing path against the PipeWire bus for local testing.

The Windows VB-Cable installer opens its own window and may require a reboot. The macOS BlackHole package installs through the system authorization prompt. Neither driver is bundled with Sidetone; the app downloads the official installer on demand and verifies its SHA-256 checksum.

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
  main.cjs        window, storage, global shortcuts, routing, driver installs
  preload.cjs     safe renderer bridge
src/
  App.tsx         application state and layout
  components/     sound cards, routing panel, modals, transport
  lib/audio.ts    local playback, blob caching, waveform analysis
  lib/mixer.ts    mic + board mixing for macOS and Windows
  lib/bridge.ts   Electron or browser adapter
resources/
  demo/           generated demo sounds
docs/
  index.html      GitHub Pages landing and download page
  styles.css
  app.js
.github/workflows/
  pages.yml       deploys docs/ to GitHub Pages
  release.yml     builds Linux, Windows, and macOS release assets
```

## Known limits

- macOS and Windows require a one-time virtual audio driver install and admin approval.
- Signed and notarized installers are not included. Add certificates before public distribution.
- Soundboard audio is stereo, not per-application routing.
- Hotkeys are global but assigned one sound at a time.
- There is no cloud sync or account system. The library is local by design.
