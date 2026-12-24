/* Tests for the passenger counts, the return estimate and the report totals.
   Run with:  npm test   (Node 18 or newer; first time: npm install) */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp, seeded} = require("./load-app.js");

const A = loadApp();
const DATE = "2026-11-20";
const at = hm => A.hmToMs(DATE, hm);            // a time on the test day, in the app's own clock
const day = (o = {}) => Object.assign({id: "d1", port: "Kotor", date: DATE, total: 4000, lastTender: "17:00", status: "closed"}, o);
let n = 0;
const ev = (type, unit, hm, extra = {}) => Object.assign({id: "e" + (++n), c: n, type, unit, t: at(hm)}, extra);
const plain = o => JSON.parse(JSON.stringify(o));   // objects from the sandbox, for deepEqual

/* ---------------- passengers ashore, on tenders, back on board ---------------- */

test("a full trip moves pax ship → tender → ashore → tender → back on board", () => {
  const evs = [ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"})];
  const step = (e, check) => { evs.push(e); check(A.compute(day(), evs)); };

  step(ev("depart", "T11", "09:05", {dir: "shore", pax: 100}), st => {
    assert.equal(st.onTenders, 100); assert.equal(st.ashore, 0); assert.equal(st.aboard, 3900); });
  step(ev("arrive", "T11", "09:17", {at: "shore"}), st => {
    assert.equal(st.onTenders, 0); assert.equal(st.ashore, 100); assert.equal(st.aboard, 3900); });
  step(ev("depart", "T11", "09:25", {dir: "ship", pax: 40}), st => {
    assert.equal(st.onTenders, 40); assert.equal(st.ashore, 60); assert.equal(st.aboard, 3900); });
  step(ev("arrive", "T11", "09:37", {at: "ship", berth: "SB"}), st => {
    assert.equal(st.onTenders, 40, "pax waiting on a tender at stand-by are not back on board yet");
    assert.equal(st.aboard, 3900); });
  step(ev("berth", "T11", "09:40", {berth: "MID"}), st => {
    assert.equal(st.onTenders, 0); assert.equal(st.ashore, 60); assert.equal(st.aboard, 3940);
    assert.deepEqual([st.tripsOut, st.tripsBack, st.paxOut, st.paxBack], [1, 1, 100, 40]); });
});

test("arriving straight at a pontoon puts the pax back on board", () => {
  const st = A.compute(day(), [
    ev("activate", "T14", "09:00", {berth: "FWD"}),
    ev("depart", "T14", "09:05", {dir: "shore", pax: 120}), ev("arrive", "T14", "09:17", {at: "shore"}),
    ev("depart", "T14", "09:25", {dir: "ship", pax: 30}), ev("arrive", "T14", "09:37", {at: "ship", berth: "FWD"}),
  ]);
  assert.equal(st.ashore, 90); assert.equal(st.onTenders, 0); assert.equal(st.aboard, 3910);
  assert.equal(st.units.T14.cap, A.DEFAULT_CAP, "a tender lowered without a max load gets the default");
});

test("events are counted in time order, whatever order they are stored in", () => {
  const evs = [
    ev("arrive", "T15", "09:17", {at: "shore"}), ev("depart", "T15", "09:05", {dir: "shore", pax: 80}),
    ev("activate", "T15", "09:00", {berth: "FWD"}),
  ];
  assert.equal(A.compute(day(), evs).ashore, 80);
});

test("bad or missing pax numbers count as zero, never negative", () => {
  const st = A.compute(day(), [
    ev("activate", "T16", "09:00", {berth: "FWD"}),
    ev("depart", "T16", "09:05", {dir: "shore", pax: -5}), ev("arrive", "T16", "09:17", {at: "shore"}),
    ev("depart", "T16", "09:25", {dir: "shore", pax: "abc"}),
  ]);
  assert.equal(st.paxOut, 0); assert.equal(st.ashore, 0); assert.equal(st.onTenders, 0);
});

test("a departure with pax to confirm counts 0 and is left out of the trip loads", () => {
  const st = A.compute(day(), [
    ev("activate", "T17", "09:00", {berth: "FWD", cap: 150}),
    ev("depart", "T17", "09:05", {dir: "shore", pax: 0, paxTbd: true}),
  ]);
  assert.equal(st.units.T17.paxTbd, true); assert.equal(st.onTenders, 0); assert.equal(st.trips.length, 0);
  assert.equal(st.tripsOut, 1, "the trip itself still counts");
});

test("events for unknown boats are ignored", () => {
  const st = A.compute(day(), [ev("depart", "T99", "09:05", {dir: "shore", pax: 50}), ev("arrive", "T99", "09:17", {at: "shore"})]);
  assert.equal(st.ashore, 0); assert.equal(st.paxOut, 0);
});

test("the day's total is read as a number; no total means 0", () => {
  const evs = [ev("activate", "T11", "09:00", {berth: "FWD"})];
  assert.equal(A.compute(day({total: "4280"}), evs).aboard, 4280);
  assert.equal(A.compute(day({total: undefined}), evs).total, 0);
});

/* ---------------- syncing with security ---------------- */

test("Sync 'Ashore only' sets the count to the official number", () => {
  const st = A.compute(day(), [
    ev("activate", "T11", "09:00", {berth: "FWD"}),
    ev("depart", "T11", "09:05", {dir: "shore", pax: 100}), ev("arrive", "T11", "09:17", {at: "shore"}),
    ev("sync", null, "10:00", {value: 112}),
  ]);
  assert.equal(st.ashore, 112);
  assert.deepEqual(plain(st.log.at(-1).meta), {prev: 100, now: 112});
});

test("Sync 'Off the ship' takes away the pax still on tenders", () => {
  const st = A.compute(day(), [
    ev("activate", "T11", "09:00", {berth: "FWD"}), ev("activate", "T14", "09:00", {berth: "MID"}),
    ev("depart", "T11", "09:05", {dir: "shore", pax: 100}), ev("arrive", "T11", "09:17", {at: "shore"}),
    ev("depart", "T14", "09:20", {dir: "shore", pax: 70}),          // still crossing
    ev("sync", null, "09:25", {mode: "off", value: 180}),
  ]);
  assert.equal(st.ashore, 110);                                      // 180 off − 70 on T14
  assert.deepEqual(plain(st.log.at(-1).meta), {prev: 100, now: 110, off: 180, onT: 70});
});

test("an 'Off the ship' number below the pax on tenders gives 0 ashore, not a negative", () => {
  assert.equal(A.ashoreFromOff(50, 70), 0);
  assert.equal(A.ashoreFromOff(180, 70), 110);
});

test("pax on tenders: in transit either way, or waiting at stand-by", () => {
  const u = (loc, berth, pax) => ({loc, berth, pax});
  assert.equal(A.paxOnTenders([u("transit", null, 10), u("ship", "SB", 20), u("ship", "FWD", 40), u("shore", null, 80), u("stowed", null, 0)]), 30);
  assert.equal(A.paxOnTenders([]), 0);
});

/* ---------------- return estimate: how many tenders are still needed ---------------- */

const boat = (id, o = {}) => Object.assign({id, kind: "tender", active: true, paused: false, berth: "FWD", loc: "ship", cap: 150}, o);
const five = () => ["T11", "T14", "T15", "T16", "T17"].map(id => boat(id));
const state = (ashore, list = five(), o = {}) => Object.assign({list, ashore, cycleAvg: null, cycleN: 0, recovery: {on: false}}, o);
const est = (ashore, nowHM, o = {}) => A.estimate(day({estRun: 15, lastTender: "17:00"}), state(ashore, o.list, o.st), at(nowHM), o.days || []);

test("estimate: nobody ashore → every tender can be recovered", () => {
  const r = est(0, "14:00");
  assert.equal(r.needed, 0); assert.equal(r.reason, "none"); assert.equal(r.recoverable, 5);
});

test("estimate: the return peak is still to come → keep them all", () => {
  // run 15 min → cycle 2×15+10 = 40; load = 85% of 150 ≈ 128; 1000 ashore = 8 trips; 3 h to the last tender
  const r = est(1000, "14:00");
  assert.equal(r.cycle, 40); assert.equal(r.cycleSrc, "estimate");
  assert.equal(r.load, 128); assert.equal(r.trips, 8);
  assert.equal(r.reason, "peak"); assert.equal(r.needed, 5); assert.equal(r.recoverable, 0);
});

test("estimate: enough lift for everyone ashore before the last tender", () => {
  const r = est(1000, "15:40");                                     // 80 min left: 2 trips each → 4 tenders
  assert.equal(r.perUnit, 2); assert.equal(r.capNeed, 4); assert.equal(r.waitNeed, 3);
  assert.equal(r.reason, "lift"); assert.equal(r.needed, 4); assert.equal(r.recoverable, 1);
});

test("estimate: last round trip → one trip each plus a sweep, at least 2 tenders", () => {
  const r = est(100, "16:30");                                      // 30 min left, less than one cycle
  assert.equal(r.final, true); assert.equal(r.reason, "final"); assert.equal(r.needed, 2);
  assert.equal(est(300, "16:30").needed, 4);                        // 3 loads + 1 sweep
});

test("estimate: after the last tender time, one tender per load still ashore", () => {
  const r = est(300, "17:30");
  assert.equal(r.reason, "late"); assert.equal(r.needed, 3);
  assert.equal(est(5000, "17:30").needed, 5, "never more than the tenders in service");
});

test("estimate: shoretenders stay to the end and lower what our own tenders must do", () => {
  const list = five().concat([boat("S1", {kind: "shore", cap: 150})]);
  const r = est(1000, "15:40", {list});
  assert.equal(r.shoreActive, 1); assert.equal(r.activeCount, 5);
  assert.equal(r.neededAll, 4); assert.equal(r.needed, 3); assert.equal(r.recoverable, 2);
});

test("estimate: paused tenders and tenders at the falls are not in service", () => {
  const list = five(); list[0].paused = true; list[1].berth = "FALLS";
  assert.equal(est(1000, "14:00", {list}).activeCount, 3);
});

test("estimate: round trip comes from today, then the run time, then the day before, then 30 min", () => {
  assert.equal(est(1000, "14:00", {st: {cycleAvg: 36, cycleN: 4}}).cycleSrc, "today");
  const prev = [{id: "d0", port: "Santorini", summary: {cycleAvg: 33}}];
  const noRun = days => A.estimate(day(), state(1000), at("14:00"), days);
  assert.deepEqual([noRun(prev).cycle, noRun(prev).cycleSrc], [33, "prev:Santorini"]);
  assert.deepEqual([noRun([]).cycle, noRun([]).cycleSrc], [30, "default"]);
});

test("estimate: no tender in service → no figures", () => {
  const r = est(500, "14:00", {list: []});
  assert.equal(r.avgCap, null); assert.equal(r.trips, null); assert.equal(r.needed, null);
});

/* ---------------- report totals ---------------- */

const fullDay = () => [
  ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"}), ev("activate", "T14", "09:00", {cap: 150, berth: "MID"}),
  ev("depart", "T11", "09:05", {dir: "shore", pax: 140}), ev("arrive", "T11", "09:17", {at: "shore"}),
  ev("depart", "T14", "09:10", {dir: "shore", pax: 120}), ev("arrive", "T14", "09:22", {at: "shore"}),
  ev("sync", null, "12:00", {value: 255}),                          // security: 5 fewer than the tender count
  ev("depart", "T11", "16:00", {dir: "ship", pax: 130}), ev("arrive", "T11", "16:12", {at: "ship", berth: "FWD"}),
  ev("depart", "T14", "16:50", {dir: "ship", pax: 125, last: true}), ev("arrive", "T14", "17:02", {at: "ship", berth: "MID"}),
  ev("deactivate", "T11", "16:30"), ev("deactivate", "T14", "17:30"),
];

test("day summary: trips, pax each way and the count at the end", () => {
  const s = A.summaryOf(A.compute(day(), fullDay()));
  assert.equal(s.v, 2, "History recomputes older summaries: v must stay 2");
  assert.deepEqual([s.tripsOut, s.tripsBack, s.paxOut, s.paxBack, s.ashoreEnd], [2, 2, 260, 255, 0]);
  assert.equal(s.firstLowered, at("09:00")); assert.equal(s.lastHoisted, at("17:30"));
});

test("day report: last tender back, running hours, and the passenger count check", () => {
  const R = A.reportOf(day(), fullDay());
  assert.equal(R.st.lastDep.name, "T14"); assert.equal(R.st.lastDep.arrived, at("17:02"));
  assert.equal(R.waterOwn, (7.5 + 8.5) * 3600e3);                  // T11 09:00–16:30, T14 09:00–17:30
  const C = A.repCountCheck(R);
  assert.equal(C.diff, 5); assert.equal(C.corr, -5);                // pax back ≠ pax to shore by exactly the sync corrections assert.equal(C.end, 0); assert.equal(C.ok, true);
  assert.equal(C.syncs[0].nOut, 2); assert.equal(C.syncs[0].pax, 260);
});

test("period report: totals add up over the tender days", () => {
  const f1 = A.periodFactsOf(day({id: "a"}), fullDay());
  assert.deepEqual([f1.paxOut, f1.paxBack, f1.trips, f1.corr], [260, 255, 4, -5]);
  const f2 = {paxOut: 1000, paxBack: 1000, trips: 20, water: 3600e3, corr: 12, incidents: 1};
  assert.deepEqual(plain(A.periodTotals([f1, f2])), {pax: 1260, paxBack: 1255, trips: 24, water: f1.water + 3600e3, corr: 7, incidents: 1});
  assert.deepEqual(plain(A.periodTotals([])), {pax: 0, paxBack: 0, trips: 0, water: 0, corr: 0, incidents: 0});
});

/* ---------------- the demo data, end to end ---------------- */

test("demo days: the closed day ends with everyone back on board", () => {
  const B = loadApp({now: Date.UTC(2026, 10, 20, 14, 0), random: seeded(7)});
  const smp = B.makeSample(), closed = Object.values(smp.days).find(d => d.status === "closed");
  const st = B.compute(closed, Object.values(smp.events[closed.id]));
  assert.ok(st.paxOut > 1000);
  assert.equal(st.paxOut, st.paxBack); assert.equal(st.ashore, 0); assert.equal(st.onTenders, 0);
  assert.equal(st.aboard, st.total);
});

/* ---------------- acknowledge of Open Tender / All tours back ---------------- */

test("an acknowledge from a device whose clock is behind never shows before the event it answers", () => {
  const ot = ev("opentender", null, "10:33", {on: true, by: "HOTEL"});
  const early = Object.assign(ev("ack", null, "10:32", {ref: ot.id, what: "opentender", by: "DECK"}), {c: 0});
  const st = A.compute(day(), [ot, early]);
  assert.ok(st.acks[ot.id].t >= ot.t, "ack time is not before Open Tender");
  assert.equal(A.fmtT(st.acks[ot.id].t), A.fmtT(ot.t));
  assert.deepEqual(plain(st.log.map(l => l.e.type)), ["opentender", "ack"], "in the log the acknowledge comes after Open Tender");
  const late = ev("ack", null, "10:40", {ref: ot.id, what: "opentender", by: "DECK"});
  assert.equal(A.compute(day(), [ot, late]).acks[ot.id].t, late.t, "a later acknowledge keeps its own time");
});

test("sync 'numbers match' keeps Ashore, restarts the sync clock and says so in the log", () => {
  const evs = [ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"}), ev("depart", "T11", "09:05", {dir: "shore", pax: 100}), ev("arrive", "T11", "09:17", {at: "shore"})];
  const before = A.compute(day(), evs).ashore;
  const st = A.compute(day(), evs.concat(ev("sync", null, "10:30", {value: before, match: true})));
  assert.equal(st.ashore, before);
  const l = st.log.find(x => x.e.type === "sync");
  assert.match(l.text, /matches/);
});

/* ---------------- day report: time with no boat alongside the ship ---------------- */

test("day report: gaps with no boat at either pontoon, up to the last departure to shore", () => {
  const evs = [
    ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"}),
    ev("activate", "T14", "09:00", {cap: 150, berth: "SB"}),
    ev("depart", "T11", "09:10", {dir: "shore", pax: 100}),            // FWD empty from 09:10
    ev("berth", "T14", "09:30", {berth: "MID"}),                      // … to 09:30: 20 min
    ev("depart", "T14", "09:40", {dir: "shore", pax: 100}),           // MID empty from 09:40
    ev("arrive", "T11", "09:25", {at: "shore"}), ev("depart", "T11", "09:45", {dir: "ship", pax: 50}),
    ev("arrive", "T11", "10:00", {at: "ship", berth: "FWD"}),         // … to 10:00: 20 min
    ev("depart", "T11", "10:05", {dir: "shore", pax: 30}),            // last departure to shore
    ev("arrive", "T14", "09:55", {at: "shore"}), ev("depart", "T14", "10:20", {dir: "ship", pax: 80}),
    ev("arrive", "T14", "10:40", {at: "ship", berth: "MID"}),         // after the last departure to shore: not counted
  ];
  const O = A.dayOps(A.reportOf(day(), evs));
  assert.equal(O.noBoat.n, 2); assert.equal(O.noBoat.total, 40);
  assert.equal(O.noBoat.top[0].min, 20);
});

test("a second Open Tender while it is already on is not counted, and its acknowledge goes to the first", () => {
  const ot1 = ev("opentender", null, "12:47", {on: true, by: "HOTEL"});
  const ot2 = ev("opentender", null, "12:48", {on: true, by: "DECK"});
  const ack = ev("ack", null, "12:49", {ref: ot2.id, what: "opentender", by: "DECK"});
  const st = A.compute(day(), [ot1, ot2, ack]);
  assert.equal(st.openTender.since, ot1.t, "Open Tender keeps the first time");
  assert.equal(st.openTender.id, ot1.id);
  assert.ok(st.acks[ot1.id], "the acknowledge of the duplicate counts for the first");
  assert.equal(st.log.filter(l => l.e.type === "opentender" && l.kind !== "dup").length, 1);
  assert.match(st.log.find(l => l.e.id === ot2.id).text, /already declared/);
  const off = ev("opentender", null, "13:00", {on: false, by: "HOTEL"}), ot3 = ev("opentender", null, "13:10", {on: true, by: "HOTEL"});
  assert.equal(A.compute(day(), [ot1, off, ot3]).openTender.since, ot3.t, "after a cancel a new declaration counts again");
});

test("an All tours back added later on a closed day counts and says so in the log", () => {
  const tb = ev("toursback", null, "18:28", {on: true, by: "DECK", late: true});
  const st = A.compute(day(), [ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"}), tb]);
  assert.equal(st.toursBack.since, tb.t);
  assert.match(st.log.find(l => l.e.id === tb.id).text, /added later/);
});

test("Pax later: to confirm until a number is written, also when corrected after the arrival", () => {
  const log = (pax, paxTbd) => A.compute(day(), [ev("activate", "T11", "09:00", {cap: 150, berth: "FWD"}), ev("depart", "T11", "09:05", {dir: "shore", pax, paxTbd}), ev("arrive", "T11", "09:17", {at: "shore"})]);
  const dep = st => st.log.find(l => l.e.type === "depart");
  let st = log(0, true);
  assert.equal(dep(st).pax, "?"); assert.match(dep(st).text, /to confirm/); assert.equal(st.trips.length, 0);
  for (const s of [log(140, true), log(140, false)]){                  // days already corrected keep the old mark
    assert.equal(dep(s).pax, 140); assert.doesNotMatch(dep(s).text, /to confirm/); assert.equal(s.ashore, 140); assert.equal(s.trips.length, 1); }
  st = log(0, false);
  assert.equal(dep(st).pax, 0); assert.doesNotMatch(dep(st).text, /to confirm/);   // confirmed empty
});
