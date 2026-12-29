import { useState } from "react";
import type { ItemCounts } from "@junkiri/core";
import { useI18n } from "@junkiri/i18n";
import { usePublicPalika } from "@junkiri/sync";
import { Action, Field } from "@junkiri/ui";
import type { Ctx } from "./context";
import s from "./palika.module.css";

const ITEMS = ["food", "tarp", "hygiene"] as const;

export function Stock({ ctx }: { ctx: Ctx }) {
  const { t, n, time, lang } = useI18n();
  const st = ctx.state.stock;
  const { session } = ctx;
  const defaultSource = session.user.role === "partner_coordinator" && session.user.org ? session.user.org : lang === "ne" ? session.palika.nameNe : session.palika.nameEn;
  const [form, setForm] = useState({ food: "", tarp: "", hygiene: "", source: defaultSource });
  // Ward officers and partners hold only part of the log; their numbers come from
  // the palika-wide public totals. Partners list only their own organisation's entries.
  const scoped = session.user.role === "ward_officer" || session.user.role === "partner_coordinator";
  const pub = usePublicPalika(scoped ? session.palika.id : null).data?.totals.stock;
  const count = (v: string) => Math.max(0, Number.parseInt(v || "0", 10) || 0);
  const cell = (label: string, items: ItemCounts, warnEmpty = false) => (
    <div className={s.stockCell}>
      <span className={s.factLabel}>{label}</span>
      {ITEMS.map((k) => <span key={k} className={`${s.stockRow} ${warnEmpty && items[k] === 0 ? s.warn : ""}`}><span>{t(`item.${k}`)}</span><span className={s.num}>{n(items[k])}</span></span>)}
    </div>
  );
  return (
    <>
      <h1 className={s.title}>{t("office.tab.stock")}</h1>
      <div className={s.stockGrid}>
        {scoped ? pub && (
          <>
            {cell(t("office.stock.available"), pub.remaining, true)}
            {cell(t("office.stock.received"), pub.received)}
            {cell(t("office.stock.handedOver"), pub.handedOver)}
          </>
        ) : (
          <>
            {cell(t("office.stock.available"), st.available, true)}
            {cell(t("office.stock.received"), st.received)}
            {cell(t("office.stock.handedOver"), st.handedOver)}
            {cell(t("office.stock.promised"), st.promised)}
          </>
        )}
      </div>
      {ctx.may("record_stock") && (
        <form className={s.card} onSubmit={(e) => {
          e.preventDefault();
          const items = { food: count(form.food), tarp: count(form.tarp), hygiene: count(form.hygiene) };
          if (!items.food && !items.tarp && !items.hygiene) return;
          void ctx.emit([ctx.make("stock.received", null, { items, source: form.source.trim() || defaultSource })]);
          setForm({ ...form, food: "", tarp: "", hygiene: "" });
        }}>
          <h2 className={s.cardTitle}>{t("office.stock.record")}</h2>
          <div className={s.stockForm}>
            {ITEMS.map((k) => <Field key={k} label={t(`item.${k}`)} value={form[k]} inputMode="numeric" onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/\D/g, "") })} />)}
            <Field label={t("office.stock.source")} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          </div>
          <div className={s.buttons}><Action type="submit">{t("office.stock.save")}</Action></div>
        </form>
      )}
      {st.sources.length > 0 && (
        <ol className={s.history}>
          {[...st.sources].reverse().map((src, i) => (
            <li key={i}><span className={s.muted}>{time(src.at)}</span><span>{src.source}{t("sep")}{ITEMS.filter((k) => src.items[k]).map((k) => `${n(src.items[k] ?? 0)} × ${t(`item.${k}`)}`).join(", ")}</span></li>
          ))}
        </ol>
      )}
    </>
  );
}
