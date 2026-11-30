const HOTKEY_OPTIONS = [
  "CommandOrControl+Shift+1",
  "CommandOrControl+Shift+2",
  "CommandOrControl+Shift+3",
  "CommandOrControl+Shift+4",
  "CommandOrControl+Shift+5",
  "CommandOrControl+Shift+6",
  "CommandOrControl+Shift+7",
  "CommandOrControl+Shift+8",
  "CommandOrControl+Shift+9",
  "CommandOrControl+Alt+1",
  "CommandOrControl+Alt+2",
  "CommandOrControl+Alt+3",
  "CommandOrControl+Alt+4",
  "CommandOrControl+Alt+5",
  "CommandOrControl+Alt+6",
  "CommandOrControl+Alt+7",
  "CommandOrControl+Alt+8",
  "CommandOrControl+Alt+9",
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F6",
  "F7",
  "F8",
  "F9",
  "F10",
  "F11",
  "F12",
];

export function hotkeyOptions(): string[] {
  return HOTKEY_OPTIONS;
}

export function nextFreeHotkey(used: string[]): string {
  const taken = new Set(used.filter(Boolean));
  return HOTKEY_OPTIONS.find((option) => !taken.has(option)) ?? "";
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export function modifiersMatch(
  event: KeyboardEvent,
  hotkey: string,
): boolean {
  if (!hotkey) return false;
  const parts = hotkey.split("+");
  const wantsCtrl =
    parts.includes("CommandOrControl") ||
    parts.includes("Control") ||
    parts.includes("Command");
  const wantsShift = parts.includes("Shift");
  const wantsAlt = parts.includes("Alt");
  if (event.ctrlKey !== wantsCtrl && event.metaKey !== wantsCtrl) return false;
  if (event.shiftKey !== wantsShift) return false;
  if (event.altKey !== wantsAlt) return false;
  return true;
}

export function matchesLocalHotkey(event: KeyboardEvent, hotkey: string): boolean {
  if (!modifiersMatch(event, hotkey)) return false;
  const parts = hotkey.split("+");
  const key = parts[parts.length - 1];
  const keyCode = /^[0-9]$/.test(key)
    ? `Digit${key}`
    : /^[a-z]$/i.test(key)
      ? `Key${key.toUpperCase()}`
      : key;
  return (
    event.code === keyCode ||
    event.key.toUpperCase() === key.toUpperCase()
  );
}
