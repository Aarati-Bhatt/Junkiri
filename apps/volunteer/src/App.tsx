import { useMemo, useState } from "react";
import {
  activeFamilies, makeEvent, namuna, packageFor, parseToken, ulid,
  type Actor, type EventType, type FamilyDetails, type FamilyView, type HouseDamage, type JunkiriEvent, type Payloads, type State,
} from "@junkiri/core";
import { I18nProvider, useI18n, type MessageKey } from "@junkiri/i18n";
import { useDevice } from "@junkiri/sync";
import { Action, Choice, Field, Firefly, Wordmark } from "@junkiri/ui";
import s from "./volunteer.module.css";

type DeviceId = keyof typeof namuna.VOLUNTEER_WARDS & keyof typeof namuna.ACTORS;

function deviceFromUrl(): DeviceId {
  const d = new URLSearchParams(location.search).get("device");
  return d === "dipak" ? "dipak" : "sarita";
}

export function VolunteerApp() {
  return (
    <I18nProvider>
      <Phone deviceId={deviceFromUrl()} />
    </I18nProvider>
  );
}

type Screen = "list" | "register" | "handover";

function Phone({ deviceId }: { deviceId: DeviceId }) {
  const { t, n, time, lang, toggle } = useI18n();
  const actor: Actor = namuna.ACTORS[deviceId];
  const wards = namuna.VOLUNTEER_WARDS[deviceId]!;
  const device = useDevice(deviceId, wards);
  const [screen, setScreen] = useState<Screen>("list");
  const [toast, setToast] = useState<MessageKey | null>(null);

  const emit = <T extends EventType>(type: T, ward: number, payload: Payloads[T]) =>
    makeEvent({ palikaId: namuna.PALIKA_ID, actor, now: () => new Date(), random: Math.random }, type, ward, payload) as JunkiriEvent;

  const done = (key: MessageKey) => {
    setToast(key);
    setScreen("list");
  };

  return (
    <div className={s.phone}>
      <header className={s.bar}>
        <span className={s.who}>{t("vol.who", { name: actor.displayName, wards: wards.map(n).join(", ") })}</span>
        <span className={s.barRight}>
          <button type="button" className={s.lang} onClick={toggle} lang={lang === "en" ? "ne" : "en"}>{t("lang.switch")}</button>
          <button
            type="button"
            className={`${s.signal} ${device.online ? "" : s.signalOff}`}
            onClick={() => void device.setOnline(!device.online)}
            aria-pressed={device.online}
            title={device.online ? t("vol.signal.toggle.on") : t("vol.signal.toggle.off")}
          >
            <span className={`${s.bars} ${device.online ? "" : s.barsOff}`} aria-hidden="true">
              <span style={{ height: 4 }} /><span style={{ height: 7 }} /><span style={{ height: 10 }} />
            </span>
            {device.online ? t("vol.signal.on") : t("vol.signal.off")}
          </button>
        </span>
      </header>
      <p className={`${s.syncLine} ${device.outbox ? s.syncWaiting : ""}`} role="status">
        {device.syncing ? t("vol.sync.sending") : device.outbox ? t("vol.sync.waiting", { n: n(device.outbox) }) : t("vol.sync.allSent")}
        {device.lastSync && !device.outbox ? ` ${t("vol.sync.last", { time: time(device.lastSync) })}` : ""}
      </p>
      {!device.state ? null : screen === "list" ? (
        <ListScreen state={device.state} wards={wards} unsent={device.unsent} deviceId={deviceId} toast={toast} onAction={(sc) => { setToast(null); setScreen(sc); }} />
      ) : screen === "register" ? (
        <RegisterScreen
          deviceId={deviceId}
          wards={wards}
          onBack={() => setScreen("list")}
          onSave={async (details) => {
            await device.append([emit("family.registered", details.ward, { familyId: `fam-${ulid(Date.now(), Math.random)}`, details })]);
            done("vol.reg.saved");
          }}
        />
      ) : (
        <HandoverScreen
          state={device.state}
          onBack={() => setScreen("list")}
          onRedeem={async (code, family) => {
            await device.append([emit("token.redeemed", family.details.ward, { code, familyId: family.id })]);
            done("vol.ho.done");
          }}
        />
      )}
      <footer className={s.foot}>
        <Wordmark />
      </footer>
    </div>
  );
}

function StatusTag({ family, unsent }: { family: FamilyView; unsent: boolean }) {
  const { t } = useI18n();
  if (unsent) return <span className={s.tag}><Firefly status="unlit" size="s" />{t("status.unsent")}</span>;
  const key = `status.${family.status}` as const;
  return (
    <span className={`${s.tag} ${family.status === "nothing" ? s.tagNothing : ""}`}>
      <Firefly status={family.status} size="s" />{t(key)}
    </span>
  );
}

function ListScreen({ state, wards, unsent, deviceId, toast, onAction }: {
  state: State; wards: number[]; unsent: Set<string>; deviceId: string; toast: MessageKey | null; onAction: (s: Screen) => void;
}) {
  const { t, n } = useI18n();
  const [q, setQ] = useState("");
  const families = activeFamilies(state, wards);
  const shown = families.filter((f) => !q || `${f.details.head} ${f.details.tole}`.toLowerCase().includes(q.toLowerCase()));
  const mine = new Set(families.filter((f) => f.registered.by.deviceId === deviceId).map((f) => f.id));
  const myDuplicate = state.duplicates.some((p) => mine.has(p.a) || mine.has(p.b));
  const myConflict = state.conflicts.some((c) => c.later.by.deviceId === deviceId || c.first.by.deviceId === deviceId);
  return (
    <>
      <div className={s.head}>
        <h1>{t("vol.list.title")}</h1>
        <span className={s.sub}>{t("vol.list.count", { n: n(families.length) })}</span>
      </div>
      {toast && <p className={s.toast} role="status">{t(toast)}</p>}
      {myDuplicate && <p className={s.notice}>{t("vol.notice.duplicate")}</p>}
      {myConflict && <p className={s.notice}>{t("vol.notice.conflict")}</p>}
      <div className={s.search}>
        <Field label={t("vol.list.search")} value={q} onChange={(e) => setQ(e.target.value)} type="search" />
      </div>
      <div className={s.list}>
        {wards.map((w) => {
          const rows = shown.filter((f) => f.details.ward === w);
          return (
            <section key={w}>
              <h2 className={s.wardTitle}>{t("ward.label", { n: n(w) })}</h2>
              {rows.length === 0 && <p className={s.row}>{t("vol.list.empty")}</p>}
              {rows.map((f) => (
                <div className={s.row} key={f.id}>
                  <span className={s.rowText}>
                    <span className={s.name}>{f.details.head}</span>
                    <span className={s.meta}>{t("people", { n: n(f.details.size) })} · {f.details.tole} · {t(`house.${f.details.house}`)}</span>
                  </span>
                  <StatusTag family={f} unsent={unsent.has(f.registered.eventId)} />
                </div>
              ))}
            </section>
          );
        })}
      </div>
      <div className={s.dock}>
        <Action block glow onClick={() => onAction("register")}>{t("vol.action.register")}</Action>
        <Action block variant="secondary" onClick={() => onAction("handover")}>{t("vol.action.handover")}</Action>
      </div>
    </>
  );
}

const EMPTY = { head: "", phone: "", ward: 0, tole: "", size: "", women: "", children: "", elderly: "", disabled: "", house: "damaged" as HouseDamage, displaced: false, foodLost: false, pregnant: false, womenHeaded: false };

function RegisterScreen({ deviceId, wards, onBack, onSave }: { deviceId: string; wards: number[]; onBack: () => void; onSave: (d: FamilyDetails) => Promise<void> }) {
  const { t, n } = useI18n();
  const [f, setF] = useState({ ...EMPTY, ward: wards[wards.length - 1]! });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const num = (v: string) => Math.max(0, Number.parseInt(v || "0", 10) || 0);
  const demo = namuna.LIVE_DEMO[deviceId as keyof typeof namuna.LIVE_DEMO];
  const valid = f.head.trim() && f.tole.trim() && num(f.size) > 0;

  const fillDemo = () => {
    if (!demo) return;
    const d = namuna.detailsFrom(demo);
    setF({ ...EMPTY, head: d.head, phone: d.phone ?? "", ward: d.ward, tole: d.tole, size: String(d.size), women: String(d.members.women), children: String(d.members.childrenUnder5), elderly: String(d.members.elderly), disabled: String(d.members.disabled), house: d.house, ...d.flags });
  };

  const save = async () => {
    setTried(true);
    if (!valid) return;
    await onSave({
      head: f.head.trim(), phone: f.phone.trim() || null, ward: f.ward, tole: f.tole.trim(), size: num(f.size), house: f.house,
      members: { women: num(f.women), childrenUnder5: num(f.children), elderly: num(f.elderly), disabled: num(f.disabled) },
      flags: { displaced: f.displaced, foodLost: f.foodLost, pregnant: f.pregnant, womenHeaded: f.womenHeaded },
    });
  };

  return (
    <>
      <div className={s.head}>
        <Action variant="quiet" onClick={onBack}>{t("vol.back")}</Action>
        <h1>{t("vol.reg.title")}</h1>
        {demo && <Action variant="quiet" onClick={fillDemo}>{t("vol.reg.demo")}</Action>}
      </div>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label={t("vol.reg.head")} value={f.head} onChange={(e) => set("head", e.target.value)} autoComplete="off" error={tried && !f.head.trim() ? t("vol.reg.required") : undefined} />
        <Field label={t("vol.reg.phone")} value={f.phone} onChange={(e) => set("phone", e.target.value)} type="tel" inputMode="tel" autoComplete="off" />
        <fieldset className={s.group} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={s.groupLabel}>{t("vol.reg.ward")}</legend>
          {wards.map((w) => (
            <Choice key={w} type="radio" name="ward" checked={f.ward === w} onChange={() => set("ward", w)}>{t("ward.label", { n: n(w) })}</Choice>
          ))}
        </fieldset>
        <Field label={t("vol.reg.tole")} value={f.tole} onChange={(e) => set("tole", e.target.value)} error={tried && !f.tole.trim() ? t("vol.reg.required") : undefined} />
        <Field label={t("vol.reg.size")} value={f.size} onChange={(e) => set("size", e.target.value)} inputMode="numeric" error={tried && num(f.size) === 0 ? t("vol.reg.required") : undefined} />
        <div className={s.grid2}>
          <Field label={t("vol.reg.women")} value={f.women} onChange={(e) => set("women", e.target.value)} inputMode="numeric" />
          <Field label={t("vol.reg.children")} value={f.children} onChange={(e) => set("children", e.target.value)} inputMode="numeric" />
          <Field label={t("vol.reg.elderly")} value={f.elderly} onChange={(e) => set("elderly", e.target.value)} inputMode="numeric" />
          <Field label={t("vol.reg.disabled")} value={f.disabled} onChange={(e) => set("disabled", e.target.value)} inputMode="numeric" />
        </div>
        <fieldset className={s.group} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={s.groupLabel}>{t("vol.reg.house")}</legend>
          {(["none", "damaged", "destroyed"] as const).map((h) => (
            <Choice key={h} type="radio" name="house" checked={f.house === h} onChange={() => set("house", h)}>{t(`house.${h}`)}</Choice>
          ))}
        </fieldset>
        <fieldset className={s.group} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={s.groupLabel}>{t("vol.reg.needs")}</legend>
          <Choice type="checkbox" checked={f.displaced} onChange={() => set("displaced", !f.displaced)}>{t("vol.reg.displaced")}</Choice>
          <Choice type="checkbox" checked={f.foodLost} onChange={() => set("foodLost", !f.foodLost)}>{t("vol.reg.food")}</Choice>
          <Choice type="checkbox" checked={f.pregnant} onChange={() => set("pregnant", !f.pregnant)}>{t("vol.reg.pregnant")}</Choice>
          <Choice type="checkbox" checked={f.womenHeaded} onChange={() => set("womenHeaded", !f.womenHeaded)}>{t("vol.reg.womenHeaded")}</Choice>
        </fieldset>
        <div className={s.dock}>
          <Action block glow type="submit">{t("vol.reg.save")}</Action>
        </div>
      </form>
    </>
  );
}

function HandoverScreen({ state, onBack, onRedeem }: { state: State; onBack: () => void; onRedeem: (code: string, f: FamilyView) => Promise<void> }) {
  const { t, n, time } = useI18n();
  const [input, setInput] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const parsed = checked === null ? null : parseToken(checked);
  const token = parsed?.ok ? state.tokens.get(parsed.code) : undefined;
  const family = token ? state.families.get(token.familyId) : undefined;
  const open = useMemo(() => [...state.tokens.values()].filter((x) => !x.redeemed && state.families.get(x.familyId)?.status === "token"), [state]);

  let body = null;
  if (parsed && !parsed.ok) body = <p className={s.error} role="alert">{t("vol.ho.typo")}</p>;
  else if (parsed?.ok && !token) body = <p className={s.error} role="alert">{t("vol.ho.unknown")}</p>;
  else if (token?.redeemed) body = <p className={s.error} role="alert">{t("vol.ho.used", { time: time(token.redeemed.at), by: token.redeemed.by.displayName })}</p>;
  else if (token && family) {
    const items = packageFor(family.details);
    body = (
      <div className={s.card}>
        <span className={s.sub}>{t("vol.ho.ask")}</span>
        <span className={s.cardName}>{family.details.head}</span>
        <span className={s.meta}>{t("ward.label", { n: n(family.details.ward) })} · {family.details.tole} · {token.place}</span>
        <ul className={s.items}>
          {(["food", "tarp", "hygiene"] as const).map((k) => <li key={k}>{n(token.items[k] ?? items[k])} × {t(`item.${k}`)}</li>)}
        </ul>
        <Action block glow onClick={() => void onRedeem(token.code, family)}>{t("vol.ho.confirm")}</Action>
      </div>
    );
  }

  return (
    <>
      <div className={s.head}>
        <Action variant="quiet" onClick={onBack}>{t("vol.back")}</Action>
        <h1>{t("vol.ho.title")}</h1>
      </div>
      <form className={s.form} style={{ paddingBottom: 16 }} onSubmit={(e) => { e.preventDefault(); setChecked(input); }}>
        <Field label={t("vol.ho.code")} hint={t("vol.ho.codeHint")} value={input} onChange={(e) => { setInput(e.target.value); setChecked(null); }} autoCapitalize="characters" autoComplete="off" className="mono" />
        <Action block variant="secondary" type="submit">{t("vol.ho.check")}</Action>
      </form>
      {body}
      {open.length > 0 && (
        <details className={s.demoHelp}>
          <summary>{t("vol.ho.demoCodes")}</summary>
          <div className={s.codes}>
            {open.map((x) => <button type="button" key={x.code} className={s.code} onClick={() => { setInput(x.code); setChecked(x.code); }}>{x.code}</button>)}
          </div>
        </details>
      )}
    </>
  );
}
