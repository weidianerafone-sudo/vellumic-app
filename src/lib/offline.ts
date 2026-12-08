/**
 * Offline mode.
 *
 * 1. Outbox: every change to tasks, logs, archive items and the journal goes through one
 *    ordered queue that is saved in this browser. Online, a change is sent at once; without
 *    a connection it waits and is sent automatically when the connection is back.
 * 2. Snapshot: the last loaded data is kept in this browser, so the app opens offline.
 *
 * Both are per user and are wiped when signing out.
 */

export type EventTable = "tasks" | "log_entries" | "archive_items";
type Cols = Record<string, unknown>;

export type Op =
  /** New row with an id made in the browser (so later changes can point to it right away). */
  | { kind: "insert"; table: EventTable; rows: Cols[] }
  | { kind: "update"; table: EventTable; id: string; cols: Cols }
  /** This and every later copy of a repeating task. */
  | { kind: "update-series"; seriesId: string; fromDate: string; cols: Cols }
  | { kind: "delete"; table: EventTable; ids: string[] }
  /** Journal day (one row per user and date). */
  | { kind: "journal"; date: string; cols: Cols };

export type Queued = Op & { qid: string; at: number };
export type OpResult = { error: { message: string; code?: string } | null; data?: Cols[] | null; queued?: boolean };
export type SyncState = { online: boolean; pending: number; syncing: boolean; failed: number };

// ---------- pure helpers (tested) ----------

/** True when an error means "no connection", not "the server said no". */
export function isNetworkError(err: { message?: string } | null | undefined, online = true): boolean {
  if (!online) return true;
  if (!err?.message) return false;
  return /failed to fetch|networkerror|network error|load failed|network request failed|fetch failed|err_internet_disconnected|timed? ?out/i.test(err.message);
}

/**
 * Shrink a queue without changing the result:
 * - journal changes for the same day merge (typing makes many),
 * - updates to a row that is still waiting to be inserted fold into the insert,
 * - consecutive updates to the same row merge,
 * - a row inserted and deleted while offline disappears completely.
 */
export function compact(queue: Queued[]): Queued[] {
  const out: Queued[] = [];
  for (const op of queue) {
    if (op.kind === "journal") {
      const prev = out.findLast((x) => x.kind === "journal" && x.date === op.date);
      // Only merge with the most recent journal op for that day if nothing else touches the journal in between.
      if (prev && prev.kind === "journal" && out.at(-1) === prev) {
        prev.cols = { ...prev.cols, ...op.cols };
        continue;
      }
    }
    if (op.kind === "update") {
      const ins = out.find((x) => x.kind === "insert" && x.table === op.table && x.rows.some((r) => r.id === op.id));
      if (ins && ins.kind === "insert") {
        ins.rows = ins.rows.map((r) => (r.id === op.id ? { ...r, ...op.cols } : r));
        continue;
      }
      const last = out.at(-1);
      if (last && last.kind === "update" && last.table === op.table && last.id === op.id) {
        last.cols = { ...last.cols, ...op.cols };
        continue;
      }
    }
    if (op.kind === "delete") {
      let ids = op.ids;
      for (const x of out) {
        if (x.kind !== "insert" || x.table !== op.table) continue;
        const gone = x.rows.filter((r) => ids.includes(r.id as string)).map((r) => r.id as string);
        if (!gone.length) continue;
        x.rows = x.rows.filter((r) => !gone.includes(r.id as string));
        ids = ids.filter((id) => !gone.includes(id));
      }
      // Drop updates to rows that never reached the server.
      const dropped = op.ids.filter((id) => !ids.includes(id));
      for (let i = out.length - 1; i >= 0; i--) {
        const x = out[i];
        if ((x.kind === "insert" && x.rows.length === 0) || (x.kind === "update" && x.table === op.table && dropped.includes(x.id))) out.splice(i, 1);
      }
      if (!ids.length) continue;
      out.push({ ...op, ids });
      continue;
    }
    out.push({ ...op } as Queued);
  }
  return out;
}

// ---------- storage ----------

const outboxKey = (uid: string) => `vellumic-outbox:${uid}`;
const cacheKey = (uid: string) => `vellumic-cache:${uid}`;
const LAST_USER = "vellumic-last-user";

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // full or private mode: offline copy just isn't kept
  }
}

export type Snapshot<E, J> = { savedAt: number; events: E[]; journal: J };
export type LastUser = { id: string; email: string; name: string };

export const readSnapshot = <E, J>(uid: string) => readJson<Snapshot<E, J>>(cacheKey(uid));
export const writeSnapshot = <E, J>(uid: string, events: E[], journal: J) =>
  writeJson(cacheKey(uid), { savedAt: Date.now(), events, journal } satisfies Snapshot<E, J>);
export const readLastUser = () => readJson<LastUser>(LAST_USER);
export const writeLastUser = (u: LastUser) => writeJson(LAST_USER, u);

/** Remove every offline copy and waiting change from this browser (sign out, account deleted). */
export function clearOfflineData() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("vellumic-outbox:") || k.startsWith("vellumic-cache:") || k === LAST_USER)) localStorage.removeItem(k);
    }
  } catch {
    /* nothing stored */
  }
}

// ---------- the outbox ----------

type Exec = (op: Op) => Promise<OpResult>;

/**
 * One ordered queue per signed-in user. `run(op)` resolves when the change is saved,
 * refused by the server, or parked until the connection is back (`queued: true`).
 */
export class Outbox {
  private queue: Queued[];
  private waiters = new Map<string, (r: OpResult) => void>();
  private busy = false;
  private failed = 0;
  /** Changes that waited for a connection (nobody is awaiting them any more). */
  private parked = new Set<string>();
  private listeners = new Set<() => void>();
  private state: SyncState;
  private retry: ReturnType<typeof setInterval> | null = null;

  constructor(
    private uid: string,
    private exec: Exec,
    /** Called after changes that waited offline were saved, or one was refused. */
    private onSettled: (info: { saved: number; refused: { message: string }[] }) => void,
  ) {
    this.queue = readJson<Queued[]>(outboxKey(uid)) ?? [];
    this.queue.forEach((q) => this.parked.add(q.qid));
    this.state = { online: navigator.onLine, pending: this.queue.length, syncing: false, failed: 0 };
  }

  get snapshot(): SyncState {
    return this.state;
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  private emit(patch: Partial<SyncState> = {}) {
    this.state = { ...this.state, pending: this.queue.length, failed: this.failed, ...patch };
    this.listeners.forEach((l) => l());
  }
  private save() {
    writeJson(outboxKey(this.uid), this.queue);
  }

  run(op: Op): Promise<OpResult> {
    const q = { ...op, qid: crypto.randomUUID(), at: Date.now() } as Queued;
    const done = new Promise<OpResult>((resolve) => this.waiters.set(q.qid, resolve));
    this.queue.push(q);
    // Squash the queue (never the first item while it is being sent).
    this.queue = this.busy ? [this.queue[0], ...compact(this.queue.slice(1))] : compact(this.queue);
    this.save();
    this.emit();
    // An op that was merged into an earlier one resolves when that one does.
    if (!this.queue.some((x) => x.qid === q.qid)) {
      const into = this.queue.at(-1);
      const resolve = this.waiters.get(q.qid)!;
      this.waiters.delete(q.qid);
      if (into && this.waiters.has(into.qid)) {
        const prev = this.waiters.get(into.qid)!;
        this.waiters.set(into.qid, (r) => (prev(r), resolve(r)));
      } else resolve({ error: null, queued: !this.state.online });
    }
    void this.flush();
    return done;
  }

  setOnline(online: boolean) {
    this.emit({ online });
    if (online) void this.flush();
  }

  async flush() {
    if (this.busy || !this.queue.length) return;
    if (!navigator.onLine) {
      this.parkAll();
      return this.emit({ online: false });
    }
    this.busy = true;
    let saved = 0;
    const refused: { message: string }[] = [];
    this.emit({ syncing: true });
    while (this.queue.length) {
      const op = this.queue[0];
      const res = await this.exec(op);
      if (res.error && isNetworkError(res.error, navigator.onLine)) {
        this.parkAll();
        this.startRetry();
        this.busy = false;
        return this.emit({ syncing: false, online: navigator.onLine });
      }
      this.queue.shift();
      this.save();
      const wasParked = this.parked.delete(op.qid);
      if (res.error) {
        this.failed++;
        // Someone still awaiting the change shows its own error; parked ones are reported here.
        if (wasParked) refused.push(res.error);
      } else if (wasParked) saved++;
      const w = this.waiters.get(op.qid);
      this.waiters.delete(op.qid);
      w?.(res);
      this.emit();
    }
    this.busy = false;
    this.stopRetry();
    this.emit({ syncing: false, online: true });
    if (saved || refused.length) this.onSettled({ saved, refused });
  }

  /** Tell everyone waiting that their change is safe in the queue. */
  private parkAll() {
    for (const q of this.queue) {
      const w = this.waiters.get(q.qid);
      this.parked.add(q.qid);
      if (!w) continue;
      this.waiters.delete(q.qid);
      w({ error: null, queued: true });
    }
  }
  private startRetry() {
    this.retry ??= setInterval(() => void this.flush(), 20_000);
  }
  private stopRetry() {
    if (this.retry) clearInterval(this.retry);
    this.retry = null;
  }
  dispose() {
    this.stopRetry();
    this.listeners.clear();
  }
}
