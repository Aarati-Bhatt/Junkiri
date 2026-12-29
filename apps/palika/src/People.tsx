import { useCallback, useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@junkiri/i18n";
import { api, type Session } from "@junkiri/sync";
import { Action, Choice, Field } from "@junkiri/ui";
import { errorKey } from "./context";
import s from "./palika.module.css";

type Role = Session["user"]["role"];
interface Person { id: string; role: Role; name: string; email: string | null; org: string; wards: number[]; active: boolean }
interface Device { id: string; userId: string; label: string; enrolledAt: string; lastSeenAt: string | null; revokedAt: string | null }
interface Code { code: string; hours: number }

const ADDABLE: Role[] = ["volunteer", "ward_officer", "palika_officer", "partner_coordinator", "palika_admin"];

export function People({ session }: { session: Session }) {
  const { t, n, time } = useI18n();
  const [data, setData] = useState<{ people: Person[]; devices: Device[] } | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [codes, setCodes] = useState<Record<string, Code>>({});
  const load = useCallback(async () => {
    try {
      setData(await api.get<{ people: Person[]; devices: Device[] }>("/people", session.token));
      setError(null);
    } catch (e) {
      setError(errorKey(e));
    }
  }, [session.token]);
  useEffect(() => { void load(); }, [load]);

  const act = async (path: string, ask?: string) => {
    if (ask && !window.confirm(ask)) return;
    try {
      await api.post(path, {}, session.token);
      await load();
    } catch (e) {
      setError(errorKey(e));
    }
  };
  const newCode = async (p: Person) => {
    try {
      const r = await api.post<{ enrolmentCode: string; expiresInHours: number }>(`/people/${p.id}/enrolment`, {}, session.token);
      setCodes({ ...codes, [p.id]: { code: r.enrolmentCode, hours: r.expiresInHours } });
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const staff = data?.people.filter((p) => p.role !== "volunteer") ?? [];
  const volunteers = data?.people.filter((p) => p.role === "volunteer") ?? [];
  return (
    <>
      <h1 className={s.title}>{t("p.people.title")}</h1>
      {error && <p className={s.note} role="alert">{t(error)}</p>}
      <AddPerson session={session} onAdded={async (id, code) => { if (code) setCodes((c) => ({ ...c, [id]: code })); await load(); }} />
      {data && (
        <>
          <section>
            <h2 className={s.subTitle}>{t("p.people.volunteers")}</h2>
            <ul className={s.people}>
              {volunteers.map((p) => {
                const phones = data.devices.filter((d) => d.userId === p.id);
                const code = codes[p.id];
                return (
                  <li key={p.id} className={s.person}>
                    <span className={s.personHead}>
                      <strong>{p.name}</strong>
                      <span className={s.secondary}>{t("p.people.wards")} {p.wards.map(n).join(", ")}{p.org ? `${t("sep")}${p.org}` : ""}</span>
                      {!p.active && <span className={s.warn}>{t("p.people.inactive")}</span>}
                    </span>
                    {code && (
                      <div className={s.codeBox}>
                        <span className={s.legend}>{t("p.people.code", { name: p.name })}</span>
                        <span className={s.bigCode}>{code.code}</span>
                        <span className={s.muted}>{t("p.people.codeHint", { n: n(code.hours) })}</span>
                      </div>
                    )}
                    <ul className={s.phones}>
                      {phones.length === 0 && <li className={s.muted}>{t("p.people.noPhone")}</li>}
                      {phones.map((d) => (
                        <li key={d.id}>
                          <span className={s.secondary}>{t("p.people.phoneLine", { time: time(d.enrolledAt) })}{d.lastSeenAt ? `${t("sep")}${t("p.people.lastSeen", { time: time(d.lastSeenAt) })}` : ""}</span>
                          {d.revokedAt ? <span className={s.muted}>{t("p.people.revoked")}</span>
                            : <button type="button" className={s.textBtn} onClick={() => void act(`/devices/${d.id}/revoke`, t("p.people.revokeAsk"))}>{t("p.people.revoke")}</button>}
                        </li>
                      ))}
                    </ul>
                    {p.active && (
                      <span className={s.buttons}>
                        <button type="button" className={s.textBtn} onClick={() => void newCode(p)}>{t("p.people.newCode")}</button>
                        <button type="button" className={s.textBtn} onClick={() => void act(`/people/${p.id}/deactivate`, t("p.people.deactivateAsk", { name: p.name }))}>{t("p.people.deactivate")}</button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h2 className={s.subTitle}>{t("p.people.staff")}</h2>
            <ul className={s.people}>
              {staff.map((p) => (
                <li key={p.id} className={s.person}>
                  <span className={s.personHead}>
                    <strong>{p.name}{p.id === session.user.id ? ` (${t("p.people.you")})` : ""}</strong>
                    <span className={s.secondary}>{t(`p.role.${p.role}`)}{p.role === "ward_officer" ? `${t("sep")}${t("ward.label", { n: n(p.wards[0] ?? 0) })}` : ""}{p.org ? `${t("sep")}${p.org}` : ""}</span>
                    <span className={s.muted}>{p.email}</span>
                    {!p.active && <span className={s.warn}>{t("p.people.inactive")}</span>}
                  </span>
                  {p.active && p.id !== session.user.id && (
                    <button type="button" className={s.textBtn} onClick={() => void act(`/people/${p.id}/deactivate`, t("p.people.deactivateAsk", { name: p.name }))}>{t("p.people.deactivate")}</button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function AddPerson({ session, onAdded }: { session: Session; onAdded: (id: string, code: Code | null) => Promise<void> }) {
  const { t, n } = useI18n();
  const blank = { role: "volunteer" as Role, name: "", email: "", password: "", org: "", wards: [] as number[] };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const allWards = Array.from({ length: session.palika.wards }, (_, i) => i + 1);
  const staffRole = f.role !== "volunteer";
  const valid = f.name.trim() && (f.role === "volunteer" ? f.wards.length > 0 : f.email.includes("@") && f.password.length >= 8 && (f.role !== "ward_officer" || f.wards.length === 1));
  const toggleWard = (w: number) => setF({ ...f, wards: f.role === "ward_officer" ? [w] : f.wards.includes(w) ? f.wards.filter((x) => x !== w) : [...f.wards, w].sort((a, b) => a - b) });

  if (!open) return <div className={s.buttons}><Action variant="secondary" onClick={() => setOpen(true)}>{t("p.people.add")}</Action></div>;
  return (
    <form className={s.card} onSubmit={async (e) => {
      e.preventDefault();
      if (!valid) return;
      setBusy(true);
      setError(null);
      try {
        const r = await api.post<{ id: string; enrolmentCode?: string; expiresInHours?: number }>("/people", {
          role: f.role, name: f.name.trim(), org: f.org.trim(), wards: f.wards,
          ...(staffRole ? { email: f.email.trim(), password: f.password } : {}),
        }, session.token);
        await onAdded(r.id, r.enrolmentCode ? { code: r.enrolmentCode, hours: r.expiresInHours ?? 72 } : null);
        setF(blank);
        setOpen(false);
      } catch (err) {
        setError(errorKey(err));
      } finally {
        setBusy(false);
      }
    }}>
      <h2 className={s.cardTitle}>{t("p.people.add")}</h2>
      <fieldset className={s.group}>
        <legend className={s.legend}>{t("p.people.role")}</legend>
        <div className={s.choices}>
          {ADDABLE.map((r) => <Choice key={r} type="radio" name="role" checked={f.role === r} onChange={() => setF({ ...f, role: r, wards: [] })}>{t(`p.role.${r}`)}</Choice>)}
        </div>
      </fieldset>
      <div className={s.stockForm}>
        <Field label={t("p.people.name")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        {(f.role === "volunteer" || f.role === "partner_coordinator") && <Field label={t("p.people.org")} value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })} />}
        {staffRole && <Field label={t("p.people.email")} type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />}
        {staffRole && <Field label={t("p.people.password")} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={8} required />}
      </div>
      {(f.role === "volunteer" || f.role === "ward_officer") && (
        <fieldset className={s.group}>
          <legend className={s.legend}>{f.role === "volunteer" ? t("p.people.wards") : t("p.people.ward")}</legend>
          <div className={s.choices}>
            {allWards.map((w) => <Choice key={w} type={f.role === "volunteer" ? "checkbox" : "radio"} name="wards" checked={f.wards.includes(w)} onChange={() => toggleWard(w)}>{t("ward.label", { n: n(w) })}</Choice>)}
          </div>
        </fieldset>
      )}
      {error && <p className={s.error} role="alert">{t(error)}</p>}
      <div className={s.buttons}>
        <Action type="submit" disabled={busy || !valid}>{t("p.people.save")}</Action>
        <Action variant="quiet" onClick={() => { setOpen(false); setF(blank); }}>{t("vol.back")}</Action>
      </div>
    </form>
  );
}
