import type { CSSProperties } from "react";
import {
  Broadcast,
  Headphones,
  SpeakerHigh,
  Stop,
  Waveform,
} from "@phosphor-icons/react";
import type { RoutingStatus, Settings, Sound } from "../types";

type TransportBarProps = {
  nowPlaying: Sound | null;
  playingCount: number;
  settings: Settings;
  devices: MediaDeviceInfo[];
  routing: RoutingStatus | null;
  routeBusy: boolean;
  onStopAll: () => void;
  onVolumeChange: (value: number) => void;
  onToggleMonitor: () => void;
  onToggleVoiceChat: () => void;
  onOutputDeviceChange: (deviceId: string) => void;
};

export function TransportBar({
  nowPlaying,
  playingCount,
  settings,
  devices,
  routing,
  routeBusy,
  onStopAll,
  onVolumeChange,
  onToggleMonitor,
  onToggleVoiceChat,
  onOutputDeviceChange,
}: TransportBarProps) {
  const outputs = devices.filter((device) => device.kind === "audiooutput");
  const seen = new Set<string>();
  const options = [
    { id: "default", label: "System default" },
    ...outputs
      .filter((device) => {
        if (device.deviceId === "default" || !device.label) return false;
        if (seen.has(device.label)) return false;
        seen.add(device.label);
        return true;
      })
      .map((device) => ({ id: device.deviceId, label: device.label })),
  ];

  const voiceActive = settings.voiceChat;
  const routeSupported = Boolean(routing?.supported);
  const virtualLabel =
    routing?.platform === "linux"
      ? "Sidetone Bus"
      : routing?.driverName || "Virtual mic";

  return (
    <footer className="transport">
      <div className="now-playing">
        <div className="transport-art">
          <Waveform size={18} weight="regular" />
        </div>
        <div className="now-copy">
          <div className="now-name">{nowPlaying ? nowPlaying.name : "Ready"}</div>
          <div className="now-meta">
            {nowPlaying
              ? `${voiceActive ? "to virtual mic" : "to system output"}${
                  playingCount > 1 ? ` · ${playingCount} voices` : ""
                }`
              : "Click a card or press a key"}
          </div>
        </div>
        <button
          className="stop-button"
          onClick={onStopAll}
          disabled={playingCount === 0}
          aria-label="Stop all sounds"
          title="Stop all sounds (Space)"
        >
          <Stop size={13} weight="fill" />
        </button>
      </div>

      <div className="transport-center">
        <div className="volume-control">
          <SpeakerHigh size={15} weight="regular" />
          <input
            className="volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={settings.masterVolume}
            onChange={(event) => onVolumeChange(Number(event.target.value))}
            aria-label="Master volume"
            style={
              {
                "--value": `${Math.round(settings.masterVolume * 100)}%`,
              } as CSSProperties
            }
          />
          <span className="volume-value">
            {Math.round(settings.masterVolume * 100)}
          </span>
        </div>
      </div>

      <div className="transport-right">
        <button
          className={`toggle-button ${settings.monitor && voiceActive ? "on" : ""}`}
          onClick={onToggleMonitor}
          disabled={!voiceActive}
          aria-pressed={settings.monitor && voiceActive}
          aria-label="Hear sounds locally"
          title={
            voiceActive
              ? "Hear the board in your headphones while it plays to voice chat"
              : "Turn on Voice chat to use local monitoring"
          }
        >
          <Headphones size={14} weight="regular" />
          <span className="toggle-label">Monitor</span>
        </button>

        <button
          className={`toggle-button voice ${voiceActive ? "on" : ""}`}
          onClick={onToggleVoiceChat}
          disabled={routeBusy || !routeSupported}
          aria-pressed={voiceActive}
          title={
            routeSupported
              ? "Route sounds into your voice chat"
              : "Virtual mic routing needs the Sidetone desktop app"
          }
        >
          <Broadcast size={14} weight="regular" />
          <span className="toggle-label">
            {routeBusy ? "Routing" : voiceActive ? "Voice on" : "Voice chat"}
          </span>
        </button>

        {voiceActive ? (
          <select
            className="output-select"
            value="sidetone"
            disabled
            aria-label="Voice chat output"
            title={`Sounds are playing to ${virtualLabel}`}
          >
            <option value="sidetone">{virtualLabel}</option>
          </select>
        ) : (
          <select
            className="output-select"
            value={settings.outputDeviceId}
            onChange={(event) => onOutputDeviceChange(event.target.value)}
            aria-label="Output device"
            title="Output device"
          >
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </footer>
  );
}
