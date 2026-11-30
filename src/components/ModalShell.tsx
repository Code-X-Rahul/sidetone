import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { X } from "@phosphor-icons/react";

type ModalShellProps = {
  kicker?: string;
  title: string;
  subtitle?: string;
  wide?: boolean;
  closable?: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function ModalShell({
  kicker,
  title,
  subtitle,
  wide = false,
  closable = true,
  onClose,
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!closable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closable, onClose]);

  return createPortal(
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onMouseDown={(event) => {
        if (closable && event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        className={`modal-panel ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.99 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="modal-head">
          <div>
            {kicker ? <div className="modal-kicker">{kicker}</div> : null}
            <h2 className="modal-title">{title}</h2>
            {subtitle ? <p className="modal-sub">{subtitle}</p> : null}
          </div>
          {closable ? (
            <button className="modal-close" onClick={onClose} aria-label="Close">
              <X size={16} weight="regular" />
            </button>
          ) : null}
        </div>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
