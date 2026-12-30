import { useState } from "react";
import {
  bipadIncidentUrl, currentResponse, dashboard, HAZARDS, SOURCE_KINDS, ulid, wardTotals,
  type BipadIncident, type BipadLoss, type Hazard, type ResponseDetails, type SourceKind,
} from "@junkiri/core";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { api, ApiError } from "@junkiri/sync";
import { Action, Choice, Field } from "@junkiri/ui";
import { errorKey, type Ctx } from "./context";
import s from "./palika.module.css";

// The response: which disaster, since when, which wards, and on whose word.
// The palika records the decision; Junkiri never makes it.

const LOSS_KEYS: (keyof BipadLoss)[] = ["familiesAffected", "familiesEvacuated", "familiesRelocated", "housesDestroyed", "housesDamaged", "deaths", "missing", "injured"];

const todayInNepal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" }).format(new Date());

export function useSourceText() {
  const { t, digits, lang } = useI18n();
  return (d: ResponseDetails) => {
    const b = d.source.bipad;
    if (d.source.kind === "bipad" && b) return `${t("p.resp.bipad.number", { id: digits(b.id) })}: ${lang === "ne" && b.titleNe ? b.titleNe : b.title}`;
    return `${t(`src.${d.source.kind}`)}${d.source.reference ? `: ${d.source.reference}` : ""}`;
  };
}

export function LossList({ loss }: { loss: BipadLoss }) {
  const { t, n } = useI18n();
  return (
    <dl className={s.repList}>
      {LOSS_KEYS.map((k) => (
        <div key={k} className={s.repRow}><dt>{t(`p.resp.loss.${k}`)}</dt><dd className={s.num}>{n(loss[k])}</dd></div>
      ))}
    </dl>
  );
}

export function ResponseCard({ ctx }: { ctx: Ctx }) {
  const { t, n, time, date, dual } = useI18n();
  const sourceText = useSourceText();
  const r = currentResponse(ctx.state);
  const may = ctx.may("manage_response");
  const [mode, setMode] = useState<"view" | "edit" | "close">("view");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  if (mode === "edit" && may) {
    return <ResponseForm ctx={ctx} initial={r && !r.closed ? r.details : null} onDone={(details) => {
      const event = r && !r.closed
        ? ctx.make("response.updated", null, { responseId: r.id, details })
        : ctx.make("response.opened", null, { responseId: `resp_${ulid(Date.now(), Math.random)}`, details });
      void ctx.emit([event]);
      setMode("view");
    }} onCancel={() => setMode("view")} />;
  }

  if (!r) {
    return (
      <section className={s.card}>
        <h2 className={s.cardTitle}>{t("p.resp.title")}</h2>
        <p className={s.secondary}>{t(may ? "p.resp.none" : "p.resp.noneStaff")}</p>
        {may && <div className={s.buttons}><Action onClick={() => setMode("edit")}>{t("p.resp.open")}</Action></div>}
      </section>
    );
  }

  const d = r.details;
  const b = d.source.kind === "bipad" ? d.source.bipad : null;
  const rows = wardTotals(ctx.state, ctx.session.palika.wards).filter((w) => !ctx.wards || ctx.wards.includes(w.ward));
  const dash = dashboard(ctx.state, { wardCount: ctx.session.palika.wards, now: new Date(), days: 2, ...(ctx.wards ? { wards: ctx.wards } : {}) });
  const refresh = async () => {
    if (!b) return;
    setBusy(true);
    try {
      const fresh = await api.get<BipadIncident>(`/bipad/incidents/${b.id}`, ctx.session.token);
      await ctx.emit([ctx.make("response.updated", null, { responseId: r.id, details: { ...d, source: { ...d.source, bipad: fresh } } })]);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 502 ? "p.resp.bipad.error" : errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={s.card} aria-labelledby="resp-title">
      {dash.responseDay !== null && <span className={s.respDay}>{t("p.dash.day", { n: n(dash.responseDay) })}</span>}
      <h2 className={s.cardTitle} id="resp-title">{t("p.resp.headline", { hazard: t(`hazard.${d.hazard}`), date: dual(d.startedOn) })}</h2>
      <dl className={s.repList}>
        <div className={s.repRow}><dt>{t("p.resp.wards")}</dt><dd>{d.wards.map((w) => n(w)).join(", ")}</dd></div>
        <div className={s.repRow}>
          <dt>{t("p.resp.source")}</dt>
          <dd className={s.respSource}>
            {sourceText(d)}
            {b && <a href={bipadIncidentUrl(b.id)} target="_blank" rel="noreferrer noopener">{t("p.resp.bipad.open")}</a>}
          </dd>
        </div>
      </dl>
      {b && (
        <div className={s.respLoss}>
          <h3 className={s.legend}>{t("p.resp.loss.title")}</h3>
          {b.loss ? <LossList loss={b.loss} /> : <p className={s.secondary}>{t("p.resp.loss.none")}</p>}
          <p className={s.muted}>{t("p.resp.bipad.fetched", { time: time(b.fetchedAt) })}</p>
        </div>
      )}
      {dash.official && (
        <div className={s.officialRow}>
          <div><span className={s.factLabel}>{t("p.dash.official")}</span><strong>{n(dash.official.familiesAffected)}</strong></div>
          <div><span className={s.factLabel}>{t("p.dash.officialListed")}</span><strong>{n(dash.official.listedInAffectedWards)}</strong></div>
        </div>
      )}
      <p className={s.secondary}>{t("p.resp.compare", { n: n(rows.reduce((a, w) => a + w.families, 0)), r: n(rows.reduce((a, w) => a + w.received, 0)) })}</p>
      <p className={s.muted}>
        {t("p.resp.openedBy", { by: r.opened.by.displayName, time: time(r.opened.at) })}
      </p>
      {r.closed && <p className={`${s.note} ${s.noteCalm}`}>{t("p.resp.closedLine", { time: time(r.closed.at), by: r.closed.by.displayName, reason: r.closed.reason })}</p>}
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      {may && mode === "close" && (
        <form className={s.inlineForm} onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return;
          void ctx.emit([ctx.make("response.closed", null, { responseId: r.id, reason: reason.trim() })]);
          setReason("");
          setMode("view");
        }}>
          <Field label={t("p.resp.closeReason")} value={reason} maxLength={300} required onChange={(e) => setReason(e.target.value)} />
          <div className={s.buttons}>
            <Action type="submit" disabled={!reason.trim()}>{t("p.resp.closeGo")}</Action>
            <Action type="button" variant="quiet" onClick={() => setMode("view")}>{t("p.resp.cancel")}</Action>
          </div>
        </form>
      )}
      {may && mode === "view" && (
        <div className={s.buttons}>
          {r.closed ? (
            <>
              <Action variant="secondary" onClick={() => void ctx.emit([ctx.make("response.reopened", null, { responseId: r.id })])}>{t("p.resp.reopen")}</Action>
              <Action variant="quiet" onClick={() => setMode("edit")}>{t("p.resp.open")}</Action>
            </>
          ) : (
            <>
              <Action variant="secondary" onClick={() => setMode("edit")}>{t("p.resp.edit")}</Action>
              {b && <Action variant="secondary" disabled={busy} onClick={() => void refresh()}>{t("p.resp.bipad.refresh")}</Action>}
              <Action variant="quiet" onClick={() => setMode("close")}>{t("p.resp.close")}</Action>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function ResponseForm({ ctx, initial, onDone, onCancel }: { ctx: Ctx; initial: ResponseDetails | null; onDone: (d: ResponseDetails) => void; onCancel: () => void }) {
  const { t, n } = useI18n();
  const all = Array.from({ length: ctx.session.palika.wards }, (_, i) => i + 1);
  const [hazard, setHazard] = useState<Hazard>(initial?.hazard ?? "flood");
  const [startedOn, setStartedOn] = useState(initial?.startedOn ?? todayInNepal());
  const [wards, setWards] = useState<number[]>(initial?.wards ?? []);
  const [kind, setKind] = useState<SourceKind>(initial?.source.kind ?? "bipad");
  const [reference, setReference] = useState(initial?.source.reference ?? "");
  const [bipad, setBipad] = useState<BipadIncident | null>(initial?.source.bipad ?? null);
  const [tried, setTried] = useState(false);

  // Real BIPAD incidents name real places, so a demo palika can look but not link (the server refuses it too).
  const demo = ctx.session.palika.id.endsWith("-demo");
  const sourceOk = kind === "bipad" ? bipad !== null && !demo : reference.trim().length > 0;
  const ok = wards.length > 0 && sourceOk && /^\d{4}-\d{2}-\d{2}$/.test(startedOn);
  const toggle = (w: number) => setWards((cur) => (cur.includes(w) ? cur.filter((x) => x !== w) : [...cur, w].sort((a, b) => a - b)));

  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>{t(initial ? "p.resp.editTitle" : "p.resp.open")}</h2>
      <form className={s.respForm} onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!ok) return;
        onDone({ hazard, startedOn, wards, source: { kind, reference: reference.trim(), bipad: kind === "bipad" ? bipad : null } });
      }}>
        <fieldset className={s.wardPick}>
          <legend className={s.legend}>{t("p.resp.hazard")}</legend>
          <div className={s.choices}>
            {HAZARDS.map((h) => <Choice key={h} type="radio" name="resp-hazard" checked={hazard === h} onChange={() => setHazard(h)}>{t(`hazard.${h}`)}</Choice>)}
          </div>
        </fieldset>
        <div className={s.respDate}>
          <Field label={t("p.resp.startedOn")} type="date" value={startedOn} max={todayInNepal()} required onChange={(e) => setStartedOn(e.target.value)} />
        </div>
        <fieldset className={s.wardPick}>
          <legend className={s.legend}>{t("p.resp.wards")}</legend>
          <div className={s.choices}>
            {all.map((w) => <Choice key={w} type="checkbox" checked={wards.includes(w)} onChange={() => toggle(w)}>{t("ward.label", { n: n(w) })}</Choice>)}
          </div>
          {tried && wards.length === 0 && <p className={s.error} role="alert">{t("p.resp.needWard")}</p>}
        </fieldset>
        <fieldset className={s.wardPick}>
          <legend className={s.legend}>{t("p.resp.source")}</legend>
          {SOURCE_KINDS.map((k) => <Choice key={k} type="radio" name="resp-source" checked={kind === k} onChange={() => setKind(k)}>{t(`src.${k}`)}</Choice>)}
        </fieldset>
        {kind === "bipad" && demo && <p className={`${s.note} ${s.noteCalm}`}>{t("p.resp.bipad.demo")}</p>}
        {kind === "bipad" && <BipadPicker ctx={ctx} hazard={hazard} picked={demo ? null : bipad} onPick={setBipad} />}
        <Field label={t("p.resp.reference")} value={reference} maxLength={160} hint={t(`p.resp.refHint.${kind}`)} onChange={(e) => setReference(e.target.value)} />
        {tried && !sourceOk && <p className={s.error} role="alert">{t("p.resp.needSource")}</p>}
        <p className={s.muted}>{t("p.resp.publicNote")}</p>
        <div className={s.buttons}>
          <Action type="submit">{t("p.resp.save")}</Action>
          <Action type="button" variant="quiet" onClick={onCancel}>{t("p.resp.cancel")}</Action>
        </div>
      </form>
    </section>
  );
}

function BipadPicker({ ctx, hazard, picked, onPick }: { ctx: Ctx; hazard: Hazard; picked: BipadIncident | null; onPick: (i: BipadIncident) => void }) {
  const { t, n, date, digits, lang } = useI18n();
  const demo = ctx.session.palika.id.endsWith("-demo");
  const [list, setList] = useState<{ district: string; found: boolean; incidents: BipadIncident[] } | null>(null);
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const fail = (e: unknown) => setError(e instanceof ApiError && e.status === 502 ? "p.resp.bipad.error" : e instanceof ApiError && e.status === 404 ? "p.resp.bipad.notFound" : errorKey(e));
  const find = async () => {
    setBusy(true);
    setError(null);
    try {
      setList(await api.get(`/bipad/incidents?hazard=${hazard}`, ctx.session.token));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const lookup = async () => {
    if (!/^\d{1,9}$/.test(id.trim())) return;
    setBusy(true);
    setError(null);
    try {
      const found = await api.get<BipadIncident>(`/bipad/incidents/${id.trim()}`, ctx.session.token);
      if (demo) setList({ district: "", found: true, incidents: [found] });
      else onPick(found);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const title = (i: BipadIncident) => (lang === "ne" && i.titleNe ? i.titleNe : i.title);
  return (
    <div className={s.detail}>
      {picked && (
        <p className={`${s.note} ${s.noteCalm}`} role="status">
          <strong>{t("p.resp.bipad.linked")}: </strong>{t("p.resp.bipad.number", { id: digits(picked.id) })}, {title(picked)} ({date(picked.incidentOn)})
        </p>
      )}
      <div className={s.buttons}><Action type="button" variant="secondary" disabled={busy} onClick={() => void find()}>{t("p.resp.bipad.find")}</Action></div>
      {list && !list.found && <p className={s.secondary}>{t("p.resp.bipad.noDistrict", { district: list.district })}</p>}
      {list?.found && (
        <>
          <p className={s.secondary}>{t("p.resp.bipad.lead", { district: list.district })}</p>
          {list.incidents.length === 0 ? <p className={s.secondary}>{t("p.resp.bipad.empty")}</p> : (
            <ul className={s.respList}>
              {list.incidents.map((i) => (
                <li key={i.id}>
                  <span className={s.respItem}>
                    <span>{title(i)}</span>
                    <span className={s.muted}>
                      {date(i.incidentOn)}{t("sep")}{t("p.resp.bipad.number", { id: digits(i.id) })}
                      {i.loss ? `${t("sep")}${t("p.resp.loss.familiesAffected")}: ${n(i.loss.familiesAffected)}` : ""}
                    </span>
                  </span>
                  {picked?.id === i.id ? <span className={s.calm}>{t("p.resp.bipad.linked")}</span> : !demo && <Action type="button" variant="quiet" onClick={() => onPick(i)}>{t("p.resp.bipad.pick")}</Action>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className={s.respLookup}>
        <Field label={t("p.resp.bipad.id")} value={id} inputMode="numeric" maxLength={9} onChange={(e) => setId(e.target.value.replace(/\D/g, ""))} />
        <Action type="button" variant="secondary" disabled={busy || !id} onClick={() => void lookup()}>{t("p.resp.bipad.lookup")}</Action>
      </div>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
    </div>
  );
}
