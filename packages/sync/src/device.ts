import type { JunkiriEvent } from "@junkiri/core";
import { broadcast, deviceDb, hubPull, hubPush } from "./store";

// One volunteer phone. Writes go to the local log and the outbox first, and
// return at once. Sync runs only while the phone has signal.

export async function deviceAppend(deviceId: string, events: readonly JunkiriEvent[]): Promise<void> {
  const db = deviceDb(deviceId);
  await db.transaction("rw", db.events, db.outbox, async () => {
    await db.events.bulkPut([...events]);
    await db.outbox.bulkPut([...events]);
  });
  broadcast({ type: "device-changed", deviceId });
}

export async function deviceEvents(deviceId: string): Promise<JunkiriEvent[]> {
  return deviceDb(deviceId).events.toArray();
}

export async function outboxCount(deviceId: string): Promise<number> {
  return deviceDb(deviceId).outbox.count();
}

async function meta<T extends number | boolean | string>(deviceId: string, key: string, fallback: T): Promise<T> {
  return ((await deviceDb(deviceId).meta.get(key))?.value as T | undefined) ?? fallback;
}

export const isOnline = (deviceId: string) => meta(deviceId, "online", true);
export const lastSync = (deviceId: string) => meta(deviceId, "lastSync", "");

export async function setOnline(deviceId: string, online: boolean): Promise<void> {
  await deviceDb(deviceId).meta.put({ key: "online", value: online });
  broadcast({ type: "device-changed", deviceId });
}

export interface SyncReport {
  sent: number;
  received: number;
  rejected: { id: string; reason: string }[];
}

// Push the outbox, then pull what others did. Safe to repeat: the hub keeps
// each event once, and an event leaves the outbox only after it is accepted.
export async function syncDevice(deviceId: string, wards: readonly number[]): Promise<SyncReport | null> {
  if (!(await isOnline(deviceId))) return null;
  const db = deviceDb(deviceId);
  const pending = await db.outbox.toArray();
  const push = pending.length ? await hubPush(pending) : { accepted: [], rejected: [] };
  const cursor = Number((await db.meta.get("cursor"))?.value ?? 0);
  const incoming = await hubPull(cursor, wards);
  await db.transaction("rw", db.events, db.outbox, db.meta, async () => {
    for (const { id, seq } of push.accepted) {
      const e = await db.events.get(id);
      if (e) await db.events.put({ ...e, seq } as JunkiriEvent);
      await db.outbox.delete(id);
    }
    if (incoming.length) await db.events.bulkPut(incoming);
    const top = incoming.reduce((m, e) => Math.max(m, e.seq ?? 0), cursor);
    await db.meta.bulkPut([{ key: "cursor", value: top }, { key: "lastSync", value: new Date().toISOString() }]);
  });
  broadcast({ type: "device-changed", deviceId });
  return { sent: push.accepted.length, received: incoming.length, rejected: push.rejected };
}
