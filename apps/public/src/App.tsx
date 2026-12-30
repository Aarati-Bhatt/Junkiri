import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { bipadIncidentUrl, pointsFromTable, type PointsKey, type PublicResponse, type PublicWard } from "@junkiri/core";
import { formatNumber, I18nProvider, translate, useI18n, type Lang, type MessageKey } from "@junkiri/i18n";
import { api, ApiError, OfflineError, usePublicPalika, usePublicPalikas, type PublicPalika } from "@junkiri/sync";
import { Action, Choice, Field, Firefly, Icon, Link, Mark, Wordmark } from "@junkiri/ui";
import { reliefNews, type Snapshot } from "./news";
import { holdScroll, prefersLessMotion, scrollToTop, useReveal, useSmoothScroll } from "./motion";
import { PHOTOS, Photo } from "./photos";
import s from "./public.module.css";

// Public information: counts only, from GET /api/public/*. Nothing here can
// name, place or contact a family (apps/public/AGENTS.md, rule 1).

const DEMO_ID = "namuna-demo";
const ITEMS = ["food", "tarp", "hygiene"] as const;
const MAX_LIGHTS = 150;
// How long each palika stays in the hero before the next one, when nobody chose one.
const CYCLE_MS = 9000;
type Lit = "received" | "token" | "nothing";
const LIT: readonly Lit[] = ["received", "token", "nothing"];

const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// True once the element has scrolled into view: lights come on when people reach them.
function useSeen<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver !== "function" || calm()) { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen];
}

export function PublicApp() {
  return (
    <I18nProvider initial="en">
      <Page />
    </I18nProvider>
  );
}

function chosenFromUrl(): string | null {
  return new URLSearchParams(location.search).get("palika");
}

// A heading with its other-language twin beneath it: Nepali and English as equals.
function Heading({ k, id }: { k: MessageKey; id?: string }) {
  const { t, lang } = useI18n();
  const other: Lang = lang === "ne" ? "en" : "ne";
  return (
    <div className={s.heading}>
      <h2 className={s.h2} id={id}>{t(k)}</h2>
      <span className={s.twin} lang={other} aria-hidden="true">{translate(other, k)}</span>
    </div>
  );
}

function Page() {
  const { t, toggle, lang } = useI18n();
  useSmoothScroll();
  useReveal();
  const { list, error } = usePublicPalikas();
  const [chosen, setChosen] = useState<string | null>(chosenFromUrl);
  // A real palika first; the fictional demo only when it is the only one, or asked for.
  const start = chosen && list?.some((p) => p.id === chosen) ? chosen : list?.find((p) => p.id !== DEMO_ID)?.id ?? list?.[0]?.id ?? null;
  // With nobody's choice in the URL, the hero shows each palika in turn. It stops
  // for a choice, the pause button, a reader scrolled past the hero, a hidden tab,
  // and for anyone whose device asks for less motion (WCAG 2.2.2).
  const [auto, setAuto] = useState(() => !chosenFromUrl());
  const [paused, setPaused] = useState(prefersLessMotion);
  const [turn, setTurn] = useState(0);
  const [away, setAway] = useState(false);
  const [runs, setRuns] = useState(0);
  const ring = list ?? [];
  const cycling = auto && ring.length > 1;
  const base = Math.max(0, ring.findIndex((p) => p.id === start));
  const id = cycling ? ring[(base + turn) % ring.length]!.id : start;
  const running = cycling && !paused && !away;
  // Typing in a form, or opening something, stops the cycle for good: switching
  // palika rebuilds the page and would lose what someone was writing.
  useEffect(() => {
    if (!auto) return;
    const stop = (e: Event) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest("input, select, textarea, details, form")) setAuto(false);
    };
    document.addEventListener("focusin", stop);
    document.addEventListener("pointerdown", stop);
    return () => { document.removeEventListener("focusin", stop); document.removeEventListener("pointerdown", stop); };
  }, [auto]);
  useEffect(() => {
    const on = () => setAway(scrollY > innerHeight * 0.5 || document.visibilityState === "hidden");
    addEventListener("scroll", on, { passive: true });
    document.addEventListener("visibilitychange", on);
    return () => { removeEventListener("scroll", on); document.removeEventListener("visibilitychange", on); };
  }, []);
  useEffect(() => {
    if (!running) return;
    setRuns((r) => r + 1);
    const timer = setInterval(() => setTurn((i) => i + 1), CYCLE_MS);
    return () => clearInterval(timer);
  }, [running]);
  const { data, error: stale } = usePublicPalika(id);
  // The top bar stays; past the top of the hero it takes a solid background so words stay readable.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 24);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  const [howOpen, setHowOpen] = useState(() => location.hash === "#how");
  useEffect(() => {
    // Caught before the smooth scroll sees it: #how is a panel, not a place on the page.
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href="#how"]') : null;
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      history.replaceState(null, "", "#how");
      setHowOpen(true);
    };
    const onHash = () => setHowOpen(location.hash === "#how");
    document.addEventListener("click", onClick, true);
    addEventListener("hashchange", onHash);
    return () => { document.removeEventListener("click", onClick, true); removeEventListener("hashchange", onHash); };
  }, []);
  const closeHow = () => {
    setHowOpen(false);
    if (location.hash === "#how") history.replaceState(null, "", location.pathname + location.search);
  };
  const pick = (next: string) => {
    setAuto(false);
    setChosen(next);
    const url = new URL(location.href);
    url.searchParams.set("palika", next);
    history.replaceState(null, "", url);
  };
  const name = (p: { nameEn: string; nameNe: string }) => (lang === "ne" ? p.nameNe : p.nameEn);
  const cycle = cycling && id ? (
    <div className={s.cycle} role="group" aria-label={t("pi.cycle.label")}>
      <button type="button" className={s.cyclePause} onClick={() => setPaused(!paused)} aria-pressed={paused}>
        <span aria-hidden="true" className={paused ? s.playIcon : s.pauseIcon} />
        {paused ? t("pi.cycle.play") : t("pi.cycle.pause")}
      </button>
      <ol className={s.cycleList}>
        {ring.map((p) => (
          <li key={p.id}>
            <button type="button" className={s.cycleItem} aria-current={p.id === id ? "true" : undefined} onClick={() => pick(p.id)}>
              <span className={s.cycleBar} aria-hidden="true">
                {p.id === id && <span key={`${turn}:${runs}`} className={s.cycleFill} style={{ animationDuration: `${CYCLE_MS}ms`, animationPlayState: running ? "running" : "paused" }} />}
              </span>
              <span className={s.cycleName}>{name(p)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  ) : null;

  return (
    <div className={s.page}>
      <header className={`${s.top} ${scrolled ? s.topSolid : ""}`}>
        <Wordmark />
        {data && (
          <nav className={s.nav} aria-label={t("pi.nav.label")}>
            <a href="#how">{t("pi.nav.how")}</a>
            <a href="#apps">{t("pi.nav.apps")}</a>
            <a href="#missed" className={s.navReport}>{t("pi.nav.report")}</a>
          </nav>
        )}
        <span className={s.topRight}>
          {list && list.length > 1 && id ? (
            <label className={s.pick}>
              <span className={s.visuallyHidden}>{t("pi.choose")}</span>
              <select value={id} onChange={(e) => pick(e.target.value)} className={s.select}>
                {list.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}
              </select>
            </label>
          ) : list?.[0] ? <span className={s.place}>{name(list[0])}</span> : null}
          <button type="button" className={s.textBtn} onClick={toggle}>{t("lang.switch")}</button>
        </span>
      </header>
      <main>
        {/* Keyed by palika, so switching palika is never mistaken for news. */}
        {data ? <Palika key={data.palika.id} data={data} stale={stale} cycle={cycle} /> : (
          <section className={s.hero}>
            <Photo photo={PHOTOS.triyuga} className={s.heroPhoto} eager />
            <div className={s.heroText}>
              {!list && !error && (
                <p className={s.loading}><Mark size={72} flutter /><span className={s.heroLabel}>{t("pi.loading")}</span></p>
              )}
              {list && list.length === 0 && <p className={s.heroLabel}>{t("pi.none")}</p>}
              {error && !list && <p className={s.heroLabel}>{t("pi.stale")}</p>}
            </div>
          </section>
        )}
      </main>
      <Footer list={list} current={data?.palika ?? null} />
      <HowItWorks open={howOpen} onClose={closeHow} />
    </div>
  );
}

function Palika({ data, stale, cycle }: { data: PublicPalika; stale: boolean; cycle: ReactNode }) {
  const { t, n, time, lang } = useI18n();
  const { totals, wards, stock, pointsTable } = data.totals;
  const name = lang === "ne" ? data.palika.nameNe : data.palika.nameEn;
  // Which kind of light to pick out in the swarm: pinned by a tap or click, or previewed on hover and focus.
  const [pinned, setPinned] = useState<Lit | null>(null);
  const [hover, setHover] = useState<Lit | null>(null);
  const shown = hover ?? pinned;
  const [stockRef, stockSeen] = useSeen<HTMLTableElement>();
  const news = useNews(wards, totals.received);
  // One square per item, or per a few items when stock is large: the same scale for every line.
  const unit = Math.max(1, Math.ceil(Math.max(...ITEMS.map((k) => stock.handedOver[k] + stock.remaining[k])) / TALLY_MAX));
  return (
    <>
      {/* 1. The one number that matters, over a real flood, lit one family at a time. */}
      <section className={s.hero} aria-labelledby="pi-name">
        <Photo photo={PHOTOS.triyuga} className={s.heroPhoto} eager />
        {totals.families > 0 && (
          <>
            <Swarm received={totals.received} token={totals.token} nothing={totals.nothing} focus={shown} />
            <Lantern share={totals.received / totals.families} />
          </>
        )}
        <div className={s.heroText}>
          <p className={s.pitch}>{t("pi.pitch")}</p>
          {cycle}
          <h1 className={s.palika} id="pi-name">{name}</h1>
          {data.totals.response && <ResponseLine response={data.totals.response} />}
          {totals.families === 0 ? <p className={s.heroLabel}>{t("pi.empty")}</p> : (
            <>
              <p className={s.count}>
                <Count value={totals.received} className={s.big} />
                <span className={s.of}>{t("pi.of", { n: n(totals.families) })}</span>
              </p>
              <p className={s.heroLabel}>{t("pi.received")}</p>
              {news && (
                <p className={s.news} key={news.wards.join(",") + news.by} role="status">
                  <Firefly status="received" size="s" pulse />
                  <span>{t(news.by === 1 ? "pi.justNow.one" : "pi.justNow.many", { n: n(news.by), wards: news.wards.map((w) => t("ward.label", { n: n(w) })).join(", ") })}</span>
                </p>
              )}
              <ul className={s.legend} aria-label={t("pi.legend.hint")}>
                {LIT.map((k) => (
                  <li key={k}>
                    <button
                      type="button"
                      className={`${s.legendBtn} ${shown === k ? s.legendOn : ""}`}
                      aria-pressed={pinned === k}
                      onClick={() => setPinned(pinned === k ? null : k)}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(k)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(k)}
                      onBlur={() => setHover(null)}
                    >
                      <Firefly status={k} size="s" />
                      <span>{t(`pi.legend.${k}`)}</span>
                      <b className={`${s.num} ${k === "nothing" && totals.nothing > 0 ? s.warn : ""}`}>{n(totals[k])}</b>
                    </button>
                  </li>
                ))}
              </ul>
              <p className={s.muted}>{t("pi.legend.hint")} {t("pi.lantern", { pct: `${n(Math.round((totals.received / totals.families) * 100))}%` })}</p>
              {totals.nothing > 0 && <p className={s.first}>{t("pi.nothing", { n: n(totals.nothing) })}</p>}
            </>
          )}
          <div className={s.ctas}>
            <Link href="#how" size="large">{t("pi.cta.how")}</Link>
            <Link href="#missed">{t("pi.cta.report")}</Link>
          </div>
          <p className={`${s.muted} ${s.updated}`}>
            {!stale && <span className={s.liveDot} aria-hidden="true" />}
            {!stale && <span className={s.liveWord}>{t("pi.live")}</span>}
            {stale ? t("pi.stale") : t("pi.updated", { time: time(data.updatedAt) })}
          </p>
        </div>
      </section>

      {/* 2. Wards, over the Koshi seen from space. */}
      {totals.families > 0 && (
        <section className={`${s.band} ${s.wardsBand}`}>
          <Photo photo={PHOTOS.kosi} className={s.mapPhoto} />
          <div className={s.inner} data-reveal="">
            <Heading k="pi.wards" />
            <Wards wards={wards.filter((w) => w.families > 0)} />
          </div>
        </section>
      )}

      {/* 3. Who goes first: the rule, set over moving water, then the points. */}
      <section className={s.band}>
        <div className={s.interlude}>
          <Photo photo={PHOTOS.torrent} className={s.interludePhoto} />
          <div className={s.interludeText} data-reveal="">
            <Heading k="pi.first" />
            <p className={s.rule}>{t("pi.firstRule")}</p>
          </div>
        </div>
        <div className={s.inner} data-reveal="">
          <PointsTry table={pointsTable} />
        </div>
      </section>

      {/* 4. Stock: what arrived, what was handed over, what is left. */}
      <section className={s.band}>
        <div className={s.inner} data-reveal="">
          <Heading k="pi.stock" />
          <table className={`${s.table} ${stockSeen ? s.on : ""}`} ref={stockRef}>
            <thead><tr><th><span className={s.visuallyHidden}>{t("pi.stock")}</span></th><th>{t("pi.stock.received")}</th><th>{t("pi.stock.handedOver")}</th><th>{t("pi.stock.remaining")}</th></tr></thead>
            <tbody>
              {ITEMS.map((k) => {
                return (
                  <tr key={k}>
                    <th scope="row">
                      <span className={s.item}><Icon name={k} size={34} className={s.itemIcon} />{t(`item.${k}`)}</span>
                      <Tally given={stock.handedOver[k]} left={stock.remaining[k]} per={unit} />
                    </th>
                    <td className={s.num} data-label={t("pi.stock.received")}>{n(stock.received[k])}</td>
                    <td className={s.num} data-label={t("pi.stock.handedOver")}>{n(stock.handedOver[k])}</td>
                    <td className={`${s.num} ${s.leftNum} ${stock.remaining[k] === 0 ? s.warn : ""}`} data-label={t("pi.stock.remaining")}>{n(stock.remaining[k])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={s.muted}>{unit > 1 ? t("pi.stock.unit.many", { n: n(unit) }) : t("pi.stock.unit.one")}</p>
          {data.totals.tokens && <Channels tokens={data.totals.tokens} />}
        </div>
      </section>

      {/* 5. Not on the list? Beside flooded homes. */}
      <Missed key={data.palika.id} palikaId={data.palika.id} wards={data.palika.wards} contact={data.palika.contact} smsNumber={data.palika.smsNumber ?? null} />
    </>
  );
}

// How it works: its own panel, opened from the top bar or the hero, never in the page's flow.
// A native modal dialog: focus moves in and stays, Escape closes, focus returns to the link.
const STEPS = [
  { i: 1, fly: "nothing", icon: "phone" },
  { i: 2, fly: "nothing", icon: "search" },
  { i: 3, fly: "token", icon: "paper" },
  { i: 4, fly: "received", icon: "handover" },
] as const;
const WHO = ["vol", "office", "partner", "family", "public"] as const;
const PROMISES = [
  { k: "first", icon: "check" },
  { k: "private", icon: "user" },
  { k: "offline", icon: "offline" },
  { k: "official", icon: "alert" },
  { k: "people", icon: "sync" },
] as const;
function HowItWorks({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, n } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); d.scrollTop = 0; }
    if (!open && d.open) d.close();
    holdScroll(open);
    return () => holdScroll(false);
  }, [open]);
  const goReport = () => { onClose(); setTimeout(() => document.getElementById("missed")?.scrollIntoView({ behavior: prefersLessMotion() ? "auto" : "smooth" }), 50); };
  return (
    <dialog
      ref={ref}
      className={s.howDialog}
      aria-labelledby="how-title"
      data-lenis-prevent=""
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={s.howPanel}>
        <div className={s.howBar}>
          <span className={s.howEyebrow}>{t("pi.how.title")}</span>
          <button type="button" className={s.howClose} onClick={onClose} aria-label={t("pi.how.close")}>
            <Icon name="close" size={22} />
          </button>
        </div>

        <header className={s.howHead}>
          <Mark size={88} lit={0.85} flutter className={s.howMark} />
          <h2 className={s.howTitle} id="how-title">{t("pi.how.headline")}</h2>
          <p className={s.howLead}>{t("pi.how.lead")}</p>
        </header>

        <section className={s.howPart} aria-labelledby="how-steps">
          <h3 className={s.howPartTitle} id="how-steps">{t("pi.how.stepsTitle")}</h3>
          <ol className={s.how}>
            {STEPS.map(({ i, fly, icon }) => (
              <li key={i} className={s.step} style={{ ["--d" as string]: `${i * 120}ms` }}>
                <span className={s.stepTop}>
                  <span className={s.stepNum}>{n(i)}</span>
                  <Icon name={icon} size={22} className={s.stepIcon} />
                  <Firefly status={fly} size="m" pulse={fly === "received"} />
                </span>
                <h4 className={s.stepTitle}>{t(`pi.how.${i}.t`)}</h4>
                <p className={s.stepBody}>{t(`pi.how.${i}.b`)}</p>
                <ul className={s.stepMore}>
                  <li>{t(`pi.how.${i}.a`)}</li>
                  <li>{t(`pi.how.${i}.c`)}</li>
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section className={s.howPart} aria-labelledby="how-who">
          <h3 className={s.howPartTitle} id="how-who">{t("pi.how.whoTitle")}</h3>
          <dl className={s.who}>
            {WHO.map((k) => (
              <div key={k} className={s.whoItem}>
                <dt>{t(`pi.how.who.${k}.t`)}</dt>
                <dd>{t(`pi.how.who.${k}.b`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={s.howPart} aria-labelledby="how-rules">
          <h3 className={s.howPartTitle} id="how-rules">{t("pi.how.rulesTitle")}</h3>
          <ul className={s.promises}>
            {PROMISES.map(({ k, icon }) => (
              <li key={k} className={s.promise}>
                <Icon name={icon} size={22} className={s.promiseIcon} />
                <span>
                  <strong>{t(`pi.how.r.${k}.t`)}</strong>
                  <span>{t(`pi.how.r.${k}.b`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <footer className={s.howFoot}>
          <h3 className={s.howPartTitle}>{t("pi.how.ctaTitle")}</h3>
          <div className={s.howCtas}>
            <Link onClick={goReport} size="large">{t("pi.cta.report")}</Link>
            <Link href="/volunteer/">{t("pi.apps.volunteer")}</Link>
            <Link href="/palika/">{t("pi.apps.palika")}</Link>
          </div>
          <button type="button" className={s.textBtn} onClick={onClose}>{t("pi.how.close")}</button>
        </footer>
      </div>
    </dialog>
  );
}

// Stock as squares: filled for handed over, outlined for still in the store.
// Fill and outline differ in shape as well as colour. They appear when the table comes into view.
const TALLY_MAX = 120;
function Tally({ given, left, per }: { given: number; left: number; per: number }) {
  const g = Math.round(given / per), l = Math.round(left / per);
  return (
    <span className={s.tally} aria-hidden="true">
      {Array.from({ length: g + l }, (_, i) => (
        <span key={i} className={i < g ? s.unitGiven : s.unitLeft} style={{ transitionDelay: `${Math.min(i, 80) * 12}ms` }} />
      ))}
    </span>
  );
}

// Seeded layout: the same lights stay in the same places between refreshes.
// Positions come from the index only, never from any family. Status goes by
// index too (received, then token, then nothing), so when one family's status
// changes, exactly one light changes; the positions are random, so the kinds mix.
function layout(count: number) {
  let seed = 37;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: count }, () => ({ x: 3 + rnd() * 94, y: 4 + rnd() * 92, size: rnd(), wake: rnd() }));
}

// The indices whose value changed since the last refresh, for a few seconds.
// Nothing on the first render: only a change between refreshes is news.
function useChanged<T>(values: readonly T[], ready: boolean, holdMs = 2600): ReadonlySet<number> {
  const last = useRef<readonly T[] | null>(null);
  const [changed, setChanged] = useState<ReadonlySet<number>>(new Set());
  const sig = values.join(",");
  useEffect(() => {
    if (!ready) return;
    const before = last.current;
    last.current = values;
    if (!before) return;
    const now = new Set<number>();
    values.forEach((v, i) => { if (before[i] !== v) now.add(i); });
    if (now.size === 0) return;
    setChanged(now);
    const t = setTimeout(() => setChanged(new Set()), holdMs);
    return () => clearTimeout(t);
  }, [sig, ready]);
  return changed;
}

// One light per family, drifting over the photo. The counts beside it say the same in words.
// Lights shy away from a pointer; picking a kind in the legend brings those forward;
// a light that changes between refreshes flares.
function Swarm({ received, token, nothing, focus }: { received: number; token: number; nothing: number; focus: Lit | null }) {
  const total = received + token + nothing;
  const per = total > MAX_LIGHTS ? Math.ceil(total / MAX_LIGHTS) : 1;
  const r = Math.round(received / per), tk = Math.round(token / per), nt = Math.round(nothing / per);
  const spots = useMemo(() => layout(r + tk + nt), [r + tk + nt]);
  // Start unlit, then light up: the change is the message.
  const [lit, setLit] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLit(true), 350); return () => clearTimeout(id); }, []);
  const statuses = spots.map((_, i): Lit => (i < r ? "received" : i < r + tk ? "token" : "nothing"));
  const fresh = useChanged(statuses, lit);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    const host = el?.parentElement;
    if (!el || !host || calm()) return;
    const kids = [...el.children] as HTMLElement[];
    let raf = 0, px = -1e5, py = -1e5;
    const reach = 140;
    const apply = () => {
      raf = 0;
      const b = el.getBoundingClientRect();
      for (const k of kids) {
        const x = b.left + (parseFloat(k.style.left) / 100) * b.width;
        const y = b.top + (parseFloat(k.style.top) / 100) * b.height;
        const dx = x - px, dy = y - py;
        const d = Math.hypot(dx, dy) || 1;
        if (d < reach) {
          const push = (1 - d / reach) * 42;
          k.style.translate = `${(dx / d) * push}px ${(dy / d) * push}px`;
          k.dataset.near = "";
        } else if (k.style.translate) {
          k.style.translate = "";
          delete k.dataset.near;
        }
      }
    };
    const move = (e: PointerEvent) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(apply); };
    const leave = () => { px = py = -1e5; if (!raf) raf = requestAnimationFrame(apply); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf); };
  }, [spots.length]);

  return (
    <div className={s.swarm} ref={box} data-swarm="" data-focus={focus ?? undefined} aria-hidden="true">
      {spots.map((p, i) => {
        const status = statuses[i] ?? "nothing";
        return (
          <span key={i} className={s.spot} data-s={status} data-fresh={fresh.has(i) ? "" : undefined} style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${-(i % 17) * 0.7}s` }}>
            <Firefly status={lit ? status : "unlit"} size={p.size > 0.72 ? "m" : "s"} delayMs={lit ? Math.round(p.wake * spots.length * 28) : undefined} />
          </span>
        );
      })}
    </div>
  );
}

// The big number counts up to its value, and rolls on when it changes.
// Screen readers get the real number at once; the rolling digits are hidden from them.
function Count({ value, className }: { value: number; className?: string }) {
  const { n } = useI18n();
  const [shown, setShown] = useState(() => (calm() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (calm()) { from.current = value; setShown(value); return; }
    const start = performance.now(), a = from.current, ms = from.current === 0 ? 1500 : 1100;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - k, 3)));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className={className}>
      <span aria-hidden="true">{n(shown)}</span>
      <span className={s.visuallyHidden}>{n(value)}</span>
    </span>
  );
}

// The mark, large, its lantern lit to the share of families who have received relief.
// It flies in, then follows a pointer (or goes where you tap) among the lights,
// keeping clear of the words, and flares when the share rises.
function Lantern({ share }: { share: number }) {
  const [on, setOn] = useState(0);
  useEffect(() => { const id = setTimeout(() => setOn(share), 500); return () => clearTimeout(id); }, [share]);
  const fig = useRef<HTMLElement>(null);
  const fly = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = fig.current, wing = fly.current;
    const host = el?.parentElement;
    const area = host?.querySelector<HTMLElement>("[data-swarm]");
    if (!el || !wing || !host || !area || calm()) return;
    let raf = 0, x = 0, y = 0, tx = 0, ty = 0, face = 1, back = 0;
    // Where the pointer is, as an offset from the mark's home, kept inside the lights' area.
    const aim = (cx: number, cy: number) => {
      const home = el.getBoundingClientRect(), box = area.getBoundingClientRect();
      // The figure's own box stays home; only its inner part is moved.
      const hx = home.left + home.width / 2, hy = home.top + home.height / 2;
      const half = home.width / 2;
      tx = Math.min(box.right - half, Math.max(box.left + half, cx)) - hx;
      ty = Math.min(box.bottom - half, Math.max(box.top + half, cy)) - hy;
      if (!raf) raf = requestAnimationFrame(step);
    };
    const step = () => {
      const vx = (tx - x) * 0.05, vy = (ty - y) * 0.05;
      x += vx; y += vy;
      if (vx < -0.4) face = -1; else if (vx > 0.4) face = 1;
      const tilt = Math.max(-14, Math.min(14, vy * 1.6));
      wing.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(tilt * face).toFixed(1)}deg) scaleX(${face})`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    const home = () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(step); };
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") aim(e.clientX, e.clientY); };
    // A finger "leaves" after every tap; only a mouse leaving sends it home.
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse") home(); };
    // On a touch screen it goes where you tap, stays a moment, then flies home.
    const tap = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || (e.target instanceof Element && e.target.closest("a, button, select, input, label"))) return;
      aim(e.clientX, e.clientY);
      clearTimeout(back);
      back = window.setTimeout(home, 4000);
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointerdown", tap);
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointerdown", tap);
      cancelAnimationFrame(raf);
      clearTimeout(back);
    };
  }, []);

  return (
    <figure className={s.lantern} ref={fig} aria-hidden="true">
      <div className={s.lanternFly} ref={fly}>
        <Mark size="100%" lit={on} flutter className={s.lanternMark} />
      </div>
    </figure>
  );
}

// What changed in the last refresh, said in words beside the count, kept for
// half a minute. What counts as news is decided by reliefNews (news.ts).
function useNews(wards: readonly PublicWard[], received: number) {
  const last = useRef<Snapshot | null>(null);
  const [news, setNews] = useState<{ by: number; wards: number[] } | null>(null);
  const sig = `${received}|${wards.map((w) => `${w.ward}:${w.received}:${w.families}`).join(",")}`;
  useEffect(() => {
    const now: Snapshot = { received, wards: wards.map(({ ward, received: r, families }) => ({ ward, received: r, families })) };
    const before = last.current;
    last.current = now;
    const found = before && reliefNews(before, now);
    if (found) setNews(found);
  }, [sig]);
  useEffect(() => {
    if (!news) return;
    const t = setTimeout(() => setNews(null), 30_000);
    return () => clearTimeout(t);
  }, [news]);
  return news;
}

// Anonymous lights built from counts: lit (received), token, and unlit (nothing yet).
// Each ward opens to its breakdown; its lights come on when it scrolls into view.
function Wards({ wards }: { wards: PublicWard[] }) {
  const { t, n } = useI18n();
  const biggest = Math.max(1, ...wards.map((w) => w.families));
  const per = biggest > MAX_LIGHTS ? Math.ceil(biggest / MAX_LIGHTS) : 1;
  return (
    <>
      <ol className={s.wards}>
        {wards.map((w) => <WardRow key={w.ward} w={w} per={per} />)}
      </ol>
      <p className={s.muted}>{per > 1 ? t("pi.scale", { n: n(per) }) : t("pi.oneLight")}</p>
    </>
  );
}

// The value before the latest rise, for a few seconds after it rises between refreshes.
// Only while `families` stays the same: a hand-over never changes it, but restoring
// a removed family or reopening a duplicate raises both, and is not relief arriving.
function useRiseFrom(value: number, families: number, ready: boolean, holdMs = 2600): number | null {
  const last = useRef<{ value: number; families: number } | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const before = last.current;
    last.current = { value, families };
    if (before === null || value <= before.value || families !== before.families) return;
    setFrom(before.value);
    const t = setTimeout(() => setFrom(null), holdMs);
    return () => clearTimeout(t);
  }, [value, families, ready]);
  return from;
}

function WardRow({ w, per }: { w: PublicWard; per: number }) {
  const { t, n, lang } = useI18n();
  const other: Lang = lang === "ne" ? "en" : "ne";
  const [ref, seen] = useSeen<HTMLLIElement>();
  const lights = (count: number) => Math.round(count / per);
  // Lights at or past this index in the received group came on in the last refresh.
  const risen = useRiseFrom(w.received, w.families, seen);
  const fly = (status: Lit, count: number, offset: number) =>
    Array.from({ length: lights(count) }, (_, i) => (
      <Firefly
        key={`${status}${i}`}
        status={seen ? status : "unlit"}
        size="m"
        delayMs={seen && risen === null ? (offset + i) * 40 : undefined}
        className={status === "received" && risen !== null && i >= lights(risen) ? s.burst : undefined}
      />
    ));
  const share = (count: number) => `${(count / Math.max(1, w.families)) * 100}%`;
  return (
    <li ref={ref} className={s.wardItem} data-fresh={risen !== null ? "" : undefined}>
      <details className={s.wardDetails}>
        <summary className={s.ward}>
          <span className={s.wardName}>
            <span className={s.wardNum}>{n(w.ward)}</span>
            <span className={s.wardLabel}>{t("ward.label", { n: n(w.ward) })}</span>
            <span className={s.twin} lang={other} aria-hidden="true">{translate(other, "ward.label", { n: formatNumber(other, w.ward) })}</span>
          </span>
          <span className={s.flies} aria-hidden="true">
            {fly("received", w.received, 0)}
            {fly("token", w.token, lights(w.received))}
            {fly("nothing", w.nothing, lights(w.received) + lights(w.token))}
          </span>
          <span className={s.wardCount}>
            <span className={s.wardOf}>{t("pi.wardCount", { a: n(w.received), b: n(w.families) })}</span>
            {w.nothing > 0 && <span className={s.warn}>{t("pi.wardNothing", { n: n(w.nothing) })}</span>}
            <span className={s.more}>{t("pi.ward.more")}<Icon name="chevron" size={16} className={s.chev} /></span>
          </span>
        </summary>
        <div className={s.breakdown}>
          <span className={s.split} aria-hidden="true">
            {LIT.map((k) => <span key={k} className={s[`split_${k}`]} style={{ width: share(w[k]) }} />)}
          </span>
          <ul className={s.splitLegend}>
            {LIT.map((k) => (
              <li key={k}><Firefly status={k} size="s" /><span>{t(`pi.legend.${k}`)}</span><b className={s.num}>{n(w[k])}</b></li>
            ))}
          </ul>
        </div>
      </details>
    </li>
  );
}

// "Who goes first", as something to try: tick needs and watch the points add up,
// from the palika's own published table. The sum comes from packages/core.
function PointsTry({ table }: { table: readonly { key: PointsKey; points: number }[] }) {
  const { t, n } = useI18n();
  const [ticked, setTicked] = useState<PointsKey[]>([]);
  const { total, counted } = pointsFromTable(table, ticked);
  const max = Math.max(1, ...table.map((p) => p.points));
  const toggle = (k: PointsKey) => setTicked((now) => (now.includes(k) ? now.filter((x) => x !== k) : [...now, k]));
  const overruled = ticked.filter((k) => !counted.includes(k));
  return (
    <div className={s.try}>
      <div className={s.tryList}>
        <p className={s.lead}>{t("pi.try")}</p>
        <div className={s.points}>
          {table.map((p) => {
            const on = counted.includes(p.key);
            return (
              <div key={p.key} className={`${s.pointRow} ${on ? s.pointOn : ""} ${overruled.includes(p.key) ? s.pointOff : ""}`}>
                <Choice type="checkbox" checked={ticked.includes(p.key)} onChange={() => toggle(p.key)} aside={t("points", { n: n(p.points) })}>
                  <span className={s.pointName}>{t(`pts.${p.key}`)}</span>
                  <span className={s.pointBar} aria-hidden="true"><span style={{ width: `${(p.points / max) * 100}%` }} /></span>
                </Choice>
              </div>
            );
          })}
        </div>
      </div>
      <div className={s.tryTotal} aria-live="polite">
        <span className={s.label}>{t("pi.try.total")}</span>
        <span className={s.tryNum} key={total}>{n(total)}</span>
        <span className={s.tryUnit}>{t("pi.try.unit")}</span>
        <p className={s.lead}>{total > 0 ? t("pi.try.after") : t("pi.try.none")}</p>
        {overruled.length > 0 && <p className={s.muted}>{t("pi.try.house")}</p>}
        {ticked.length > 0 && <div><Action variant="quiet" onClick={() => setTicked([])}>{t("pi.try.clear")}</Action></div>}
      </div>
    </div>
  );
}

// "Not on the list?": posted straight to the server. Never stored on this device
// or put in the URL, and cleared once sent (apps/public/AGENTS.md, rule 3).
function Missed({ palikaId, wards, contact, smsNumber }: { palikaId: string; wards: number; contact: string; smsNumber: string | null }) {
  const { t, n } = useI18n();
  const blank = { ward: "", head: "", phone: "", tole: "", note: "" };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<{ key: MessageKey; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // On a successful send the firefly carries the report away, then comes back.
  const [flying, setFlying] = useState(false);
  useEffect(() => { if (!flying) return; const id = setTimeout(() => setFlying(false), 2600); return () => clearTimeout(id); }, [flying]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/public/palikas/${palikaId}/missed`, { ward: Number(f.ward), head: f.head.trim(), phone: f.phone.trim(), tole: f.tole.trim(), note: f.note.trim() });
      setF(blank);
      setMsg({ key: "pi.missed.sent", ok: true });
      setFlying(true);
    } catch (e) {
      setMsg({ key: e instanceof OfflineError ? "pi.missed.offline" : e instanceof ApiError && e.status === 429 ? "pi.missed.tooMany" : "pi.missed.error", ok: false });
    } finally {
      setBusy(false);
    }
  };
  // A number becomes a call link; anything else (the demo's note) stays plain text.
  const dialable = (contact.match(/\d/g)?.length ?? 0) >= 6;
  return (
    <section className={s.missed} id="missed">
      <div className={s.missedSide}>
        <Photo photo={PHOTOS.biratnagar} className={s.missedPhoto} />
        <span className={`${s.messenger} ${flying ? s.away : ""}`} aria-hidden="true"><Mark size="100%" lit={0.2} flutter /></span>
        <div className={s.missedText} data-reveal="">
          <Heading k="pi.missed.title" />
          <p className={s.lead}>{t("pi.missed.lead")}</p>
          {contact && (
            <div className={s.helpline}>
              <span className={s.label}>{t("pi.contact")}</span>
              {dialable
                ? <a className={s.phone} href={`tel:${contact.replace(/[^\d+]/g, "")}`}>{contact}</a>
                : <p className={s.lead}>{contact}</p>}
            </div>
          )}
          <SmsHow number={smsNumber} />
        </div>
      </div>
      <form className={s.form} autoComplete="off" aria-labelledby="missed-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h3 className={s.formTitle} id="missed-form">{t("pi.missed.formTitle")}</h3>
        <label className={s.selectField}>
          <span className={s.label}>{t("pi.missed.ward")}</span>
          <select className={s.select} value={f.ward} onChange={set("ward")} required>
            <option value="" disabled>—</option>
            {Array.from({ length: wards }, (_, i) => i + 1).map((w) => <option key={w} value={w}>{t("ward.label", { n: n(w) })}</option>)}
          </select>
        </label>
        <Field label={t("pi.missed.head")} value={f.head} onChange={set("head")} required maxLength={120} />
        <Field label={t("pi.missed.tole")} value={f.tole} onChange={set("tole")} maxLength={120} />
        <Field label={t("pi.missed.phone")} value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" maxLength={20} />
        <Field label={t("pi.missed.note")} value={f.note} onChange={set("note")} maxLength={300} />
        {msg && <p className={msg.ok ? s.ok : s.warn} role="status">{t(msg.key)}{!msg.ok && contact ? ` ${contact}` : ""}</p>}
        <div className={s.sendRow}>
          <Action type="submit" disabled={busy || !f.ward || !f.head.trim()}>{t("pi.missed.send")}</Action>
          {!busy && (!f.ward || !f.head.trim()) && <p className={s.muted}>{t("pi.missed.needs")}</p>}
        </div>
      </form>
    </section>
  );
}

// The two apps, each installed on its own from its own page.
function Apps() {
  const { t } = useI18n();
  const apps = [
    { href: "/volunteer/", icon: "/icons/volunteer-192.png", title: t("pi.apps.volunteer"), body: t("pi.apps.volunteerBody") },
    { href: "/palika/", icon: "/icons/palika-192.png", title: t("pi.apps.palika"), body: t("pi.apps.palikaBody") },
  ];
  return (
    <section className={s.apps} id="apps" aria-labelledby="apps-title" data-reveal="">
      <div className={s.appsHead}>
        <h2 className={s.footTitle} id="apps-title">{t("pi.apps.title")}</h2>
        <p className={s.lead}>{t("pi.apps.lead")}</p>
      </div>
      <div className={s.appsGrid}>
        {apps.map((a) => (
          <a key={a.href} href={a.href} className={s.appCard}>
            <img src={a.icon} alt="" width={64} height={64} className={s.appIcon} />
            <span className={s.appText}>
              <strong>{a.title}</strong>
              <span>{a.body}</span>
              <span className={s.appOpen}>{t("pi.apps.open")}<Icon name="chevron" size={16} /></span>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

// The disaster this relief is for, and on whose word: counts and names stay out.
function ResponseLine({ response: r }: { response: PublicResponse }) {
  const { t, n, dual, digits } = useI18n();
  const b = r.source.bipad;
  return (
    <p className={s.respLine}>
      <span>{t("pi.resp.line", { hazard: t(`hazard.${r.hazard}`), date: dual(r.startedOn), wards: r.wards.map((w) => n(w)).join(", ") })}</span>
      <span className={s.respSrc}>
        {t("pi.resp.source", { source: b ? t("pi.resp.bipad", { id: digits(b.id) }) : t(`src.${r.source.kind}`) })}
        {b && <> <a href={bipadIncidentUrl(b.id)} target="_blank" rel="noreferrer noopener">{t("p.resp.bipad.open")}</a></>}
      </span>
      {r.closedOn && <span className={s.respSrc}>{t("pi.resp.closed", { date: dual(r.closedOn) })}</span>}
    </p>
  );
}

// How tokens reached families: SMS for any phone, paper for no phone at all.
function Channels({ tokens }: { tokens: { sms: number | null; paper: number | null } }) {
  const { t, n } = useI18n();
  const say = (v: number | null) => (v === null ? t("pi.tokens.few") : n(v));
  if (tokens.sms === 0 && tokens.paper === 0) return null;
  return (
    <p className={s.channels}>
      <span className={s.channel}><Icon name="phone" size={22} />{t("pi.tokens.sms", { n: say(tokens.sms) })}</span>
      <span className={s.channel}><Icon name="paper" size={22} />{t("pi.tokens.paper", { n: say(tokens.paper) })}</span>
      <span className={s.muted}>{t("pi.tokens.note")}</span>
    </p>
  );
}

// No internet? The two messages a family can send from any phone.
function SmsHow({ number }: { number: string | null }) {
  const { t } = useI18n();
  return (
    <div className={s.smsHow}>
      <span className={s.label}>{t("pi.sms.title")}</span>
      <dl className={s.smsList}>
        <div><dt>{t("pi.sms.check")}</dt><dd><code className={s.smsCode}>JK HKM-37A</code></dd></div>
        <div><dt>{t("pi.sms.missed")}</dt><dd><code className={s.smsCode}>JK MISSED 4 Ram Thapa</code></dd></div>
      </dl>
      <p className={s.muted}>{number ? t("pi.sms.to", { number }) : t("pi.sms.toPalika")}</p>
    </div>
  );
}

// Totals across every palika, for the footer. Counts only, like the rest of the page.
function useAcross(list: readonly { id: string }[] | null) {
  const [sum, setSum] = useState<{ p: number; a: number; b: number } | null>(null);
  const ids = list?.map((p) => p.id).join(",") ?? "";
  useEffect(() => {
    if (!list || list.length < 2) return;
    let alive = true;
    Promise.all(list.map((p) => api.get<PublicPalika>(`/public/palikas/${p.id}`))).then((all) => {
      if (!alive) return;
      const withFamilies = all.filter((d) => d.totals.totals.families > 0);
      setSum({ p: withFamilies.length, a: withFamilies.reduce((x, d) => x + d.totals.totals.received, 0), b: withFamilies.reduce((x, d) => x + d.totals.totals.families, 0) });
    }, () => undefined);
    return () => { alive = false; };
  }, [ids]);
  return sum;
}

function Footer({ list, current }: { list: readonly PublicPalika["palika"][] | null; current: PublicPalika["palika"] | null }) {
  const { t, n, toggle } = useI18n();
  const across = useAcross(list);
  return (
    <footer className={s.foot}>
      <Apps />
      <div className={s.footTop} data-reveal="">
        <Mark size={96} lit={across && across.b ? across.a / across.b : 0.4} flutter className={s.footMark} />
        <div className={s.footLead}>
          <p className={s.footBig}>{t("pi.foot.about")}</p>
          {across && across.p > 1 && <p className={s.lead}>{t("pi.foot.across", { p: n(across.p), a: n(across.a), b: n(across.b) })}</p>}
        </div>
      </div>
      <div className={s.footCols}>
        <section>
          <h2 className={s.footTitle}>{t("pi.foot.families")}</h2>
          <ul className={s.footLinks}>
            <li><a href="#missed">{t("pi.foot.report")}</a></li>
          </ul>
          <p className={s.muted}>{current?.smsNumber ? t("pi.sms.to", { number: current.smsNumber }) : t("pi.sms.toPalika")}</p>
        </section>
        <section>
          <h2 className={s.footTitle}>{t("pi.foot.use")}</h2>
          <ul className={s.footLinks}>
            <li><a href="#how">{t("pi.nav.how")}</a></li>
            <li><a href="/palika/">{t("pi.staff")}</a></li>
            <li><a href="/volunteer/">{t("pi.volunteers")}</a></li>
          </ul>
        </section>
        <section>
          <h2 className={s.footTitle}>{t("pi.foot.aboutTitle")}</h2>
          <p className={s.privacy}>{t("pi.privacy")}</p>
          <p className={s.muted}>{t("pi.foot.made")}</p>
        </section>
      </div>
      <details className={s.credits}>
        <summary className={s.creditsTitle}>{t("pi.photos")}<Icon name="chevron" size={16} className={s.creditsChev} /></summary>
        <p className={s.muted}>{t("pi.photosNote")}</p>
        <ul>
          {Object.values(PHOTOS).map((p) => (
            <li key={p.file}>
              <span>{t(p.caption)}</span>{" "}
              <a href={p.source} rel="noreferrer noopener" target="_blank">{t("pi.photo.credit", { who: p.who, licence: p.licence })}</a>
            </li>
          ))}
        </ul>
      </details>
      <div className={s.footBar}>
        <Wordmark />
        <span className={s.footBarRight}>
          <button type="button" className={s.textBtn} onClick={toggle}>{t("lang.switch")}</button>
          <button type="button" className={s.textBtn} onClick={scrollToTop}>{t("pi.foot.top")}</button>
        </span>
      </div>
    </footer>
  );
}
