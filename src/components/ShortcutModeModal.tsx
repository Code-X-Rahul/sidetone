import {
  ArrowsClockwise,
  CursorClick,
  HandPalm,
  Info,
} from "@phosphor-icons/react";
import type { ShortcutMode } from "../types";
import { ModalShell } from "./ModalShell";

type ShortcutModeModalProps = {
  sessionType: string;
  onSelect: (mode: ShortcutMode) => void;
};

export function ShortcutModeModal({
  sessionType,
  onSelect,
}: ShortcutModeModalProps) {
  const wayland = sessionType === "wayland";
  return (
    <ModalShell
      kicker="First run"
      title="How should shortcuts behave?"
      subtitle="Choose once. Sidetone will remember it, and you can change it later in Settings."
      wide
      closable={false}
      onClose={() => {}}
    >
      <div className="mode-choice-grid">
        <button className="mode-choice" onClick={() => onSelect("press")}>
          <div className="mode-choice-icon">
            <CursorClick size={20} weight="regular" />
          </div>
          <div className="mode-choice-body">
            <div className="mode-choice-top">
              <span className="mode-choice-title">Press to play</span>
              <span className="mode-choice-badge">System-wide</span>
            </div>
            <div className="mode-choice-copy">
              Tap the shortcut once. The entire sound plays.
            </div>
          </div>
        </button>

        <button className="mode-choice recommended" onClick={() => onSelect("toggle")}>
          <div className="mode-choice-icon">
            <ArrowsClockwise size={20} weight="regular" />
          </div>
          <div className="mode-choice-body">
            <div className="mode-choice-top">
              <span className="mode-choice-title">Toggle to play</span>
              <span className="mode-choice-badge">
                {wayland ? "Best on Wayland" : "Recommended"}
              </span>
            </div>
            <div className="mode-choice-copy">
              Press once to start. Press the same shortcut again to stop.
            </div>
          </div>
        </button>

        <button className="mode-choice" onClick={() => onSelect("hold")}>
          <div className="mode-choice-icon">
            <HandPalm size={20} weight="regular" />
          </div>
          <div className="mode-choice-body">
            <div className="mode-choice-top">
              <span className="mode-choice-title">Hold to play</span>
              <span className="mode-choice-badge">Sidetone focused</span>
            </div>
            <div className="mode-choice-copy">
              Sound plays while the key is held. Key release is only available
              while Sidetone has focus.
            </div>
          </div>
        </button>
      </div>

      <div className="shortcut-note">
        <Info size={14} weight="regular" />
        <span>
          Press and Toggle work with global shortcuts. Hold listens for key
          release, which this desktop only exposes to the focused app. You can
          change modes in Settings at any time.
        </span>
      </div>
    </ModalShell>
  );
}
