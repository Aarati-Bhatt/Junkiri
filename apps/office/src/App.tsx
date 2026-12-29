import { useState, type ReactNode } from "react";
import {
  can, decisionQueue, generateToken, makeEvent, namuna, planRound, wardTotals,
  type Action as Permission, type Actor, type EventType, type FamilyView, type ItemCounts, type JunkiriEvent, type Payloads, type RemovalCategory, type State,
} from "@junkiri/core";
import { formatNumber, I18nProvider, translate, useI18n } from "@junkiri/i18n";
import { useHub } from "@junkiri/sync";
import { Action, Choice, Family, Field, Firefly, Wordmark } from "@junkiri/ui";
import s from "./office.module.css";

const ROLES = {
  palika: { actor: namuna.ACTORS.kamala, wards: null, label: "office.role.palika" },
  ward: { actor: namuna.ACTORS.gita, wards: [4], label: "office.role.ward" },
  partner: { actor: namuna.ACTORS.ramesh, wards: null, label: "office.role.partner" },
} as const;
type RoleKey = keyof typeof ROLES;
type Tab = "overview" | "decisions" | "families" | "round" | "stock" | "history";

function roleFromUrl(): RoleKey {
  const r = new URLSearchParams(location.search).get("role");
  return r === "ward" || r === "partner" ? r : "palika";
}

export function OfficeApp() {
  return (
    <I18nProvider>
      <Console />
    </I18nProvider>
  );
}

interface Ctx {
  state: State;
  events: readonly JunkiriEvent[];
  eventById: ReadonlyMap<string, JunkiriEvent>;
  actor: Actor;
  wards: readonly number[] | null;
  may: (p: Permission) => boolean;
  emit: (events: JunkiriEvent[]) => Promise<void>;
  make: <T extends EventType>(type: T, ward: number | null, payload: Payloads[T]) => JunkiriEvent;
}

function Console() {
  const { t, n, lang, toggle } = useI18n();
  const hub = useHub();
  const [roleKey, setRoleKey] = useState<RoleKey>(roleFromUrl);
  const [tab, setTab] = useState<Tab>("overview");
  const role = ROLES[roleKey];
  const actor: Actor = role.actor;

  if (!hub.state) return <div className={s.shell} />;
  const ctx: Ctx = {
    state: hub.state,
    events: hub.events,
    eventById: new Map(hub.events.map((e) => [e.id, e])),
    actor,
    wards: role.wards,
    may: (p) => can(actor.role, p),
    emit: hub.append,
    make: (type, ward, payload) => makeEvent({ palikaId: namuna.PALIKA_ID, actor, now: () => new Date(), random: Math.random }, type, ward, payload) as JunkiriEvent,
  };
  const partner = actor.role === "partner_coordinator";
  const decisions = decisionQueue(hub.state, role.wards ?? undefined).filter((d) => d.kind !== "unconfirmed" || ctx.may("confirm_family"));
  const tabs: Tab[] = partner ? ["overview", "stock", "history"] : ["overview", "decisions", "families", "round", "stock", "history"];
  const current = tabs.includes(tab) ? tab : "overview";

  return (
    <div className={s.shell}>
      <header className={s.top}>
        <div className={s.topLeft}>
          <Wordmark />
          <span className={s.place}>{t("office.title")} · {lang === "ne" ? namuna.PALIKA.ne : namuna.PALIKA.en}</span>
        </div>
        <div className={s.topRight}>
          <label className={s.place}>
            {t("office.role")}{" "}
            <select className={s.select} value={roleKey} onChange={(e) => setRoleKey(e.target.value as RoleKey)}>
              {(Object.keys(ROLES) as RoleKey[]).map((k) => <option key={k} value={k}>{t(ROLES[k].label)}</option>)}
            </select>
          </label>
          <span className={s.live}><Firefly status="received" size="s" pulse />{t("office.live", { n: n(hub.events.length) })}</span>
          <button type="button" className={s.lang} onClick={toggle}>{t("lang.switch")}</button>
        </div>
      </header>
      <nav className={s.tabs} aria-label="Sections">
        {tabs.map((k) => (
          <button key={k} type="button" className={`${s.tab} ${current === k ? s.tabOn : ""}`} aria-current={current === k ? "page" : undefined} onClick={() => setTab(k)}>
            {t(`office.tab.${k}`)}
            {k === "decisions" && decisions.length > 0 && <span className={s.count}>{n(decisions.length)}</span>}
          </button>
        ))}
      </nav>
      <main className={s.main}>
        {partner && <p className={`${s.note} ${s.noteCalm}`}>{t("office.partner.limited")}</p>}
        {current === "overview" && <Overview ctx={ctx} />}
        {current === "decisions" && <Decisions ctx={ctx} />}
        {current === "families" && <Families ctx={ctx} />}
        {current === "round" && <Round ctx={ctx} />}
        {current === "stock" && <Stock ctx={ctx} />}
        {current === "history" && <History ctx={ctx} />}
      </main>
    </div>
  );
}

const ORDER = { received: 0, token: 1, nothing: 2, removed: 3 } as const;

function Overview({ ctx }: { ctx: Ctx }) {
  const { t, n } = useI18n();
  const rows = wardTotals(ctx.state);
  const nothing = rows.reduce((a, r) => a + r.nothing, 0);
  const records = rows.reduce((a, r) => a + r.families, 0);
  const dups = ctx.state.duplicates.length;
  const unconfirmed = rows.reduce((a, r) => a + r.unconfirmed, 0);
  return (
    <>
      <h1 className={s.title}>{t("office.ov.title", { n: n(nothing) })}</h1>
      {rows.filter((r) => r.received === 0 && r.families > 0).map((r) => <p key={r.ward} className={s.note}>{t("office.ov.waiting", { n: n(r.ward) })}</p>)}
      <p className={s.lead}>
        {t("office.ov.records", { records: n(records), families: n(records - dups), dups: n(dups) })} {t("office.ov.unconfirmed", { n: n(unconfirmed) })}
      </p>
      <div className={s.wards}>
        {rows.map((r) => {
          const fams = [...ctx.state.families.values()].filter((f) => f.details.ward === r.ward && !f.mergedInto && !f.removal).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
          return (
            <div className={s.ward} key={r.ward}>
              <span className={s.wardName}>{translate("ne", "ward.label", { n: formatNumber("ne", r.ward) })}<small>WARD {r.ward}</small></span>
              <span className={s.flies}>{fams.map((f) => <Family key={f.id} status={f.status === "removed" ? "removed" : f.status} ward={r.ward} />)}</span>
              <span className={`${s.wardCount} ${r.received === 0 ? s.zero : ""}`}>{n(r.received)} / {n(r.families)}<small>{t("pub.ch4.received")}</small></span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function FamilyRecord({ f, ctx }: { f: FamilyView; ctx: Ctx }) {
  const { t, n, time } = useI18n();
  return (
    <div className={s.record}>
      <span className={s.recordName}>{f.details.head}</span>
      <span className={s.secondary}>{f.details.phone ?? "—"} · {t("ward.label", { n: n(f.details.ward) })}, {f.details.tole}</span>
      <span className={s.secondary}>{t("people", { n: n(f.details.size) })} · {t(`house.${f.details.house}`)}</span>
      <span className={s.muted}>{t("office.dec.recordBy", { time: time(f.registered.at), by: f.registered.by.displayName })}</span>
    </div>
  );
}

function Decisions({ ctx }: { ctx: Ctx }) {
  const { t, n, time } = useI18n();
  const queue = decisionQueue(ctx.state, ctx.wards ?? undefined).filter((d) => d.kind !== "unconfirmed" || ctx.may("confirm_family"));
  if (queue.length === 0) return <><h1 className={s.title}>{t("office.dec.title")}</h1><p className={`${s.note} ${s.noteCalm}`}>{t("office.dec.none")}</p></>;
  return (
    <>
      <h1 className={s.title}>{t("office.dec.title")}</h1>
      {queue.map((d) => {
        if (d.kind === "duplicate") {
          const a = ctx.state.families.get(d.pair.a)!;
          const b = ctx.state.families.get(d.pair.b)!;
          const resolve = (outcome: "same" | "different") =>
            ctx.emit([ctx.make("duplicate.resolved", a.details.ward, { a: a.id, b: b.id, outcome, keep: outcome === "same" ? a.id : null })]);
          return (
            <section className={s.card} key={`${a.id}|${b.id}`}>
              <h2 className={s.cardTitle}>{t("office.dec.dup")}</h2>
              <div className={s.pair}><FamilyRecord f={a} ctx={ctx} /><FamilyRecord f={b} ctx={ctx} /></div>
              <div className={s.reasons}>
                <strong>{t("office.dec.dupWhy")}:</strong>
                {d.pair.match.reasons.map((r) => <span key={r}>{t(`office.reason.${r}`)}</span>)}
              </div>
              {ctx.may("resolve_duplicate") ? (
                <div className={s.buttons}>
                  <Action onClick={() => void resolve("same")}>{t("office.dec.same")}</Action>
                  <Action variant="secondary" onClick={() => void resolve("different")}>{t("office.dec.different")}</Action>
                </div>
              ) : <p className={s.muted}>{t("office.cannot")}</p>}
            </section>
          );
        }
        if (d.kind === "token_conflict") {
          const c = d.conflict;
          const fam = ctx.state.families.get(c.familyId);
          const who = (x: typeof c.first) => `${x.by.displayName}, ${time(x.at)}`;
          return (
            <section className={s.card} key={c.later.eventId}>
              <h2 className={s.cardTitle}>{t("office.dec.conflict", { code: c.code })}</h2>
              {fam && <p className={s.secondary}>{fam.details.head} · {t("ward.label", { n: n(fam.details.ward) })}</p>}
              <p>{t("office.dec.conflictWhy", { first: who(c.first), later: who(c.later) })}</p>
              {ctx.may("follow_up_conflict") && (
                <div className={s.buttons}>
                  <Action onClick={() => void ctx.emit([ctx.make("token.followed_up", fam?.details.ward ?? null, { code: c.code, laterEventId: c.later.eventId })])}>{t("office.dec.followedUp")}</Action>
                </div>
              )}
            </section>
          );
        }
        if (d.kind === "missed") return null;
        const f = ctx.state.families.get(d.familyId)!;
        return (
          <section className={s.card} key={f.id}>
            <h2 className={s.cardTitle}>{t("office.dec.unconfirmed")}</h2>
            <div className={s.pair}><FamilyRecord f={f} ctx={ctx} /></div>
            <div className={s.buttons}>
              <Action onClick={() => void ctx.emit([ctx.make("family.confirmed", f.details.ward, { familyId: f.id })])}>{t("office.dec.confirm")}</Action>
            </div>
          </section>
        );
      })}
    </>
  );
}

function StatusCell({ f }: { f: FamilyView }) {
  const { t } = useI18n();
  return <span className={s.status}><Firefly status={f.status} size="s" />{t(`status.${f.status}`)}</span>;
}

const CATEGORIES: RemovalCategory[] = ["moved_away", "not_affected", "duplicate_entry", "other"];

function Families({ ctx }: { ctx: Ctx }) {
  const { t, n, time } = useI18n();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [category, setCategory] = useState<RemovalCategory>("moved_away");
  const [reason, setReason] = useState("");
  const all = [...ctx.state.families.values()]
    .filter((f) => !f.mergedInto && (!ctx.wards || ctx.wards.includes(f.details.ward)))
    .sort((a, b) => a.details.ward - b.details.ward || a.details.head.localeCompare(b.details.head));
  const shown = all.filter((f) => !q || `${f.details.head} ${f.details.tole} ${f.details.phone ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <h1 className={s.title}>{t("office.tab.families")}</h1>
      <div style={{ maxWidth: 420 }}><Field label={t("office.fam.search")} value={q} onChange={(e) => setQ(e.target.value)} type="search" /></div>
      <table className={s.table}>
        <thead><tr><th>{t("vol.reg.head")}</th><th>{t("vol.reg.ward")}</th><th>{t("vol.reg.tole")}</th><th>{t("vol.reg.size")}</th><th>{t("office.fam.points")}</th><th /></tr></thead>
        <tbody>
          {shown.map((f) => (
            <FamilyRow key={f.id} f={f} open={open === f.id} onToggle={() => { setOpen(open === f.id ? null : f.id); setReason(""); }}>
              <div className={s.detail}>
                <span className={s.muted}>{t("office.fam.by", { by: f.registered.by.displayName, time: time(f.registered.at) })} · {f.confirmed ? t("office.fam.confirmed") : t("office.fam.unconfirmed")}</span>
                {f.removal && <p className={s.note}>{t("office.fam.removed", { by: f.removal.by.displayName, time: time(f.removal.at), reason: f.removal.reason })}</p>}
                {f.removal && ctx.may("restore_family") && (
                  <div className={s.buttons}><Action variant="secondary" onClick={() => void ctx.emit([ctx.make("family.restored", f.details.ward, { familyId: f.id })])}>{t("office.fam.restore")}</Action></div>
                )}
                {!f.removal && ctx.may("remove_family") && (
                  <form className={s.removeForm} onSubmit={(e) => { e.preventDefault(); if (!reason.trim()) return; void ctx.emit([ctx.make("family.removed", f.details.ward, { familyId: f.id, category, reason: reason.trim() })]); }}>
                    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                      <legend className={s.muted}>{t("office.fam.category")}</legend>
                      {CATEGORIES.map((c) => <Choice key={c} type="radio" name={`cat-${f.id}`} checked={category === c} onChange={() => setCategory(c)}>{t(`office.cat.${c}`)}</Choice>)}
                    </fieldset>
                    <Field label={t("office.fam.reason")} value={reason} onChange={(e) => setReason(e.target.value)} required />
                    <div className={s.buttons}><Action variant="secondary" type="submit" disabled={!reason.trim()}>{t("office.fam.remove")}</Action></div>
                  </form>
                )}
                <strong>{t("office.fam.history")}</strong>
                <ol className={s.history}>
                  {f.history.map((id) => <HistoryItem key={id} id={id} ctx={ctx} />)}
                </ol>
              </div>
            </FamilyRow>
          ))}
        </tbody>
      </table>
      <p className={s.muted}>{t("fictional")} {n(shown.length)}</p>
    </>
  );
}

function FamilyRow({ f, open, onToggle, children }: { f: FamilyView; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { t, n } = useI18n();
  return (
    <>
      <tr>
        <td><button type="button" className={s.rowBtn} aria-expanded={open} onClick={onToggle}>{f.details.head}</button></td>
        <td className={s.num}>{n(f.details.ward)}</td>
        <td>{f.details.tole}</td>
        <td className={s.num}>{n(f.details.size)}</td>
        <td className={s.num}>{n(f.points)}</td>
        <td><StatusCell f={f} /></td>
      </tr>
      {open && <tr><td colSpan={6}>{children}</td></tr>}
    </>
  );
}

function HistoryItem({ id, ctx }: { id: string; ctx: Ctx }) {
  const { t, time } = useI18n();
  const e = ctx.eventById.get(id);
  if (!e) return null;
  return (
    <li>
      <span className={s.muted}>{time(e.occurredAt)}</span>
      <span>{t(`office.hist.${e.type}`, { by: e.actor.displayName, ward: e.wardId ?? "" })}</span>
    </li>
  );
}

function itemList(lang: "en" | "ne", items: ItemCounts, short = false): string {
  return (["food", "tarp", "hygiene"] as const)
    .filter((k) => items[k] > 0)
    .map((k) => `${translate(lang, short ? `sms.item.${k}` : `item.${k}`)} ${lang === "ne" ? new Intl.NumberFormat("ne-NP", { numberingSystem: "deva" }).format(items[k]) : `×${items[k]}`}`)
    .join(", ");
}

function Round({ ctx }: { ctx: Ctx }) {
  const { t, n, lang } = useI18n();
  const [issued, setIssued] = useState<string[]>([]);
  const plan = planRound(ctx.state);
  const covered = plan.candidates.filter((c) => c.covered);
  const short = (["food", "tarp", "hygiene"] as const).filter((k) => plan.shortage[k] > 0);
  const issue = async () => {
    const taken = new Set(ctx.state.tokens.keys());
    const roundId = `round-${new Date().toISOString().slice(0, 16)}`;
    const events = covered.map((c) => {
      const code = generateToken(Math.random, taken);
      taken.add(code);
      return ctx.make("token.issued", c.family.details.ward, {
        code, familyId: c.family.id, roundId, items: c.items, place: `Ward ${c.family.details.ward} office`, window: "tomorrow 10 AM to 4 PM", channel: c.family.details.phone ? "sms" : "paper",
      });
    });
    await ctx.emit(events);
    setIssued(events.map((e) => (e.type === "token.issued" ? e.payload.code : "")));
  };
  const first = issued[0] ? ctx.state.tokens.get(issued[0]) : undefined;
  const firstFam = first ? ctx.state.families.get(first.familyId) : undefined;
  const sms = (l: "en" | "ne") => first && firstFam
    ? translate(l, "sms.token", { code: first.code, items: itemList(l, first.items, true), place: translate(l, "office.round.place", { n: l === "ne" ? new Intl.NumberFormat("ne-NP", { numberingSystem: "deva" }).format(firstFam.details.ward) : firstFam.details.ward }), window: translate(l, "office.round.window") })
    : "";

  return (
    <>
      <h1 className={s.title}>{t("office.round.title")}</h1>
      <p className={s.lead}>{t("office.round.rule")}</p>
      {plan.candidates.length === 0 ? (
        <p className={`${s.note} ${s.noteCalm}`}>{t("office.round.none")}</p>
      ) : (
        <>
          <p className={short.length ? s.note : `${s.note} ${s.noteCalm}`}>
            {short.length ? t("office.round.short", { items: short.map((k) => `${n(plan.shortage[k])} × ${t(`item.${k}`)}`).join(", ") }) : t("office.round.enough")}
          </p>
          <div className={s.buttons}>
            {ctx.may("issue_tokens") ? (
              <Action glow disabled={covered.length === 0} onClick={() => void issue()}>{t("office.round.issue", { n: n(covered.length) })}</Action>
            ) : <span className={s.muted}>{t("office.cannot")}</span>}
            <span className={s.secondary}>{t("office.round.covered", { n: n(covered.length) })}</span>
          </div>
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
                  <td className={c.covered ? "" : s.waits}>{c.covered ? <Firefly status="token" size="s" /> : t("office.round.waiting")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {first && (
        <section className={s.card}>
          <p>{t("office.round.issued", { n: n(issued.length) })}</p>
          <strong>{t("office.round.sms")}</strong>
          <p className={s.sms}>{sms("en")}</p>
          <p className={`${s.sms} ${s.smsNe}`}>{sms("ne")}</p>
        </section>
      )}
    </>
  );
}

function Stock({ ctx }: { ctx: Ctx }) {
  const { t, n, time } = useI18n();
  const st = ctx.state.stock;
  const [form, setForm] = useState({ food: "", tarp: "", hygiene: "", source: ctx.actor.role === "partner_coordinator" ? "Nepal Red Cross, Kailali" : "Namuna Palika" });
  const num = (v: string) => Math.max(0, Number.parseInt(v || "0", 10) || 0);
  const cell = (label: string, items: ItemCounts) => (
    <div className={s.stockCell}>
      <strong>{label}</strong>
      {(["food", "tarp", "hygiene"] as const).map((k) => <span key={k} className={s.stockLine}><span>{t(`item.${k}`)}</span><span>{n(items[k])}</span></span>)}
    </div>
  );
  return (
    <>
      <h1 className={s.title}>{t("office.tab.stock")}</h1>
      <div className={s.stockGrid}>
        {cell(t("office.stock.received"), st.received)}
        {cell(t("office.stock.handedOver"), st.handedOver)}
        {cell(t("office.stock.promised"), st.promised)}
        {cell(t("office.stock.available"), st.available)}
      </div>
      <ol className={s.history}>
        {st.sources.map((src, i) => (
          <li key={i}><span className={s.muted}>{time(src.at)}</span><span>{src.source}: {(["food", "tarp", "hygiene"] as const).filter((k) => src.items[k]).map((k) => `${n(src.items[k] ?? 0)} × ${t(`item.${k}`)}`).join(", ")}</span></li>
        ))}
      </ol>
      {ctx.may("record_stock") && (
        <form className={s.card} onSubmit={(e) => {
          e.preventDefault();
          const items = { food: num(form.food), tarp: num(form.tarp), hygiene: num(form.hygiene) };
          if (!items.food && !items.tarp && !items.hygiene) return;
          void ctx.emit([ctx.make("stock.received", null, { items, source: form.source })]);
          setForm({ ...form, food: "", tarp: "", hygiene: "" });
        }}>
          <h2 className={s.cardTitle}>{t("office.stock.record")}</h2>
          <div className={s.stockForm}>
            <Field label={t("item.food")} value={form.food} inputMode="numeric" onChange={(e) => setForm({ ...form, food: e.target.value })} />
            <Field label={t("item.tarp")} value={form.tarp} inputMode="numeric" onChange={(e) => setForm({ ...form, tarp: e.target.value })} />
            <Field label={t("item.hygiene")} value={form.hygiene} inputMode="numeric" onChange={(e) => setForm({ ...form, hygiene: e.target.value })} />
            <Field label={t("office.stock.source")} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          </div>
          <div className={s.buttons}><Action type="submit">{t("office.stock.save")}</Action></div>
        </form>
      )}
    </>
  );
}

function History({ ctx }: { ctx: Ctx }) {
  const { t, time } = useI18n();
  const events = [...ctx.events].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0)).slice(0, 200);
  return (
    <>
      <h1 className={s.title}>{t("office.hist.title")}</h1>
      <ol className={s.history}>
        {events.map((e) => (
          <li key={e.id}><span className={s.muted}>{time(e.occurredAt)}</span><span>{t(`office.hist.${e.type}`, { by: e.actor.displayName, ward: e.wardId ?? "" })}</span></li>
        ))}
      </ol>
    </>
  );
}

