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

export function formatHotkey(accelerator: string): string {
  if (!accelerator) return "";
  const mac = navigator.platform.toLowerCase().includes("mac");
  return accelerator
    .replace("CommandOrControl", mac ? "⌘" : "⌃")
    .replace("Command", "⌘")
    .replace("Control", "⌃")
    .replace("Shift", "⇧")
    .replace("Alt", mac ? "⌥" : "Alt")
    .replace(/\+/g, "");
}

export function formatHotkeyLong(accelerator: string): string {
  if (!accelerator) return "No shortcut";
  const mac = navigator.platform.toLowerCase().includes("mac");
  return accelerator
    .replace("CommandOrControl", mac ? "Cmd" : "Ctrl")
    .replace("Command", "Cmd")
    .replace("Control", "Ctrl")
    .replace("Shift", "Shift")
    .replace("Alt", mac ? "Option" : "Alt")
    .replace(/\+/g, " + ");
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
