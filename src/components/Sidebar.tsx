import {
  Broadcast,
  ClockCounterClockwise,
  Keyboard,
  PlugsConnected,
  Star,
  Waveform,
} from "@phosphor-icons/react";
import type { LibraryFilter, RoutingStatus, Sound } from "../types";
import { LogoMark } from "./LogoMark";

type SidebarProps = {
  sounds: Sound[];
  filter: LibraryFilter;
  onFilterChange: (filter: LibraryFilter) => void;
  routing: RoutingStatus | null;
  voiceChat: boolean;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  conflictCount: number;
};

function isActive(filter: LibraryFilter, target: LibraryFilter) {
  if (filter.kind !== target.kind) return false;
  if (filter.kind === "category" && target.kind === "category") {
    return filter.category === target.category;
  }
  return true;
}

export function Sidebar({
  sounds,
  filter,
  onFilterChange,
  routing,
  voiceChat,
  onOpenSettings,
  onOpenShortcuts,
  conflictCount,
}: SidebarProps) {
  const favorites = sounds.filter((sound) => sound.favorite).length;
  const recent = sounds.filter((sound) => sound.lastPlayed > 0).length;
  const categories = Array.from(new Set(sounds.map((sound) => sound.category)))
    .filter(Boolean)
    .map((category) => ({
      category,
      count: sounds.filter((sound) => sound.category === category).length,
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const routingReady = Boolean(routing?.active);
  const routingSupported = Boolean(routing?.supported);
  const live = routingReady && voiceChat;

  return (
    <aside className="sidebar">
      <div className="brand drag-region">
        <LogoMark />
        <div className="brand-copy">
          <div className="brand-name">SIDETONE</div>
          <div className="brand-sub">Soundboard</div>
        </div>
      </div>

      <div className="sidebar-scroll">
        <div className="nav-section">
          <div className="nav-label">Library</div>
          <button
            className={`nav-item ${isActive(filter, { kind: "all" }) ? "active" : ""}`}
            onClick={() => onFilterChange({ kind: "all" })}
          >
            <Waveform size={15} weight="regular" />
            <span>All sounds</span>
            <span className="nav-count">{sounds.length}</span>
          </button>
          <button
            className={`nav-item ${isActive(filter, { kind: "favorites" }) ? "active" : ""}`}
            onClick={() => onFilterChange({ kind: "favorites" })}
          >
            <Star size={15} weight="regular" />
            <span>Favorites</span>
            <span className="nav-count">{favorites}</span>
          </button>
          <button
            className={`nav-item ${isActive(filter, { kind: "recent" }) ? "active" : ""}`}
            onClick={() => onFilterChange({ kind: "recent" })}
          >
            <ClockCounterClockwise size={15} weight="regular" />
            <span>Recently played</span>
            <span className="nav-count">{recent}</span>
          </button>
        </div>

        <div className="nav-section">
          <div className="nav-label">Collections</div>
          {categories.map(({ category, count }) => (
            <button
              key={category}
              className={`nav-item ${
                isActive(filter, { kind: "category", category }) ? "active" : ""
              }`}
              onClick={() => onFilterChange({ kind: "category", category })}
            >
              <span className="collection-swatch filled" />
              <span>{category}</span>
              <span className="nav-count">{count}</span>
            </button>
          ))}
          {categories.length === 0 ? (
            <button
              className="nav-item"
              onClick={() => onFilterChange({ kind: "all" })}
            >
              <span className="collection-swatch" />
              <span>No collections yet</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="sidebar-bottom">
        <div className="route-card">
          <div className="route-top">
            <span className={`status-dot ${live ? "live" : ""}`} />
            <span>
              {live ? "Live to voice chat" : routingReady ? "Bus ready" : "Voice chat"}
            </span>
          </div>
          <div className="route-title">
            {routingReady
              ? routing?.platform === "linux"
                ? "Sidetone Bus"
                : routing?.driverName || "Virtual device"
              : routingSupported
                ? "Not routed yet"
                : "Desktop only"}
          </div>
          <div className="route-copy">
            {live
              ? "Your mic and the board are mixed. Any app can hear both."
              : routingReady
                ? routing?.platform === "linux"
                  ? "Routing is set up. Flip Voice chat on in the dock."
                  : "The virtual device is ready. Flip Voice chat on."
                : routingSupported
                  ? "Send the board into Discord, Zoom, or any mic input."
                  : "Open the Sidetone desktop app to route into your voice chat."}
          </div>
          <button className="route-action" onClick={onOpenSettings}>
            <PlugsConnected size={12} weight="regular" />
            <span>{routingReady ? "Manage routing" : "Set up routing"}</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <button className="sidebar-link" onClick={onOpenShortcuts}>
            <Keyboard size={12} weight="regular" />
            Shortcuts
            {conflictCount > 0 ? (
              <span style={{ color: "var(--warn)" }}>· {conflictCount}</span>
            ) : null}
          </button>
          <span className="sidebar-link" title="Sidetone version 0.1.0">
            <Broadcast size={12} weight="regular" />
            v0.1
          </span>
        </div>
      </div>
    </aside>
  );
}
