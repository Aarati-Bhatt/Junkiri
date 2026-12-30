import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { can, decisionQueue, makeEvent, type Actor, type JunkiriEvent } from "@junkiri/core";
import { I18nProvider, useI18n, type MessageKey } from "@junkiri/i18n";
import { accountKey, api, ApiError, clearSession, loadSession, saveSession, useEngine, wipeAccount, type Session, type SyncStatus } from "@junkiri/sync";
import { Action, Field, Icon, InstallApp, Mark, Wordmark } from "@junkiri/ui";
import { errorKey, type Ctx, type Tab } from "./context";
import { Decisions } from "./Decisions";
import { Families } from "./Families";
import { People } from "./People";
import { Round } from "./Round";
import { Report } from "./Report";
import { Sms } from "./Sms";
import { Stock } from "./Stock";
import { Today } from "./Today";
import s from "./palika.module.css";

export function PalikaApp() {
  return (
    <I18nProvider initial="en">
      <Root />
    </I18nProvider>
  );
}

// Nobody at the desk this long: sign out and clear this computer.
const IDLE_MS = 30 * 60_000;

function Root() {
  const [session, setSession] = useState<Session | null>(() => loadSession("palika"));
  const [ended, setEnded] = useState(false);
  const [checked, setChecked] = useState(false);
  useTheme();

  // Sign-out can arrive twice (this tab, then another tab's broadcast or storage
  // event). The screen always resets; only the first call sets the message.
  const endedOnce = useRef(false);
  const end = useCallback((byServer: boolean) => {
    const first = !endedOnce.current;
    endedOnce.current = true;
    clearSession("palika");
    setSession(null);
    if (first) setEnded(byServer);
  }, []);

  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === "junkiri.session.palika" && e.newValue === null) end(true); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [end]);

  // This computer holds the palika's family list. Before showing any of it, the
  // session must not have ended: by its own clock (works offline), then by the server.
  useEffect(() => {
    if (!session || checked) return;
    let alive = true;
    const wipe = async () => {
      await wipeAccount(accountKey(session));
      if (alive) end(true);
    };
    if (session.expiresAt && Date.parse(session.expiresAt) <= Date.now()) {
      void wipe();
      return;
    }
    if (!navigator.onLine) {
      setChecked(true);
      return;
    }
    const slow = window.setTimeout(() => { if (alive) setChecked(true); }, 4000);
    api.get("/me", session.token).then(
      () => { if (alive) setChecked(true); },
      (e) => { if (e instanceof ApiError && e.status === 401) void wipe(); else if (alive) setChecked(true); },
    ).finally(() => window.clearTimeout(slow));
    return () => { alive = false; window.clearTimeout(slow); };
  }, [session, checked, end]);

  if (!session) return <Gate ended={ended} onIn={(next) => { saveSession("palika", next); endedOnce.current = false; setEnded(false); setChecked(true); setSession(next); }} />;
  if (!checked) return <div className={s.shell} />;
  return <Console key={accountKey(session)} session={session} onOut={end} />;
}

// ---------- Theme: Night by default, Daylight for bright rooms ----------

type Theme = "night" | "daylight";
const THEME_KEY = "junkiri.theme.palika";
function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "daylight" ? "daylight" : "night";
  } catch {
    return "night";
  }
}
function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage blocked: the choice lasts for this visit.
    }
  }, [theme]);
  return [theme, () => setTheme((x) => (x === "night" ? "daylight" : "night"))];
}

// ---------- Sign in and first-run setup ----------

function Gate({ ended, onIn }: { ended: boolean; onIn: (s: Session) => void }) {
  const { t, toggle } = useI18n();
  const [mode, setMode] = useState<"signin" | "setup">("signin");
  return (
    <div className={s.gate}>
      <header className={s.gateTop}>
        <span className={s.brand}><Wordmark /><span className={s.appName}>{t("p.app")}</span></span>
        <button type="button" className={s.textBtn} onClick={toggle}>{t("lang.switch")}</button>
      </header>
      <main className={s.gateMain}>
        {mode === "signin" ? <SignIn ended={ended} onIn={onIn} onSetup={() => setMode("setup")} /> : <Setup onIn={onIn} onBack={() => setMode("signin")} />}
      </main>
    </div>
  );
}

function SignIn({ ended, onIn, onSetup }: { ended: boolean; onIn: (s: Session) => void; onSetup: () => void }) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<MessageKey | null>(ended ? "p.signin.ended" : null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<Omit<Session, "deviceId">>("/auth/login", { email, password });
      onIn({ ...r, deviceId: null });
    } catch (e) {
      setError(errorKey(e, "login"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={s.gateForm} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Mark size={88} flutter className={s.gateMark} />
      <h1 className={s.gateTitle}>{t("p.signin.title")}</h1>
      <Field label={t("p.signin.email")} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <Field label={t("p.signin.password")} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className={s.error} role="alert">{t(error)}</p>}
      <Action block type="submit" disabled={busy || !email || !password}>{t("p.signin.go")}</Action>
      <p className={s.small}>{t("p.signin.volunteer")}</p>
      <button type="button" className={s.textBtn} onClick={onSetup}>{t("p.signin.toSetup")}</button>
      <InstallApp app="palika" />
    </form>
  );
}

function Setup({ onIn, onBack }: { onIn: (s: Session) => void; onBack: () => void }) {
  const { t } = useI18n();
  const [f, setF] = useState({ setupCode: "", nameEn: "", nameNe: "", district: "", wards: "5", contact: "", name: "", email: "", password: "" });
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<Omit<Session, "deviceId">>("/setup", {
        setupCode: f.setupCode,
        palika: { nameEn: f.nameEn, nameNe: f.nameNe, district: f.district, wards: Number(f.wards), contact: f.contact },
        admin: { name: f.name, email: f.email, password: f.password },
      });
      onIn({ ...r, deviceId: null });
    } catch (e) {
      setError(errorKey(e, "setup"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={s.gateForm} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <button type="button" className={s.textBtn} onClick={onBack}><Icon name="back" size={18} />{t("vol.back")}</button>
      <h1 className={s.gateTitle}>{t("p.setup.title")}</h1>
      <Field label={t("p.setup.code")} hint={t("p.setup.codeHint")} value={f.setupCode} onChange={set("setupCode")} autoComplete="off" required />
      <Field label={t("p.setup.nameEn")} value={f.nameEn} onChange={set("nameEn")} required />
      <Field label={t("p.setup.nameNe")} value={f.nameNe} onChange={set("nameNe")} lang="ne" required />
      <div className={s.two}>
        <Field label={t("p.setup.district")} value={f.district} onChange={set("district")} />
        <Field label={t("p.setup.wards")} value={f.wards} onChange={set("wards")} inputMode="numeric" required />
      </div>
      <Field label={t("p.setup.contact")} value={f.contact} onChange={set("contact")} type="tel" />
      <h2 className={s.subTitle}>{t("p.setup.you")}</h2>
      <Field label={t("p.setup.name")} value={f.name} onChange={set("name")} required />
      <Field label={t("p.signin.email")} type="email" autoComplete="username" value={f.email} onChange={set("email")} required />
      <Field label={t("p.people.password")} type="password" autoComplete="new-password" value={f.password} onChange={set("password")} minLength={8} required />
      {error && <p className={s.error} role="alert">{t(error)}</p>}
      <Action block type="submit" disabled={busy}>{t("p.setup.go")}</Action>
    </form>
  );
}

// ---------- Signed in ----------

const TABS_FOR: Record<Session["user"]["role"], Tab[]> = {
  palika_admin: ["today", "decisions", "families", "round", "stock", "sms", "report", "people"],
  palika_officer: ["today", "decisions", "families", "round", "stock", "sms", "report"],
  ward_officer: ["today", "decisions", "families", "stock", "sms", "report"],
  partner_coordinator: ["today", "stock"],
  volunteer: [],
};
const TAB_LABEL: Record<Tab, MessageKey> = {
  today: "p.nav.today", decisions: "office.tab.decisions", families: "office.tab.families", round: "office.tab.round", stock: "office.tab.stock", sms: "p.nav.sms", report: "p.nav.report", people: "p.nav.people",
};

function tabFromHash(tabs: Tab[]): Tab {
  const h = location.hash.slice(1) as Tab;
  return tabs.includes(h) ? h : "today";
}

function Console({ session, onOut }: { session: Session; onOut: (byServer: boolean) => void }) {
  const { t, n, lang, toggle } = useI18n();
  const [theme, flipTheme] = useTheme();
  const sync = useEngine(session, () => void sync.engine?.destroy().then(() => onOut(true)));
  const tabs = TABS_FOR[session.user.role];
  const [tab, setTab] = useState<Tab>(() => tabFromHash(tabs));
  useEffect(() => {
    const on = () => setTab(tabFromHash(tabs));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [tabs]);
  const go = (next: Tab) => { location.hash = next; setTab(next); window.scrollTo(0, 0); };

  const actor: Actor = { userId: session.user.id, displayName: session.user.name, role: session.user.role, orgId: session.user.org || null, deviceId: "web" };
  const eventById = useMemo(() => new Map(sync.events.map((e) => [e.id, e])), [sync.events]);

  const signOut = async (byServer: boolean) => {
    try {
      await api.post("/auth/logout", {}, session.token);
    } catch {
      // Offline or already ended: the local copy is cleared either way.
    }
    await sync.engine?.destroy();
    onOut(byServer);
  };
  const latestSignOut = useRef(signOut);
  latestSignOut.current = signOut;
  useEffect(() => {
    let timer = 0;
    const arm = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void latestSignOut.current(true), IDLE_MS); };
    const kinds = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const k of kinds) window.addEventListener(k, arm, { passive: true });
    arm();
    return () => { window.clearTimeout(timer); for (const k of kinds) window.removeEventListener(k, arm); };
  }, []);
  // The session's own end, even with no signal.
  useEffect(() => {
    if (!session.expiresAt) return;
    const ms = Math.min(Math.max(0, Date.parse(session.expiresAt) - Date.now()), 2 ** 31 - 1);
    const timer = window.setTimeout(() => void latestSignOut.current(true), ms);
    return () => window.clearTimeout(timer);
  }, [session.expiresAt]);
  if (!sync.state || !sync.status) return <div className={s.shell} />;

  const wards = session.user.role === "ward_officer" ? session.user.wards : null;
  const ctx: Ctx = {
    session, state: sync.state, events: sync.events, eventById, wards,
    may: (p) => can(session.user.role, p),
    emit: sync.append,
    make: (type, ward, payload) => makeEvent({ palikaId: session.palika.id, actor, now: () => new Date(), random: Math.random }, type, ward, payload) as JunkiriEvent,
    go,
    resetLocal: async () => {
      await sync.engine?.forget();
      location.reload();
    },
  };
  const waiting = decisionQueue(sync.state, wards ?? undefined).filter((d) => d.kind !== "unconfirmed" || ctx.may("confirm_family")).length;
  return (
    <div className={s.shell}>
      <header className={`${s.top} ${s.noPrint}`}>
        <span className={s.brand}>
          <Wordmark />
          <span className={s.appName}>{t("p.app")}</span>
          <span className={s.place}>{lang === "ne" ? session.palika.nameNe : session.palika.nameEn}</span>
        </span>
        <span className={s.topRight}>
          <SyncLine status={sync.status} onSync={() => void sync.syncNow()} />
          <span className={s.who}>{session.user.name}<small>{t(`p.role.${session.user.role}`)}</small></span>
          <button type="button" className={s.textBtn} onClick={toggle}>{t("lang.switch")}</button>
          <button type="button" className={s.textBtn} onClick={flipTheme}>{theme === "night" ? t("p.theme.day") : t("p.theme.night")}</button>
          <button type="button" className={s.textBtn} onClick={() => void signOut(false)}><Icon name="logout" size={18} />{t("p.signout")}</button>
        </span>
      </header>
      <nav className={`${s.nav} ${s.noPrint}`} aria-label={t("p.app")}>
        {tabs.map((k) => (
          <a key={k} href={`#${k}`} className={`${s.tab} ${tab === k ? s.tabOn : ""}`} aria-current={tab === k ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); go(k); }}>
            {t(TAB_LABEL[k])}
            {k === "decisions" && waiting > 0 && <span className={s.count}>{n(waiting)}</span>}
          </a>
        ))}
      </nav>
      <main className={s.main}>
        {tab === "today" && <Today ctx={ctx} waiting={waiting} />}
        {tab === "decisions" && <Decisions ctx={ctx} />}
        {tab === "families" && <Families ctx={ctx} />}
        {tab === "round" && <Round ctx={ctx} />}
        {tab === "stock" && <Stock ctx={ctx} />}
        {tab === "sms" && <Sms ctx={ctx} />}
        {tab === "report" && <Report ctx={ctx} />}
        {tab === "people" && <People session={session} />}
      </main>
    </div>
  );
}

function SyncLine({ status, onSync }: { status: SyncStatus; onSync: () => void }) {
  const { t, n } = useI18n();
  const [icon, label, warn] = !status.online ? (["offline", t("v.sync.offline"), true] as const)
    : status.syncing ? (["sync", t("v.sync.sending"), false] as const)
    : status.outbox > 0 ? (["sync", t("v.sync.waiting", { n: n(status.outbox) }), true] as const)
    : status.error ? (["alert", t("v.sync.error"), true] as const)
    : (["check", t("v.sync.sent"), false] as const);
  return <button type="button" className={`${s.textBtn} ${warn ? s.warn : s.calm}`} onClick={onSync} aria-live="polite"><Icon name={icon} size={18} />{label}</button>;
}
