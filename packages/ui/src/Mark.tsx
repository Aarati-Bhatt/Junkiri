import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import s from "./mark.module.css";

// The Junkiri mark: the firefly illustration, redrawn as a vector in the theme
// tokens. `lit` is how much of the abdomen glows (0 to 1). On the public page it
// carries a real share; as a logo it stays at its resting light. When `lit`
// rises after the first render, the lantern flares once: a light came on.
export const MARK_RESTING_LIGHT = 0.42;

type MarkProps = {
  size?: number | string;
  lit?: number;
  flutter?: boolean;
  /** Give a title only when the mark stands alone and means something; otherwise it is decorative. */
  title?: string;
  className?: string;
  style?: CSSProperties;
};

export function Mark({ size = 32, lit = MARK_RESTING_LIGHT, flutter = false, title, className, style }: MarkProps) {
  // useId can contain characters that break url(#…), so keep letters and digits only.
  const id = `mk${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const share = Math.min(1, Math.max(0, lit));
  const flare = useFlare(share);
  const vars = { "--lit": share, ...style } as CSSProperties;
  return (
    <svg
      viewBox="40 32 124 124"
      width={size}
      height={size}
      className={[s.mark, flutter && s.flutter, flare && s.flare, className].filter(Boolean).join(" ")}
      style={vars}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
      focusable="false"
    >
      <defs>
        <filter id={`${id}g`} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8" /></filter>
        <filter id={`${id}c`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4" /></filter>
        <clipPath id={`${id}a`}><ellipse cx="0" cy="0" rx="31" ry="14.5" /></clipPath>
      </defs>
      <g className={s.body}>
        <ellipse className={s.halo} cx="70" cy="113" rx="22" ry="14" transform="rotate(-42 70 113)" filter={`url(#${id}g)`} />
        <g className={s.flareWrap}>
          <ellipse className={s.flareGlow} cx="70" cy="113" rx="30" ry="20" transform="rotate(-42 70 113)" filter={`url(#${id}g)`} />
        </g>
        <g className={s.limbs}>
          <path d="M128 71C133 58 140 52 149 48" strokeWidth="1.6" />
          <path d="M132 73C140 64 148 59 158 56" strokeWidth="1.6" />
          <path d="M106 88c-4 6-8 11-9 17-1 7-1 13-3 19l-6 7" />
          <path d="M109 91c-3 6-6 11-7 17l-4 16" />
          <path d="M113 93c3 5 5 10 5 15-1 6-3 11-5 16" />
          <path d="M117 91c2 3 4 5 5 7 2 1 4 2 5 4l2 8" />
        </g>
        <g className={s.wings}>
          <g transform="rotate(37 81 63)">
            <ellipse className={s.wing} cx="81" cy="63" rx="33" ry="11.5" />
            <path className={s.vein} d="M112 63Q86 60 52 62M109 65Q90 69 64 70M106 61Q89 56 70 54" />
          </g>
          <g transform="rotate(15 78 75)">
            <ellipse className={s.wing} cx="78" cy="75" rx="30" ry="9.5" />
            <path className={s.vein} d="M107 75Q80 72 50 75M104 77Q84 81 62 81" />
          </g>
        </g>
        <g transform="translate(84 102) rotate(-42)">
          <g clipPath={`url(#${id}a)`}>
            <rect className={s.shell} x="-31" y="-15" width="62" height="30" />
            <rect className={s.lantern} x="-31" y="-15" width="62" height="30" />
            <ellipse className={s.core} cx="-21" cy="1" rx="9" ry="7" filter={`url(#${id}c)`} />
          </g>
          <path className={s.segments} d="M-17-12q3 12 0 24M-5-14q3 14 0 28M7-14.5q3 14.5 0 29" />
          <ellipse className={s.edge} cx="0" cy="0" rx="31" ry="14.5" />
        </g>
        <ellipse className={s.thorax} cx="108" cy="81" rx="14" ry="9.5" transform="rotate(-22 108 81)" />
        <ellipse className={s.thorax} cx="123" cy="77" rx="9" ry="8.5" />
        <path className={s.shine} d="M117 72q5-4 11-2" />
        <ellipse className={s.eye} cx="127.5" cy="78" rx="2.8" ry="4" transform="rotate(-10 127.5 78)" />
      </g>
    </svg>
  );
}

// True for a moment after `share` goes up. Not on the first render, and not
// when it rises from zero (the lantern's first light is its own animation).
function useFlare(share: number): boolean {
  const last = useRef(share);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [on, setOn] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const before = last.current;
    last.current = share;
    if (!(before > 0 && share > before)) return;
    setOn(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 1600);
  }, [share]);
  return on;
}
