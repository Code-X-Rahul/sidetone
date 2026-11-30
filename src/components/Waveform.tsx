import { useMemo, type CSSProperties } from "react";

type WaveformProps = {
  peaks: number[];
  bars?: number;
  playing?: boolean;
  seed?: string;
  className?: string;
};

function fallbackPeaks(seed: string, count: number) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: count }, (_, index) => {
    const wave =
      Math.sin((index + 1) * 0.59 + hash * 0.00001) * 0.34 +
      Math.sin((index + 1) * 0.21 + hash * 0.00003) * 0.27 +
      Math.sin((index + 1) * 1.31) * 0.16;
    const envelope = 0.55 + Math.sin((index / count) * Math.PI) * 0.42;
    return Math.max(0.12, Math.min(1, (0.48 + wave) * envelope));
  });
}

function resample(peaks: number[], count: number) {
  if (peaks.length === count) return peaks;
  return Array.from({ length: count }, (_, index) => {
    const source = Math.min(
      peaks.length - 1,
      Math.floor((index / count) * peaks.length),
    );
    return peaks[source];
  });
}

export function Waveform({
  peaks,
  bars = 52,
  playing = false,
  seed = "sidetone",
  className = "",
}: WaveformProps) {
  const values = useMemo(() => {
    if (peaks.length > 2) return resample(peaks, bars);
    return fallbackPeaks(seed, bars);
  }, [peaks, bars, seed]);

  return (
    <div
      className={`waveform ${playing ? "is-playing" : ""} ${className}`}
      aria-hidden="true"
    >
      {values.map((peak, index) => (
        <span
          key={`${index}-${Math.round(peak * 100)}`}
          className="waveform-bar"
          style={
            {
              height: `${Math.max(10, peak * 100)}%`,
              "--bar-index": index,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
