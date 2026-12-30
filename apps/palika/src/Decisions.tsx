import { useState, type ReactNode } from "react";
import {
  decisionQueue, orderEvents, pairKey, ulid,
  type DuplicateReason, type EventEnvelope, type FamilyView, type HouseDamage, type JunkiriEvent, type MissedReport, type TokenConflict,
} from "@junkiri/core";
import { useI18n } from "@junkiri/i18n";
import { Action, Choice, Stepper } from "@junkiri/ui";
import type { Ctx } from "./context";
import s from "./palika.module.css";

export function Decisions({ ctx }: { ctx: Ctx }) {
  const { t } = useI18n();
  const queue = decisionQueue(ctx.state, ctx.wards ?? undefined).filter((d) => d.kind !== "unconfirmed" || ctx.may("confirm_family"));
  return (
    <>
      <h1 className={s.title}>{t("office.dec.title")}</h1>
      {queue.length === 0 && <p className={`${s.note} ${s.noteCalm}`}>{t("office.dec.none")}</p>}
      {queue.map((d) => {
        if (d.kind === "duplicate") return <Duplicate key={pairKey(d.pair.a, d.pair.b)} ctx={ctx} a={d.pair.a} b={d.pair.b} reasons={d.pair.match.reasons} />;
        if (d.kind === "token_conflict") return <Conflict key={d.conflict.later.eventId} ctx={ctx} conflict={d.conflict} />;
        if (d.kind === "missed") return <Missed key={d.report.id} ctx={ctx} report={d.report} />;
        const f = ctx.state.families.get(d.familyId);
        if (!f) return null;
        return (
          <section className={s.card} key={f.id}>
            <h2 className={s.cardTitle}>{t("office.dec.unconfirmed")}</h2>
            <div className={s.pair}><Record f={f} /></div>
            <div className={s.buttons}><Action onClick={() => void ctx.emit([ctx.make("family.confirmed", f.details.ward, { familyId: f.id })])}>{t("office.dec.confirm")}</Action></div>
          </section>
        );
      })}
      <Decided ctx={ctx} />
    </>
  );
}

function Record({ f, children }: { f: FamilyView; children?: ReactNode }) {
  const { t, n, time } = useI18n();
  return (
    <div className={s.record}>
      <span className={s.recordName}>{f.details.head}</span>
      <span className={s.secondary}>{t("ward.label", { n: n(f.details.ward) })}{t("sep")}{f.details.tole}</span>
      <span className={s.secondary}>{f.details.phone ?? "—"}</span>
      <span className={s.secondary}>{t("people", { n: n(f.details.size) })}{t("sep")}{t(`house.${f.details.house}`)}</span>
      <span className={s.muted}>{t("office.dec.recordBy", { time: time(f.registered.at), by: f.registered.by.displayName })}</span>
      {children}
    </div>
  );
}

function Duplicate({ ctx, a, b, reasons }: { ctx: Ctx; a: string; b: string; reasons: readonly DuplicateReason[] }) {
  const { t } = useI18n();
  const fa = ctx.state.families.get(a);
  const fb = ctx.state.families.get(b);
  if (!fa || !fb) return null;
  const decide = (outcome: "same" | "different", keep: string | null) =>
    void ctx.emit([ctx.make("duplicate.resolved", fa.details.ward, { a, b, outcome, keep })]);
  const may = ctx.may("resolve_duplicate");
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("office.dec.dup")}</h2>
      <p className={s.reasons}>{t("office.dec.dupWhy")}: {reasons.map((r) => t(`office.reason.${r}`)).join(", ")}</p>
      <div className={s.pair}>
        {[fa, fb].map((f) => (
          <Record key={f.id} f={f}>
            {may && <Action variant="secondary" onClick={() => decide("same", f.id)}>{t("p.dec.keep")}</Action>}
          </Record>
        ))}
      </div>
      {may ? <div className={s.buttons}><Action variant="quiet" onClick={() => decide("different", null)}>{t("office.dec.different")}</Action></div> : <p className={s.muted}>{t("office.cannot")}</p>}
    </section>
  );
}

function Conflict({ ctx, conflict: c }: { ctx: Ctx; conflict: TokenConflict }) {
  const { t, n, time } = useI18n();
  const fam = ctx.state.families.get(c.familyId);
  const who = (x: typeof c.first) => `${x.by.displayName}, ${time(x.at)}`;
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("office.dec.conflict", { code: c.code })}</h2>
      {fam && <p className={s.secondary}>{fam.details.head}{t("sep")}{t("ward.label", { n: n(fam.details.ward) })}</p>}
      <p>{t("office.dec.conflictWhy", { first: who(c.first), later: who(c.later) })}</p>
      {ctx.may("follow_up_conflict") && (
        <div className={s.buttons}>
          <Action onClick={() => void ctx.emit([ctx.make("token.followed_up", fam?.details.ward ?? null, { code: c.code, laterEventId: c.later.eventId })])}>{t("office.dec.followedUp")}</Action>
        </div>
      )}
    </section>
  );
}

function Missed({ ctx, report: m }: { ctx: Ctx; report: MissedReport }) {
  const { t, n, time } = useI18n();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ size: 1, house: "damaged" as HouseDamage, consent: false });
  const answer = (outcome: "registered" | "not_found" | "already_listed", familyId: string | null, extra: JunkiriEvent[] = []) =>
    void ctx.emit([...extra, ctx.make("missed.resolved", m.ward, { reportId: m.id, outcome, familyId })]);
  const register = () => {
    const familyId = `fam_${ulid(Date.now(), Math.random)}`;
    answer("registered", familyId, [ctx.make("family.registered", m.ward, {
      familyId,
      details: {
        head: m.head, phone: m.phone, ward: m.ward, tole: m.tole, size: f.size, house: f.house,
        members: { women: 0, childrenUnder5: 0, elderly: 0, disabled: 0 },
        flags: { displaced: false, foodLost: false, pregnant: false, womenHeaded: false },
        consent: true,
      },
    })]);
  };
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("p.dec.missed")}</h2>
      <div className={s.pair}>
        <div className={s.record}>
          <span className={s.recordName}>{m.head}</span>
          <span className={s.secondary}>{t("ward.label", { n: n(m.ward) })}{t("sep")}{m.tole}</span>
          <span className={s.secondary}>{m.phone ?? "—"}</span>
          {m.note && <span className={s.secondary}>{t("p.dec.missedNote", { note: m.note })}</span>}
          <span className={s.muted}>{t(m.via === "sms" ? "p.dec.missedSms" : "p.dec.missedFrom", { time: time(m.at) })}</span>
        </div>
      </div>
      {!ctx.may("answer_missed") ? <p className={s.muted}>{t("office.cannot")}</p> : open ? (
        <form className={s.inlineForm} onSubmit={(e) => { e.preventDefault(); if (f.consent) register(); }}>
          <h3 className={s.subTitle}>{t("p.dec.registerTitle", { name: m.head })}</h3>
          <Stepper label={t("vol.reg.size")} value={f.size} min={1} onChange={(v) => setF({ ...f, size: v })} />
          <fieldset className={s.group}>
            <legend className={s.legend}>{t("vol.reg.house")}</legend>
            {(["none", "damaged", "destroyed"] as const).map((h) => <Choice key={h} type="radio" name={`house-${m.id}`} checked={f.house === h} onChange={() => setF({ ...f, house: h })}>{t(`house.${h}`)}</Choice>)}
          </fieldset>
          <Choice type="checkbox" checked={f.consent} onChange={() => setF({ ...f, consent: !f.consent })}>{t("v.reg.consent")}</Choice>
          <div className={s.buttons}>
            <Action type="submit" disabled={!f.consent}>{t("v.reg.save")}</Action>
            <Action variant="quiet" onClick={() => setOpen(false)}>{t("vol.back")}</Action>
          </div>
        </form>
      ) : (
        <div className={s.buttons}>
          <Action onClick={() => setOpen(true)}>{t("p.dec.register")}</Action>
          <Action variant="secondary" onClick={() => answer("already_listed", null)}>{t("p.dec.listed")}</Action>
          <Action variant="quiet" onClick={() => answer("not_found", null)}>{t("p.dec.notFound")}</Action>
        </div>
      )}
    </section>
  );
}

// Duplicate decisions that still stand, newest first, each with an undo.
function Decided({ ctx }: { ctx: Ctx }) {
  const { t, time } = useI18n();
  const standing = new Map<string, EventEnvelope<"duplicate.resolved">>();
  for (const e of orderEvents(ctx.events)) {
    if (e.type === "duplicate.resolved") standing.set(pairKey(e.payload.a, e.payload.b), e);
    else if (e.type === "duplicate.reopened") standing.delete(pairKey(e.payload.a, e.payload.b));
  }
  const inScope = (id: string) => { const f = ctx.state.families.get(id); return !!f && (!ctx.wards || ctx.wards.includes(f.details.ward)); };
  const rows = [...standing.values()].filter((e) => inScope(e.payload.a) || inScope(e.payload.b)).reverse().slice(0, 10);
  if (!rows.length) return null;
  return (
    <section>
      <h2 className={s.subTitle}>{t("p.dec.decided")}</h2>
      <ol className={s.history}>
        {rows.map((e) => {
          const kept = e.payload.keep ? ctx.state.families.get(e.payload.keep) : undefined;
          return (
            <li key={e.id}>
              <span className={s.muted}>{time(e.occurredAt)}</span>
              <span>{e.payload.outcome === "same" ? t("p.dec.wasSame", { name: kept?.details.head ?? "" }) : t("p.dec.wasDifferent")}<span className={s.muted}>{t("sep")}{e.actor.displayName}</span></span>
              {ctx.may("resolve_duplicate") && (
                <button type="button" className={s.textBtn} onClick={() => void ctx.emit([ctx.make("duplicate.reopened", e.wardId, { a: e.payload.a, b: e.payload.b })])}>{t("p.dec.undo")}</button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
