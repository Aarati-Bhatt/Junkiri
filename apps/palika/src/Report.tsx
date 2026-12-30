import { publicTotals, situationReport, type ItemCounts, type RemovalCategory } from "@junkiri/core";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { Action, Wordmark } from "@junkiri/ui";
import type { Ctx } from "./context";
import { districtCsv, saveCsv } from "./district-csv";
import { LossList, useSourceText } from "./Response";
import s from "./palika.module.css";

const ITEMS = ["food", "tarp", "hygiene"] as const;
const CATS: RemovalCategory[] = ["moved_away", "not_affected", "duplicate_entry", "other"];

// The daily situation report: one printable page for the palika chair and
// office meetings, from the same event log as every screen. Internal: it does
// not apply the small-ward rule, so it is not the district's copy. Counts only (core's
// situationReport), so printing it records nothing about any family.
export function Report({ ctx }: { ctx: Ctx }) {
  const { t, n, time, date, dual, lang } = useI18n();
  const sourceText = useSourceText();
  const now = new Date();
  const r = situationReport(ctx.state, { wardCount: ctx.session.palika.wards, now, ...(ctx.wards ? { wards: ctx.wards } : {}) });
  const palika = lang === "ne" ? ctx.session.palika.nameNe : ctx.session.palika.nameEn;
  // A ward officer's phone holds only their wards, so palika-wide stock and the
  // next round are left to the palika's own report.
  const wide = !ctx.wards;
  const pct = (part: number) => (r.totals.families ? n(Math.round((part / r.totals.families) * 100)) : n(0));
  const row = (label: MessageKey, value: number, extra?: string) => (
    <div className={s.repRow}><dt>{t(label)}{extra ? <span className={s.repExtra}>{extra}</span> : null}</dt><dd className={s.num}>{n(value)}</dd></div>
  );
  const items = (x: ItemCounts) => ITEMS.map((k) => <td key={k} className={s.num}>{n(x[k])}</td>);

  return (
    <article className={s.report}>
      <div className={`${s.buttons} ${s.noPrint}`}>
        <Action onClick={() => window.print()}>{t("p.rep.print")}</Action>
        <span className={s.secondary}>{t("p.rep.printHint")}</span>
        {/* The district's copy is palika-wide, so only the palika office makes it. */}
        {wide && (
          <>
            <Action variant="quiet" onClick={() => saveCsv(districtCsv(publicTotals(ctx.state, ctx.session.palika.id, undefined, ctx.session.palika.wards), ctx.session.palika, lang, now), `junkiri-${ctx.session.palika.id}-district-${now.toISOString().slice(0, 10)}.csv`)}>{t("p.rep.csv")}</Action>
            <span className={s.secondary}>{t("p.rep.csvHint")}</span>
          </>
        )}
      </div>
      <header className={s.repHead}>
        {/* The letterhead, on paper only: on screen the console header says it. */}
        <span className={s.printMark}><Wordmark /></span>
        <h1 className={s.title}>{t("p.rep.title")}</h1>
        <p className={s.lead}>
          {palika}{ctx.wards ? `${t("sep")}${ctx.wards.map((w) => t("ward.label", { n: n(w) })).join(", ")}` : ""}
          {t("sep")}{t("p.rep.asOf", { time: time(now.toISOString()) })}
        </p>
        <p className={s.secondary}>{t("p.rep.private")}</p>
      </header>

      {r.response && (
        <section className={s.repGrid}>
          <div>
            <h2 className={s.subTitle}>{t("p.resp.headline", { hazard: t(`hazard.${r.response.details.hazard}`), date: dual(r.response.details.startedOn) })}</h2>
            <dl className={s.repList}>
              <div className={s.repRow}><dt>{t("p.resp.wards")}</dt><dd>{r.response.details.wards.map((w) => n(w)).join(", ")}</dd></div>
              <div className={s.repRow}><dt>{t("p.resp.source")}</dt><dd className={s.respSource}>{sourceText(r.response.details)}</dd></div>
            </dl>
            {r.response.closedAt && <p className={s.secondary}>{t("pi.resp.closed", { date: dual(r.response.closedAt) })}</p>}
          </div>
          {r.response.details.source.bipad?.loss && (
            <div>
              <h2 className={s.subTitle}>{t("p.resp.loss.title")}</h2>
              <LossList loss={r.response.details.source.bipad.loss} />
              <p className={s.muted}>{t("p.resp.bipad.fetched", { time: time(r.response.details.source.bipad.fetchedAt) })}</p>
            </div>
          )}
        </section>
      )}

      <section className={s.repGrid}>
        <div>
          <h2 className={s.subTitle}>{t("p.rep.families")}</h2>
          <dl className={s.repList}>
            {row("p.rep.onList", r.totals.families, t("people", { n: n(r.totals.people) }))}
            {row("status.received", r.totals.received, `${pct(r.totals.received)}%`)}
            {row("status.token", r.totals.token, `${pct(r.totals.token)}%`)}
            {row("status.nothing", r.totals.nothing, `${pct(r.totals.nothing)}%`)}
            {row("p.rep.unconfirmed", r.totals.unconfirmed)}
          </dl>
        </div>
        <div>
          <h2 className={s.subTitle}>{t("p.rep.window")}</h2>
          <dl className={s.repList}>
            {row("p.rep.registered", r.window.registered)}
            {row("p.rep.handedOver", r.window.handedOver)}
            {row("p.rep.tokensIssued", r.window.tokensIssued)}
            {row("p.rep.missed", r.window.missedReported)}
          </dl>
        </div>
        <div>
          <h2 className={s.subTitle}>{t("p.rep.people")}</h2>
          <dl className={s.repList}>
            {row("vol.reg.women", r.members.women)}
            {row("vol.reg.children", r.members.childrenUnder5)}
            {row("vol.reg.elderly", r.members.elderly)}
            {row("vol.reg.disabled", r.members.disabled)}
          </dl>
        </div>
        <div>
          <h2 className={s.subTitle}>{t("p.rep.open")}</h2>
          <dl className={s.repList}>
            {row("p.rep.openTokens", r.tokens.open, t("p.rep.byChannel", { sms: n(r.tokens.openSms), paper: n(r.tokens.openPaper) }))}
            {row("p.rep.dups", r.open.duplicates)}
            {row("p.rep.conflicts", r.open.conflicts)}
            {row("p.rep.missedOpen", r.open.missed)}
          </dl>
        </div>
      </section>

      <section>
        <h2 className={s.subTitle}>{t("p.rep.byWard")}</h2>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>{t("vol.reg.ward")}</th><th>{t("p.rep.onList")}</th><th>{t("status.received")}</th><th>{t("status.token")}</th><th>{t("status.nothing")}</th><th>{t("status.removed")}</th></tr></thead>
            <tbody>
              {r.wards.map((w) => (
                <tr key={w.ward}>
                  <td className={s.num}>{n(w.ward)}</td><td className={s.num}>{n(w.families)}</td><td className={s.num}>{n(w.received)}</td>
                  <td className={s.num}>{n(w.token)}</td><td className={w.nothing ? `${s.num} ${s.warn}` : s.num}>{n(w.nothing)}</td><td className={s.num}>{n(w.removed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {r.totals.removed > 0 && (
          <p className={s.secondary}>
            {t("p.rep.removedBy")}{" "}
            {CATS.filter((c) => r.removedBy[c]).map((c) => `${t(`office.cat.${c}`)} ${n(r.removedBy[c]!)}`).join(", ")}
          </p>
        )}
      </section>

      {wide ? (
        <section>
          <h2 className={s.subTitle}>{t("office.tab.stock")}</h2>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th />{ITEMS.map((k) => <th key={k}>{t(`item.${k}`)}</th>)}</tr></thead>
              <tbody>
                <tr><th scope="row">{t("office.stock.received")}</th>{items(r.stock.received)}</tr>
                <tr><th scope="row">{t("office.stock.handedOver")}</th>{items(r.stock.handedOver)}</tr>
                <tr><th scope="row">{t("office.stock.promised")}</th>{items(r.stock.promised)}</tr>
                <tr><th scope="row">{t("office.stock.available")}</th>{items(r.stock.available)}</tr>
                <tr><th scope="row">{t("p.rep.short")}</th>{ITEMS.map((k) => <td key={k} className={r.nextRound.shortage[k] ? `${s.num} ${s.warn}` : s.num}>{n(r.nextRound.shortage[k])}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <p className={s.secondary}>{t("p.rep.next", { waiting: n(r.nextRound.waiting), covered: n(r.nextRound.covered) })}</p>
        </section>
      ) : <p className={s.secondary}>{t("p.rep.wardOnly")}</p>}

      <footer className={s.repFoot}>
        <span>{t("p.rep.made", { name: ctx.session.user.name })}</span>
        <span className={s.num}>{t("p.rep.events", { n: n(ctx.state.eventCount) })}</span>
      </footer>
    </article>
  );
}
