import {
  ArrowRight,
  Broadcast,
  Headphones,
  Monitor,
} from "@phosphor-icons/react";
import type { RoutingStatus } from "../types";

type RoutingBannerProps = {
  routing: RoutingStatus | null;
  voiceLive: boolean;
  onOpenSettings: () => void;
};

export function RoutingBanner({
  routing,
  voiceLive,
  onOpenSettings,
}: RoutingBannerProps) {
  const supported = Boolean(routing?.supported);
  const active = Boolean(routing?.active);
  const mic =
    routing?.sources.find((source) => source.name === routing.sourceName)
      ?.description || "Your microphone";

  return (
    <div className={`routing-banner ${voiceLive ? "live" : ""}`}>
      <div className="routing-banner-icon">
        {voiceLive ? (
          <Headphones size={19} weight="bold" />
        ) : (
          <Broadcast size={19} weight="bold" />
        )}
      </div>

      <div className="routing-banner-copy">
        <div className="routing-banner-kicker">
          <span className={`status-dot ${voiceLive ? "live" : ""}`} />
          {voiceLive ? "On air" : supported ? "Voice chat routing" : "Local playback"}
        </div>
        <div className="routing-banner-title">
          {voiceLive
            ? "Sidetone Bus is live"
            : supported
              ? "One virtual mic for every call"
              : "Routing lives in the desktop app"}
        </div>
        <div className="routing-banner-sub">
          {voiceLive
            ? `${mic} and the board are mixed into Sidetone_Bus. Every call hears both.`
            : supported
              ? "Your voice and the board are mixed into one input. Discord, Zoom, and browser calls just select it."
              : "This preview plays sounds locally. The desktop app can mix the board into your microphone."}
        </div>
      </div>

      {voiceLive ? (
        <div className="routing-live-meta">
          <Headphones size={13} weight="bold" />
          Use headphones
        </div>
      ) : supported ? (
        <div className="routing-steps">
          <span className="banner-step">
            <b>01</b> Enable routing
          </span>
          <span className="banner-step">
            <b>02</b> Pick the bus in the call app
          </span>
          <span className="banner-step">
            <b>03</b> Fire from any shortcut
          </span>
        </div>
      ) : (
        <div className="routing-live-meta">
          <Monitor size={13} weight="bold" />
          Desktop only
        </div>
      )}

      <button className="button-secondary routing-banner-action" onClick={onOpenSettings}>
        {active ? "Manage routing" : supported ? "Set it up" : "Details"}
        <ArrowRight size={12} weight="bold" />
      </button>
    </div>
  );
}
