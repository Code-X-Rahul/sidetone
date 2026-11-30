import {
  CheckCircle,
  Info,
  Keyboard,
  Play,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  ShortcutConflict,
  ShortcutMode,
  ShortcutState,
  Sound,
} from "../types";
import { formatHotkey, formatHotkeyLong } from "../lib/format";
import { ModalShell } from "./ModalShell";

type ShortcutsModalProps = {
  sounds: Sound[];
  conflicts: ShortcutConflict[];
  shortcutState: ShortcutState | null;
  shortcutMode: ShortcutMode;
  shortcutBusy: boolean;
  onClose: () => void;
  onPlay: (sound: Sound) => void;
  onEdit: (sound: Sound) => void;
  onInstallGnome: () => void;
  onRemoveGnome: () => void;
};

export function ShortcutsModal({
  sounds,
  conflicts,
  shortcutState,
  shortcutMode,
  shortcutBusy,
  onClose,
  onPlay,
  onEdit,
  onInstallGnome,
  onRemoveGnome,
}: ShortcutsModalProps) {
  const rows = sounds
    .filter((sound) => sound.hotkey)
    .sort((a, b) => a.hotkey.localeCompare(b.hotkey));
  const gnomeActive = (shortcutState?.gnomeInstalled ?? 0) > 0;
  const showSetup = Boolean(shortcutState?.portalFailed) || gnomeActive;

  return (
    <ModalShell
      kicker="Global"
      title="Keyboard shortcuts"
      subtitle="These work while Sidetone is running, even when Discord is focused."
      wide
      onClose={onClose}
    >
      <div className="shortcut-mode-summary">
        <span className="status-pill">
          {shortcutMode === "press"
            ? "Press"
            : shortcutMode === "toggle"
              ? "Toggle"
              : "Hold"}
        </span>
        <span>
          {shortcutMode === "press"
            ? "Each press plays the full sound."
            : shortcutMode === "toggle"
              ? "Press once to start. Press the same key again to stop."
              : "Sound plays while the key is held, but only while Sidetone is focused."}
        </span>
      </div>

      {showSetup ? (
        <div className={`shortcut-setup ${gnomeActive ? "on" : ""}`}>
          <div className="shortcut-setup-icon">
            {gnomeActive ? (
              <CheckCircle size={16} weight="fill" />
            ) : (
              <WarningCircle size={16} weight="fill" />
            )}
          </div>
          <div className="shortcut-setup-copy">
            <div className="shortcut-setup-title">
              {gnomeActive
                ? "GNOME is handling your shortcuts"
                : shortcutState?.gnomeAvailable
                  ? "Your desktop blocked global shortcuts"
                  : "Global shortcuts are blocked"}
            </div>
            <div className="shortcut-setup-sub">
              {gnomeActive
                ? `${shortcutState?.gnomeInstalled} keybindings are installed under Settings > Keyboard > Custom Shortcuts. Keep Sidetone running so they can fire.`
                : shortcutState?.gnomeAvailable
                  ? "GNOME can run them as custom keybindings instead. This adds one entry per sound to your keyboard settings."
                  : "This session did not grant app-level shortcuts. You can still play sounds from the board while Sidetone is focused."}
            </div>
          </div>
          {gnomeActive ? (
            <button
              className="button-secondary"
              onClick={onRemoveGnome}
              disabled={shortcutBusy}
            >
              {shortcutBusy ? "Removing" : "Remove"}
            </button>
          ) : shortcutState?.gnomeAvailable ? (
            <button
              className="button-primary"
              onClick={onInstallGnome}
              disabled={shortcutBusy}
            >
              {shortcutBusy ? "Installing" : "Install GNOME shortcuts"}
            </button>
          ) : null}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="empty-state" style={{ minHeight: 220 }}>
          <div className="empty-icon">
            <Keyboard size={24} weight="regular" />
          </div>
          <h3 className="empty-title" style={{ fontSize: 22 }}>
            No shortcuts assigned
          </h3>
          <p className="empty-copy">
            Open a sound's settings and choose a global shortcut to fire it from
            anywhere.
          </p>
        </div>
      ) : (
        <div className="shortcut-list">
          {rows.map((sound) => {
            const reported = conflicts.find(
              (item) => item.id === sound.id && !item.ok,
            );
            const conflict = gnomeActive
              ? undefined
              : (reported ??
                (shortcutState?.portalFailed
                  ? {
                      id: sound.id,
                      hotkey: sound.hotkey,
                      ok: false,
                      reason:
                        "The desktop did not grant this shortcut. Install the GNOME keybindings above.",
                    }
                  : undefined));
            return (
              <button
                key={sound.id}
                className={`shortcut-row ${conflict ? "conflict" : ""}`}
                onClick={() => onPlay(sound)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  onEdit(sound);
                }}
                title={
                  conflict
                    ? conflict.reason
                    : `${formatHotkeyLong(sound.hotkey)}. Click to test, right click to edit.`
                }
              >
                <Play
                  size={10}
                  weight="fill"
                  style={{ color: "var(--text-faint)" }}
                />
                <span className="name">{sound.name}</span>
                {conflict ? (
                  <WarningCircle
                    size={13}
                    weight="fill"
                    style={{ color: "var(--warn)" }}
                  />
                ) : null}
                <span className="keycap">{formatHotkey(sound.hotkey)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="shortcut-note">
        <Info size={14} weight="fill" />
        <span>
          {gnomeActive
            ? "These shortcuts are managed by GNOME as custom keybindings. Editing a shortcut here updates the matching GNOME entry."
            : "Click a row to test it, or right click to edit the shortcut. If a shortcut does nothing, another app may already own it. On Wayland, global shortcuts depend on the desktop portal."}
        </span>
      </div>

      <div className="modal-actions">
        <span className="form-hint">
          {rows.length} of {sounds.length} sounds have shortcuts.
        </span>
        <div className="spacer" />
        <button className="button-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </ModalShell>
  );
}
