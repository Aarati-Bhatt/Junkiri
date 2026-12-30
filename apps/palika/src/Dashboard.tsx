import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { STALE_TOKEN_HOURS, wardsByNeed, type Attention, type DayPoint, type WardNeed } from "@junkiri/core";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { Icon, type IconName } from "@junkiri/ui";
import type { Ctx, Tab } from "./context";
import s from "./palika.module.css";

// The interactive parts of Today: what needs a person next, the last two weeks,
// and need against response by ward. Every number comes from core's dashboard().

const ATTENTION: Record<Attention["kind"], { icon: IconName; go: Tab; label: MessageKey; need?: "issue_tokens" | "enrol_devices" | "record_stock" }> = {
  decisions: { icon: "alert", go: "decisions", label: "p.dash.go.decisions" },
  ward_untouched: { icon: "alert", go: "round", label: "p.dash.go.round", need: "issue_tokens" },
  stale_tokens: { icon: "sync", go: "sms", label: "p.dash.go.sms" },
  shortage: { icon: "tarp", go: "stock", label: "p.dash.go.stock", need: "record_stock" },
  official_gap: { icon: "user", go: "people", label: "p.dash.go.people", need: "enrol_devices" },
  outside_wards: { icon: "search", go: "families", label: "p.dash.go.families" },
};

export function AttentionList({ ctx, items }: { ctx: Ctx; items: Attention[] }) {
  const { t, n } = useI18n();
  const text = (a: Attention): string => {
    switch (a.kind) {
      case "decisions": return t("p.dash.att.decisions", { n: n(a.n) });
      case "ward_untouched": return t("p.dash.att.untouched", { ward: n(a.ward), n: n(a.families) });
      case "stale_tokens": return t("p.dash.att.stale", { n: n(a.n), days: n(STALE_TOKEN_HOURS / 24), wards: a.wards.map((w) => n(w)).join(", ") });
      case "shortage": return t("p.dash.att.shortage", { n: n(a.waiting) });
      case "official_gap": return t("p.dash.att.gap", { official: n(a.official), listed: n(a.listed) });
      case "outside_wards": return t("p.dash.att.outside", { n: n(a.n) });
    }
  };
  // The SMS tab is for staff who send messages; the round, stock and people tabs need their own permission.
  const canGo = (a: Attention) => {
    const spec = ATTENTION[a.kind];
    if (spec.go === "sms") return ctx.session.user.role !== "partner_coordinator";
    if (spec.go === "families" || spec.go === "decisions") return true;
    return !spec.need || ctx.may(spec.need);
  };
  return (
    <section aria-labelledby="att-title" className={s.dashBlock}>
      <h2 className={s.subTitle} id="att-title">{t("p.dash.attention")}</h2>
      {items.length === 0 ? <p className={`${s.note} ${s.noteCalm}`}>{t("p.dash.allClear")}</p> : (
        <ul className={s.attList}>
          {items.map((a, i) => (
            <li key={`${a.kind}-${i}`}>
              <Icon name={ATTENTION[a.kind].icon} size={20} className={s.attIcon} />
              <span>{text(a)}</span>
              {canGo(a) && <button type="button" className={s.textBtn} onClick={() => ctx.go(ATTENTION[a.kind].go)}>{t(ATTENTION[a.kind].label)}<Icon name="chevron" size={16} /></button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const PAD = { l: 40, r: 16, t: 16, b: 28 };

// The chart is drawn at its real width, so its text stays the same size on a phone and a laptop.
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.max(260, Math.round(e.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function Trend({ days }: { days: DayPoint[] }) {
  const { t, n, date } = useI18n();
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>(640);
  const H = W < 480 ? 180 : 220;
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(4, ...days.map((d) => d.listed));
  const step = top <= 10 ? 2 : top <= 40 ? 10 : top <= 100 ? 20 : Math.ceil(top / 5 / 50) * 50;
  const yMax = Math.ceil(top / step) * step;
  const x = (i: number) => PAD.l + (i / (days.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const line = (k: "listed" | "received") => days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const area = `${line("received")}L${x(days.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    setAt(Math.max(0, Math.min(days.length - 1, Math.round(((vx - PAD.l) / (W - PAD.l - PAD.r)) * (days.length - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const cur = at ?? days.length - 1;
    setAt(e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : Math.max(0, Math.min(days.length - 1, cur + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  const shown = at === null ? null : days[at]!;
  const last = days[days.length - 1]!;
  return (
    <section aria-labelledby={`${id}-t`} className={s.dashBlock}>
      <div className={s.dashHead}>
        <h2 className={s.subTitle} id={`${id}-t`}>{t("p.dash.trend", { n: n(days.length) })}</h2>
        <ul className={s.legendRow}>
          <li><span className={`${s.swatch} ${s.swatchListed}`} aria-hidden="true" />{t("p.dash.listed")} <strong className={s.num}>{n(last.listed)}</strong></li>
          <li><span className={`${s.swatch} ${s.swatchReceived}`} aria-hidden="true" />{t("p.dash.received")} <strong className={s.num}>{n(last.received)}</strong></li>
        </ul>
      </div>
      <div className={s.chart} ref={boxRef}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width={W} height={H} className={s.chartSvg} role="img" tabIndex={0}
          aria-label={`${t("p.dash.trend", { n: n(days.length) })}. ${t("p.dash.trendHint")}`} aria-describedby={`${id}-tip`}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onFocus={() => setAt(days.length - 1)} onBlur={() => setAt(null)} onKeyDown={key}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className={s.grid} />
              <text x={PAD.l - 8} y={y(v) + 4} className={s.axis} textAnchor="end">{n(v)}</text>
            </g>
          ))}
          <text x={x(0)} y={H - 6} className={s.axis}>{date(`${days[0]!.day}T06:00:00Z`)}</text>
          <text x={x(days.length - 1)} y={H - 6} className={s.axis} textAnchor="end">{date(`${last.day}T06:00:00Z`)}</text>
          <path d={area} className={s.areaReceived} />
          <path d={line("listed")} className={s.lineListed} />
          <path d={line("received")} className={s.lineReceived} />
          {at !== null && (
            <g>
              <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={y(0)} className={s.cross} />
              <circle cx={x(at)} cy={y(days[at]!.listed)} r={5} className={s.dotListed} />
              <circle cx={x(at)} cy={y(days[at]!.received)} r={5} className={s.dotReceived} />
            </g>
          )}
          {/* Wide invisible target, so the whole plot answers the pointer. */}
          <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="transparent" />
        </svg>
        <div id={`${id}-tip`} className={s.tip} aria-live="polite"
          style={shown && at !== null ? { left: `${(x(at) / W) * 100}%`, transform: at > days.length / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" } : { visibility: "hidden" }}>
          {shown && (
            <>
              <strong>{date(`${shown.day}T06:00:00Z`)}</strong>
              <span><span className={`${s.swatch} ${s.swatchListed}`} aria-hidden="true" />{t("p.dash.listed")}: {n(shown.listed)}</span>
              <span><span className={`${s.swatch} ${s.swatchReceived}`} aria-hidden="true" />{t("p.dash.received")}: {n(shown.received)}</span>
              <span className={s.muted}>{t("p.dash.added", { n: n(shown.registered) })} · {t("p.dash.handed", { n: n(shown.handedOver) })}</span>
            </>
          )}
        </div>
      </div>
      <details className={s.chartTable}>
        <summary className={s.textBtn}>{t("p.dash.table")}</summary>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>{t("p.dash.col.day")}</th><th>{t("p.dash.col.added")}</th><th>{t("p.dash.col.handed")}</th><th>{t("p.dash.listed")}</th><th>{t("p.dash.received")}</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.day}><td>{date(`${d.day}T06:00:00Z`)}</td><td className={s.num}>{n(d.registered)}</td><td className={s.num}>{n(d.handedOver)}</td><td className={s.num}>{n(d.listed)}</td><td className={s.num}>{n(d.received)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export function WardBoard({ ctx, wards }: { ctx: Ctx; wards: WardNeed[] }) {
  const { t, n } = useI18n();
  const [order, setOrder] = useState<"ward" | "need">("ward");
  const [open, setOpen] = useState<number | null>(null);
  const rows = (order === "need" ? wardsByNeed(wards) : wards).filter((w) => w.families > 0 || w.affected);
  const canSms = ctx.session.user.role !== "partner_coordinator";
  const seg = (w: WardNeed, k: "received" | "token" | "nothing") => (w.families ? (w[k] / w.families) * 100 : 0);
  return (
    <section aria-labelledby="wb-title" className={s.dashBlock}>
      <div className={s.dashHead}>
        <h2 className={s.subTitle} id="wb-title">{t("p.dash.wards")}</h2>
        <div className={s.seg} role="group" aria-label={t("p.dash.sort")}>
          {(["ward", "need"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={order === k} className={order === k ? s.segOn : ""} onClick={() => setOrder(k)}>{t(k === "ward" ? "p.dash.sort.ward" : "p.dash.sort.need")}</button>
          ))}
        </div>
      </div>
      <ul className={s.legendRow}>
        <li><span className={`${s.swatch} ${s.barReceived}`} aria-hidden="true" />{t("status.received")}</li>
        <li><span className={`${s.swatch} ${s.barToken}`} aria-hidden="true" />{t("status.token")}</li>
        <li><span className={`${s.swatch} ${s.barNothing}`} aria-hidden="true" />{t("status.nothing")}</li>
      </ul>
      <ul className={s.board}>
        {rows.map((w) => {
          const isOpen = open === w.ward;
          return (
            <li key={w.ward} className={isOpen ? s.boardOpen : ""}>
              <button type="button" className={s.boardRow} aria-expanded={isOpen} aria-controls={`ward-${w.ward}`} onClick={() => setOpen(isOpen ? null : w.ward)}>
                <span className={s.boardName}>
                  {t("ward.label", { n: n(w.ward) })}
                  {w.affected && <span className={s.tag}>{t("p.dash.affected")}</span>}
                </span>
                <span className={s.bar} aria-hidden="true">
                  {w.received > 0 && <span className={s.barReceived} style={{ width: `${seg(w, "received")}%` }} />}
                  {w.token > 0 && <span className={s.barToken} style={{ width: `${seg(w, "token")}%` }} />}
                  {w.nothing > 0 && <span className={s.barNothing} style={{ width: `${seg(w, "nothing")}%` }} />}
                </span>
                <span className={`${s.wardCount} ${w.received === 0 && w.families > 0 ? s.warn : ""}`}>{n(w.received)} / {n(w.families)}<small>{t("p.today.received")}</small></span>
                <Icon name="chevron" size={18} className={s.boardChev} />
              </button>
              {isOpen && (
                <div className={s.boardDetail} id={`ward-${w.ward}`} role="region" aria-label={t("p.dash.details", { n: n(w.ward) })}>
                  <dl className={s.boardFacts}>
                    <div><dt>{t("status.received")}</dt><dd className={s.num}>{n(w.received)}</dd></div>
                    <div><dt>{t("status.token")}</dt><dd className={s.num}>{n(w.token)}</dd></div>
                    <div><dt>{t("status.nothing")}</dt><dd className={s.num}>{n(w.nothing)}</dd></div>
                    <div><dt>{t("p.dash.need")}</dt><dd className={s.num}>{n(w.needPoints)}</dd></div>
                    <div><dt>{t("p.dash.oldest")}</dt><dd>{w.oldestWaitDays === null ? "–" : t("p.dash.daysN", { n: n(w.oldestWaitDays) })}</dd></div>
                    <div><dt>{t("p.dash.openTokens")}</dt><dd><span className={s.num}>{n(w.openTokens)}</span>{w.staleTokens > 0 && <small className={s.warn}> {t("p.dash.staleN", { n: n(w.staleTokens), days: n(STALE_TOKEN_HOURS / 24) })}</small>}</dd></div>
                  </dl>
                  <div className={s.buttons}>
                    <button type="button" className={s.textBtn} onClick={() => ctx.go("families")}>{t("p.dash.go.families")}</button>
                    {canSms && w.openTokens > 0 && <button type="button" className={s.textBtn} onClick={() => ctx.go("sms")}>{t("p.dash.go.sms")}</button>}
                    {ctx.may("issue_tokens") && w.nothing > 0 && <button type="button" className={s.textBtn} onClick={() => ctx.go("round")}>{t("p.dash.go.round")}</button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
