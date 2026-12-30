import { useCallback, useEffect, useMemo, useState } from "react";
import { project, type JunkiriEvent, type PublicTotals, type State } from "@junkiri/core";
import { SyncEngine, type Rejected, type SyncStatus } from "./engine";
import { api } from "./http";
import { accountKey, type Session } from "./session";

// React bindings for the sync engine. One engine per signed-in account.
export function useEngine(session: Session | null, onSignedOut: () => void) {
  const engine = useMemo(
    () => (session ? new SyncEngine(accountKey(session), session.token, api, { onSignedOut }) : null),
    // A new engine only when the account changes.
    [session?.token],
  );
  const [events, setEvents] = useState<JunkiriEvent[] | null>(null);
  const [rejected, setRejected] = useState<Rejected[]>([]);
  const [status, setStatus] = useState<SyncStatus | null>(null);

  useEffect(() => {
    if (!engine) return;
    let alive = true;
    const load = async () => {
<<<<<<< HEAD
      const [e, r] = await Promise.all([engine.events(), engine.rejectedEvents()]);
=======
      // A sign-out can close the database mid-read; the screen is being reset then anyway.
      const [e, r] = await Promise.all([engine.events(), engine.rejectedEvents()]).catch(() => [[], []] as [JunkiriEvent[], Rejected[]]);
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
      if (!alive) return;
      setEvents(e);
      setRejected(r);
      setStatus(engine.status);
    };
<<<<<<< HEAD
    const off = engine.subscribe(() => void load());
=======
    const off = engine.subscribe(() => {
      // Signed out here or in another tab: drop everything held in memory at once.
      if (engine.status.signedOut) {
        setEvents([]);
        setRejected([]);
        setStatus({ ...engine.status });
        return;
      }
      void load();
    });
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
    void load();
    engine.start();
    return () => {
      alive = false;
      off();
      engine.stop();
    };
  }, [engine]);

  const state = useMemo<State | null>(() => (events ? project(events) : null), [events]);
  const unsent = useMemo(() => new Set((events ?? []).filter((e) => e.seq === undefined).map((e) => e.id)), [events]);
  const append = useCallback(async (e: JunkiriEvent[]) => engine?.append(e), [engine]);
  const syncNow = useCallback(() => engine?.sync(), [engine]);
  return { engine, ready: !!state, state, events: events ?? [], unsent, rejected, status, append, syncNow };
}

// Public pages: aggregates only, polled. Never family records.
export interface PublicPalika {
<<<<<<< HEAD
  palika: { id: string; nameEn: string; nameNe: string; district: string; wards: number; contact: string };
=======
  palika: { id: string; nameEn: string; nameNe: string; district: string; wards: number; contact: string; smsNumber?: string | null };
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
  totals: PublicTotals;
  updatedAt: string;
}

export function usePublicPalikas() {
  const [list, setList] = useState<PublicPalika["palika"][] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.get<{ palikas: PublicPalika["palika"][] }>("/public/palikas").then((r) => setList(r.palikas), () => setError(true));
  }, []);
  return { list, error };
}

export function usePublicPalika(id: string | null, everyMs = 20_000) {
  const [data, setData] = useState<PublicPalika | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = () => api.get<PublicPalika>(`/public/palikas/${id}`).then((d) => { if (alive) { setData(d); setError(false); } }, () => alive && setError(true));
    void load();
    const t = setInterval(load, everyMs);
    return () => { alive = false; clearInterval(t); };
  }, [id, everyMs]);
  return { data, error };
}
