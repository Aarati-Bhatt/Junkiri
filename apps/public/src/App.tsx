import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { POINTS_TABLE, seededRandom, type PointsKey } from "@junkiri/core";
import { formatNumber, I18nProvider, translate, useI18n } from "@junkiri/i18n";
import { usePublicTotals } from "@junkiri/sync";
import { Choice, Family, Firefly, Link, Wordmark } from "@junkiri/ui";
import s from "./public.module.css";

// Public site. Story sections use bundled fictional data; the live count uses
// usePublicTotals(), which returns aggregates only.

export function PublicApp() {
  return (
    <I18nProvider>
      <Site />
    </I18nProvider>
  );
}

function Site() {
  const { t, toggle } = useI18n();
  return (
    <div className={s.page}>
      <header className={s.mast}>
        <div className={`${s.wrap} ${s.mastIn}`}>
          <Wordmark href="/" />
          <nav className={s.nav} aria-label="Sections">
            <a className={s.navLink} href="#problem">{t("pub.nav.problem")}</a>
            <a className={s.navLink} href="#try">{t("pub.nav.try")}</a>
            <a className={s.navLink} href="#first">{t("pub.nav.first")}</a>
            <a className={s.navLink} href="#count">{t("pub.nav.count")}</a>
            <button type="button" className={s.lang} onClick={toggle}>{t("lang.switch")}</button>
            <Link href="/demo/">{t("pub.nav.app")}</Link>
          </nav>
        </div>
      </header>
      <main>
        <Hero />
        <Problem />
        <TryIt />
        <WhoFirst />
        <PublicCount />
        <Closing />
      </main>
    </div>
  );
}

function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setOn(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, className: `${s.reveal} ${on ? s.revealOn : ""}` };
}

function Chapter({ id, word, title, children }: { id: string; word: string; title: string; children: ReactNode }) {
  const r = useReveal<HTMLDivElement>();
  return (
    <section id={id} className={s.chapter}>
      <div ref={r.ref} className={`${s.wrap} ${r.className}`}>
        <p className={s.word}>{word}</p>
        <h2 className={s.chTitle}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

// ---------- Hero: the relief night ----------

const WARDS: [number, number, number][] = [[5, 0, 2], [4, 1, 3], [2, 1, 4], [0, 0, 9], [3, 1, 2]];
type Round = 0 | 1 | 2;
type Base = "received" | "token" | "nothing";

function useStoryFamilies() {
  return useMemo(() => {
    const rnd = seededRandom(29);
    const fams: { ward: number; base: Base; x: number; y: number; i: number }[] = [];
    WARDS.forEach(([r, tk, no], w) => {
      const cx = 10 + w * 20;
      const placed: [number, number][] = [];
      for (const base of [...Array<Base>(r).fill("received"), ...Array<Base>(tk).fill("token"), ...Array<Base>(no).fill("nothing")]) {
        let x = cx;
        let y = 50;
        for (let tries = 0; tries < 300; tries++) {
          x = cx + (rnd() - 0.5) * 13;
          y = 30 + rnd() * 52;
          if (!placed.some(([px, py]) => Math.hypot(px - x, (py - y) * 0.9) < 6.5)) break;
        }
        placed.push([x, y]);
        fams.push({ ward: w + 1, base, x, y, i: fams.length });
      }
    });
    return fams;
  }, []);
}

const statusAt = (base: Base, round: Round): Base => (round === 0 ? base : round === 1 ? (base === "nothing" ? "token" : base) : "received");

function Hero() {
  const { t, n } = useI18n();
  const fams = useStoryFamilies();
  const [round, setRound] = useState<Round>(0);
  const total = fams.length;
  const count = (b: Base) => fams.filter((f) => statusAt(f.base, round) === b).length;
  const big = round === 1 ? count("token") : count("received");
  const caption = round === 1 ? t("pub.round.token") : t("pub.round.received", { total: n(total) });
  const sub = round === 0 ? t("pub.round.sub1", { n: n(count("nothing")) }) : round === 1 ? t("pub.round.sub2") : t("pub.round.sub3");
  const trunks = [2, 4, 12, 3, 20, 2, 7, 30, 3, 14, 5, 2];
  return (
    <section className={`${s.wrap} ${s.hero}`}>
      <div className={s.copy}>
        <h1 className={s.name}>जुनकिरी</h1>
        <p className={s.headline}>{t("pub.hero.headline")}</p>
        <div style={{ display: "grid", gap: 12 }}>
          <p className={s.second}>{t("pub.hero.second")}</p>
          <p className={s.lead}>{t("pub.hero.lead")}</p>
        </div>
        <div className={s.links}>
          <Link size="large" href="/demo/">{t("pub.ch2.open")}</Link>
          <Link href="#count">{t("pub.nav.count")}</Link>
        </div>
        <p className={s.hint}>{t("pub.hero.hint")}</p>
      </div>
      <div className={s.night}>
        <div className={s.readout} aria-live="polite">
          <span className={s.big}>{n(big)}</span>
          <span className={s.caption}>{caption}</span>
          <span className={s.sub}>{sub}</span>
        </div>
        <div className={`${s.field} ${s.intro}`}>
          {trunks.map((w, i) => <span key={i} className={s.trunk} style={{ left: `${(i / trunks.length) * 100 + 2}%`, width: w, opacity: 0.45 + ((i * 37) % 55) / 100 }} />)}
          <span className={s.canopy} />
          <span className={s.ground} />
          {fams.map((f) => (
            <span key={f.i} className={s.fam} style={{ left: `${f.x}%`, top: `${f.y}%`, ["--i" as string]: f.i }}>
              <Family status={statusAt(f.base, round)} ward={f.ward} delayMs={(f.i * 53) % 700} />
            </span>
          ))}
          <div className={s.wardLabels}>
            {WARDS.map(([r, tk, no], w) => {
              const rec = round === 2 ? r + tk + no : r;
              return (
                <span key={w} className={s.wardLabel} style={{ left: `${10 + w * 20}%` }}>
                  <span>{translate("ne", "ward.label", { n: formatNumber("ne", w + 1) })}</span>
                  <span>{rec}/{r + tk + no}</span>
                </span>
              );
            })}
          </div>
        </div>
        <div className={s.stops} role="group" aria-label="Rounds">
          {([0, 1, 2] as Round[]).map((r) => (
            <button key={r} type="button" className={`${s.stop} ${round === r ? s.stopOn : ""}`} aria-pressed={round === r} onClick={() => setRound(r)}>
              <span className={s.stopIdx}>{r + 1} / 3</span>
              <span className={s.stopLabel}>{t(`pub.round.${r + 1}` as "pub.round.1")}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- The problem: 463 → 97 → 33 ----------

function useDotStates() {
  return useMemo(() => {
    const rnd = seededRandom(463);
    const idx = [...Array(463).keys()];
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [idx[i], idx[j]] = [idx[j]!, idx[i]!];
    }
    return { kept: new Set(idx.slice(0, 97)), paid: new Set(idx.slice(0, 33)) };
  }, []);
}

function Problem() {
  const { t, n } = useI18n();
  const [step, setStep] = useState(0);
  const { kept, paid } = useDotStates();
  const cls = (i: number) => (step === 0 ? s.dotList : step === 1 ? (kept.has(i) ? s.dotList : s.dotGone) : paid.has(i) ? s.dotPaid : kept.has(i) ? s.dotList : s.dotGone);
  return (
    <Chapter id="problem" word={t("pub.ch1.word")} title={t("pub.ch1.headline")}>
      <div className={s.split}>
        <div className={s.body}>
          <p>{t("pub.ch1.body")}</p>
          <p className={s.bodyStrong}>{t("pub.ch1.case")}</p>
          <p className={s.source}>THE KATHMANDU POST, 23 APRIL 2025</p>
        </div>
        <div>
          <div className={s.steps} role="group" aria-label="Bajhang list">
            {[463, 97, 33].map((num, i) => (
              <button key={num} type="button" className={`${s.step} ${step === i ? s.stepOn : ""}`} aria-pressed={step === i} onClick={() => setStep(i)}>
                <span className={s.stepNum}>{n(num)}</span>
                <span className={s.stepLabel}>{t(`pub.list.${i + 1}` as "pub.list.1")}</span>
              </button>
            ))}
          </div>
          <div className={s.dots} aria-hidden="true">
            {Array.from({ length: 463 }, (_, i) => <span key={i} className={`${s.dot} ${cls(i)}`} style={{ transitionDelay: `${(i % 41) * 14}ms` }} />)}
          </div>
          <p className={s.body} aria-live="polite">{t(`pub.list.cap${step + 1}` as "pub.list.cap1")}</p>
        </div>
      </div>
    </Chapter>
  );
}

// ---------- Try it ----------

function TryIt() {
  const { t } = useI18n();
  return (
    <Chapter id="try" word={t("pub.ch2.word")} title={t("pub.ch2.headline")}>
      <div className={s.split}>
        <div className={s.body}>
          <p>{t("pub.ch2.body")}</p>
          <Link size="large" href="/demo/">{t("pub.ch2.open")}</Link>
        </div>
        <div className={s.promises}>
          {(["signal", "people", "quiet"] as const).map((k) => (
            <div key={k} className={s.promise}>
              <Firefly status={k === "quiet" ? "removed" : "received"} size="s" />
              <div>
                <h3>{t(`pub.promise.${k}`)}</h3>
                <p>{t(`pub.promise.${k}Body`)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Chapter>
  );
}

// ---------- Who goes first: live points ----------

function WhoFirst() {
  const { t, n } = useI18n();
  const [on, setOn] = useState<Set<PointsKey>>(new Set());
  const total = POINTS_TABLE.filter((p) => on.has(p.key)).reduce((a, p) => a + p.points, 0);
  const flip = (k: PointsKey) => setOn((prev) => {
    const next = new Set(prev);
    if (next.has(k)) next.delete(k);
    else {
      next.add(k);
      // A house is either damaged or destroyed, not both.
      if (k === "houseDestroyed") next.delete("houseDamaged");
      if (k === "houseDamaged") next.delete("houseDestroyed");
    }
    return next;
  });
  return (
    <Chapter id="first" word={t("pub.ch3.word")} title={t("pub.ch3.headline")}>
      <div className={s.split}>
        <div className={s.body}><p>{t("pub.ch3.body")}</p></div>
        <div className={s.builder}>
          <div className={s.total} aria-live="polite">
            <span className={s.totalNum}>{n(total)}</span>
            <span className={s.sub}>{t("pub.builder.points")}</span>
          </div>
          {POINTS_TABLE.map((p) => (
            <Choice key={p.key} type="checkbox" checked={on.has(p.key)} onChange={() => flip(p.key)} aside={`+${n(p.points)}`}>{t(`pts.${p.key}`)}</Choice>
          ))}
          <div className={s.builderFoot}>
            <p className={s.note}>{t("pub.builder.note")}</p>
            <Link onClick={() => setOn(new Set())}>{t("pub.builder.clear")}</Link>
          </div>
        </div>
      </div>
    </Chapter>
  );
}

// ---------- Public count: live, aggregates only ----------

function PublicCount() {
  const { t, n } = useI18n();
  const totals = usePublicTotals();
  const r = useReveal<HTMLDivElement>();
  return (
    <section id="count" className={s.chapter}>
      <div ref={r.ref} className={`${s.wrap} ${r.className}`}>
        <div className={s.countHead}>
          <div>
            <p className={s.word}>{t("pub.ch4.word")}</p>
            <h2 className={s.chTitle}>{t("pub.ch4.headline")}</h2>
          </div>
          <p className={s.body}>{t("pub.ch4.body")}</p>
        </div>
        <p className={s.stamp}><Firefly status="received" size="s" pulse />{t("pub.ch4.stamp")}</p>
        {totals?.wards.map((w) => (
          <div key={w.ward} className={s.ward}>
            <span className={s.wardName}>{translate("ne", "ward.label", { n: formatNumber("ne", w.ward) })}<small>WARD {w.ward}</small></span>
            <span className={s.flies}>
              {[...Array(w.received).fill("received"), ...Array(w.token).fill("token"), ...Array(w.nothing).fill("nothing"), ...Array(w.removed).fill("removed")].map((st, i) => (
                <Family key={i} status={st as "received"} ward={w.ward} />
              ))}
            </span>
            <span className={`${s.wardCount} ${w.received === 0 ? s.zero : ""}`}>{n(w.received)} / {n(w.families)}<small>{t("pub.ch4.received")}</small></span>
          </div>
        ))}
        {totals && (
          <div className={s.stock}>
            {([["office.stock.received", totals.stock.received], ["office.stock.handedOver", totals.stock.handedOver], ["office.stock.available", totals.stock.remaining]] as const).map(([k, items]) => (
              <div key={k} className={s.stockCell}>
                <strong>{t(k)}</strong>
                {(["food", "tarp", "hygiene"] as const).map((it) => <span key={it} className={s.stockLine}><span>{t(`item.${it}`)}</span><span>{n(items[it])}</span></span>)}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Closing ----------

function Closing() {
  const { t } = useI18n();
  const r = useReveal<HTMLDivElement>();
  return (
    <section className={s.chapter}>
      <div ref={r.ref} className={`${s.wrap} ${r.className}`}>
        <div className={s.lights} aria-hidden="true">
          {Array.from({ length: 37 }, (_, i) => <Firefly key={i} status="received" size={i % 5 === 0 ? "m" : "s"} pulse={i % 3 === 0} />)}
        </div>
        <h2 className={s.endTitle}>{t("pub.end.headline")}</h2>
        <p className={s.endBody}>{t("pub.end.body")}</p>
        <div className={s.links}>
          <Link size="large" href="/demo/">{t("pub.ch2.open")}</Link>
          <Link href="#problem">{t("pub.nav.problem")}</Link>
        </div>
        <footer className={s.foot}>
          <Wordmark />
          <span>{t("pub.foot.team")}</span>
          <span>{t("fictional")}</span>
        </footer>
      </div>
    </section>
  );
}
