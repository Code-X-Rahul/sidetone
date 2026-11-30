import { useEffect, useState, type RefObject } from "react";
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  GearSix,
  Keyboard,
  MagnifyingGlass,
  Minus,
  Plus,
  X,
} from "@phosphor-icons/react";
import { getBridge, isDesktop } from "../lib/bridge";

type TitlebarProps = {
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: () => void;
  onSettings: () => void;
  onShortcuts: () => void;
  conflictCount: number;
  searchRef: RefObject<HTMLInputElement | null>;
};

export function Titlebar({
  query,
  onQueryChange,
  onAdd,
  onSettings,
  onShortcuts,
  conflictCount,
  searchRef,
}: TitlebarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    const bridge = getBridge();
    void bridge.window.isMaximized().then(setMaximized);
    return bridge.window.onMaximized(setMaximized);
  }, []);

  const toggleMaximize = () => {
    if (!isDesktop) return;
    void getBridge().window.toggleMaximize().then(setMaximized);
  };

  return (
    <header
      className="titlebar drag-region"
      onDoubleClick={(event) => {
        if (
          isDesktop &&
          !(event.target as HTMLElement).closest("button, input, select, a")
        ) {
          toggleMaximize();
        }
      }}
    >
      <div className="search-wrap">
        <MagnifyingGlass size={14} weight="regular" />
        <input
          ref={searchRef}
          className="search-input"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search sounds and collections"
          aria-label="Search sounds and collections"
          spellCheck={false}
        />
        <span className="search-key">/</span>
      </div>

      <div className="toolbar-spacer" />

      <div className="toolbar-actions">
        <button
          className="icon-button"
          onClick={onShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
        >
          <Keyboard size={17} />
          {conflictCount > 0 ? <span className="icon-badge" /> : null}
        </button>
        <button
          className="icon-button"
          onClick={onSettings}
          aria-label="Audio routing settings"
          title="Audio routing settings"
        >
          <GearSix size={17} />
        </button>
        <button className="add-button" onClick={onAdd}>
          <Plus size={14} weight="regular" />
          Add sound
        </button>
      </div>

      {isDesktop ? (
        <div className="window-controls">
          <button
            className="window-button"
            onClick={() => void getBridge().window.minimize()}
            aria-label="Minimize window"
          >
            <Minus size={13} weight="regular" />
          </button>
          <button
            className="window-button"
            onClick={toggleMaximize}
            aria-label={maximized ? "Restore window" : "Maximize window"}
          >
            {maximized ? (
              <ArrowsInSimple size={13} weight="regular" />
            ) : (
              <ArrowsOutSimple size={13} weight="regular" />
            )}
          </button>
          <button
            className="window-button close"
            onClick={() => void getBridge().window.close()}
            aria-label="Close window"
          >
            <X size={13} weight="regular" />
          </button>
        </div>
      ) : null}
    </header>
  );
}
