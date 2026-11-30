import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle,
  Info,
  WarningCircle,
  X,
} from "@phosphor-icons/react";

export type ToastTone = "success" | "error" | "warn" | "info";

export type ToastItem = {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
};

type ToastStackProps = {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
};

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "error") return <WarningCircle size={13} weight="fill" />;
  if (tone === "warn") return <WarningCircle size={13} weight="fill" />;
  if (tone === "info") return <Info size={13} weight="fill" />;
  return <CheckCircle size={13} weight="fill" />;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div className="toast-stack" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast ${toast.tone}`}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="toast-icon">
              <ToneIcon tone={toast.tone} />
            </div>
            <div className="toast-copy">
              <div className="toast-title">{toast.title}</div>
              {toast.message ? (
                <div className="toast-message">{toast.message}</div>
              ) : null}
            </div>
            <button
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={11} weight="regular" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
