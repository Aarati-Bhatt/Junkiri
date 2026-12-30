import type { Action as Permission, EventType, JunkiriEvent, Payloads, State } from "@junkiri/core";
import type { MessageKey } from "@junkiri/i18n";
import { ApiError, OfflineError, type Session } from "@junkiri/sync";

export type Tab = "today" | "decisions" | "families" | "round" | "stock" | "sms" | "report" | "people";

export interface Ctx {
  session: Session;
  state: State;
  events: readonly JunkiriEvent[];
  eventById: ReadonlyMap<string, JunkiriEvent>;
  /** Ward scope for a ward officer; null means the whole palika. */
  wards: readonly number[] | null;
  may: (p: Permission) => boolean;
  emit: (events: JunkiriEvent[]) => Promise<void>;
  make: <T extends EventType>(type: T, ward: number | null, payload: Payloads[T]) => JunkiriEvent;
  go: (tab: Tab) => void;
  /** Drops this browser's copy of the palika's events and reloads, after a demo reset. */
  resetLocal: () => Promise<void>;
}

// Server messages are English only, so the UI shows its own bilingual text by status.
export function errorKey(e: unknown, context?: "login" | "setup"): MessageKey {
  if (e instanceof OfflineError) return "p.err.offline";
  if (e instanceof ApiError) {
    if (e.status === 401) return context === "login" ? "p.err.login" : "p.err.other";
    if (e.status === 403) return context === "setup" ? "p.err.setupCode" : "p.err.denied";
    if (e.status === 409) return "p.err.taken";
    if (e.status === 429) return "p.err.tooMany";
    if (e.status === 400) return "p.err.check";
  }
  return "p.err.other";
}
