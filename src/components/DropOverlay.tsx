import { motion } from "motion/react";
import { Waveform } from "@phosphor-icons/react";

export function DropOverlay() {
  return (
    <motion.div
      className="drop-overlay"
      initial={{ opacity: 0, scale: 0.995 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.995 }}
      transition={{ duration: 0.16 }}
    >
      <div className="drop-icon">
        <Waveform size={28} weight="regular" />
      </div>
      <div className="drop-title">Drop to add to your board</div>
      <div className="drop-copy">WAV · MP3 · OGG · FLAC · M4A</div>
    </motion.div>
  );
}
