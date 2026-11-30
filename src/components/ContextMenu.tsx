import { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { PencilSimple, Play, Star, Trash } from "@phosphor-icons/react";
import type { Sound } from "../types";
import { formatHotkey } from "../lib/format";

type ContextMenuProps = {
  sound: Sound;
  x: number;
  y: number;
  onClose: () => void;
  onPlay: (sound: Sound) => void;
  onEdit: (sound: Sound) => void;
  onFavorite: (sound: Sound) => void;
  onDelete: (sound: Sound) => void;
};

export function ContextMenu({
  sound,
  x,
  y,
  onClose,
  onPlay,
  onEdit,
  onFavorite,
  onDelete,
}: ContextMenuProps) {
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if ((event.target as HTMLElement | null)?.closest(".context-menu")) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const left = Math.max(8, Math.min(x, window.innerWidth - 208));
  const top = Math.max(8, Math.min(y, window.innerHeight - 196));

  return createPortal(
    <motion.div
      className="context-menu"
      style={{ left, top }}
      initial={{ opacity: 0, scale: 0.97, y: -3 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
      onPointerDown={(event) => event.stopPropagation()}
      role="menu"
    >
      <button
        className="context-item"
        onClick={() => {
          onPlay(sound);
          onClose();
        }}
        role="menuitem"
      >
        <Play size={13} weight="fill" />
        Play
        {sound.hotkey ? (
          <span className="context-hint">{formatHotkey(sound.hotkey)}</span>
        ) : null}
      </button>
      <button
        className="context-item"
        onClick={() => {
          onEdit(sound);
          onClose();
        }}
        role="menuitem"
      >
        <PencilSimple size={13} weight="regular" />
        Edit sound
      </button>
      <button
        className="context-item"
        onClick={() => {
          onFavorite(sound);
          onClose();
        }}
        role="menuitem"
      >
        <Star size={13} weight={sound.favorite ? "fill" : "regular"} />
        {sound.favorite ? "Remove favorite" : "Add to favorites"}
      </button>
      <div className="context-divider" />
      <button
        className="context-item danger"
        onClick={() => {
          onDelete(sound);
          onClose();
        }}
        role="menuitem"
      >
        <Trash size={13} weight="regular" />
        Delete
      </button>
    </motion.div>,
    document.body,
  );
}
