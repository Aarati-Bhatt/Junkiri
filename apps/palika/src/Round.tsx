import { useState } from "react";
import { generateToken, planRound, secureRandom, type ItemCounts } from "@junkiri/core";
import { translate, useI18n, type Lang } from "@junkiri/i18n";
import { Action, Firefly, Wordmark } from "@junkiri/ui";
import type { Ctx } from "./context";
import s from "./palika.module.css";

const ITEMS = ["food", "tarp", "hygiene"] as const;
const num = (lang: Lang, v: number) => (lang === "ne" ? new Intl.NumberFormat("ne-NP", { numberingSystem: "deva" }).format(v) : String(v));

function itemList(lang: Lang, items: ItemCounts, short = false): string {
  return ITEMS.filter((k) => items[k] > 0)
    .map((k) => `${translate(lang, short ? `sms.item.${k}` : `item.${k}`)} ${lang === "ne" ? num(lang, items[k]) : `×${items[k]}`}`)
    .join(", ");
}

export function Round({ ctx }: { ctx: Ctx }) {
  const { t, n, lang } = useI18n();
  const [issued, setIssued] = useState<string[]>([]);
  const plan = planRound(ctx.state);
  const covered = plan.candidates.filter((c) => c.covered);
  const short = ITEMS.filter((k) => plan.shortage[k] > 0);
  const paper = [...ctx.state.tokens.values()].filter((x) => x.channel === "paper" && !x.redeemed && ctx.state.families.get(x.familyId)?.openToken === x.code);

  const issue = async () => {
    const taken = new Set(ctx.state.tokens.keys());
    const roundId = `round-${new Date().toISOString().slice(0, 16)}`;
    const events = covered.map((c) => {
      const code = generateToken(secureRandom, taken);
      taken.add(code);
      return ctx.make("token.issued", c.family.details.ward, {
        code, familyId: c.family.id, roundId, items: c.items,
        place: translate("en", "office.round.place", { n: c.family.details.ward }), window: translate("en", "office.round.window"),
        channel: c.family.details.phone ? "sms" : "paper",
      });
    });
    await ctx.emit(events);
    setIssued(events.map((e) => (e.type === "token.issued" ? e.payload.code : "")));
  };

  // Printing names is recorded per slip: who printed, and when.
  const printSlips = async () => {
    await ctx.emit(paper.map((x) => ctx.make("token.printed", ctx.state.families.get(x.familyId)?.details.ward ?? null, { code: x.code })));
    window.print();
  };

  const first = issued[0] ? ctx.state.tokens.get(issued[0]) : undefined;
  const firstFam = first ? ctx.state.families.get(first.familyId) : undefined;
  const sms = (l: Lang) => first && firstFam
    ? translate(l, "sms.token", { code: first.code, items: itemList(l, first.items, true), place: translate(l, "office.round.place", { n: num(l, firstFam.details.ward) }), window: translate(l, "office.round.window") })
    : "";

  return (
    <>
      <div className={s.noPrint}>
        <h1 className={s.title}>{t("office.round.title")}</h1>
        <p className={s.lead}>{t("office.round.rule")}</p>
      </div>
      {plan.candidates.length === 0 ? (
        <p className={`${s.note} ${s.noteCalm} ${s.noPrint}`}>{t("office.round.none")}</p>
      ) : (
        <div className={`${s.stack} ${s.noPrint}`}>
          {/* Shortage first, before the issue button (apps/palika rule 4). */}
          <p className={short.length ? s.note : `${s.note} ${s.noteCalm}`}>
            {short.length ? t("office.round.short", { items: short.map((k) => `${n(plan.shortage[k])} × ${t(`item.${k}`)}`).join(", ") }) : t("office.round.enough")}
          </p>
          <div className={s.buttons}>
            {ctx.may("issue_tokens") ? (
              <Action glow disabled={covered.length === 0} onClick={() => void issue()}>{t("office.round.issue", { n: n(covered.length) })}</Action>
            ) : <span className={s.muted}>{t("office.cannot")}</span>}
            <span className={s.secondary}>{t("office.round.covered", { n: n(covered.length) })}</span>
          </div>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>#</th><th>{t("vol.reg.head")}</th><th>{t("vol.reg.ward")}</th><th>{t("office.fam.points")}</th><th>{t("office.round.package")}</th><th /></tr></thead>
              <tbody>
                {plan.candidates.map((c, i) => (
                  <tr key={c.family.id}>
                    <td className={s.num}>{n(i + 1)}</td>
                    <td>{c.family.details.head}</td>
                    <td className={s.num}>{n(c.family.details.ward)}</td>
                    <td className={s.num}>{n(c.family.points)}</td>
                    <td className={s.secondary}>{itemList(lang, c.items)}</td>
                    <td className={c.covered ? s.status : s.warn}>{c.covered ? <><Firefly status="token" size="s" />{t("p.round.served")}</> : t("office.round.waiting")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {first && (
        <section className={`${s.card} ${s.noPrint}`}>
          <p>{t("office.round.issued", { n: n(issued.length) })}</p>
          <h2 className={s.legend}>{t("office.round.sms")}</h2>
          <p className={s.sms}>{sms("en")}</p>
          <p className={`${s.sms} ${s.smsNe}`} lang="ne">{sms("ne")}</p>
        </section>
      )}
      {paper.length > 0 && (
        <>
          <div className={`${s.stack} ${s.noPrint}`}>
            <p className={s.secondary}>{t("p.round.paper", { n: n(paper.length) })}</p>
            {ctx.may("issue_tokens") && (
              <>
                <p className={s.note}>{t("p.round.printWarn")}</p>
                <div className={s.buttons}><Action variant="secondary" onClick={() => void printSlips()}>{t("p.round.print")}</Action></div>
              </>
            )}
          </div>
          {/* Only shown when printing: one slip per family without a phone. */}
          <div className={s.printOnly}>
            {paper.map((x) => {
              const fam = ctx.state.families.get(x.familyId);
              if (!fam) return null;
              return (
                <div key={x.code} className={s.slip}>
                  {/* The office keeps the stub. The family's part has no name: at hand-over
                      the volunteer asks for it, so a lost slip alone cannot collect relief. */}
                  <div className={s.slipPart}>
                    <span className={s.legend}>{t("p.round.stub")}</span>
                    <strong>{fam.details.head}</strong>
                    <span>{t("ward.label", { n: n(fam.details.ward) })}{t("sep")}<span className={s.num}>{x.code}</span></span>
                  </div>
                  <span className={s.cut}>{t("p.round.cut")}</span>
                  <div className={s.slipPart}>
                    <Wordmark />
                    <span className={s.legend}>{t("p.round.slip")}</span>
                    <span className={s.slipCode}>{x.code}</span>
                    <span>{itemList(lang, { ...{ food: 0, tarp: 0, hygiene: 0 }, ...x.items })}</span>
                    <span>{t("office.round.place", { n: n(fam.details.ward) })}, {t("office.round.window")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
