import {
  ArrowsClockwise,
  Broadcast,
  DownloadSimple,
  Headphones,
  Keyboard,
  Microphone,
  PlugsConnected,
  SpeakerHigh,
  WarningCircle,
} from "@phosphor-icons/react";
import type { RoutingStatus, Settings, ShortcutMode } from "../types";
import { ModalShell } from "./ModalShell";
import { Switch } from "./Switch";

type SettingsModalProps = {
  routing: RoutingStatus | null;
  devices: MediaDeviceInfo[];
  settings: Settings;
  routeBusy: boolean;
  isDesktop: boolean;
  platform: string;
  voiceLive: boolean;
  onClose: () => void;
  onEnableRouting: (source?: string) => void;
  onDisableRouting: () => void;
  onInstallDriver: () => void;
  onRefreshRouting: () => void;
  onRefreshDevices: () => void;
  onChangeSettings: (patch: Partial<Settings>) => void;
  onChangeMicDevice: (deviceId: string) => void;
  onOpenShortcuts: () => void;
  selectedSource: string;
  onSelectedSourceChange: (source: string) => void;
};

export function SettingsModal({
  routing,
  devices,
  settings,
  routeBusy,
  isDesktop,
  platform,
  voiceLive,
  onClose,
  onEnableRouting,
  onDisableRouting,
  onInstallDriver,
  onRefreshRouting,
  onRefreshDevices,
  onChangeSettings,
  onChangeMicDevice,
  onOpenShortcuts,
  selectedSource,
  onSelectedSourceChange,
}: SettingsModalProps) {
  const isAppMixer = platform === "darwin" || platform === "win32";
  const supported = Boolean(routing?.supported) && isDesktop;
  const driverInstalled = Boolean(routing?.driverInstalled);
  const active = Boolean(routing?.active);
  const sourceChanged =
    Boolean(selectedSource) &&
    Boolean(routing?.sourceName) &&
    selectedSource !== routing?.sourceName;
  const statusLive = isAppMixer ? voiceLive : active;

  const outputs = devices.filter(
    (device) => device.kind === "audiooutput" && device.label,
  );
  const seen = new Set<string>();
  const outputOptions = outputs
    .filter((device) => {
      if (device.deviceId === "default") return false;
      if (seen.has(device.label)) return false;
      seen.add(device.label);
      return true;
    })
    .map((device) => ({ id: device.deviceId, label: device.label }));

  if (!outputOptions.some((option) => option.id === "default")) {
    outputOptions.unshift({ id: "default", label: "System default" });
  }
  for (const id of [settings.outputDeviceId, settings.monitorDeviceId]) {
    if (id !== "default" && !outputOptions.some((option) => option.id === id)) {
      outputOptions.push({ id, label: "Saved device" });
    }
  }

  const microphones = devices.filter(
    (device) =>
      device.kind === "audioinput" &&
      device.label &&
      device.deviceId !== "default",
  );
  const seenMics = new Set<string>();
  const micOptions = [
    { id: "default", label: "System default" },
    ...microphones
      .filter((device) => {
        if (seenMics.has(device.label)) return false;
        seenMics.add(device.label);
        return true;
      })
      .map((device) => ({ id: device.deviceId, label: device.label })),
  ];
  if (!micOptions.some((option) => option.id === settings.micDeviceId)) {
    micOptions.push({ id: settings.micDeviceId, label: "Saved microphone" });
  }

  const virtualInputLabel =
    devices.find(
      (device) =>
        device.kind === "audioinput" &&
        (platform === "darwin"
          ? /blackhole/i.test(device.label)
          : /CABLE Output|VoiceMeeter Output/i.test(device.label)),
    )?.label ||
    routing?.virtualInputLabel ||
    (platform === "darwin" ? "BlackHole 2ch" : "CABLE Output");

  const statusLabel = !supported
    ? "Unavailable"
    : routeBusy
      ? "Working"
      : isAppMixer
        ? driverInstalled
          ? voiceLive
            ? "Live"
            : "Ready"
          : "Driver missing"
        : active
          ? "Live"
          : "Not routed";

  return (
    <ModalShell
      kicker="Audio"
      title="Routing"
      subtitle={
        isAppMixer
          ? "Sidetone mixes your microphone and the board itself, then plays that mix into a virtual audio device."
          : "Sidetone builds a virtual microphone that carries your voice and the soundboard into any app."
      }
      wide
      onClose={onClose}
    >
      <section className="settings-section">
        <div className="settings-section-head">
          <div className="settings-section-title">
            <PlugsConnected size={15} weight="regular" />
            Virtual microphone
          </div>
          <span
            className={`status-pill ${
              statusLive ? "live" : supported && (!isAppMixer || driverInstalled) ? "" : "warn"
            }`}
          >
            <span className={`status-dot ${statusLive ? "live" : ""}`} />
            {statusLabel}
          </span>
        </div>

        <p className="settings-section-copy">
          {isAppMixer
            ? "No VoiceMeeter, no aggregate device, and no manual mic routing. Install the virtual audio device once, and Sidetone handles the mixing. Audio never leaves this machine."
            : "A local PipeWire bus mixes your microphone with the board. Discord, Zoom, and browser calls can use the monitor of that bus as their input. Audio never leaves this machine."}
        </p>

        <div className="route-status-grid">
          <div
            className={`route-status-card ${
              isAppMixer ? (driverInstalled ? "on" : "") : routing?.sink ? "on" : ""
            }`}
          >
            <div className="route-status-icon">
              <PlugsConnected size={14} weight="regular" />
            </div>
            <div>
              <div className="route-status-label">
                {isAppMixer ? "Virtual device" : "Virtual bus"}
              </div>
              <div className="route-status-value">
                {isAppMixer
                  ? driverInstalled
                    ? routing?.driverName || "Installed"
                    : "Not installed"
                  : routing?.sink
                    ? "Sidetone Bus"
                    : "Not created"}
              </div>
            </div>
          </div>
          <div
            className={`route-status-card ${
              isAppMixer ? (voiceLive ? "on" : "") : routing?.loopback ? "on" : ""
            }`}
          >
            <div className="route-status-icon">
              <Microphone size={14} weight="regular" />
            </div>
            <div>
              <div className="route-status-label">
                {isAppMixer ? "Mic mixing" : "Mic loopback"}
              </div>
              <div className="route-status-value">
                {isAppMixer
                  ? voiceLive
                    ? "Sidetone is mixing"
                    : "Starts with Voice chat"
                  : routing?.loopback
                    ? "Mic mixed in"
                    : "Not connected"}
              </div>
            </div>
          </div>
        </div>

        {!supported ? (
          <div className="notice">
            <WarningCircle size={14} weight="fill" />
            <span>
              {routing?.message ||
                "Virtual mic routing is available in the Sidetone desktop app."}
            </span>
          </div>
        ) : isAppMixer ? (
          driverInstalled ? (
            <>
              <div className="settings-select-row">
                <label className="form-field">
                  <span className="form-label">Microphone input</span>
                  <select
                    className="form-select"
                    value={settings.micDeviceId}
                    onChange={(event) =>
                      onChangeMicDevice(event.target.value)
                    }
                  >
                    {micOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span className="form-hint">
                    Choose your real microphone, not the virtual device. Your
                    call app only sees the virtual device.
                  </span>
                </label>

                <div className="form-field">
                  <span className="form-label">Maintenance</span>
                  <button
                    className="button-secondary"
                    onClick={onRefreshRouting}
                    style={{ height: 38, justifyContent: "flex-start" }}
                  >
                    <ArrowsClockwise size={13} weight="regular" />
                    Refresh status
                  </button>
                  <span className="form-hint">
                    The driver stays installed. Voice chat only starts the
                    mixer.
                  </span>
                </div>
              </div>

              <div className="settings-actions">
                {voiceLive ? (
                  <button
                    className="button-secondary"
                    onClick={onDisableRouting}
                    disabled={routeBusy}
                  >
                    Stop virtual mic
                  </button>
                ) : null}
                {routing?.needsRestart ? (
                  <span className="form-hint">
                    Reboot to finish the driver install.
                  </span>
                ) : null}
              </div>

              <div className="instruction-list">
                <div className="instruction">
                  <span className="instruction-index">1</span>
                  <span>
                    The virtual device is installed as{" "}
                    <strong>{routing?.driverName}</strong>. Sidetone plays the
                    mixed mic and board into it.
                  </span>
                </div>
                <div className="instruction">
                  <span className="instruction-index">2</span>
                  <span>
                    In Discord, open <strong>Voice &amp; Video</strong>, then set{" "}
                    <strong>Input Device</strong> to{" "}
                    <strong>{virtualInputLabel}</strong>.
                  </span>
                </div>
                <div className="instruction">
                  <span className="instruction-index">3</span>
                  <span>
                    Set Input Profile to <strong>Custom</strong> and turn off
                    noise suppression, echo cancellation, and automatic gain
                    control. They can eat music.
                  </span>
                </div>
                <div className="instruction">
                  <span className="instruction-index">4</span>
                  <span>
                    Flip <strong>Voice chat</strong> on in the dock. The app
                    mixes your mic and the board in real time.
                  </span>
                </div>
              </div>

              <div className="notice">
                <Headphones size={14} weight="regular" />
                <span>
                  Use headphones. Sidetone mixes your real microphone, so
                  speaker output can echo back into the call.
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="notice">
                <WarningCircle size={14} weight="fill" />
                <span>
                  Sidetone needs one virtual audio device. The app downloads the
                  official driver and opens the system installer. macOS uses
                  BlackHole and asks for your password. Windows opens the
                  VB-Cable installer, where you approve the driver and reboot if
                  Windows asks. This happens once.
                </span>
              </div>
              <div className="settings-actions">
                <button
                  className="button-primary"
                  onClick={onInstallDriver}
                  disabled={routeBusy || !routing?.canInstall}
                >
                  <DownloadSimple size={14} weight="regular" />
                  {routeBusy ? "Installing" : "Install virtual audio device"}
                </button>
                {routing?.message ? (
                  <span className="form-hint">{routing.message}</span>
                ) : null}
              </div>
              <div className="instruction-list">
                <div className="instruction">
                  <span className="instruction-index">1</span>
                  <span>
                    Install the virtual device above. This is the only system
                    change Sidetone needs.
                  </span>
                </div>
                <div className="instruction">
                  <span className="instruction-index">2</span>
                  <span>
                    In Discord, set <strong>Input Device</strong> to{" "}
                    <strong>{virtualInputLabel}</strong>.
                  </span>
                </div>
                <div className="instruction">
                  <span className="instruction-index">3</span>
                  <span>
                    Flip <strong>Voice chat</strong> on. Sidetone captures your
                    mic and mixes it with the board automatically.
                  </span>
                </div>
              </div>
            </>
          )
        ) : (
          <>
            <div className="settings-select-row">
              <label className="form-field">
                <span className="form-label">Microphone input</span>
                <select
                  className="form-select"
                  value={
                    selectedSource ||
                    routing?.sourceName ||
                    routing?.sources?.[0]?.name ||
                    ""
                  }
                  onChange={(event) =>
                    onSelectedSourceChange(event.target.value)
                  }
                >
                  {routing?.sources?.length ? (
                    routing.sources.map((source) => (
                      <option key={source.name} value={source.name}>
                        {source.description}
                        {source.isDefault ? " (default)" : ""}
                      </option>
                    ))
                  ) : (
                    <option value="">No microphone found</option>
                  )}
                </select>
                <span className="form-hint">
                  The real microphone that gets mixed with the board.
                </span>
              </label>

              <div className="form-field">
                <span className="form-label">Maintenance</span>
                <button
                  className="button-secondary"
                  onClick={onRefreshRouting}
                  style={{ height: 38, justifyContent: "flex-start" }}
                >
                  <ArrowsClockwise size={13} weight="regular" />
                  Refresh status
                </button>
                <span className="form-hint">
                  The bus and loopback live until you disable them or restart
                  PipeWire.
                </span>
              </div>
            </div>

            <div className="settings-actions">
              {active && !sourceChanged ? null : (
                <button
                  className="button-primary"
                  onClick={() =>
                    onEnableRouting(selectedSource || routing?.sourceName)
                  }
                  disabled={routeBusy}
                >
                  <PlugsConnected size={14} weight="regular" />
                  {routeBusy
                    ? "Setting up"
                    : active && sourceChanged
                      ? "Apply microphone"
                      : "Enable routing"}
                </button>
              )}
              {active ? (
                <button
                  className="button-secondary"
                  onClick={onDisableRouting}
                  disabled={routeBusy}
                >
                  Disable routing
                </button>
              ) : null}
              {routing?.message ? (
                <span className="form-hint">{routing.message}</span>
              ) : null}
            </div>

            <div className="instruction-list">
              <div className="instruction">
                <span className="instruction-index">1</span>
                <span>
                  Enable routing above. Sidetone creates a bus called{" "}
                  <strong>Sidetone_Bus</strong> and mixes your mic into it.
                </span>
              </div>
              <div className="instruction">
                <span className="instruction-index">2</span>
                <span>
                  In Discord, open <strong>Voice &amp; Video</strong>, then set{" "}
                  <strong>Input Device</strong> to{" "}
                  <strong>Monitor of Sidetone_Bus</strong>.
                </span>
              </div>
              <div className="instruction">
                <span className="instruction-index">3</span>
                <span>
                  Set Input Profile to <strong>Custom</strong> and turn off noise
                  suppression, echo cancellation, and automatic gain control.
                  They can eat music.
                </span>
              </div>
              <div className="instruction">
                <span className="instruction-index">4</span>
                <span>
                  Flip <strong>Voice chat</strong> on in the dock and press a
                  card. The room hears the board with your voice.
                </span>
              </div>
            </div>

            <div className="notice">
              <Headphones size={14} weight="regular" />
              <span>
                Use headphones while routing. Speakers will bleed back into your
                microphone and create an echo.
              </span>
            </div>
          </>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <div className="settings-section-title">
            <SpeakerHigh size={15} weight="regular" />
            Playback
          </div>
          <button className="sidebar-link" onClick={onRefreshDevices}>
            <ArrowsClockwise size={11} weight="regular" />
            Refresh devices
          </button>
        </div>
        <p className="settings-section-copy">
          Choose where sounds play when Voice chat is off, and where your local
          monitor copy plays when it is on.
        </p>

        <div className="settings-select-row">
          <label className="form-field">
            <span className="form-label">System output</span>
            <select
              className="form-select"
              value={settings.outputDeviceId}
              onChange={(event) =>
                onChangeSettings({ outputDeviceId: event.target.value })
              }
            >
              {outputOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="form-hint">Used when Voice chat is off.</span>
          </label>

          <label className="form-field">
            <span className="form-label">Local monitor</span>
            <select
              className="form-select"
              value={settings.monitorDeviceId}
              onChange={(event) =>
                onChangeSettings({ monitorDeviceId: event.target.value })
              }
            >
              {outputOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="form-hint">
              Headphones, normally. Used when Voice chat is on.
            </span>
          </label>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <div className="settings-section-title">Interface</div>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-title">Reduce motion</div>
            <div className="settings-row-copy">
              Turn off card, waveform, and panel animations.
            </div>
          </div>
          <Switch
            checked={settings.reduceMotion}
            onChange={(checked) => onChangeSettings({ reduceMotion: checked })}
            label="Reduce motion"
          />
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-title">Shortcut behavior</div>
            <div className="settings-row-copy">
              Press plays the whole sound. Toggle starts and stops. Hold works
              while Sidetone is focused.
            </div>
          </div>
          <div className="mode-segment">
            {(
              [
                ["press", "Press"],
                ["toggle", "Toggle"],
                ["hold", "Hold"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                className={
                  (settings.shortcutMode ?? "press") === mode ? "active" : ""
                }
                onClick={() =>
                  onChangeSettings({ shortcutMode: mode as ShortcutMode })
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-title">Global shortcuts</div>
            <div className="settings-row-copy">
              See every shortcut and test it from the shortcuts panel.
            </div>
          </div>
          <button className="button-secondary" onClick={onOpenShortcuts}>
            <Keyboard size={13} weight="regular" />
            View shortcuts
          </button>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-title">Routing status</div>
            <div className="settings-row-copy">
              {isAppMixer
                ? driverInstalled
                  ? voiceLive
                    ? `Mixing your mic and the board into ${routing?.driverName}.`
                    : `${routing?.driverName} is installed. Turn on Voice chat to start.`
                  : "The virtual audio device is not installed."
                : active
                  ? `Mic: ${routing?.sourceName || "unknown"} · Monitor: ${routing?.monitorSource || "unknown"}`
                  : "The virtual bus is not running."}
            </div>
          </div>
          <span className={`status-pill ${statusLive ? "live" : ""}`}>
            <Broadcast size={10} weight="regular" />
            {statusLive ? "On air" : driverInstalled ? "Ready" : "Off"}
          </span>
        </div>
      </section>
    </ModalShell>
  );
}
