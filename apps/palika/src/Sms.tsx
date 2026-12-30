import { useCallback, useEffect, useState } from "react";
import { broadcastAudience, broadcastLimit, BROADCAST_MIN } from "@junkiri/core";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { api } from "@junkiri/sync";
import { Action, Choice, Field } from "@junkiri/ui";
import { errorKey, type Ctx } from "./context";
import s from "./palika.module.css";

type Status = "queued" | "sent" | "failed" | "blocked" | "received";
type Kind = "token" | "broadcast" | "reply" | "status" | "missed" | "other";
interface Message {
  id: string; direction: "in" | "out"; kind: Kind; ward: number | null; familyId: string | null; code: string | null;
  to: string; body: string; status: Status; error: string; attempts: number; createdAt: string;
}
interface Log { provider: "simulator" | "sparrow" | "none"; messages: Message[] }

// Status is said in words as well as shown by an icon, never by colour alone.
const STATUS: Record<Status, { key: MessageKey; mark: string; warn: boolean }> = {
  queued: { key: "p.sms.status.queued", mark: "…", warn: false },
  sent: { key: "p.sms.status.sent", mark: "✓", warn: false },
  received: { key: "p.sms.status.received", mark: "↓", warn: false },
  failed: { key: "p.sms.status.failed", mark: "!", warn: true },
  blocked: { key: "p.sms.status.blocked", mark: "!", warn: true },
};
const KIND: Record<Kind, MessageKey> = {
  token: "p.sms.kind.token", broadcast: "p.sms.kind.broadcast", reply: "p.sms.kind.reply", status: "p.sms.kind.status", missed: "p.sms.kind.missed", other: "p.sms.kind.other",
};

export function Sms({ ctx }: { ctx: Ctx }) {
  const { t, n, time } = useI18n();
  const [log, setLog] = useState<Log | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const load = useCallback(async () => {
    try {
      setLog(await api.get<Log>("/sms", ctx.session.token));
      setError(null);
    } catch (e) {
      setError(errorKey(e));
    }
  }, [ctx.session.token]);
  // Reload when new events arrive: issuing tokens queues messages.
  useEffect(() => { void load(); }, [load, ctx.events.length]);

  const retry = async (id: string) => {
    try {
      await api.post(`/sms/${id}/retry`, {}, ctx.session.token);
      await load();
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const tokens = log?.messages.filter((m) => m.kind === "token") ?? [];
  const count = (st: Status[]) => tokens.filter((m) => st.includes(m.status)).length;
  return (
    <>
      <h1 className={s.title}>{t("p.sms.title")}</h1>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      {log && (
        <>
          <p className={log.provider === "none" ? s.note : s.noteCalm}>
            {log.provider === "simulator" ? t("p.sms.mode.simulator") : log.provider === "none" ? t("p.sms.mode.off") : t("p.sms.mode.live", { provider: "Sparrow SMS" })}
          </p>
          <p className={s.lead}>{t("p.sms.summary", { sent: n(count(["sent"])), waiting: n(count(["queued"])), failed: n(count(["failed", "blocked"])) })}</p>
          {log.provider !== "none" && <WardMessage ctx={ctx} onSent={load} />}
          {ctx.session.palika.id.endsWith("-demo") && <TryPhone ctx={ctx} onReply={load} />}
          {ctx.session.user.role === "palika_admin" && <WebhookKey ctx={ctx} />}
          <section>
            <h2 className={s.subTitle}>{t("p.sms.log")}</h2>
            {log.messages.length === 0 && <p className={s.muted}>{t("p.sms.empty")}</p>}
            <ul className={s.history}>
              {log.messages.map((m) => {
                const st = STATUS[m.status];
                const family = m.familyId ? ctx.state.families.get(m.familyId) : undefined;
                return (
                  <li key={m.id} className={s.smsRow}>
                    <span className={s.secondary}>{time(m.createdAt)}</span>
                    <span className={s.smsWhat}>
                      <strong>{t(KIND[m.kind])}{m.code ? ` ${m.code}` : ""}</strong>
                      <span className={s.secondary}>
                        {m.to ? t(m.direction === "in" ? "p.sms.from" : "p.sms.to", { [m.direction === "in" ? "from" : "to"]: m.to }) : ""}
                        {family ? `${t("sep")}${family.details.head}` : ""}
                        {m.ward ? `${t("sep")}${t("ward.label", { n: n(m.ward) })}` : ""}
                      </span>
                      {m.body && <span className={`${s.sms} ${/[\u0900-\u097F]/.test(m.body) ? s.smsNe : ""}`}>{m.body}</span>}
                    </span>
                    <span className={s.smsEnd}>
                      <span className={`${s.status} ${st.warn ? s.warn : ""}`}><span aria-hidden="true">{st.mark}</span>{t(m.status === "blocked" ? blockedKey(m.error) : st.key)}</span>
                      {(m.kind === "token" || m.kind === "broadcast") && (m.status === "failed" || m.status === "blocked") && (
                        <Action variant="secondary" onClick={() => void retry(m.id)}>{t("p.sms.retry")}</Action>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

// Server reasons are English; the console says them in the reader's language.
function blockedKey(error: string): MessageKey {
  if (error.includes("no longer")) return "p.sms.blocked.gone";
  if (error.includes("no phone")) return "p.sms.blocked.noPhone";
  return "p.sms.status.blocked";
}

// One message to every family in a ward still waiting on an SMS token, such as
// "distribution moved to the school". Who receives it is decided by core
// (broadcastAudience), on the server; the count here is the same rule, shown first.
function WardMessage({ ctx, onSent }: { ctx: Ctx; onSent: () => Promise<void> }) {
  const { t, n } = useI18n();
  const wards = ctx.wards ?? Array.from({ length: ctx.session.palika.wards }, (_, i) => i + 1);
  const [ward, setWard] = useState<number>(wards[0] ?? 1);
  const [text, setText] = useState("");
  const [done, setDone] = useState<{ queued: number; paper: number } | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const audience = broadcastAudience(ctx.state, ward);
  const limit = broadcastLimit(text);
  const length = text.trim().length;
  const ok = length >= BROADCAST_MIN && length <= limit && audience.familyIds.length > 0;
  const send = async () => {
    if (!window.confirm(t("p.sms.bc.confirm", { n: n(audience.familyIds.length), ward: n(ward) }))) return;
    try {
      const r = await api.post<{ queued: number; paper: number }>("/sms/broadcast", { ward, text }, ctx.session.token);
      setDone(r);
      setText("");
      setError(null);
      await onSent();
    } catch (e) {
      setDone(null);
      setError(errorKey(e));
    }
  };
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("p.sms.bc.title")}</h2>
      <p className={s.secondary}>{t("p.sms.bc.hint")}</p>
      <form className={s.inlineForm} onSubmit={(e) => { e.preventDefault(); if (ok) void send(); }}>
        <fieldset className={s.wardPick}>
          <legend className={s.legend}>{t("vol.reg.ward")}</legend>
          {wards.map((w) => (
            <Choice key={w} type="radio" name="bc-ward" checked={ward === w} onChange={() => { setWard(w); setDone(null); }}
              aside={n(broadcastAudience(ctx.state, w).familyIds.length)}>{t("ward.label", { n: n(w) })}</Choice>
          ))}
        </fieldset>
        <Field label={t("p.sms.bc.text")} value={text} maxLength={limit} onChange={(e) => { setText(e.target.value); setDone(null); }}
          hint={t("p.sms.bc.count", { used: n(length), max: n(limit) })} placeholder={t("p.sms.bc.example")} />
        <p className={audience.familyIds.length ? s.secondary : s.warn} aria-live="polite">
          {audience.familyIds.length ? t("p.sms.bc.reach", { n: n(audience.familyIds.length) }) : t("p.sms.bc.nobody")}
          {audience.paper > 0 ? ` ${t("p.sms.bc.paper", { n: n(audience.paper) })}` : ""}
        </p>
        <div className={s.buttons}><Action type="submit" disabled={!ok}>{t("p.sms.bc.send")}</Action></div>
      </form>
      {done && <p className={`${s.note} ${s.noteCalm}`} role="status">{t("p.sms.bc.done", { n: n(done.queued) })}</p>}
      {error && <p className={s.note} role="alert">{t(error)}</p>}
    </section>
  );
}

// The address the SMS provider forwards families' messages to. Its key is shown
// once and stored only as a hash; making a new one stops the old one.
function WebhookKey({ ctx }: { ctx: Ctx }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const make = async () => {
    if (!window.confirm(t("p.sms.key.confirm"))) return;
    try {
      const r = await api.post<{ path: string }>("/sms/key", {}, ctx.session.token);
      setUrl(`${location.origin}${r.path}`);
      setError(null);
    } catch (e) {
      setError(errorKey(e));
    }
  };
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("p.sms.key.title")}</h2>
      <p className={s.secondary}>{t("p.sms.key.hint")}</p>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      {url ? (
        <div className={s.codeBox}>
          <span className={s.legend}>{t("p.sms.key.once")}</span>
          <code className={s.keyUrl}>{url}</code>
        </div>
      ) : <div className={s.buttons}><Action variant="secondary" onClick={() => void make()}>{t("p.sms.key.make")}</Action></div>}
    </section>
  );
}

// A family's basic phone, in the console. Only offered where nothing real is sent.
function TryPhone({ ctx, onReply }: { ctx: Ctx; onReply: () => Promise<void> }) {
  const { t } = useI18n();
  const open = [...ctx.state.tokens.values()].find((k) => !k.redeemed);
  const [from, setFrom] = useState("9000000100");
  const [text, setText] = useState(open ? `JK ${open.code}` : "JK");
  const [reply, setReply] = useState<string | null | undefined>(undefined);
  // What the family sent, shown as their own bubble above the reply.
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  // Tokens can arrive after the first render: offer a real code once they do.
  useEffect(() => { if (open && text === "JK") setText(`JK ${open.code}`); }, [open?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setSent(text);
    setReply(undefined);
    try {
      const r = await api.post<{ reply: string | null }>("/sms/try", { from, text }, ctx.session.token);
      setReply(r.reply);
      setError(null);
      await onReply();
    } catch (e) {
      setError(errorKey(e));
    }
  };
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t("p.sms.phone")}</h2>
      <p className={s.secondary}>{t("p.sms.phoneHint")}</p>
      <div className={s.tryGrid}>
      <form className={s.inlineForm} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field label={t("p.sms.number")} inputMode="tel" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label={t("p.sms.text")} value={text} onChange={(e) => setText(e.target.value)} maxLength={160} required />
        <div className={s.buttons}><Action type="submit">{t("p.sms.send")}</Action></div>
      </form>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      {sent !== null && (
        <div className={s.phoneFrame} aria-live="polite">
          <span className={s.phoneTop} aria-hidden="true" />
          <span className={s.legend}>{t("p.sms.reply")}</span>
          <p className={`${s.bubble} ${s.bubbleOut}`}>{sent}</p>
          {reply === undefined ? null : reply === null
            ? <p className={s.muted}>{t("p.sms.noReply")}</p>
            : <p className={`${s.bubble} ${s.bubbleIn} ${/[\u0900-\u097F]/.test(reply) ? s.smsNe : ""}`} lang={/[\u0900-\u097F]/.test(reply) ? "ne" : "en"}>{reply}</p>}
        </div>
      )}
      </div>
    </section>
  );
}
