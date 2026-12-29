import Dexie, { type Table } from "dexie";
import { namuna, type JunkiriEvent } from "@junkiri/core";

// In-browser demo: a "hub" database stands in for the server, and every phone
// has its own database. Same-origin tabs and iframes hear about changes through
// one BroadcastChannel.

export const CHANNEL = "junkiri-demo";

interface Meta {
  key: string;
  value: number | boolean | string;
}

class HubDB extends Dexie {
  events!: Table<JunkiriEvent, string>;
  meta!: Table<Meta, string>;
  constructor() {
    super("junkiri-hub");
    this.version(1).stores({ events: "id, seq", meta: "key" });
  }
}

class DeviceDB extends Dexie {
  events!: Table<JunkiriEvent, string>;
  outbox!: Table<JunkiriEvent, string>;
  meta!: Table<Meta, string>;
  constructor(deviceId: string) {
    super(`junkiri-device-${deviceId}`);
    this.version(1).stores({ events: "id, seq", outbox: "id", meta: "key" });
  }
}

let hub: HubDB | null = null;
export const hubDb = () => (hub ??= new HubDB());

const devices = new Map<string, DeviceDB>();
export const deviceDb = (deviceId: string) => {
  let db = devices.get(deviceId);
  if (!db) {
    db = new DeviceDB(deviceId);
    devices.set(deviceId, db);
  }
  return db;
};

export type Message = { type: "hub-changed"; seq: number } | { type: "reset" } | { type: "device-changed"; deviceId: string };

export function broadcast(msg: Message) {
  const ch = new BroadcastChannel(CHANNEL);
  ch.postMessage(msg);
  ch.close();
}

export function listen(handler: (msg: Message) => void): () => void {
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e: MessageEvent<Message>) => handler(e.data);
  return () => ch.close();
}

// Seeds the fictional Namuna Palika data once. Safe to call from every tab.
export async function ensureSeeded(): Promise<void> {
  const db = hubDb();
  await db.transaction("rw", db.events, db.meta, async () => {
    if (await db.meta.get("seeded")) return;
    const { events } = namuna.buildNamuna();
    await db.events.bulkPut(events);
    const last = events.reduce((m, e) => Math.max(m, e.seq ?? 0), 0);
    await db.meta.bulkPut([{ key: "seeded", value: true }, { key: "nextSeq", value: last + 1 }]);
  });
}

export interface PushResult {
  accepted: { id: string; seq: number }[];
  rejected: { id: string; reason: string }[];
}

// The "server" side of sync: stores each event ID once, in arrival order.
export async function hubPush(events: readonly JunkiriEvent[]): Promise<PushResult> {
  const db = hubDb();
  const result: PushResult = { accepted: [], rejected: [] };
  const receivedAt = new Date().toISOString();
  await db.transaction("rw", db.events, db.meta, async () => {
    let next = Number((await db.meta.get("nextSeq"))?.value ?? 1);
    for (const e of events) {
      const existing = await db.events.get(e.id);
      if (existing) {
        result.accepted.push({ id: e.id, seq: existing.seq! });
        continue;
      }
      if (e.palikaId !== namuna.PALIKA_ID) {
        result.rejected.push({ id: e.id, reason: "unknown palika" });
        continue;
      }
      const stored = { ...e, seq: next, receivedAt } as JunkiriEvent;
      await db.events.put(stored);
      result.accepted.push({ id: e.id, seq: next });
      next += 1;
    }
    await db.meta.put({ key: "nextSeq", value: next });
  });
  if (result.accepted.length) broadcast({ type: "hub-changed", seq: Math.max(...result.accepted.map((a) => a.seq)) });
  return result;
}

// Down-sync, scoped: a phone only receives events for its own wards
// (plus palika-wide events such as stock).
export async function hubPull(cursor: number, wards: readonly number[] | null): Promise<JunkiriEvent[]> {
  const events = await hubDb().events.where("seq").above(cursor).sortBy("seq");
  return wards ? events.filter((e) => e.wardId === null || wards.includes(e.wardId)) : events;
}

export async function hubEvents(): Promise<JunkiriEvent[]> {
  return hubDb().events.orderBy("seq").toArray();
}

export async function resetDemo(deviceIds: readonly string[]): Promise<void> {
  hub?.close();
  hub = null;
  await Dexie.delete("junkiri-hub");
  for (const id of deviceIds) {
    devices.get(id)?.close();
    devices.delete(id);
    await Dexie.delete(`junkiri-device-${id}`);
  }
  broadcast({ type: "reset" });
}
