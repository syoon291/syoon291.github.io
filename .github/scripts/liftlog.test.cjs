// Drive the shipped UI event handlers with synthetic storage. No site or browser profile needed.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const Lift = require("../../workout/core.js");
const app = readFileSync(require.resolve("../../workout/app.js"), "utf8");

function openLog(store = { raw: null }) {
  const events = {}, alerts = [], lifecycle = new Map();
  const el = () => ({
    style: {}, isConnected: true, setAttribute() {}, scrollIntoView() {}, prepend() {}, append() {},
    setCustomValidity(message) { this.message = message; }, reportValidity() { alerts.push(this.message); },
    addEventListener(type, handler) { events[type] = handler; },
    querySelector() { return null; },
  });
  const view = el(), timer = el(), warning = el(), main = el();
  const document = {
    ...el(), body: { classList: { add() {} } },
    createElement: tag => tag === "p" ? warning : el(),
    querySelector: s => s === "#view" ? view : s === "#timer" ? timer : s === "main" ? main : el(),
    querySelectorAll: () => [],
  };
  const localStorage = {
    getItem(key) {
      assert.equal(key, "liftlog.v1");
      if (store.unavailable) throw new Error("unavailable");
      return store.raw;
    },
    setItem(key, text) {
      assert.equal(key, "liftlog.v1");
      if (store.full) throw new Error("storage full");
      store.beforeWrite?.();
      store.raw = text;
    },
  };
  const sessionStorage = {
    getItem: () => store.pending ?? null,
    setItem(key, text) { store.pending = text; },
    removeItem() { delete store.pending; },
  };
  const window = {
    Lift, indexedDB: store.locks?.indexedDB, addEventListener(type, fn) { lifecycle.set(type, fn); },
    removeEventListener(type) { lifecycle.delete(type); },
  };
  runInNewContext(app, {
    document, window, navigator: { locks: store.locks }, localStorage, sessionStorage, alert: message => alerts.push(message),
    confirm: () => !store.cancel, structuredClone, clearInterval() {}, setInterval() {},
    crypto: require("node:crypto").webcrypto, TextEncoder, AbortSignal,
  });
  const click = (act, data = {}) => {
    const target = { dataset: { act, ...data }, closest: s => s.includes("button") ? target : null };
    events.click({ target });
  };
  function input(f, value) {
    events.input({ target: { ...el(), dataset: { f }, value, closest: () => ({ dataset: { entry: "0", set: "0" } }) } });
  }
  async function restore(data) {
    const target = {
      dataset: { act: "restore" }, hasAttribute: () => false, value: "backup.json",
      files: [{ text: async () => JSON.stringify(data) }],
    };
    events.change({ target });
    await new Promise(resolve => setImmediate(resolve));
    return target.value;
  }
  function start() {
    click("use-plan");
    click("start", { day: "0" });
    input("w", "100");
    input("reps", "8");
  }
  return { click, input, start, restore, store, warning, alerts, view, main, lifecycle, state: () => JSON.parse(store.raw) };
}

test("a resumed workout keeps its units until saved", () => {
  const log = openLog();
  log.start();
  const next = openLog(log.store);
  next.click(null, { tab: "data" });
  next.click(null, { form: "unit", val: "lb" });
  next.click(null, { tab: "train" });
  next.click("finish");
  assert.equal(next.state().sessions[0].sets[0].w, 100);
  next.click(null, { form: "unit", val: "lb" });
  assert.equal(next.state().unit, "lb");
  assert.equal(next.state().sessions[0].sets[0].w, 100);
});

test("a failed Finish keeps the draft and allows one clean retry", () => {
  const log = openLog();
  log.start();
  log.store.full = true;
  log.click("finish");
  assert.equal(log.state().sessions.length, 0);
  assert.equal(log.warning.hidden, false);
  assert.doesNotMatch(log.view.innerHTML, /Session saved/i);
  log.store.full = false;
  log.click("finish");
  assert.equal(log.state().draft, null);
  assert.equal(log.state().sessions.length, 1);
  assert.equal(log.warning.hidden, true);
});

for (const action of ["wipe", "delete-session", "demo"]) {
  test("a failed " + action + " cannot take effect on a later edit", () => {
    const log = openLog();
    log.start();
    log.click("finish");
    const { sessions } = log.state();
    log.store.full = true;
    log.click(action, { id: sessions[0].id });
    log.store.full = false;
    log.click(null, { form: "unit", val: "lb" });
    assert.equal(log.state().unit, "lb");
    assert.deepEqual(log.state().sessions, sessions);
  });
}

test("an older tab cannot replace a newer record", () => {
  const log = openLog();
  log.start();
  const older = openLog(log.store);
  log.input("w", "105");
  const updated = log.store.raw;
  older.click("finish");
  assert.equal(log.store.raw, updated);
  assert.equal(older.warning.hidden, false);
});

function lockManager() {
  const names = [];
  let queue = Promise.resolve(), stamp;
  // Shared across tabs, even when their cached localStorage snapshots disagree.
  const indexedDB = {
    open(name) {
      assert.equal(name, "liftlog-revisions");
      const req = { result: {
        close() {},
        transaction(table, mode) {
          assert.equal(table, "edits");
          let aborted = false, pending = stamp, write;
          const tx = {
            abort() { aborted = true; },
            objectStore() {
              return {
                get(key) {
                  assert.equal(key, "liftlog.v1");
                  const get = { result: stamp };
                  queueMicrotask(() => {
                    get.onsuccess();
                    if (aborted || indexedDB.abort) return tx.onabort();
                    write?.onsuccess?.();
                    if (aborted || (write && indexedDB.abortAfterPut)) return tx.onabort();
                    stamp = pending;
                    tx.oncomplete();
                  });
                  return get;
                },
                delete(key) {
                  assert.equal(mode, "readwrite");
                  assert.equal(key, "liftlog.v1");
                  pending = undefined;
                },
                put(value, key) {
                  assert.equal(mode, "readwrite");
                  assert.equal(key, "liftlog.v1");
                  assert.match(value, /^[a-f0-9]{64}$/, "only the snapshot fingerprint is stored");
                  pending = value;
                  write = {};
                  return write;
                },
              };
            },
          };
          return tx;
        },
      } };
      queueMicrotask(() => indexedDB.denied ? req.onerror() : req.onsuccess());
      return req;
    },
  };
  return {
    names, indexedDB,
    idle: () => queue,
    request(name, options, fn) {
      assert.equal(name, "liftlog.v1");
      names.push(name);
      const run = queue.then(() => fn({ name }));
      queue = run.catch(() => {});
      return run;
    },
  };
}

test("overlapping edits wait for Finish and compare inside the same lock", async () => {
  const seed = openLog();
  seed.start();
  const store = seed.store;
  store.locks = lockManager();
  const finisher = openLog(store), editor = openLog(store);
  await store.locks.idle();
  store.locks.names.length = 0;
  // A second tab starts writing between the first tab's read and setItem.
  store.beforeWrite = () => {
    delete store.beforeWrite;
    editor.input("w", "101");
  };
  finisher.click("finish");
  await store.locks.idle();
  await store.locks.idle();
  assert.equal(finisher.state().sessions.length, 1);
  assert.equal(finisher.state().draft, null);
  assert.match(editor.warning.textContent, /changed/);
  assert.deepEqual(store.locks.names, ["liftlog.v1", "liftlog.v1"]);
});

test("a denied lock never falls back to writing without a lock", async () => {
  const seed = openLog();
  seed.start();
  const before = seed.store.raw;
  seed.store.locks = lockManager();
  const log = openLog(seed.store);
  await seed.store.locks.idle();
  seed.store.locks.request = async () => { throw new Error("Unavailable"); };
  log.click("finish");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(log.store.raw, before);
  assert.equal(log.warning.hidden, false);
  assert.doesNotMatch(log.view.innerHTML, /Session saved/i);
});

test("an interrupted unit choice survives an immediate reload in the same tab", async () => {
  const store = { raw: null, locks: lockManager() };
  const log = openLog(store);
  await store.locks.idle();
  store.locks.request = () => new Promise(() => {});
  log.click(null, { form: "unit", val: "lb" });
  assert.ok(!log.main.inert, "a slow live save must not block navigation and backup");
  assert.equal(store.raw, null);
  assert.ok(log.lifecycle.has("beforeunload"));
  log.lifecycle.get("pagehide")?.({});
  delete store.locks;
  const resumed = openLog(store);
  assert.equal(resumed.state().unit, "lb");
  assert.equal(store.pending, undefined);
  assert.equal(resumed.lifecycle.has("beforeunload"), false);
  resumed.start();
  resumed.click("finish");
  assert.equal(resumed.state().sessions[0].sets[0].w, 45.36);
});

// Each tab sees its own cached copy of localStorage until the browser delivers
// the other tab's storage event. Model that delay even after the lock is free.
test("a delayed storage event cannot let a second tab erase a finished session", async () => {
  const seed = openLog();
  seed.start();
  const locks = lockManager();
  const a = openLog({ raw: seed.store.raw, locks });
  const b = openLog({ raw: seed.store.raw, locks });
  await locks.idle();
  a.click("finish");
  b.input("reps", "9");
  await locks.idle();
  assert.equal(a.state().sessions.length, 1);
  assert.equal(b.store.raw, seed.store.raw);
  assert.match(b.warning.textContent, /changed/);
  const freshTab = openLog({ raw: a.store.raw, locks });
  await locks.idle();
  freshTab.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  assert.equal(freshTab.state().unit, "lb", "an up-to-date tab can continue editing");
  assert.equal(freshTab.state().sessions.length, 1);
  a.lifecycle.get("pagehide")({});
  freshTab.lifecycle.get("pagehide")({});
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(locks.names.every(name => name === "liftlog.v1"));
});

test("closing the writer cannot let a delayed tab erase the saved workout", async () => {
  const seed = openLog();
  seed.start();
  const locks = lockManager();
  const a = openLog({ raw: seed.store.raw, locks }), b = openLog({ raw: seed.store.raw, locks });
  await locks.idle();
  a.click("finish");
  await locks.idle();
  a.lifecycle.get("pagehide")({});
  await new Promise(resolve => setImmediate(resolve));
  b.input("reps", "9");
  await locks.idle();
  assert.equal(a.state().sessions.length, 1);
  assert.equal(b.store.raw, seed.store.raw);
  assert.match(b.warning.textContent, /changed/);
});

test("reload can complete the exact live edit reserved just before the page closed", async () => {
  const locks = lockManager(), a = openLog({ raw: null, locks });
  await locks.idle();
  a.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  // The fingerprint committed, but closing the page interrupted setItem.
  const b = openLog({ raw: null, locks, pending: JSON.stringify({ base: null, edit: a.state() }) });
  await locks.idle();
  assert.equal(b.state()?.unit, "lb");
  assert.equal(b.warning.hidden, true);
  assert.equal(b.store.pending, undefined);
});

for (const resume of [false, true]) {
  test("opening with a busy lock allows reading but still queues " + (resume ? "a resumed edit" : "a new edit"), async () => {
    const locks = lockManager(), request = locks.request;
    const store = { raw: null, locks };
    if (resume) {
      const seed = openLog();
      seed.click(null, { form: "unit", val: "lb" });
      store.pending = JSON.stringify({ base: null, edit: seed.state() });
    }
    let release, queued;
    const busy = new Promise(resolve => { release = resolve; });
    locks.request = (name, options, fn) => options.ifAvailable
      ? request(name, options, () => fn(null))
      : (queued = busy.then(() => request(name, options, fn)));
    const log = openLog(store);
    await locks.idle();
    assert.match(log.view.innerHTML || "", /data-act="use-plan"/);
    if (!resume) log.click(null, { form: "unit", val: "lb" });
    assert.equal(store.raw, null);
    assert.ok(log.lifecycle.has("beforeunload"));
    release();
    await queued;
    assert.equal(log.state().unit, "lb");
    assert.equal(log.lifecycle.has("beforeunload"), false);
  });
}

for (const pending of [false, true]) {
  test("a tab opened after Finish cannot pair stale text with a new revision" + (pending ? " on reload" : ""), async () => {
    const seed = openLog();
    seed.start();
    const locks = lockManager(), a = openLog({ raw: seed.store.raw, locks });
    await locks.idle();
    a.click("finish");
    await locks.idle();
    a.lifecycle.get("pagehide")({});
    const late = { raw: seed.store.raw, locks };
    if (pending) {
      const edit = seed.state();
      edit.draft.entries[0].sets[0].reps = "9";
      late.pending = JSON.stringify({ base: late.raw, edit });
    }
    const b = openLog(late);
    await locks.idle();
    assert.equal(a.state().sessions.length, 1);
    assert.equal(b.warning.hidden, false, "detect the mismatch before enabling edits");
    assert.match(b.view.innerHTML, /Reload/);
    assert.doesNotMatch(b.view.innerHTML, /data-act="finish"/);
    assert.equal(late.raw, seed.store.raw);
    late.raw = a.store.raw;
    const reloaded = openLog(late);
    await locks.idle();
    assert.equal(reloaded.warning.hidden, true);
    assert.equal(reloaded.state().sessions.length, 1);
    assert.equal(reloaded.state().draft, null);
    assert.equal(late.pending, undefined);
  });
}

test("resolving a stale snapshot requires confirmation and checks for more recent edits", async () => {
  const locks = lockManager(), a = openLog({ raw: null, locks });
  await locks.idle();
  a.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  const b = openLog({ raw: null, locks, cancel: true });
  await locks.idle();
  assert.match(b.view.innerHTML, /Start an empty log/);
  b.click("accept-copy");
  await locks.idle();
  assert.equal(b.store.raw, null);
  a.click("use-plan");
  await locks.idle();
  b.store.cancel = false;
  b.click("accept-copy");
  await locks.idle();
  assert.equal(b.store.raw, null);
  assert.match(b.warning.textContent, /changed/);
  const c = openLog(b.store);
  await locks.idle();
  c.click("accept-copy");
  await locks.idle();
  assert.equal(c.state().unit, "kg");
  assert.equal(c.warning.hidden, true);
  assert.doesNotMatch(c.view.innerHTML, /Check the latest copy/);
});

test("a failed write rolls back its fingerprint before a fresh tab retries", async () => {
  const locks = lockManager(), store = { raw: null, locks };
  const a = openLog(store);
  await locks.idle();
  a.click("use-plan");
  await locks.idle();
  store.full = true;
  a.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  assert.equal(a.warning.hidden, false);
  store.full = false;
  const b = openLog(store);
  await locks.idle();
  assert.equal(b.warning.hidden, true);
  assert.equal(b.state().unit, "kg");
  b.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  assert.equal(b.state().unit, "lb");
});

test("closing the latest writer does not let an older tab block a fresh one", async () => {
  const locks = lockManager(), store = { raw: null, locks };
  const older = openLog(store);
  await locks.idle();
  older.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  const newer = openLog(store);
  await locks.idle();
  newer.click(null, { form: "unit", val: "kg" });
  await locks.idle();
  newer.lifecycle.get("pagehide")({});
  await new Promise(resolve => setImmediate(resolve));
  const fresh = openLog(store);
  await locks.idle();
  fresh.click(null, { form: "unit", val: "lb" });
  await locks.idle();
  assert.equal(fresh.warning.hidden, true);
  assert.equal(fresh.state().unit, "lb");
});

test("an aborted commit after put succeeds cannot apply an erase", async () => {
  const seed = openLog();
  seed.start();
  seed.click("finish");
  const store = seed.store, saved = store.raw;
  const locks = store.locks = lockManager();
  const log = openLog(store);
  await locks.idle();
  locks.indexedDB.abortAfterPut = true;
  log.click("wipe");
  await locks.idle();
  assert.equal(log.warning.hidden, false);
  assert.equal(store.raw, saved);
  locks.indexedDB.abortAfterPut = false;
  const reopened = openLog(store);
  await locks.idle();
  assert.equal(reopened.state().sessions.length, 1);
  assert.equal(reopened.warning.hidden, true);
});

test("a failed revision transaction blocks the write and still permits retry", async () => {
  const locks = lockManager(), log = openLog({ raw: null, locks });
  await locks.idle();
  locks.indexedDB.abort = true;
  log.click("use-plan");
  await locks.idle();
  assert.equal(log.warning.hidden, false);
  assert.equal(log.store.raw, null);
  locks.indexedDB.abort = false;
  log.store.full = true;
  log.click("use-plan");
  await locks.idle();
  assert.equal(log.store.raw, null);
  log.store.full = false;
  log.click("use-plan");
  await locks.idle();
  assert.ok(log.state().plan);
  assert.equal(log.warning.hidden, true);
});

test("blocked revision storage preserves the original and offers a download", async () => {
  const seed = openLog();
  seed.start();
  const locks = lockManager();
  locks.indexedDB.denied = true;
  const log = openLog({ raw: seed.store.raw, locks });
  await locks.idle();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(log.warning.hidden, false);
  assert.match(log.view.innerHTML, /Download original/);
  assert.match(log.view.innerHTML, /Reload/);
  log.click("finish");
  assert.equal(log.store.raw, seed.store.raw);
});

test("leaving during an uncommitted replacement never creates a live edit", async () => {
  const store = { raw: null, locks: lockManager() };
  const log = openLog(store);
  await store.locks.idle();
  store.locks.request = () => new Promise(() => {});
  log.click("use-plan");
  log.lifecycle.get("pagehide")({});
  assert.equal(store.pending, undefined);
});

test("an interrupted edit never replaces a newer saved session on reload", async () => {
  const seed = openLog();
  seed.start();
  const store = seed.store;
  store.locks = lockManager();
  const editing = openLog(store);
  await store.locks.idle();
  store.locks.request = () => new Promise(() => {});
  editing.input("reps", "12");
  editing.lifecycle.get("pagehide")?.({});
  assert.ok(store.pending);
  delete store.locks;
  seed.click("finish");
  const saved = store.raw;
  openLog(store);
  assert.equal(store.raw, saved);
  assert.equal(store.pending, undefined);
});

test("warn on leaving a failed autosave only until the next successful save", () => {
  const log = openLog();
  log.start();
  log.store.full = true;
  log.input("reps", "12");
  assert.ok(log.lifecycle.has("beforeunload"));
  log.store.full = false;
  log.input("reps", "13");
  assert.equal(log.lifecycle.has("beforeunload"), false);
});

test("a checked set with cleared reps cannot disappear from the finished session", () => {
  const seed = openLog();
  seed.start();
  const data = seed.state();
  data.draft.entries[0].sets[1].done = true;
  const log = openLog({ raw: JSON.stringify(data) });
  log.click("finish");
  assert.equal(log.state().sessions.length, 0);
  assert.equal(log.state().draft.entries[0].sets[1].done, true);
  assert.match(log.alerts[0], /reps/);
});

test("a partial file cannot replace a log or masquerade as an empty backup", async () => {
  const log = openLog();
  log.start();
  log.click("finish");
  const before = log.store.raw;
  for (const key of ["unit", "plan", "next", "draft", "form", "focus"]) {
    const damaged = JSON.parse(before);
    delete damaged[key];
    await log.restore(damaged);
    assert.equal(log.store.raw, before, "missing " + key);
  }
  await log.restore({ v: 1, sessions: [] });
  assert.equal(log.store.raw, before);
  assert.equal(log.alerts.length, 7);
});

test("sample data and plan replacement respect cancellation with an unfinished workout", () => {
  const log = openLog();
  log.start();
  log.store.cancel = true;
  const before = log.store.raw;
  log.click("demo");
  log.click("use-plan");
  assert.equal(log.store.raw, before);
});

test("restore validates before replacement and can retry the same file", async () => {
  const log = openLog();
  log.start();
  log.click("finish");
  const valid = log.state();
  const invalid = structuredClone(valid);
  invalid.sessions[0].sets[0].exId = "unknown";
  const before = log.store.raw;
  assert.equal(await log.restore(invalid), "");
  assert.equal(log.store.raw, before);
  assert.equal(log.alerts.length, 1);
  log.click("wipe");
  assert.equal(await log.restore(valid), "");
  assert.deepEqual(log.state(), valid);
});

test("a cancelled or failed restore leaves the original draft usable", async () => {
  const log = openLog();
  log.start();
  const backup = { ...log.state(), draft: null };
  const before = log.store.raw;
  log.store.cancel = true;
  await log.restore(backup);
  assert.equal(log.store.raw, before);
  log.store.cancel = false;
  log.store.full = true;
  await log.restore(backup);
  log.store.full = false;
  log.input("reps", "9");
  assert.equal(log.state().draft.entries[0].sets[0].reps, "9");
});

test("decimal commas survive a reload without multiplying the weight", () => {
  const log = openLog();
  log.start();
  log.input("w", "42,5");
  const reloaded = openLog(log.store);
  reloaded.click("finish");
  assert.equal(reloaded.state().sessions[0].sets[0].w, 42.5);
});

for (const [field, value] of [["w", "10..5"], ["w", "-5"], ["reps", "5.5"], ["rir", "1x"]]) {
  test("Finish asks for a correction instead of guessing " + field + " from " + value, () => {
    const log = openLog();
    log.start();
    log.input(field, value);
    log.click("finish");
    assert.equal(log.alerts.length, 1);
    assert.equal(log.state().sessions.length, 0);
    assert.equal(log.state().draft.entries[0].sets[0][field], value);
    log.input(field, "5");
    log.click("finish");
    assert.equal(log.state().sessions[0].sets[0][field], 5);
  });
}

test("a damaged local copy is kept and can be replaced only by a confirmed valid restore", async () => {
  const good = openLog();
  good.start();
  good.click("finish");
  const backup = good.state();
  for (const raw of ["{", '{"v":1,"plan":{}}', JSON.stringify({ ...backup, draft: { entries: [] } })]) {
    const log = openLog({ raw });
    assert.match(log.view.innerHTML, /download original/i);
    log.click(null, { form: "unit", val: "lb" });
    assert.equal(log.store.raw, raw);
    log.store.cancel = true;
    await log.restore(backup);
    assert.equal(log.store.raw, raw);
    log.store.cancel = false;
    await log.restore(backup);
    assert.deepEqual(log.state(), backup);
  }
});

test("a blocked read is visible at launch and cannot replace a hidden log", () => {
  const log = openLog({ raw: "original", unavailable: true });
  assert.equal(log.warning.hidden, false);
  assert.match(log.warning.textContent, /storage/i);
  log.store.unavailable = false;
  log.click("use-plan");
  assert.equal(log.store.raw, "original");
});

test("impossible sets and incomplete plans cannot replace a healthy log", async () => {
  const log = openLog();
  log.start();
  log.click("finish");
  const before = log.store.raw;
  for (const change of [
    d => { d.sessions[0].day = " =1+1"; },
    d => { d.sessions[0].date = "+2025-01-01"; },
    d => { d.plan.schedule[0].name = "@SUM(1)"; },
    d => { d.sessions[0].sets[0].reps = 0; },
    d => { d.sessions[0].sets[0].w = -1; },
    d => { d.sessions[0].sets = []; },
    d => { d.plan.schedule[0].slots = []; },
    d => { d.plan.schedule[0].slots[0].sets = 1e12; },
    d => { d.plan.schedule[0].slots[0].lo = -1; },
    d => { d.sessions.push(d.sessions[0]); },
  ]) {
    const damaged = JSON.parse(before);
    change(damaged);
    await log.restore(damaged);
    assert.equal(log.store.raw, before);
  }
});

test("every plan setting combination produces compatible backup and draft data", async () => {
  const log = openLog();
  log.start();
  for (const goal of ["general", "strength", "hypertrophy"]) {
    for (const equip of ["gym", "db", "bw"]) {
      for (const level of ["beginner", "intermediate", "advanced"]) {
        for (const days of [2, 3, 4, 5, 6]) {
          const form = { goal, equip, level, days };
          const state = { ...log.state(), draft: null, form, plan: Lift.generatePlan(form) };
          await log.restore(state);
          assert.deepEqual(log.state(), state);
          log.click("start", { day: "0" });
          assert.match(openLog(log.store).view.innerHTML, /data-act="finish"/);
        }
      }
    }
  }
});
