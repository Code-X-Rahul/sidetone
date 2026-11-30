import {
  ArrowsClockwise,
  Broadcast,
  Headphones,
  Keyboard,
  Microphone,
  PlugsConnected,
  SpeakerHigh,
  WarningCircle,
} from "@phosphor-icons/react";
import type { RoutingStatus, Settings } from "../types";
import { ModalShell } from "./ModalShell";
import { Switch } from "./Switch";

type SettingsModalProps = {
  routing: RoutingStatus | null;
  devices: MediaDeviceInfo[];
  settings: Settings;
  routeBusy: boolean;
  isDesktop: boolean;
  onClose: () => void;
  onEnableRouting: (source?: string) => void;
  onDisableRouting: () => void;
  onRefreshRouting: () => void;
  onRefreshDevices: () => void;
  onChangeSettings: (patch: Partial<Settings>) => void;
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
  onClose,
  onEnableRouting,
  onDisableRouting,
  onRefreshRouting,
  onRefreshDevices,
  onChangeSettings,
  onOpenShortcuts,
  selectedSource,
  onSelectedSourceChange,
}: SettingsModalProps) {
  const supported = Boolean(routing?.supported) && isDesktop;
  const active = Boolean(routing?.active);
  const sourceChanged =
    Boolean(selectedSource) &&
    Boolean(routing?.sourceName) &&
    selectedSource !== routing?.sourceName;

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

  const statusLabel = !supported
    ? "Unavailable"
    : routeBusy
      ? "Working"
      : active
        ? "Live"
        : "Not routed";

  return (
    <ModalShell
      kicker="Audio"
      title="Routing"
      subtitle="Sidetone builds a virtual microphone that carries your voice and the soundboard into any app."
      wide
      onClose={onClose}
    >
      <section className="settings-section">
        <div className="settings-section-head">
          <div className="settings-section-title">
            <PlugsConnected size={15} weight="bold" />
            Virtual microphone
          </div>
          <span
            className={`status-pill ${active ? "live" : supported ? "" : "warn"}`}
          >
            <span className={`status-dot ${active ? "live" : ""}`} />
            {statusLabel}
          </span>
        </div>

        <p className="settings-section-copy">
          A local PipeWire bus mixes your microphone with the board. Discord, Zoom,
          and browser calls can use the monitor of that bus as their input. Audio
          never leaves this machine.
        </p>

        <div className="route-status-grid">
          <div className={`route-status-card ${routing?.sink ? "on" : ""}`}>
            <div className="route-status-icon">
              <PlugsConnected size={14} weight="bold" />
            </div>
            <div>
              <div className="route-status-label">Virtual bus</div>
              <div className="route-status-value">
                {routing?.sink ? "Sidetone Bus" : "Not created"}
              </div>
            </div>
          </div>
          <div className={`route-status-card ${routing?.loopback ? "on" : ""}`}>
            <div className="route-status-icon">
              <Microphone size={14} weight="bold" />
            </div>
            <div>
              <div className="route-status-label">Mic loopback</div>
              <div className="route-status-value">
                {routing?.loopback ? "Mic mixed in" : "Not connected"}
              </div>
            </div>
          </div>
        </div>

        {!supported ? (
          <div className="notice">
            <WarningCircle size={14} weight="fill" />
            <span>
              {routing?.message ||
                "Virtual mic routing is available in the Sidetone desktop app on Linux with PipeWire."}
            </span>
          </div>
        ) : null}

        {supported ? (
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
                  <ArrowsClockwise size={13} weight="bold" />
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
                  <PlugsConnected size={14} weight="bold" />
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
              <Headphones size={14} weight="bold" />
              <span>
                Use headphones while routing. Speakers will bleed back into your
                microphone and create an echo.
              </span>
            </div>
          </>
        ) : null}
      </section>

      <section className="settings-section">
        <div className="settings-section-head">
          <div className="settings-section-title">
            <SpeakerHigh size={15} weight="bold" />
            Playback
          </div>
          <button className="sidebar-link" onClick={onRefreshDevices}>
            <ArrowsClockwise size={11} weight="bold" />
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
            <div className="settings-row-title">Global shortcuts</div>
            <div className="settings-row-copy">
              See every shortcut and test it from the shortcuts panel.
            </div>
          </div>
          <button className="button-secondary" onClick={onOpenShortcuts}>
            <Keyboard size={13} weight="bold" />
            View shortcuts
          </button>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-row-title">Routing status</div>
            <div className="settings-row-copy">
              {active
                ? `Mic: ${routing?.sourceName || "unknown"} · Monitor: ${routing?.monitorSource || "unknown"}`
                : "The virtual bus is not running."}
            </div>
          </div>
          <span className={`status-pill ${active ? "live" : ""}`}>
            <Broadcast size={10} weight="bold" />
            {active ? "On air" : "Off"}
          </span>
        </div>
      </section>
    </ModalShell>
  );
}
