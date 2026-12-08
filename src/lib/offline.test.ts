import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Outbox, compact, isNetworkError, type Op, type OpResult, type Queued } from "./offline";

let n = 0;
const q = (op: Op): Queued => ({ ...op, qid: `q${++n}`, at: n }) as Queued;

describe("isNetworkError", () => {
  it("spots connection problems", () => {
    expect(isNetworkError({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isNetworkError({ message: "Load failed" })).toBe(true);
    expect(isNetworkError({ message: "NetworkError when attempting to fetch resource." })).toBe(true);
    expect(isNetworkError({ message: "new row violates row-level security policy" })).toBe(false);
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError({ message: "anything" }, false)).toBe(true);
  });
});

describe("compact", () => {
  it("merges journal edits for the same day", () => {
    const out = compact([
      q({ kind: "journal", date: "2026-12-08", cols: { content: "a" } }),
      q({ kind: "journal", date: "2026-12-08", cols: { content: "ab", mood: 4 } }),
      q({ kind: "journal", date: "2026-12-09", cols: { content: "x" } }),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ kind: "journal", cols: { content: "ab", mood: 4 } });
  });

  it("folds updates into a waiting insert", () => {
    const out = compact([
      q({ kind: "insert", table: "tasks", rows: [{ id: "t1", title: "A", done: false }] }),
      q({ kind: "update", table: "tasks", id: "t1", cols: { done: true } }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "insert", rows: [{ id: "t1", title: "A", done: true }] });
  });

  it("drops rows inserted and deleted while offline", () => {
    const out = compact([
      q({ kind: "insert", table: "tasks", rows: [{ id: "t1" }, { id: "t2" }] }),
      q({ kind: "update", table: "tasks", id: "t9", cols: { done: true } }),
      q({ kind: "delete", table: "tasks", ids: ["t1", "t9"] }),
    ]);
    expect(out).toEqual([
      expect.objectContaining({ kind: "insert", rows: [{ id: "t2" }] }),
      expect.objectContaining({ kind: "update", id: "t9" }),
      expect.objectContaining({ kind: "delete", ids: ["t9"] }),
    ]);
  });

  it("merges consecutive updates of one row but keeps order otherwise", () => {
    const out = compact([
      q({ kind: "update", table: "tasks", id: "a", cols: { title: "x" } }),
      q({ kind: "update", table: "tasks", id: "a", cols: { done: true } }),
      q({ kind: "update", table: "log_entries", id: "b", cols: { content: "y" } }),
      q({ kind: "update", table: "tasks", id: "a", cols: { title: "z" } }),
    ]);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ id: "a", cols: { title: "x", done: true } });
    expect(out[2]).toMatchObject({ id: "a", cols: { title: "z" } });
  });
});

describe("Outbox", () => {
  let online = true;
  beforeEach(() => {
    online = true;
    vi.stubGlobal("navigator", {
      get onLine() {
        return online;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends changes in order when online", async () => {
    const sent: string[] = [];
    const box = new Outbox("u1", async (op) => (sent.push(op.kind), { error: null }), () => {});
    const a = box.run({ kind: "update", table: "tasks", id: "1", cols: { done: true } });
    const b = box.run({ kind: "delete", table: "tasks", ids: ["2"] });
    expect(await a).toEqual({ error: null });
    expect(await b).toEqual({ error: null });
    expect(sent).toEqual(["update", "delete"]);
    expect(box.snapshot.pending).toBe(0);
  });

  it("parks changes offline and syncs them when back online", async () => {
    online = false;
    const exec = vi.fn(async (): Promise<OpResult> => ({ error: null }));
    const settled = vi.fn();
    const box = new Outbox("u1", exec, settled);
    const res = await box.run({ kind: "journal", date: "2026-12-08", cols: { content: "hi" } });
    expect(res).toEqual({ error: null, queued: true });
    expect(exec).not.toHaveBeenCalled();
    expect(box.snapshot).toMatchObject({ online: false, pending: 1 });

    online = true;
    box.setOnline(true);
    await vi.waitFor(() => expect(box.snapshot.pending).toBe(0));
    expect(exec).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledWith({ saved: 1, refused: [] });
  });

  it("keeps a change when the connection drops while sending", async () => {
    let fail = true;
    const exec = vi.fn(async (): Promise<OpResult> => (fail ? { error: { message: "TypeError: Failed to fetch" } } : { error: null }));
    const box = new Outbox("u1", exec, () => {});
    const res = await box.run({ kind: "update", table: "tasks", id: "1", cols: { done: true } });
    expect(res).toEqual({ error: null, queued: true });
    expect(box.snapshot.pending).toBe(1);
    fail = false;
    await box.flush();
    expect(box.snapshot.pending).toBe(0);
    box.dispose();
  });

  it("reports a refused change to the caller", async () => {
    const box = new Outbox("u1", async () => ({ error: { message: "violates row-level security" } }), () => {});
    const res = await box.run({ kind: "update", table: "tasks", id: "1", cols: { done: true } });
    expect(res.error?.message).toMatch(/row-level/);
    expect(box.snapshot).toMatchObject({ pending: 0, failed: 1 });
  });
});
