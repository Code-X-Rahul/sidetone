export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0.0s";
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

const KEY_LABELS: Record<string, string> = {
  Return: "↵",
  Enter: "↵",
  Space: "Space",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "⌦",
  Insert: "Ins",
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",
  Home: "Home",
  End: "End",
  PageUp: "PgUp",
  PageDown: "PgDn",
  Escape: "Esc",
  Plus: "+",
};

const LONG_KEY_LABELS: Record<string, string> = {
  Return: "Enter",
  Enter: "Enter",
  Space: "Space",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  Up: "Up",
  Down: "Down",
  Left: "Left",
  Right: "Right",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Escape: "Escape",
  Plus: "+",
};

export function hotkeyParts(accelerator: string): string[] {
  if (!accelerator) return [];
  const mac = navigator.platform.toLowerCase().includes("mac");
  return accelerator.split("+").map((part) => {
    if (part === "CommandOrControl") return mac ? "⌘" : "⌃";
    if (part === "Command") return "⌘";
    if (part === "Control") return "⌃";
    if (part === "Shift") return "⇧";
    if (part === "Alt") return mac ? "⌥" : "Alt";
    if (part === "Super") return "Super";
    return KEY_LABELS[part] ?? part;
  });
}

export function formatHotkey(accelerator: string): string {
  return hotkeyParts(accelerator).join("");
}

export function formatHotkeyLong(accelerator: string): string {
  if (!accelerator) return "No shortcut";
  const mac = navigator.platform.toLowerCase().includes("mac");
  return accelerator
    .split("+")
    .map((part) => {
      if (part === "CommandOrControl") return mac ? "Cmd" : "Ctrl";
      if (part === "Command") return "Cmd";
      if (part === "Control") return "Ctrl";
      if (part === "Shift") return "Shift";
      if (part === "Alt") return mac ? "Option" : "Alt";
      if (part === "Super") return "Super";
      return LONG_KEY_LABELS[part] ?? part;
    })
    .join(" + ");
}

export function relativeTime(timestamp: number): string {
  if (!timestamp) return "Never";
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function pluralize(count: number, singular: string, plural?: string) {
  return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}
