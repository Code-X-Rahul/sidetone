import { useEffect, useRef, useState } from "react";
import { Keyboard, X } from "@phosphor-icons/react";
import { getBridge } from "../lib/bridge";
import { formatHotkey, hotkeyParts } from "../lib/format";
import { acceleratorFromEvent } from "../lib/hotkeys";

type ShortcutRecorderProps = {
  value: string;
  onChange: (value: string) => void;
  problem?: string;
  disabled?: boolean;
};

export function ShortcutRecorder({
  value,
  onChange,
  problem = "",
  disabled = false,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const platform = getBridge().platform;

  useEffect(() => {
    if (!recording) return;

    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const capture = acceleratorFromEvent(event, platform);
      if (capture.status === "pending") return;
      if (capture.status === "cancel") {
        setRecording(false);
        setError("");
        return;
      }
      if (capture.status === "error") {
        setError(capture.error);
        return;
      }

      onChange(capture.value);
      setRecording(false);
      setError("");
    };

    const onPointerDown = (event: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setRecording(false);
        setError("");
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [onChange, platform, recording]);

  const start = () => {
    if (disabled) return;
    setError("");
    setRecording((current) => !current);
  };

  const parts = hotkeyParts(value);

  return (
    <div className="shortcut-recorder" ref={wrapperRef}>
      <div className="shortcut-recorder-row">
        <button
          type="button"
          className={`shortcut-input ${recording ? "recording" : ""}`}
          onClick={start}
          disabled={disabled}
          aria-label={recording ? "Cancel shortcut capture" : "Set global shortcut"}
          aria-pressed={recording}
        >
          {recording ? (
            <>
              <span className="record-dot" />
              <span className="shortcut-input-copy">Press a shortcut…</span>
            </>
          ) : value ? (
            <span className="shortcut-keycaps">
              {parts.slice(0, -1).map((part, index) => (
                <span className="keycap" key={`${part}-${index}`}>
                  {part}
                </span>
              ))}
              <span className="keycap final" key="final">
                {parts[parts.length - 1]}
              </span>
            </span>
          ) : (
            <>
              <Keyboard size={14} weight="regular" />
              <span className="shortcut-input-copy">Set a shortcut</span>
            </>
          )}
        </button>

        {value || recording ? (
          <button
            type="button"
            className="shortcut-clear"
            onClick={() => {
              if (recording) {
                setRecording(false);
                setError("");
              } else {
                onChange("");
              }
            }}
            aria-label={recording ? "Cancel shortcut capture" : "Clear shortcut"}
            title={recording ? "Cancel" : "Clear shortcut"}
          >
            <X size={13} weight="regular" />
          </button>
        ) : null}
      </div>

      {error || problem ? (
        <span className="form-error">{error || problem}</span>
      ) : recording ? (
        <span className="form-hint">
          Use Ctrl, Alt, or Super with any letter, number, F-key, or arrow.
          Escape cancels.
        </span>
      ) : (
        <span className="form-hint">
          Record any combination, just like a system shortcut.
        </span>
      )}

      <span className="sr-only" aria-live="polite">
        {value ? `Shortcut set to ${formatHotkey(value)}` : "No shortcut set"}
      </span>
    </div>
  );
}
