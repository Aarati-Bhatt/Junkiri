import { useState } from "react";
import type { ItemCounts, PublicWard } from "@junkiri/core";
import { I18nProvider, useI18n, type MessageKey } from "@junkiri/i18n";
import { api, ApiError, OfflineError, usePublicPalika, usePublicPalikas, type PublicPalika } from "@junkiri/sync";
import { Action, Field, Firefly, Wordmark } from "@junkiri/ui";
import s from "./public.module.css";

// Public information: counts only, from GET /api/public/*. Nothing here can
// name, place or contact a family (apps/public/AGENTS.md, rule 1).

const DEMO_ID = "namuna-demo";
const ITEMS = ["food", "tarp", "hygiene"] as const;
const MAX_LIGHTS = 150;

export function PublicApp() {
  return (
    <I18nProvider initial="en">
      <Page />
    </I18nProvider>
  );
}

function chosenFromUrl(): string | null {
  return new URLSearchParams(location.search).get("palika");
}

function Page() {
  const { t, toggle, lang } = useI18n();
  const { list, error } = usePublicPalikas();
  const [chosen, setChosen] = useState<string | null>(chosenFromUrl);
  // A real palika first; the fictional demo only when it is the only one, or asked for.
  const id = chosen && list?.some((p) => p.id === chosen) ? chosen : list?.find((p) => p.id !== DEMO_ID)?.id ?? list?.[0]?.id ?? null;
  const { data, error: stale } = usePublicPalika(id);
  const pick = (next: string) => {
    setChosen(next);
    const url = new URL(location.href);
    url.searchParams.set("palika", next);
    history.replaceState(null, "", url);
  };
  const name = (p: { nameEn: string; nameNe: string }) => (lang === "ne" ? p.nameNe : p.nameEn);

  return (
    <div className={s.page}>
      <header className={s.top}>
        <Wordmark />
        <span className={s.topRight}>
          {list && list.length > 1 && id ? (
            <label className={s.pick}>
              <span className={s.visuallyHidden}>{t("pi.choose")}</span>
              <select value={id} onChange={(e) => pick(e.target.value)} className={s.select}>
                {list.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}
              </select>
            </label>
          ) : list?.[0] ? <span className={s.place}>{name(list[0])}</span> : null}
          <button type="button" className={s.textBtn} onClick={toggle}>{t("lang.switch")}</button>
        </span>
      </header>
      <main className={s.main}>
        {list && list.length === 0 && <p className={s.lead}>{t("pi.none")}</p>}
        {error && !list && <p className={s.lead}>{t("pi.stale")}</p>}
        {data && <Palika data={data} stale={stale} />}
      </main>
      <footer className={s.foot}>
        <p className={s.muted}>{t("pi.privacy")}</p>
        <nav className={s.footLinks}>
          <a href="/palika/">{t("pi.staff")}</a>
          <a href="/volunteer/">{t("pi.volunteers")}</a>
        </nav>
      </footer>
    </div>
  );
}

function Palika({ data, stale }: { data: PublicPalika; stale: boolean }) {
  const { t, n, time, lang } = useI18n();
  const { totals, wards, stock, pointsTable } = data.totals;
  const name = lang === "ne" ? data.palika.nameNe : data.palika.nameEn;
  return (
    <>
      <section className={s.hero} aria-live="polite">
        <h1 className={s.visuallyHidden}>{name}</h1>
        {totals.families === 0 ? <p className={s.lead}>{t("pi.empty")}</p> : (
          <>
            <p className={s.count}>
              <span className={s.big}>{n(totals.received)}</span>
              <span className={s.of}>{t("pi.of", { n: n(totals.families) })}</span>
            </p>
            <p className={s.heroLabel}>{t("pi.received")}</p>
            <p className={s.lines}>
              {totals.nothing > 0 && <span className={s.warn}>{t("pi.nothing", { n: n(totals.nothing) })}</span>}
              {totals.token > 0 && <span>{t("pi.token", { n: n(totals.token) })}</span>}
            </p>
          </>
        )}
        <p className={s.muted}>{stale ? t("pi.stale") : t("pi.updated", { time: time(data.updatedAt) })}</p>
      </section>

      {totals.families > 0 && (
        <section className={s.section}>
          <h2 className={s.h2}>{t("pi.wards")}</h2>
          <Wards wards={wards.filter((w) => w.families > 0)} />
        </section>
      )}

      <section className={s.section}>
        <h2 className={s.h2}>{t("pi.stock")}</h2>
        <table className={s.table}>
          <thead><tr><th /><th>{t("pi.stock.received")}</th><th>{t("pi.stock.handedOver")}</th><th>{t("pi.stock.remaining")}</th></tr></thead>
          <tbody>
            {ITEMS.map((k) => (
              <tr key={k}>
                <th scope="row">{t(`item.${k}`)}</th>
                <Cell v={stock.received[k]} /><Cell v={stock.handedOver[k]} /><Cell v={stock.remaining[k]} warnEmpty />
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={s.section}>
        <h2 className={s.h2}>{t("pi.first")}</h2>
        <p className={s.lead}>{t("pi.firstRule")}</p>
        <ul className={s.points}>
          {pointsTable.map((p) => <li key={p.key}><span>{t(`pts.${p.key}`)}</span><span className={s.num}>{t("points", { n: n(p.points) })}</span></li>)}
        </ul>
      </section>

      <Missed key={data.palika.id} palikaId={data.palika.id} wards={data.palika.wards} contact={data.palika.contact} />

      {data.palika.contact && (
        <section className={s.section}>
          <h2 className={s.h2}>{t("pi.contact")}</h2>
          {/* A number becomes a call link; anything else (the demo's note) stays plain text. */}
          {(data.palika.contact.match(/\d/g)?.length ?? 0) >= 6
            ? <a className={s.phone} href={`tel:${data.palika.contact.replace(/[^\d+]/g, "")}`}>{data.palika.contact}</a>
            : <p className={s.lead}>{data.palika.contact}</p>}
        </section>
      )}
    </>
  );
}

function Cell({ v, warnEmpty }: { v: number; warnEmpty?: boolean }) {
  const { n } = useI18n();
  return <td className={`${s.num} ${warnEmpty && v === 0 ? s.warn : ""}`}>{n(v)}</td>;
}

// Anonymous lights built from counts: lit (received), token, and unlit (nothing yet).
function Wards({ wards }: { wards: PublicWard[] }) {
  const { t, n } = useI18n();
  const biggest = Math.max(1, ...wards.map((w) => w.families));
  const per = biggest > MAX_LIGHTS ? Math.ceil(biggest / MAX_LIGHTS) : 1;
  const lights = (count: number) => Math.round(count / per);
  return (
    <>
      <div className={s.wards}>
        {wards.map((w) => (
          <div key={w.ward} className={s.ward}>
            <span className={s.wardName}>{t("ward.label", { n: n(w.ward) })}</span>
            <span className={s.flies} aria-hidden="true">
              {Array.from({ length: lights(w.received) }, (_, i) => <Firefly key={`r${i}`} status="received" size="s" />)}
              {Array.from({ length: lights(w.token) }, (_, i) => <Firefly key={`t${i}`} status="token" size="s" />)}
              {Array.from({ length: lights(w.nothing) }, (_, i) => <Firefly key={`n${i}`} status="nothing" size="s" />)}
            </span>
            <span className={`${s.wardCount} ${w.received === 0 ? s.warn : ""}`}>{t("pi.wardCount", { a: n(w.received), b: n(w.families) })}</span>
          </div>
        ))}
      </div>
      {per > 1 && <p className={s.muted}>{t("pi.scale", { n: n(per) })}</p>}
    </>
  );
}

// "Not on the list?": posted straight to the server. Never stored on this device
// or put in the URL, and cleared once sent (apps/public/AGENTS.md, rule 3).
function Missed({ palikaId, wards, contact }: { palikaId: string; wards: number; contact: string }) {
  const { t, n } = useI18n();
  const blank = { ward: "", head: "", phone: "", tole: "", note: "" };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<{ key: MessageKey; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/public/palikas/${palikaId}/missed`, { ward: Number(f.ward), head: f.head.trim(), phone: f.phone.trim(), tole: f.tole.trim(), note: f.note.trim() });
      setF(blank);
      setMsg({ key: "pi.missed.sent", ok: true });
    } catch (e) {
      setMsg({ key: e instanceof OfflineError ? "pi.missed.offline" : e instanceof ApiError && e.status === 429 ? "pi.missed.tooMany" : "pi.missed.error", ok: false });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={s.section}>
      <h2 className={s.h2}>{t("pi.missed.title")}</h2>
      <p className={s.lead}>{t("pi.missed.lead")}</p>
      <form className={s.form} autoComplete="off" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label className={s.selectField}>
          <span className={s.label}>{t("pi.missed.ward")}</span>
          <select className={s.select} value={f.ward} onChange={set("ward")} required>
            <option value="" disabled>—</option>
            {Array.from({ length: wards }, (_, i) => i + 1).map((w) => <option key={w} value={w}>{t("ward.label", { n: n(w) })}</option>)}
          </select>
        </label>
        <Field label={t("pi.missed.head")} value={f.head} onChange={set("head")} required maxLength={120} />
        <Field label={t("pi.missed.tole")} value={f.tole} onChange={set("tole")} maxLength={120} />
        <Field label={t("pi.missed.phone")} value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" maxLength={20} />
        <Field label={t("pi.missed.note")} value={f.note} onChange={set("note")} maxLength={300} />
        {msg && <p className={msg.ok ? s.ok : s.warn} role="status">{t(msg.key)}{!msg.ok && contact ? ` ${contact}` : ""}</p>}
        <div><Action type="submit" disabled={busy || !f.ward || !f.head.trim()}>{t("pi.missed.send")}</Action></div>
      </form>
    </section>
  );
}
