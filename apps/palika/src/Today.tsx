import { dashboard, planRound, wardTotals, type ItemCounts } from "@junkiri/core";
import { useState } from "react";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { api, usePublicPalika } from "@junkiri/sync";
import { Action, InstallApp } from "@junkiri/ui";
import { errorKey, type Ctx } from "./context";
import { AttentionList, Trend, WardBoard } from "./Dashboard";
import { ResponseCard } from "./Response";
import s from "./palika.module.css";

const ITEMS = ["food", "tarp", "hygiene"] as const;

export function Today({ ctx, waiting }: { ctx: Ctx; waiting: number }) {
  // Partners never receive family records, so their view uses the public aggregates.
  if (ctx.session.user.role === "partner_coordinator") return <PartnerToday ctx={ctx} />;
  const demoAdmin = ctx.session.palika.id === "namuna-demo" && ctx.session.user.role === "palika_admin";
  return (
    <>
      <ResponseCard ctx={ctx} />
      <StaffToday ctx={ctx} waiting={waiting} />
      {demoAdmin && <DemoTools ctx={ctx} />}
      <InstallApp app="palika" />
    </>
  );
}

// Only for the demo palika's admin: put the fictional story back to the start,
// so the next person (or test run) sees the same palika.
function DemoTools({ ctx }: { ctx: Ctx }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const reset = async () => {
    if (!window.confirm(t("p.demo.confirm"))) return;
    setBusy(true);
    try {
      await api.post("/demo/reset", {}, ctx.session.token);
      await ctx.resetLocal();
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("p.demo.title")}</h2>
      <p className={s.secondary}>{t("p.demo.hint")}</p>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      <div className={s.buttons}><Action variant="secondary" disabled={busy} onClick={() => void reset()}>{t("p.demo.reset")}</Action></div>
    </section>
  );
}

function StaffToday({ ctx, waiting }: { ctx: Ctx; waiting: number }) {
  const { t, n } = useI18n();
  const all = wardTotals(ctx.state, ctx.session.palika.wards);
  const rows = ctx.wards ? all.filter((r) => ctx.wards!.includes(r.ward)) : all;
  const families = rows.reduce((a, r) => a + r.families, 0);
  const nothing = rows.reduce((a, r) => a + r.nothing, 0);
  // A ward officer's copy lacks other wards' tokens, so stock comes from the palika-wide totals.
  const { data } = usePublicPalika(ctx.wards ? ctx.session.palika.id : null);
  const stockLeft = ctx.wards ? data?.totals.stock.remaining : ctx.state.stock.available;
  // The stock shortage is palika-wide: only for those who plan rounds.
  const waitingForStock = ctx.may("issue_tokens") ? planRound(ctx.state).candidates.filter((c) => !c.covered).length : 0;
  const dash = dashboard(ctx.state, { wardCount: ctx.session.palika.wards, now: new Date(), ...(ctx.wards ? { wards: ctx.wards } : {}), decisions: waiting, waitingForStock });

  if (families === 0) {
    return (
      <section className={s.hero}>
        <p className={s.lead}>{t(ctx.may("enrol_devices") ? "p.today.empty" : "p.today.emptyStaff")}</p>
        {ctx.may("enrol_devices") && <button type="button" className={s.textBtn} onClick={() => ctx.go("people")}>{t("p.nav.people")}</button>}
      </section>
    );
  }
  return (
    <>
      <section className={s.hero}>
        <span className={`${s.big} ${nothing > 0 ? s.bigWarn : ""}`}>{n(nothing)}</span>
        <span className={s.bigLabel}>{t("p.today.nothing")}<small>{t("p.today.of", { n: n(families) })}</small></span>
      </section>
      <section className={s.strip}>
        <button type="button" className={s.fact} onClick={() => ctx.go("decisions")}>
          <span className={s.factLabel}>{t("office.tab.decisions")}</span>
          <span className={waiting ? s.warn : s.calm}>{waiting ? t("p.today.decisions", { n: n(waiting) }) : t("p.today.noDecisions")}</span>
        </button>
        <div className={s.fact}>
          <span className={s.factLabel}>{t("p.today.stock")}</span>
          {stockLeft && <StockLine items={stockLeft} />}
        </div>
      </section>
      <AttentionList ctx={ctx} items={dash.attention} />
      <WardBoard ctx={ctx} wards={dash.wards} />
      <Trend days={dash.days} />
    </>
  );
}

function PartnerToday({ ctx }: { ctx: Ctx }) {
  const { t, n } = useI18n();
  const { data } = usePublicPalika(ctx.session.palika.id);
  const totals = data?.totals.totals;
  return (
    <>
      <p className={`${s.note} ${s.noteCalm}`}>{t("office.partner.limited")}</p>
      {totals && (
        <section className={s.hero}>
          <span className={`${s.big} ${totals.nothing > 0 ? s.bigWarn : ""}`}>{n(totals.nothing)}</span>
          <span className={s.bigLabel}>{t("p.today.nothing")}<small>{t("p.today.of", { n: n(totals.families) })}</small></span>
        </section>
      )}
      <section className={s.strip}>
        <div className={s.fact}>
          <span className={s.factLabel}>{t("p.today.stock")}</span>
          <StockLine items={ctx.state.stock.received} />
        </div>
      </section>
      {data && (
        <div className={s.wards}>
          {data.totals.wards.filter((w) => w.families).map((w) => (
            <div className={s.ward} key={w.ward}>
              <span className={s.wardName}>{t("ward.label", { n: n(w.ward) })}</span>
              <span />
              <span className={s.wardCount}>{n(w.received)} / {n(w.families)}<small>{t("p.today.received")}</small></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function StockLine({ items }: { items: ItemCounts }) {
  const { t, n } = useI18n();
  return (
    <span className={s.stockLine}>
      {ITEMS.map((k) => <span key={k} className={items[k] === 0 ? s.warn : ""}><strong>{n(items[k])}</strong> {t(`item.${k}`)}</span>)}
    </span>
  );
}
