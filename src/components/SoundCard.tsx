import type { CSSProperties, MouseEvent } from "react";
import { DotsThree, Play, Star } from "@phosphor-icons/react";
import type { Sound } from "../types";
import { formatDuration, formatHotkey, formatHotkeyLong } from "../lib/format";
import { Waveform } from "./Waveform";

type SoundCardProps = {
  sound: Sound;
  index: number;
  playing: boolean;
  playToken: number;
  onPlay: (sound: Sound) => void;
  onFavorite: (sound: Sound) => void;
  onMenu: (sound: Sound, x: number, y: number) => void;
  list?: boolean;
};

export function SoundCard({
  sound,
  index,
  playing,
  playToken,
  onPlay,
  onFavorite,
  onMenu,
  list = false,
}: SoundCardProps) {
  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    onMenu(sound, rect.right - 194, rect.bottom + 5);
  };

  return (
    <article
      className={`sound-card ${playing ? "playing" : ""} ${list ? "list-card" : ""}`}
      style={{ "--i": index } as CSSProperties}
      onClick={() => onPlay(sound)}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(sound, event.clientX, event.clientY);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if ((event.target as HTMLElement).closest("button")) return;
        event.preventDefault();
        onPlay(sound);
      }}
      role="button"
      tabIndex={0}
      aria-label={`Play ${sound.name}`}
    >
      <div className="card-head">
        <span className={`card-category ${playing ? "live" : ""}`}>
          {playing ? "Playing" : sound.category}
        </span>
        <div className="card-actions">
          <button
            className={`card-action ${sound.favorite ? "favorite" : ""}`}
            onClick={(event) => {
              event.stopPropagation();
              onFavorite(sound);
            }}
            aria-label={
              sound.favorite
                ? `Remove ${sound.name} from favorites`
                : `Add ${sound.name} to favorites`
            }
            aria-pressed={sound.favorite}
            title={sound.favorite ? "Remove from favorites" : "Add to favorites"}
          >
            <Star size={13} weight={sound.favorite ? "fill" : "regular"} />
          </button>
          <button
            className="card-action"
            onClick={openMenu}
            aria-label={`More options for ${sound.name}`}
            title="More options"
          >
            <DotsThree size={15} weight="regular" />
          </button>
        </div>
      </div>

      <div className="card-wave">
        <Waveform
          peaks={sound.peaks}
          seed={sound.name}
          playing={playing}
          bars={list ? 30 : 44}
        />
        <span className="play-orb">
          <Play size={14} weight="fill" />
        </span>
      </div>

      <div className="card-foot">
        <div style={{ minWidth: 0 }}>
          <h3 className="card-name">{sound.name}</h3>
          <div className="card-meta">
            <span>{formatDuration(sound.duration)}</span>
            {sound.plays > 0 ? (
              <>
                <span>·</span>
                <span>
                  {sound.plays} {sound.plays === 1 ? "play" : "plays"}
                </span>
              </>
            ) : null}
          </div>
        </div>
        {sound.hotkey ? (
          <span className="keycap" title={formatHotkeyLong(sound.hotkey)}>
            {formatHotkey(sound.hotkey)}
          </span>
        ) : null}
      </div>

      {playing ? (
        <span
          key={`${sound.id}-${playToken}`}
          className="card-progress"
          style={{
            animationDuration: `${Math.max(0.35, sound.duration || 1.5)}s`,
          }}
        />
      ) : null}
    </article>
  );
}
