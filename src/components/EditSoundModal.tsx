import { useState, type CSSProperties, type FormEvent } from "react";
import { Play, Star, Trash } from "@phosphor-icons/react";
import type { ShortcutConflict, Sound } from "../types";
import { formatDuration, formatHotkeyLong } from "../lib/format";
import { hotkeyOptions } from "../lib/hotkeys";
import { ModalShell } from "./ModalShell";

type EditSoundModalProps = {
  sound: Sound;
  sounds: Sound[];
  conflicts: ShortcutConflict[];
  onClose: () => void;
  onSave: (
    id: string,
    patch: Partial<
      Pick<Sound, "name" | "category" | "hotkey" | "volume" | "favorite">
    >,
  ) => Promise<boolean>;
  onDelete: (sound: Sound) => void;
  onPreview: (sound: Sound) => void;
};

export function EditSoundModal({
  sound,
  sounds,
  conflicts,
  onClose,
  onSave,
  onDelete,
  onPreview,
}: EditSoundModalProps) {
  const [name, setName] = useState(sound.name);
  const [category, setCategory] = useState(sound.category);
  const [hotkey, setHotkey] = useState(sound.hotkey);
  const [volume, setVolume] = useState(sound.volume);
  const [favorite, setFavorite] = useState(sound.favorite);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState("");

  const categories = Array.from(
    new Set(sounds.map((item) => item.category).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  const usedBy = hotkey
    ? sounds.find((item) => item.id !== sound.id && item.hotkey === hotkey)
    : undefined;
  const conflict = conflicts.find((item) => item.id === sound.id && !item.ok);
  const hotkeyProblem = usedBy
    ? `Already used by ${usedBy.name}`
    : conflict?.reason || "";

  const options = hotkeyOptions();
  if (hotkey && !options.includes(hotkey)) options.unshift(hotkey);

  const preview = () => {
    onPreview({
      ...sound,
      name: name.trim() || sound.name,
      category: category.trim() || "Unsorted",
      hotkey,
      volume,
      favorite,
    });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give the sound a name.");
      return;
    }
    if (usedBy) {
      setError("Pick a shortcut that is not already in use.");
      return;
    }
    setSaving(true);
    setError("");
    const ok = await onSave(sound.id, {
      name: name.trim(),
      category: category.trim() || "Unsorted",
      hotkey,
      volume,
      favorite,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <ModalShell
      kicker={`${sound.file.split(".").pop()?.toUpperCase() ?? "AUDIO"} · ${formatDuration(sound.duration)}`}
      title="Sound settings"
      subtitle="Name it, file it, and give it a shortcut that works from anywhere."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="form-field full">
            <span className="form-label">Name</span>
            <input
              className="form-input"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              maxLength={60}
              autoFocus
              placeholder="Sound name"
            />
          </label>

          <label className="form-field">
            <span className="form-label">Collection</span>
            <input
              className="form-input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              list="collection-options"
              maxLength={40}
              placeholder="Stingers"
            />
            <datalist id="collection-options">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>

          <label className="form-field">
            <span className="form-label">Global shortcut</span>
            <select
              className="form-select"
              value={hotkey}
              onChange={(event) => {
                setHotkey(event.target.value);
                setError("");
              }}
            >
              <option value="">No shortcut</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {formatHotkeyLong(option)}
                </option>
              ))}
            </select>
            <span className={`form-${hotkeyProblem ? "error" : "hint"}`}>
              {hotkeyProblem ||
                "Works even while Discord or another app is focused."}
            </span>
          </label>

          <div className="form-field full">
            <span className="form-label">Playback level</span>
            <div className="form-range-row">
              <input
                className="form-range"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
                aria-label="Sound volume"
                style={
                  {
                    "--value": `${Math.round(volume * 100)}%`,
                  } as CSSProperties
                }
              />
              <span className="form-range-value">
                {Math.round(volume * 100)}%
              </span>
              <button
                type="button"
                className="preview-button"
                onClick={preview}
                title="Preview sound"
              >
                <Play size={11} weight="fill" />
                Preview
              </button>
            </div>
          </div>

          <button
            type="button"
            className={`favorite-toggle ${favorite ? "on" : ""}`}
            onClick={() => setFavorite((value) => !value)}
            aria-pressed={favorite}
          >
            <Star size={14} weight={favorite ? "fill" : "regular"} />
            {favorite ? "In favorites" : "Add to favorites"}
          </button>

          <div className="form-field">
            <span className="form-label">Storage</span>
            <span className="form-hint">
              Stored on this machine. Nothing is uploaded.
            </span>
          </div>
        </div>

        {error ? <div className="form-error" style={{ marginTop: 12 }}>{error}</div> : null}

        <div className="modal-actions">
          <button
            type="button"
            className={confirmingDelete ? "button-danger" : "button-secondary"}
            onClick={() => {
              if (!confirmingDelete) {
                setConfirmingDelete(true);
                return;
              }
              onDelete(sound);
            }}
            onMouseLeave={() => setConfirmingDelete(false)}
          >
            <Trash size={13} weight="regular" />
            {confirmingDelete ? "Click again to delete" : "Delete"}
          </button>
          <div className="spacer" />
          <button type="button" className="button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? "Saving" : "Save changes"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
