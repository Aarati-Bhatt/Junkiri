// Who is signed in on this device. Kept in localStorage per app, so the
// volunteer app and the palika console never share a session.

export type AppName = "volunteer" | "palika";

export interface Me {
  user: { id: string; role: "palika_admin" | "palika_officer" | "ward_officer" | "partner_coordinator" | "volunteer"; name: string; org: string; wards: number[]; email: string | null };
  palika: { id: string; nameEn: string; nameNe: string; district: string; wards: number; contact: string };
}

export interface Session extends Me {
  token: string;
  deviceId: string | null;
<<<<<<< HEAD
=======
  /** When a web (office) session ends; null for phones. */
  expiresAt?: string | null;
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
}

const key = (app: AppName) => `junkiri.session.${app}`;

export function loadSession(app: AppName): Session | null {
  try {
    const raw = localStorage.getItem(key(app));
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(app: AppName, s: Session): void {
  try {
    localStorage.setItem(key(app), JSON.stringify(s));
  } catch {
    // Storage blocked: the session lasts for this page only.
  }
}

export function clearSession(app: AppName): void {
  try {
    localStorage.removeItem(key(app));
  } catch {
    // nothing to clear
  }
}

// One local database per account and device, so two people on one browser
// never see each other's data.
export const accountKey = (s: Pick<Session, "palika" | "user" | "deviceId">) => `${s.palika.id}.${s.user.id}.${s.deviceId ?? "web"}`;
