import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { namuna, project, publicTotals, type JunkiriEvent, type PublicTotals, type State } from "@junkiri/core";
import { deviceAppend, deviceEvents, isOnline, lastSync, outboxCount, setOnline as storeSetOnline, syncDevice } from "./device";
import { ensureSeeded, hubEvents, hubPush, listen } from "./store";

// Office and public: read the shared list (the hub) and update live.
export function useHub() {
  const [events, setEvents] = useState<JunkiriEvent[] | null>(null);
  const reload = useCallback(async () => {
    await ensureSeeded();
    setEvents(await hubEvents());
  }, []);
  useEffect(() => {
    void reload();
    return listen((m) => {
      if (m.type === "hub-changed") void reload();
      if (m.type === "reset") location.reload();
    });
  }, [reload]);
  const state = useMemo<State | null>(() => (events ? project(events) : null), [events]);
  const append = useCallback(async (e: JunkiriEvent[]) => {
    await hubPush(e);
    await reload();
  }, [reload]);
  return { ready: !!state, state, events: events ?? [], append };
}

// A volunteer phone: its own log, its outbox, and a signal switch.
export function useDevice(deviceId: string, wards: readonly number[]) {
  const [events, setEvents] = useState<JunkiriEvent[] | null>(null);
  const [outbox, setOutbox] = useState(0);
  const [online, setOnlineState] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [last, setLast] = useState("");
  const busy = useRef(false);
  const wardKey = wards.join(",");

  const refresh = useCallback(async () => {
    setEvents(await deviceEvents(deviceId));
    setOutbox(await outboxCount(deviceId));
    setOnlineState(await isOnline(deviceId));
    setLast(await lastSync(deviceId));
  }, [deviceId]);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      await syncDevice(deviceId, wardKey.split(",").map(Number));
    } finally {
      busy.current = false;
      setSyncing(false);
      await refresh();
    }
  }, [deviceId, wardKey, refresh]);

  useEffect(() => {
    void (async () => {
      await ensureSeeded();
      await refresh();
      await sync();
    })();
    return listen((m) => {
      if (m.type === "reset") location.reload();
      if (m.type === "hub-changed") void sync();
      if (m.type === "device-changed" && m.deviceId === deviceId) void refresh();
    });
  }, [deviceId, refresh, sync]);

  const append = useCallback(async (e: JunkiriEvent[]) => {
    await deviceAppend(deviceId, e);
    await refresh();
    void sync();
  }, [deviceId, refresh, sync]);

  const setOnline = useCallback(async (value: boolean) => {
    await storeSetOnline(deviceId, value);
    await refresh();
    if (value) void sync();
  }, [deviceId, refresh, sync]);

  const state = useMemo<State | null>(() => (events ? project(events) : null), [events]);
  const unsent = useMemo(() => new Set((events ?? []).filter((e) => e.seq === undefined).map((e) => e.id)), [events]);
  return { ready: !!state, state, events: events ?? [], unsent, outbox, online, setOnline, append, sync, syncing, lastSync: last };
}

// Public site: aggregates only. The in-browser equivalent of GET /public/totals.
// It never returns family records, names, phones, toles or token codes.
export function usePublicTotals(): PublicTotals | null {
  const [events, setEvents] = useState<JunkiriEvent[] | null>(null);
  useEffect(() => {
    const load = async () => {
      await ensureSeeded();
      setEvents(await hubEvents());
    };
    void load();
    return listen((m) => {
      if (m.type === "hub-changed") void load();
      if (m.type === "reset") void load();
    });
  }, []);
  return useMemo(() => (events ? publicTotals(project(events), namuna.PALIKA_ID) : null), [events]);
}
