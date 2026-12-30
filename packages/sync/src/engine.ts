import Dexie, { type Table } from "dexie";
import type { JunkiriEvent } from "@junkiri/core";
import { ApiError, OfflineError, type Api } from "./http";

// The real sync engine. Local first: every action is written to this device's
// log and outbox at once. Sync runs in the background: it sends the outbox,
// then pulls what changed, as often as needed until both are up to date.

interface Meta {
  key: string;
  value: number | string;
}

export interface Rejected {
  id: string;
  reason: string;
  event: JunkiriEvent;
  at: string;
}

class AccountDB extends Dexie {
  events!: Table<JunkiriEvent, string>;
  outbox!: Table<JunkiriEvent, string>;
  rejected!: Table<Rejected, string>;
  meta!: Table<Meta, string>;
  constructor(name: string) {
<<<<<<< HEAD
    super(name);
    this.version(1).stores({ events: "id, seq", outbox: "id", rejected: "id", meta: "key" });
  }
}

=======
    // No auto-open: after sign-out, a late query must fail rather than quietly
    // recreate the deleted database.
    super(name, { autoOpen: false });
    this.version(1).stores({ events: "id, seq", outbox: "id", rejected: "id", meta: "key" });
    // Version 2: copies pulled before the server redacted phone data (forVolunteer)
    // are dropped and pulled again. Records not yet sent stay.
    this.version(2).stores({ events: "id, seq", outbox: "id", rejected: "id", meta: "key" }).upgrade(async (tx) => {
      await tx.table("events").filter((e: JunkiriEvent) => e.seq !== undefined).delete();
      await tx.table("meta").delete("cursor");
    });
  }
}

const dbName = (account: string) => `junkiri.${account}`;
const SIGNED_OUT = "signed-out";

/**
 * Removes everything this account stored on the device, without unlocking it,
 * and tells every open tab of the account to stop. Used when the server says
 * the phone was revoked, and for "use a new code".
 */
export async function wipeAccount(account: string): Promise<void> {
  if (typeof BroadcastChannel !== "undefined") {
    const ch = new BroadcastChannel(dbName(account));
    ch.postMessage(SIGNED_OUT);
    ch.close();
  }
  await Dexie.delete(dbName(account));
}

>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
export interface SyncStatus {
  online: boolean;
  syncing: boolean;
  lastSyncAt: string | null;
  outbox: number;
  rejected: number;
  error: string | null;
  signedOut: boolean;
}

interface SyncResponse {
  accepted: { id: string; seq: number }[];
  rejected: { id: string; reason: string }[];
  events: JunkiriEvent[];
  cursor: number;
  more: boolean;
}

const PUSH_BATCH = 200;
const hasWindow = typeof window !== "undefined";
const browserOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine !== false);

export class SyncEngine {
  readonly db: AccountDB;
  status: SyncStatus = { online: browserOnline(), syncing: false, lastSyncAt: null, outbox: 0, rejected: 0, error: null, signedOut: false };
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private backoff = 0;
  private channel: BroadcastChannel | null = null;
  private started = false;
<<<<<<< HEAD
=======
  // Set once this engine's account was signed out or wiped; late work is skipped.
  private closed = false;
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3

  constructor(
    readonly account: string,
    private token: string,
    private api: Api,
    private opts: { intervalMs?: number; onSignedOut?: () => void } = {},
  ) {
<<<<<<< HEAD
    this.db = new AccountDB(`junkiri.${account}`);
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel(`junkiri.${account}`);
      this.channel.onmessage = () => void this.refresh();
=======
    this.db = new AccountDB(dbName(account));
    // A failed open surfaces on the first query; a sign-out may close it first.
    this.db.open().catch(() => undefined);
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel(dbName(account));
      this.channel.onmessage = (m: MessageEvent) => {
        if (m.data === SIGNED_OUT) this.endedElsewhere();
        else if (!this.closed) void this.refresh().catch(() => undefined);
      };
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(local = true) {
    this.status = { ...this.status };
    for (const fn of this.listeners) fn();
    if (local) this.channel?.postMessage("changed");
  }

  async refresh(): Promise<void> {
<<<<<<< HEAD
    const lastSync = await this.db.meta.get("lastSyncAt");
    this.status.outbox = await this.db.outbox.count();
    this.status.rejected = await this.db.rejected.count();
    this.status.lastSyncAt = lastSync ? String(lastSync.value) : null;
    this.emit(false);
  }

  events(): Promise<JunkiriEvent[]> {
    return this.db.events.toArray();
  }

  rejectedEvents(): Promise<Rejected[]> {
    return this.db.rejected.toArray();
=======
    if (this.closed) return;
    try {
      const lastSync = await this.db.meta.get("lastSyncAt");
      this.status.outbox = await this.db.outbox.count();
      this.status.rejected = await this.db.rejected.count();
      this.status.lastSyncAt = lastSync ? String(lastSync.value) : null;
    } catch (e) {
      // Signed out while reading: the database is gone on purpose.
      if (this.closed) return;
      throw e;
    }
    this.emit(false);
  }

  // An ended engine holds nothing: a late read returns empty instead of failing.
  events(): Promise<JunkiriEvent[]> {
    return this.closed ? Promise.resolve([]) : this.db.events.toArray();
  }

  rejectedEvents(): Promise<Rejected[]> {
    return this.closed ? Promise.resolve([]) : this.db.rejected.toArray();
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
  }

  async dismissRejected(id: string): Promise<void> {
    await this.db.rejected.delete(id);
    await this.refresh();
  }

  // Never waits on the network.
  async append(events: readonly JunkiriEvent[]): Promise<void> {
    await this.db.transaction("rw", this.db.events, this.db.outbox, async () => {
      await this.db.events.bulkPut([...events]);
      await this.db.outbox.bulkPut([...events]);
    });
    await this.refresh();
    this.emit();
    this.syncSoon();
  }

  syncSoon(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), 0);
  }

  // Runs one full sync. If called while a sync runs, one more follows it.
  sync(): Promise<void> {
<<<<<<< HEAD
=======
    if (this.closed) return Promise.resolve();
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.runSync().finally(() => {
      this.running = null;
      if (this.again) {
        this.again = false;
        void this.sync();
      } else this.schedule();
    });
    return this.running;
  }

  private async runSync(): Promise<void> {
    if (this.status.signedOut) return;
    if (!browserOnline()) {
      this.status.online = false;
      this.emit(false);
      return;
    }
    this.status.syncing = true;
    this.emit(false);
    try {
      for (let round = 0; round < 50; round++) {
        const batch = await this.db.outbox.orderBy("id").limit(PUSH_BATCH).toArray();
        const cursor = Number((await this.db.meta.get("cursor"))?.value ?? 0);
        const res = await this.api.post<SyncResponse>("/sync", { cursor, events: batch }, this.token);
        await this.db.transaction("rw", [this.db.events, this.db.outbox, this.db.rejected, this.db.meta], async () => {
          for (const a of res.accepted) {
            const e = await this.db.events.get(a.id);
            if (e) await this.db.events.put({ ...e, seq: a.seq } as JunkiriEvent);
            await this.db.outbox.delete(a.id);
          }
          for (const r of res.rejected) {
            const e = (await this.db.outbox.get(r.id)) ?? (await this.db.events.get(r.id));
            if (e) await this.db.rejected.put({ id: r.id, reason: r.reason, event: e, at: new Date().toISOString() });
            await this.db.outbox.delete(r.id);
            await this.db.events.delete(r.id); // it is not on the shared list
          }
          if (res.events.length) await this.db.events.bulkPut(res.events);
          await this.db.meta.bulkPut([{ key: "cursor", value: res.cursor }, { key: "lastSyncAt", value: new Date().toISOString() }]);
        });
        if (!res.more && batch.length < PUSH_BATCH) break;
      }
      this.status.online = true;
      this.status.error = null;
      this.backoff = 0;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        this.status.signedOut = true;
        this.opts.onSignedOut?.();
      } else if (e instanceof OfflineError) {
        this.status.online = false;
      } else {
        this.status.error = e instanceof Error ? e.message : String(e);
      }
      this.backoff = Math.min(this.backoff + 1, 4);
    } finally {
      this.status.syncing = false;
      await this.refresh();
      this.emit();
    }
  }

  private schedule(): void {
    if (!this.started || this.status.signedOut) return;
    if (this.timer) clearTimeout(this.timer);
    const base = this.opts.intervalMs ?? 8000;
    this.timer = setTimeout(() => void this.sync(), base * 2 ** this.backoff);
  }

  private wake = () => {
    if (hasWindow && document.visibilityState === "hidden") return;
    this.syncSoon();
  };

  private wentOffline = () => {
    this.status.online = false;
    this.emit(false);
  };

  start(): void {
    if (this.started) return;
    this.started = true;
    if (hasWindow) {
      window.addEventListener("online", this.wake);
      window.addEventListener("offline", this.wentOffline);
      window.addEventListener("focus", this.wake);
      document.addEventListener("visibilitychange", this.wake);
    }
<<<<<<< HEAD
    void this.refresh().then(() => this.sync());
=======
    void this.refresh().then(() => this.sync()).catch(() => undefined);
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
  }

  stop(): void {
    this.started = false;
    if (this.timer) clearTimeout(this.timer);
    if (hasWindow) {
      window.removeEventListener("online", this.wake);
      window.removeEventListener("offline", this.wentOffline);
      window.removeEventListener("focus", this.wake);
      document.removeEventListener("visibilitychange", this.wake);
    }
  }

<<<<<<< HEAD
  // Sign-out on a shared computer: nothing of this account stays behind.
  async destroy(): Promise<void> {
    this.stop();
    this.channel?.close();
=======
  // Another tab signed out or wiped this account: stop at once, touch nothing.
  private endedElsewhere(): void {
    if (this.status.signedOut) return;
    this.closed = true;
    this.stop();
    this.channel?.close();
    this.channel = null;
    this.db.close();
    this.status.signedOut = true;
    this.emit(false);
    this.opts.onSignedOut?.();
  }

  // After the server reset its copy (the demo palika only): forget this device's
  // copy and its cursor, but stay signed in and tell no other tab to sign out.
  async forget(): Promise<void> {
    this.closed = true;
    this.stop();
    await this.db.transaction("rw", [this.db.events, this.db.outbox, this.db.rejected, this.db.meta], async () => {
      await Promise.all([this.db.events.clear(), this.db.outbox.clear(), this.db.rejected.clear(), this.db.meta.clear()]);
    });
    this.db.close();
  }

  // Sign-out on a shared computer: nothing of this account stays behind, in any tab.
  async destroy(): Promise<void> {
    this.closed = true;
    this.stop();
    this.channel?.postMessage(SIGNED_OUT);
    this.channel?.close();
    this.channel = null;
>>>>>>> eeea343364ca506bdbfaff21af2a2feee2d1c9b3
    this.db.close();
    await Dexie.delete(this.db.name);
  }
}
