const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
]);

const SPECIAL_CODES: Record<string, string> = {
  Space: "Space",
  Tab: "Tab",
  Enter: "Return",
  NumpadEnter: "Return",
  Backspace: "Backspace",
  Delete: "Delete",
  Insert: "Insert",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Escape: "Escape",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
};

const CODE_BY_KEY: Record<string, string> = {
  Up: "ArrowUp",
  Down: "ArrowDown",
  Left: "ArrowLeft",
  Right: "ArrowRight",
  Return: "Enter",
  "-": "Minus",
  "=": "Equal",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  ";": "Semicolon",
  "'": "Quote",
  ",": "Comma",
  ".": "Period",
  "/": "Slash",
  "`": "Backquote",
};

export type AcceleratorCapture =
  | { status: "value"; value: string }
  | { status: "error"; error: string }
  | { status: "cancel" }
  | { status: "pending" };

export function acceleratorFromEvent(
  event: KeyboardEvent,
  platform: string,
): AcceleratorCapture {
  if (MODIFIER_CODES.has(event.code)) {
    return { status: "pending" };
  }

  const key = acceleratorKey(event.code);
  if (!key) {
    return {
      status: "error",
      error: "That key is not supported. Try a letter, number, F-key, or arrow.",
    };
  }

  const hasPrimary = event.ctrlKey || event.altKey || event.metaKey;
  const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(key);

  if (key === "Escape" && !hasPrimary) {
    return { status: "cancel" };
  }
  if (!hasPrimary && !isFunctionKey) {
    return {
      status: "error",
      error: "Add Ctrl, Alt, or Super. Shift alone is not enough.",
    };
  }

  const mac = platform === "darwin";
  const modifiers: string[] = [];
  if (event.metaKey) modifiers.push(mac ? "Command" : "Super");
  if (event.ctrlKey) modifiers.push("Control");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey) modifiers.push("Shift");

  return { status: "value", value: [...modifiers, key].join("+") };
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
  const mac = navigator.platform.toLowerCase().includes("mac");
  const wantsMeta =
    parts.includes("Command") ||
    parts.includes("Super") ||
    (parts.includes("CommandOrControl") && mac);
  const wantsCtrl =
    parts.includes("Control") ||
    (parts.includes("CommandOrControl") && !mac);
  const wantsShift = parts.includes("Shift");
  const wantsAlt = parts.includes("Alt");
  if (event.metaKey !== wantsMeta) return false;
  if (event.ctrlKey !== wantsCtrl) return false;
  if (event.shiftKey !== wantsShift) return false;
  if (event.altKey !== wantsAlt) return false;
  return true;
}

export function matchesLocalHotkey(event: KeyboardEvent, hotkey: string): boolean {
  if (!modifiersMatch(event, hotkey)) return false;
  const parts = hotkey.split("+");
  const key = parts[parts.length - 1];
  const code = codeForKey(key);
  return event.code === code || event.key === key;
}

function acceleratorKey(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  return SPECIAL_CODES[code] ?? null;
}

function codeForKey(key: string): string {
  if (/^[A-Z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return CODE_BY_KEY[key] ?? key;
}
