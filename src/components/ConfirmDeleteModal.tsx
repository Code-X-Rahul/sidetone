import { Trash } from "@phosphor-icons/react";
import type { Sound } from "../types";
import { ModalShell } from "./ModalShell";

type ConfirmDeleteModalProps = {
  sound: Sound;
  onClose: () => void;
  onConfirm: () => void;
};

export function ConfirmDeleteModal({
  sound,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <ModalShell
      kicker="Remove sound"
      title={`Delete "${sound.name}"?`}
      subtitle="The audio file is removed from this machine. This cannot be undone."
      onClose={onClose}
    >
      <div className="modal-actions" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
        <div className="spacer" />
        <button className="button-secondary" onClick={onClose}>
          Keep it
        </button>
        <button className="button-danger" onClick={onConfirm}>
          <Trash size={13} weight="regular" />
          Delete sound
        </button>
      </div>
    </ModalShell>
  );
}
