import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  activeFamilies, makeEvent, packageFor, parseToken, ulid,
  type Actor, type EventType, type FamilyDetails, type FamilyView, type HouseDamage, type JunkiriEvent, type Payloads, type State,
} from "@junkiri/core";
import { I18nProvider, useI18n } from "@junkiri/i18n";
import { accountKey, api, ApiError, clearSession, loadSession, OfflineError, saveSession, useEngine, wipeAccount, type Session, type SyncStatus } from "@junkiri/sync";
import { Action, Choice, Field, Firefly, Icon, InstallApp, Mark, Stepper, Wordmark } from "@junkiri/ui";
import { checkPin, clearPin, hasPin, lockedFor, pinSupported, setPin } from "./pin";
import { cameraSupported, Scanner } from "./Scanner";
import s from "./volunteer.module.css";

const DEMO_PALIKA = "namuna-demo";

export function VolunteerApp() {
  return (
    <I18nProvider initial="en">
      <Root />
    </I18nProvider>
  );
}

function Root() {
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(() => loadSession("volunteer"));
  const [unlocked, setUnlocked] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const account = session ? accountKey(session) : "";

  // Sign-out can arrive twice (this tab, then a broadcast or storage event from
  // another). The screen always resets; only the first call sets the message.
  const ended = useRef(false);
  const end = useCallback((byServer: boolean) => {
    const first = !ended.current;
    ended.current = true;
    if (session) clearPin(accountKey(session));
    clearSession("volunteer");
    setSession(null);
    setUnlocked(false);
    if (first) setSignedOut(byServer);
  }, [session]);

  // Another tab signed out, even while this one sits on the PIN pad with no engine.
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === "junkiri.session.volunteer" && e.newValue === null) end(true); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [end]);

  // A lost phone may never be unlocked again. Ask the server first (on open, and
  // whenever signal returns): if this phone was revoked, wipe it before anyone
  // sees the PIN pad.
  useEffect(() => {
    if (!session) return;
    let alive = true;
    const check = () => {
      if (!navigator.onLine) return;
      api.get("/me", session.token).catch(async (e) => {
        if (alive && e instanceof ApiError && e.status === 401) {
          await wipeAccount(accountKey(session));
          end(true);
        }
      });
    };
    check();
    window.addEventListener("online", check);
    return () => { alive = false; window.removeEventListener("online", check); };
  }, [session, end]);

  const reset = async () => {
    if (!session || !window.confirm(t("v.pin.resetAsk"))) return;
    try {
      await api.post("/auth/logout", {}, session.token);
    } catch {
      // Offline: the phone is still cleared; the office can sign it out too.
    }
    await wipeAccount(accountKey(session));
    end(false);
  };

  if (!session) return <Enrol signedOut={signedOut} onDone={(next) => { saveSession("volunteer", next); ended.current = false; setSignedOut(false); setSession(next); setUnlocked(false); }} />;
  if (!hasPin(account)) return <PinSetup account={account} onDone={() => setUnlocked(true)} />;
  if (!unlocked) return <PinUnlock account={account} onDone={() => setUnlocked(true)} onReset={() => void reset()} />;
  return <Main session={session} onEnd={end} />;
}

// ---------- Enrol ----------

function Enrol({ onDone, signedOut }: { onDone: (s: Session) => void; signedOut: boolean }) {
  const { t, toggle } = useI18n();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(signedOut ? t("v.enrol.signedOut") : null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<Session>("/enrol", { code, label: navigator.userAgent.slice(0, 60) });
      void navigator.storage?.persist?.();
      onDone(r);
    } catch (e) {
      setError(e instanceof OfflineError ? t("v.enrol.offline") : e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.app}>
      <header className={s.top}>
        <Wordmark />
        <button type="button" className={s.iconBtn} onClick={toggle}>{t("lang.switch")}</button>
      </header>
      <form className={s.center} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Mark size={88} flutter className={s.enrolMark} />
        <h1 className={s.title}>{t("v.enrol.title")}</h1>
        <Field label={t("v.enrol.code")} hint={t("v.enrol.hint")} error={error ?? undefined} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} className={s.codeInput} placeholder="ABCD-EFGH" />
        <Action block type="submit" disabled={busy || code.replace(/[^0-9A-Z]/gi, "").length < 8}>{t("v.enrol.join")}</Action>
        <InstallApp app="volunteer" />
      </form>
    </div>
  );
}

// ---------- PIN ----------

function PinPad({ title, message, onComplete }: { title: string; message?: string; onComplete: (pin: string) => void }) {
  const { t } = useI18n();
  const [pin, setPinValue] = useState("");
  const press = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPinValue(next);
    if (next.length === 4) {
      // Clear at once, so a fast second entry is never dropped.
      setPinValue("");
      onComplete(next);
    }
  };
  return (
    <div className={`${s.center} ${s.centered}`}>
      <Wordmark />
      <h1 className={s.title}>{title}</h1>
      <div className={s.dots} aria-label={`${pin.length} / 4`}>{[0, 1, 2, 3].map((i) => <span key={i} className={`${s.dot} ${i < pin.length ? s.dotOn : ""}`} />)}</div>
      <p className={s.pinMsg} role="alert">{message}</p>
      <div className={s.pad}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => <button key={d} type="button" className={s.key} onClick={() => press(d)}>{d}</button>)}
        <span />
        <button type="button" className={s.key} onClick={() => press("0")}>0</button>
        <button type="button" className={`${s.key} ${s.keyQuiet}`} onClick={() => setPinValue(pin.slice(0, -1))}>{t("v.pin.delete")}</button>
      </div>
    </div>
  );
}

function PinSetup({ account, onDone }: { account: string; onDone: () => void }) {
  const { t } = useI18n();
  const [first, setFirst] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  if (!pinSupported()) return <div className={s.app}><div className={s.center}><p>{t("v.pin.insecure")}</p></div></div>;
  return (
    <div className={s.app}>
      <PinPad title={first ? t("v.pin.again") : t("v.pin.choose")} message={msg} onComplete={async (p) => {
        if (!first) { setFirst(p); setMsg(""); return; }
        if (p !== first) { setFirst(null); setMsg(t("v.pin.mismatch")); return; }
        await setPin(account, p);
        onDone();
      }} />
    </div>
  );
}

function PinUnlock({ account, onDone, onReset }: { account: string; onDone: () => void; onReset: () => void }) {
  const { t } = useI18n();
  const [msg, setMsg] = useState("");
  return (
    <div className={s.app}>
      <PinPad title={t("v.pin.unlock")} message={msg} onComplete={async (p) => {
        const wait = lockedFor(account);
        if (wait > 0) { setMsg(t("v.pin.wait", { s: wait })); return; }
        if (await checkPin(account, p)) onDone();
        else { const w = lockedFor(account); setMsg(w > 0 ? t("v.pin.wait", { s: w }) : t("v.pin.wrong")); }
      }} />
      <p className={s.small}>{t("v.pin.forgot")}</p>
      <button type="button" className={s.resetBtn} onClick={onReset}>{t("v.pin.reset")}</button>
    </div>
  );
}

// ---------- Main ----------

type Screen = "home" | "register" | "handover" | "account";

function Main({ session, onEnd }: { session: Session; onEnd: (byServer: boolean) => void }) {
  const sync = useEngine(session, () => void sync.engine?.destroy().then(() => onEnd(true)));
  const [screen, setScreen] = useState<Screen>("home");
  const [toast, setToast] = useState<string | null>(null);
  const { t } = useI18n();
  const actor: Actor = { userId: session.user.id, displayName: session.user.name, role: "volunteer", orgId: session.user.org || null, deviceId: session.deviceId ?? "web" };
  const emit = <T extends EventType>(type: T, ward: number, payload: Payloads[T]) =>
    makeEvent({ palikaId: session.palika.id, actor, now: () => new Date(), random: Math.random }, type, ward, payload) as JunkiriEvent;
  const done = (msg: string) => { setToast(msg); setScreen("home"); };
  // In the demo palika, fetch the sample family while there is still signal, so
  // "Fill demo family" works offline even before the app is cached. Other palikas never load it.
  const isDemo = session.palika.id === DEMO_PALIKA;
  useEffect(() => { if (isDemo) void import("@junkiri/core/fixtures").catch(() => undefined); }, [isDemo]);

  if (!sync.state || !sync.status) return <div className={s.app} />;
  return (
    <div className={s.app}>
      {screen === "home" && <Home session={session} state={sync.state} status={sync.status} unsent={sync.unsent} rejected={sync.rejected.map((r) => ({ id: r.id, reason: r.reason }))}
        onDismiss={(id) => void sync.engine?.dismissRejected(id)} onSync={() => void sync.syncNow()} toast={toast} onGo={(sc) => { setToast(null); setScreen(sc); }} />}
      {screen === "register" && <Register session={session} onBack={() => setScreen("home")} onSave={async (d) => {
        await sync.append([emit("family.registered", d.ward, { familyId: `fam_${ulid(Date.now(), Math.random)}`, details: d })]);
        done(t("v.saved"));
      }} />}
      {screen === "handover" && <Handover state={sync.state} demo={session.palika.id === DEMO_PALIKA} onBack={() => setScreen("home")} onRedeem={async (code, f) => {
        await sync.append([emit("token.redeemed", f.details.ward, { code, familyId: f.id })]);
        done(t("v.ho.done"));
      }} />}
      {screen === "account" && <Account session={session} outbox={sync.status.outbox} onBack={() => setScreen("home")} onSignOut={async () => {
        if (sync.status!.outbox > 0 && !window.confirm(t("v.account.unsentAsk"))) return;
        try {
          await api.post("/auth/logout", {}, session.token);
        } catch {
          // Offline: the phone is still cleared; the office can revoke it too.
        }
        await sync.engine?.destroy();
        onEnd(false);
      }} />}
    </div>
  );
}

function SyncButton({ status, onSync }: { status: SyncStatus; onSync: () => void }) {
  const { t, n } = useI18n();
  const [icon, label, cls] = !status.online ? (["offline", t("v.sync.offline"), s.syncWarn] as const)
    : status.syncing ? (["sync", t("v.sync.sending"), s.syncSent] as const)
    : status.outbox > 0 ? (["sync", t("v.sync.waiting", { n: n(status.outbox) }), s.syncWarn] as const)
    : status.error ? (["alert", t("v.sync.error"), s.syncWarn] as const)
    : (["check", t("v.sync.sent"), s.syncSent] as const);
  return <button type="button" className={`${s.sync} ${cls}`} onClick={onSync} aria-live="polite"><Icon name={icon} size={20} />{label}</button>;
}

const STATUS_KEY = { received: "status.received", token: "status.token", nothing: "status.nothing", removed: "status.removed" } as const;

function Home({ session, state, status, unsent, rejected, onDismiss, onSync, toast, onGo }: {
  session: Session; state: State; status: SyncStatus; unsent: Set<string>; rejected: { id: string; reason: string }[];
  onDismiss: (id: string) => void; onSync: () => void; toast: string | null; onGo: (s: Screen) => void;
}) {
  const { t, n } = useI18n();
  const [q, setQ] = useState("");
  const wards = session.user.wards;
  const families = activeFamilies(state, wards);
  const nothing = families.filter((f) => f.status === "nothing").length;
  const shown = q ? families.filter((f) => `${f.details.head} ${f.details.tole}`.toLowerCase().includes(q.toLowerCase())) : families;
  const mine = useMemo(() => new Set(families.filter((f) => f.registered.by.userId === session.user.id).map((f) => f.id)), [families, session.user.id]);
  const dup = state.duplicates.some((p) => mine.has(p.a) || mine.has(p.b));
  const conflict = state.conflicts.some((c) => c.first.by.userId === session.user.id || c.later.by.userId === session.user.id);
  return (
    <>
      <header className={s.top}>
        <button type="button" className={s.iconBtn} onClick={() => onGo("account")}><Icon name="user" size={20} />{session.user.name}</button>
        <SyncButton status={status} onSync={onSync} />
      </header>
      <div className={s.head}>
        <h1 className={s.title}>{t("v.home.title")}</h1>
        <p className={s.sub}>{t("v.home.summary", { wards: t(wards.length > 1 ? "v.home.wards" : "ward.label", { n: wards.map(n).join(", ") }), n: n(families.length), nothing: n(nothing) })}</p>
      </div>
      <div className={s.tiles}>
        <button type="button" className={`${s.tile} ${s.tilePrimary}`} onClick={() => onGo("register")}><Icon name="plus" size={26} />{t("v.home.register")}</button>
        <button type="button" className={s.tile} onClick={() => onGo("handover")}><Icon name="handover" size={26} />{t("v.home.handover")}</button>
      </div>
      {toast && <p className={`${s.notice} ${s.noticeCalm}`} role="status">{toast}</p>}
      {rejected.map((r) => (
        <p key={r.id} className={s.notice} role="alert">{t("v.rejected", { reason: r.reason })}<button type="button" className={s.noticeBtn} onClick={() => onDismiss(r.id)}>{t("v.ok")}</button></p>
      ))}
      {dup && <p className={s.notice}>{t("v.dup")}</p>}
      {conflict && <p className={s.notice}>{t("v.conflict")}</p>}
      <label className={s.search}><Icon name="search" size={18} /><input className={s.searchInput} type="search" placeholder={t("v.home.search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className={s.list}>
        {families.length === 0 && <p className={s.empty}>{t("v.home.empty")}</p>}
        {wards.map((w) => {
          const rows = shown.filter((f) => f.details.ward === w);
          if (!rows.length) return null;
          return (
            <section key={w}>
              <h2 className={s.ward}>{t("ward.label", { n: n(w) })}</h2>
              {rows.map((f) => {
                const notSent = unsent.has(f.registered.eventId);
                return (
                  <div key={f.id} className={s.row}>
                    <span className={s.rowText}>
                      <span className={s.name}>{f.details.head}</span>
                      <span className={s.meta}>{t("people", { n: n(f.details.size) })}{t("sep")}{f.details.tole}</span>
                    </span>
                    <span className={`${s.status} ${f.status === "nothing" && !notSent ? s.statusNothing : ""}`}>
                      <Firefly status={notSent ? "unlit" : f.status} size="s" />{notSent ? t("status.unsent") : t(STATUS_KEY[f.status])}
                    </span>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------- Register ----------

function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <header className={s.top}><button type="button" className={s.iconBtn} onClick={onBack}><Icon name="back" size={20} />{t("vol.back")}</button></header>
      <div className={s.head}><h1 className={s.title}>{title}</h1></div>
    </>
  );
}

function Register({ session, onBack, onSave }: { session: Session; onBack: () => void; onSave: (d: FamilyDetails) => Promise<void> }) {
  const { t, n } = useI18n();
  const wards = session.user.wards;
  const empty = { head: "", phone: "", ward: wards[0] ?? 1, tole: "", size: 1, house: "damaged" as HouseDamage, women: 0, childrenUnder5: 0, elderly: 0, disabled: 0, displaced: false, foodLost: false, pregnant: false, womenHeaded: false, consent: false };
  const [f, setF] = useState(empty);
  const [tried, setTried] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const demo = session.palika.id === DEMO_PALIKA;
  const valid = f.head.trim() && f.tole.trim() && f.size > 0 && f.consent;

  // The sample family loads only here, in the demo palika, so no other page ships it.
  const fillDemo = async () => {
    if (!demo) return;
    const { LIVE_DEMO, detailsFrom } = await import("@junkiri/core/fixtures");
    const d = detailsFrom(session.user.name.startsWith("Dipak") ? LIVE_DEMO.dipak : LIVE_DEMO.sarita);
    setF({ ...empty, head: d.head, phone: d.phone ?? "", ward: wards.includes(d.ward) ? d.ward : wards[0]!, tole: d.tole, size: d.size, house: d.house, ...d.members, ...d.flags, consent: true });
  };
  const save = async () => {
    setTried(true);
    if (!valid) return;
    await onSave({
      head: f.head.trim(), phone: f.phone.trim() || null, ward: f.ward, tole: f.tole.trim(), size: f.size, house: f.house,
      members: { women: f.women, childrenUnder5: f.childrenUnder5, elderly: f.elderly, disabled: f.disabled },
      flags: { displaced: f.displaced, foodLost: f.foodLost, pregnant: f.pregnant, womenHeaded: f.womenHeaded },
      consent: true,
    });
  };

  return (
    <form className={s.screen} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <SubHeader title={t("v.reg.title")} onBack={onBack} />
      <div className={s.form}>
        {demo && <Action variant="quiet" onClick={() => void fillDemo()}>{t("v.reg.demo")}</Action>}
        <Field label={t("vol.reg.head")} value={f.head} onChange={(e) => set("head", e.target.value)} autoComplete="off" error={tried && !f.head.trim() ? t("vol.reg.required") : undefined} />
        <Field label={t("vol.reg.phone")} value={f.phone} onChange={(e) => set("phone", e.target.value)} type="tel" inputMode="tel" autoComplete="off" />
        {wards.length > 1 && (
          <fieldset className={s.group}>
            <legend className={s.legend}>{t("vol.reg.ward")}</legend>
            {wards.map((w) => <Choice key={w} type="radio" name="ward" checked={f.ward === w} onChange={() => set("ward", w)}>{t("ward.label", { n: n(w) })}</Choice>)}
          </fieldset>
        )}
        <Field label={t("vol.reg.tole")} value={f.tole} onChange={(e) => set("tole", e.target.value)} error={tried && !f.tole.trim() ? t("vol.reg.required") : undefined} />
        <Stepper label={t("vol.reg.size")} value={f.size} min={1} onChange={(v) => set("size", v)} />
        <fieldset className={s.group}>
          <legend className={s.legend}>{t("vol.reg.house")}</legend>
          {(["none", "damaged", "destroyed"] as const).map((h) => <Choice key={h} type="radio" name="house" checked={f.house === h} onChange={() => set("house", h)}>{t(`house.${h}`)}</Choice>)}
        </fieldset>
        <details className={s.more}>
          <summary>{t("v.reg.more")}</summary>
          <Stepper label={t("vol.reg.women")} value={f.women} onChange={(v) => set("women", v)} />
          <Stepper label={t("vol.reg.children")} value={f.childrenUnder5} onChange={(v) => set("childrenUnder5", v)} />
          <Stepper label={t("vol.reg.elderly")} value={f.elderly} onChange={(v) => set("elderly", v)} />
          <Stepper label={t("vol.reg.disabled")} value={f.disabled} onChange={(v) => set("disabled", v)} />
          <Choice type="checkbox" checked={f.displaced} onChange={() => set("displaced", !f.displaced)}>{t("vol.reg.displaced")}</Choice>
          <Choice type="checkbox" checked={f.foodLost} onChange={() => set("foodLost", !f.foodLost)}>{t("vol.reg.food")}</Choice>
          <Choice type="checkbox" checked={f.pregnant} onChange={() => set("pregnant", !f.pregnant)}>{t("vol.reg.pregnant")}</Choice>
          <Choice type="checkbox" checked={f.womenHeaded} onChange={() => set("womenHeaded", !f.womenHeaded)}>{t("vol.reg.womenHeaded")}</Choice>
        </details>
        <div>
          <Choice type="checkbox" checked={f.consent} onChange={() => set("consent", !f.consent)}>{t("v.reg.consent")}</Choice>
          {tried && !f.consent && <p className={s.error}>{t("v.reg.consentNeeded")}</p>}
        </div>
      </div>
      <div className={s.sticky}><Action block type="submit">{t("v.reg.save")}</Action></div>
    </form>
  );
}

// ---------- Hand over ----------

function Handover({ state, demo, onBack, onRedeem }: { state: State; demo: boolean; onBack: () => void; onRedeem: (code: string, f: FamilyView) => Promise<void> }) {
  const { t, n, time } = useI18n();
  const [input, setInput] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const parsed = checked === null ? null : parseToken(checked);
  const token = parsed?.ok ? state.tokens.get(parsed.code) : undefined;
  const family = token ? state.families.get(token.familyId) : undefined;
  // Demo palika only: real token codes are shown only while being typed in.
  const open = useMemo(() => (demo ? [...state.tokens.values()].filter((x) => !x.redeemed && state.families.get(x.familyId)?.status === "token") : []), [state, demo]);
  useEffect(() => { if (input.replace(/[^0-9A-Z]/gi, "").length === 6) setChecked(input); }, [input]);

  let body = null;
  if (parsed && !parsed.ok) body = <p className={s.notice} role="alert">{t("vol.ho.typo")}</p>;
  else if (parsed?.ok && !token) body = <p className={s.notice} role="alert">{t("vol.ho.unknown")}</p>;
  else if (token?.redeemed) body = <p className={s.notice} role="alert">{t("vol.ho.used", { time: time(token.redeemed.at), by: token.redeemed.by.displayName })}</p>;
  else if (token && family) {
    const items = { ...packageFor(family.details), ...token.items };
    body = (
      <div className={s.card}>
        <span className={s.sub}>{t("vol.ho.ask")}</span>
        <span className={s.cardName}>{family.details.head}</span>
        <span className={s.meta}>{t("ward.label", { n: n(family.details.ward) })}{t("sep")}{family.details.tole}</span>
        <ul className={s.items}>{(["food", "tarp", "hygiene"] as const).filter((k) => items[k] > 0).map((k) => <li key={k}>{n(items[k])} × {t(`item.${k}`)}</li>)}</ul>
        <Action block onClick={() => void onRedeem(token.code, family)}>{t("vol.ho.confirm")}</Action>
      </div>
    );
  }
  return (
    <div className={s.screen}>
      <SubHeader title={t("v.home.handover")} onBack={onBack} />
      <div className={s.form}>
        <Field label={t("vol.ho.code")} hint={t("vol.ho.codeHint")} value={input} onChange={(e) => { setInput(e.target.value.toUpperCase()); setChecked(null); }}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} className={s.codeInput} placeholder="ABC-DEF" />
        {cameraSupported() && (scanning
          ? <Scanner onCode={(code) => { setScanning(false); setInput(code); setChecked(code); }} onClose={() => setScanning(false)} />
          : <Action variant="secondary" block onClick={() => { setScanning(true); setInput(""); setChecked(null); }}><span className={s.scanLabel}><Icon name="qr" size={20} />{t("vol.ho.scan")}</span></Action>)}
      </div>
      {body}
      {open.length > 0 && (
        <details className={s.helper}>
          <summary>{t("vol.ho.demoCodes")}</summary>
          <div className={s.codes}>{open.map((x) => <button type="button" key={x.code} className={s.code} onClick={() => setInput(x.code)}>{x.code}</button>)}</div>
        </details>
      )}
    </div>
  );
}

// ---------- Account ----------

function Account({ session, outbox, onBack, onSignOut }: { session: Session; outbox: number; onBack: () => void; onSignOut: () => Promise<void> }) {
  const { t, n, lang, setLang } = useI18n();
  return (
    <div className={s.screen}>
      <SubHeader title={t("v.account")} onBack={onBack} />
      <div className={s.facts}>
        <div className={s.fact}><span className={s.factLabel}>{lang === "ne" ? session.palika.nameNe : session.palika.nameEn}</span><strong>{session.user.name}</strong></div>
        <div className={s.fact}><span className={s.factLabel}>{t("vol.reg.ward")}</span><span>{session.user.wards.map(n).join(", ")}</span></div>
        <fieldset className={s.group}>
          <legend className={s.legend}>{t("v.account.language")}</legend>
          <Choice type="radio" name="lang" checked={lang === "en"} onChange={() => setLang("en")}>English</Choice>
          <Choice type="radio" name="lang" checked={lang === "ne"} onChange={() => setLang("ne")}>नेपाली</Choice>
        </fieldset>
        <InstallApp app="volunteer" />
      </div>
      <div className={s.sticky}>
        {outbox > 0 && <p className={s.error} style={{ marginBottom: 12 }}>{t("v.account.unsent", { n: n(outbox) })}</p>}
        <Action block variant="secondary" onClick={() => void onSignOut()}>{t("v.account.signout")}</Action>
      </div>
    </div>
  );
}
