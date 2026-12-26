/* The box that appears by itself 3 hours before departure: what to keep, what can be recovered, when everyone is back */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp} = require("./load-app.js");

const A = loadApp();
A.TZ = 0;
const DATE = "2026-12-20", M = 60000, at = hm => Date.parse(`${DATE}T${hm}:00Z`);
const own = (n, where, pax) => ({id: "T" + n, cap: 170, where, pax}), shore = (id, cap) => ({id, cap, shore: true});

/* boats: three round trips each (68 min apart, 22 min to shore, 20 back), the last one alongside 12 min ago */
function run(hm, boats, ashore, o = {}){
  const day = Object.assign({id: "d", date: DATE, total: 4000, lastTender: "17:45", allAboard: "18:15", departure: "19:00", tz: 0, estRun: 20}, o.day);
  const now = at(hm), ev = []; let c = 0;
  const E = (min, e) => ev.push(Object.assign({id: "e" + (++c), c, t: now + min * M}, e));
  for (const b of boats){
    const unit = b.id;
    E(-300, b.shore ? {type: "shore_add", unit, name: unit, cap: b.cap, berth: "SB"} : {type: "activate", unit, cap: b.cap, berth: "SB"});
    for (let j = 3; j >= 1; j--){ const t = -j * 68; E(t, {type: "depart", unit, dir: "shore", pax: 1}); E(t + 22, {type: "arrive", unit, at: "shore"}); E(t + 36, {type: "depart", unit, dir: "ship", pax: 0}); E(t + 56, {type: "arrive", unit, at: "ship", berth: "FWD"}); }
    if (b.where === "in"){ E(-9, {type: "depart", unit, dir: "shore", pax: 0}); E(-8, {type: "arrive", unit, at: "shore"}); E(-5, {type: "depart", unit, dir: "ship", pax: b.pax}); }
    if (b.where === "out") E(-10, {type: "depart", unit, dir: "shore", pax: b.pax});
  }
  if (o.falls) E(-2, {type: "falls", unit: o.falls});
  if (o.em) E(-3, {type: "status", unit: o.em, status: "emergency", text: ""});
  E(-1, {type: "sync", value: ashore});
  A.S.data.currentDay = day; A.S.data.issues = o.issues || [];
  const st = A.compute(day, ev.sort((a, b) => a.t - b.t)), est = A.estimate(day, st, now, []);
  if (!est.inRecovery) return null;
  const p = A.returnPlan(day, st, est, now), x = A.returnText(day, p), plain = h => h.replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ");
  return {p, st, est, cap: A.capacity(day, st, now, est), cls: x.cls, head: plain(x.head), hint: plain(x.hint)};
}
const five = () => [11, 14, 15, 16, 17].map(n => own(n));

test("return box: appears 3 hours before departure, never earlier", () => {
  assert.equal(run("15:59", five(), 500), null);
  assert.ok(run("16:00", five(), 500));
  assert.equal(run("16:30", five(), 500, {day: {prep: true}}), null, "not while the day is in preparation");
});

test("return box: without a departure it counts from All aboard, and shows nothing with no times", () => {
  assert.equal(run("15:14", five(), 500, {day: {departure: ""}}), null);
  assert.ok(run("15:15", five(), 500, {day: {departure: ""}}));
  assert.equal(run("16:30", five(), 500, {day: {departure: "", allAboard: "", lastTender: ""}}), null);
});

test("return box: overnight times never show it in the morning", () => {
  const night = {lastTender: "23:30", allAboard: "00:15", departure: "01:00"};
  assert.equal(run("10:00", five(), 500, {day: night}), null, "Overnight not ticked");
  assert.equal(run("10:00", five(), 500, {day: Object.assign({overnight: true}, night)}), null);
  assert.ok(run("22:30", five(), 500, {day: Object.assign({overnight: true}, night)}));
});

test("return box: guests still on the water are not everyone back", () => {
  const r = run("17:30", [own(11), own(14, "in", 140), own(15, "in", 33)], 0);
  assert.match(r.head, /^Nobody ashore · 173 still on tenders$/); assert.equal(r.p.spare, 0);
  assert.equal(run("17:40", [own(11), own(14)], 0).head, "Everyone is back");
});

test("return box: only an empty tender at the ship is named, and 2 boats always stay", () => {
  const r = run("16:30", [own(11), own(14, "in", 140), own(15, "in", 140), own(16), own(17)], 120);
  assert.deepEqual(Array.from(r.p.ready, u => u.id), ["T11", "T16", "T17"]); assert.equal(r.p.keep, 2);
  for (const n of [1, 50, 120, 300]) for (const hm of ["16:10", "17:00", "17:50"]) assert.ok(run(hm, five(), n).p.keep >= 2, `${n} ashore at ${hm}`);
});

test("return box: late with tenders on board → lower; out of service ones do not count", () => {
  const three = [own(11), own(14), own(15)], r = run("16:55", three, 720);
  assert.match(r.head, /^Keep all 3 tenders · all back about/); assert.match(r.hint, /after All aboard 18:15 · .+ · Lower 2 more to finish about \d\d:\d\d$/);
  const none = run("16:55", [], 720); assert.match(none.head, /^Lower \d more tenders?$/); assert.match(none.hint, /^All back about \d\d:\d\d · /);
  const oos = [{status: "open", oos: true, unitName: "T16"}, {status: "open", oos: true, unitName: "T17"}, {status: "open", oos: true, unitName: "Tender 16"}, {status: "open", oos: true, unitName: "Tender 17"}];
  assert.equal(run("16:55", three, 720, {issues: oos}).p.lower, 0);
});

test("return box: late with every tender in use → how many to keep and the time, against All aboard and departure", () => {
  const r = run("17:00", five(), 1150);
  assert.match(r.head, /^Keep all 5 tenders · all back about \d\d:\d\d$/); assert.match(r.hint, /after All aboard 18:15 · /);
  assert.equal(r.p.spare, 0); assert.equal(r.p.lower, 0);
  assert.equal(r.cls, r.p.done > at("19:00") ? "crit" : "warn");
});

test("return box: late, the number to keep stays while one is hoisted and with one Out of service", () => {
  const T17 = [{status: "open", oos: true, unitName: "T17"}, {status: "open", oos: true, unitName: "Tender 17"}];
  const r = run("17:00", five(), 1150, {issues: T17}), f = run("17:00", five(), 1150, {issues: T17, falls: "T16"});
  assert.match(r.head, /^Keep all 4 tenders · all back about/); assert.match(f.head, /^Keep all 3 tenders · all back about/);
  assert.match(run("16:55", [own(11), own(14), own(15)], 720).head, /^Keep all 3 tenders · all back about/, "also when it asks for more");
  const mixed = run("17:00", [...five().slice(0, 4), own(17), shore("Reef", 60)], 1300);
  assert.match(mixed.head, /^Keep all 6 boats · all back about/); assert.match(mixed.hint, /5 tenders \+ 1 shoretender/);
  assert.match(run("17:00", five(), 1150, {day: {allAboard: "", lastTender: ""}}).head, /^Keep all 5 tenders · all back about/, "no All aboard set");
});

test("return box: a handful still ashore never asks for another tender", () => {
  const r = run("18:00", [own(14, "in", 3)], 1);
  assert.equal(r.head, "1 still ashore"); assert.equal(r.p.lower, 0);
});

test("return box: short call, guests still going ashore → no tender is spare", () => {
  assert.equal(run("16:10", [own(11), own(14), own(15, "out", 150), own(16), own(17)], 60).p.spare, 0);
  assert.ok(run("16:10", five(), 60).p.spare > 0);
});

test("return box: shoretenders stay, small ones are counted at their own size", () => {
  const r = run("16:30", [own(11), own(14), own(15), shore("Reef", 60), shore("Palm", 60)], 400);
  assert.equal(r.p.shore, 2); assert.ok(r.p.ready.every(u => u.kind === "tender"));
  assert.ok(r.p.done <= at("18:15") - A.RETURN_MARGIN * M);
  assert.equal(run("16:30", [shore("Reef", 300)], 100).head, "Keep the shoretender in service");
});

test("return box: a boat in emergency makes no trips, its guests are still to bring back", () => {
  const all = run("16:30", five(), 900), one = run("16:30", five(), 900, {em: "T17"});
  assert.equal(one.p.own, all.p.own - 1); assert.equal(one.p.people, all.p.people); assert.ok(one.p.done >= all.p.done);
  assert.match(one.hint, /T17 not counted \(emergency\)$|Tender 17 not counted \(emergency\)$/); assert.doesNotMatch(all.hint, /emergency/);
  const sea = run("17:30", [own(11), own(14), own(15, "in", 93)], 0, {em: "T15"});
  assert.equal(sea.p.people, 93); assert.equal(sea.p.emPax, 93); assert.equal(sea.p.onBoats, 0); assert.doesNotMatch(sea.head, /Nobody ashore|Everyone is back/);
  assert.deepEqual(Array.from(sea.p.ready), [], "the two boats left stay");
  const few = run("18:10", [own(11), own(14), own(15, "in", 5)], 0, {em: "T15"});
  assert.equal(few.head, "5 still to bring back");
  const out = run("16:30", [own(11), own(14), own(15), own(16, "out", 60)], 300, {em: "T16"});
  assert.equal(out.p.people, 360, "guests on the way to shore are counted once");
});

test("emergency: details added later keep its first time; Off ship and On tenders do not change", () => {
  const day = {id: "d", date: DATE, total: 4000, tz: 0}, t = at("12:00"), ev = [{type: "activate", unit: "T11", cap: 170, berth: "FWD"}, {type: "depart", unit: "T11", dir: "shore", pax: 93}].map((e, i) => Object.assign({id: "a" + i, c: i, t: t + i * M}, e));
  const S1 = (id, min, status, text) => ({id, c: 10 + min, t: t + min * M, type: "status", unit: "T11", status, text});
  const before = A.compute(day, ev), a = A.compute(day, [...ev, S1("s1", 5, "emergency", ""), S1("s2", 9, "emergency", "fire")]);
  const f = a.units.T11.flag; assert.equal(f.since, t + 5 * M); assert.equal(f.id, "s1"); assert.equal(f.text, "fire");
  assert.equal(a.onTenders, before.onTenders); assert.equal(a.ashore, before.ashore); assert.equal(a.aboard, before.aboard);
  const b = A.compute(day, [...ev, S1("s1", 5, "emergency", ""), S1("s2", 9, "ok", ""), S1("s3", 12, "emergency", "")]);
  assert.equal(b.units.T11.flag.id, "s3", "a new emergency after Normal is a new one");
});

test("a tender lowered while Out of service is not counted, until Back in service", () => {
  const T17 = [{status: "open", oos: true, unitName: "T17"}], four = five().slice(0, 4);
  const all = run("16:30", five(), 500), test17 = run("16:30", five(), 500, {issues: T17}), none = run("16:30", four, 500);
  assert.equal(all.cap.n, 5); assert.equal(all.p.own, 5);
  assert.equal(test17.cap.n, 4); assert.equal(Math.round(test17.cap.lift), Math.round(all.cap.lift * 4 / 5));
  assert.equal(test17.est.activeCount, 4); assert.equal(test17.p.own, 4); assert.equal(test17.p.done, none.p.done);
  assert.ok(!test17.p.ready.some(u => u.id === "T17"));
  const back = run("16:30", five(), 500, {issues: [{status: "resolved", oos: true, unitName: "T17"}]});
  assert.equal(back.cap.n, 5); assert.equal(back.head, all.head); assert.equal(back.hint, all.hint);
});

test("guests on a tender marked Out of service stay in every count", () => {
  const T17 = [{status: "open", oos: true, unitName: "T17"}];
  for (const where of ["in", "out"]){
    const boats = [own(11), own(14), own(15), own(17, where, 100)], a = run("16:30", boats, 300), b = run("16:30", boats, 300, {issues: T17});
    for (const k of ["ashore", "onTenders", "aboard", "paxOut", "paxBack", "tripsOut"]) assert.equal(b.st[k], a.st[k], k);
    assert.equal(b.p.people, a.p.people); assert.equal(b.p.onBoats, a.p.onBoats); assert.equal(b.p.own, 3);
  }
});

test("Day report, capacity by hour: no tender while it is Out of service", () => {
  const day = {id: "r", date: DATE, total: 4000, tz: 0, status: "closed", estRun: 20}, ev = []; let c = 0;
  const E = (hm, e) => ev.push(Object.assign({id: "r" + (++c), c, t: at(hm)}, e));
  for (const unit of ["T11", "T17"]) E("08:00", {type: "activate", unit, cap: 170, berth: "SB"});
  for (const h of ["08", "10"]) { E(h + ":10", {type: "depart", unit: "T11", dir: "shore", pax: 100}); E(h + ":30", {type: "arrive", unit: "T11", at: "shore"}); E(h + ":40", {type: "depart", unit: "T11", dir: "ship", pax: 0}); E((h === "08" ? "09" : "11") + ":00", {type: "arrive", unit: "T11", at: "ship", berth: "FWD"}); }
  E("09:15", {type: "depart", unit: "T11", dir: "shore", pax: 50}); E("09:35", {type: "arrive", unit: "T11", at: "shore"}); E("09:42", {type: "depart", unit: "T11", dir: "ship", pax: 0}); E("10:00", {type: "arrive", unit: "T11", at: "ship", berth: "FWD"});
  for (const unit of ["T11", "T17"]) E("12:00", {type: "deactivate", unit});
  ev.sort((a, b) => a.t - b.t || a.c - b.c);
  const rep = issues => { A.S.data.issues = issues; const R = A.reportOf(day, ev), H = A.dayOps(R).hours; A.S.data.issues = []; return {R, by: Object.fromEntries(H.map(h => [h.h, h]))}; };
  const plain = rep([]), oos = o => Object.assign({id: "i", unitName: "T17", oos: true, status: "open", t: at("08:00") - 20 * 864e5}, o);
  assert.equal(plain.by[9].boats, 2);
  const out = rep([oos()]);
  for (const h of [8, 9, 10]){ assert.equal(out.by[h].boats, 1); assert.equal(out.by[h].lift, Math.round(plain.by[h].lift / 2)); assert.equal(out.by[h].carried, plain.by[h].carried); }
  assert.equal(out.R.waterOwn, plain.R.waterOwn, "running hours unchanged");
  const back = rep([oos({status: "resolved", resolvedAt: at("10:00")})]);
  assert.equal(back.by[9].boats, 1); assert.equal(back.by[10].boats, 2); assert.equal(back.by[10].lift, plain.by[10].lift);
  const later = rep([oos({oosSince: at("13:00")})]);
  assert.equal(later.by[9].boats, 2, "ticked after the day: that day does not change");
  assert.equal(rep([oos({oos: false})]).by[9].boats, 2);
  assert.equal(rep([oos(), oos({id: "i2", oosSince: at("09:00"), status: "resolved", resolvedAt: at("10:00")})]).by[10].boats, 1, "two issues");
});

test("pontoon figures leave out a tender while it is Out of service", () => {
  const day = {id: "p", date: DATE, total: 4000, tz: 0, status: "closed", estRun: 20};
  const make = with17 => { const ev = []; let c = 0;
    const E = (hm, unit, type, e) => ev.push(Object.assign({id: "p" + (++c), c, t: at(hm), unit, type}, e));
    E("08:00", "T11", "activate", {cap: 170, berth: "FWD"});
    E("08:10", "T11", "depart", {dir: "shore", pax: 100}); E("08:30", "T11", "arrive", {at: "shore"}); E("08:40", "T11", "depart", {dir: "ship", pax: 0}); E("09:00", "T11", "arrive", {at: "ship", berth: "SB"}); E("09:06", "T11", "berth", {berth: "FWD"});
    E("09:20", "T11", "depart", {dir: "shore", pax: 50}); E("09:40", "T11", "arrive", {at: "shore"}); E("09:50", "T11", "depart", {dir: "ship", pax: 0}); E("10:10", "T11", "arrive", {at: "ship", berth: "FWD"}); E("10:20", "T11", "depart", {dir: "shore", pax: 10});
    if (with17){ E("08:05", "T17", "activate", {cap: 170, berth: "SB"}); E("08:15", "T17", "berth", {berth: "MID"}); E("08:50", "T17", "depart", {dir: "shore", pax: 0}); E("09:10", "T17", "arrive", {at: "shore"}); E("09:15", "T17", "depart", {dir: "ship", pax: 0}); E("09:30", "T17", "arrive", {at: "ship", berth: "SB"}); E("09:50", "T17", "berth", {berth: "FWD"}); E("10:00", "T17", "falls", {}); E("10:30", "T17", "depart", {dir: "shore", pax: 0}); }
    return ev.sort((a, b) => a.t - b.t || a.c - b.c); };
  const ops = (with17, issues) => { A.S.data.issues = issues; const O = A.dayOps(A.reportOf(day, make(with17))); A.S.data.issues = []; return JSON.parse(JSON.stringify({pon: O.pon, noBoat: O.noBoat, waits: O.waits, q: O.quality.entries})); };
  const oos = o => Object.assign({id: "i", unitName: "T17", oos: true, status: "open", t: at("06:00") - 5 * 864e5}, o);
  const none = ops(false, []), counted = ops(true, []), out = ops(true, [oos()]);
  assert.ok(counted.pon.some(P => P.k === "MID")); assert.equal(counted.waits.length, 2);
  for (const k of ["pon", "noBoat", "waits"]) assert.deepEqual(out[k], none[k], k);
  assert.ok(out.q > none.q, "entries are still logged");
  const back = ops(true, [oos({status: "resolved", resolvedAt: at("08:30")})]), mid = back.pon.find(P => P.k === "MID");
  assert.equal(mid.n, 1); assert.equal(mid.stay, 20, "only the time after Back in service");
});

/* ---------- last tender out of the water ---------- */
test("offload time: only full tender in and empty tender out, last hour first; the hoist from the falls", () => {
  const day = {id: "o", date: DATE, total: 4000, tz: 0}, ev = []; let c = 0;
  const E = (hm, unit, type, e) => ev.push(Object.assign({id: "o" + (++c), c, t: at(hm), unit, type}, e));
  const visit = (unit, a, b, pout) => { E(a, unit, "arrive", {at: "ship", berth: "FWD"}); E(b, unit, "depart", {dir: "shore", pax: pout}); };
  for (const u of ["T11", "T14"]) E("08:00", u, "activate", {cap: 170, berth: "SB"});
  E("08:01", "T11", "depart", {dir: "ship", pax: 150}); visit("T11", "09:00", "09:14", 2);          // clean, 14
  E("10:00", "T11", "depart", {dir: "ship", pax: 150}); visit("T11", "10:20", "10:45", 120);        // loaded again: no
  E("11:00", "T11", "depart", {dir: "ship", pax: 20}); visit("T11", "11:20", "11:22", 0);            // not full: no
  const T = hm => A.turnTimes(A.compute(day, ev.filter(e => e.t <= at(hm)).sort((a, b) => a.t - b.t || a.c - b.c)), at(hm));
  assert.equal(T("08:30").tender.src, "usual"); assert.equal(T("08:30").tender.min, 11); assert.equal(T("08:30").hoist.min, 5);
  assert.equal(T("12:00").tender.min, 14); assert.equal(T("12:00").tender.src, "today");
  E("13:00", "T14", "depart", {dir: "ship", pax: 160}); E("13:20", "T14", "arrive", {at: "ship", berth: "SB"}); E("13:30", "T14", "berth", {berth: "MID"}); E("13:39", "T14", "falls", {}); E("13:46", "T14", "deactivate", {});
  assert.equal(T("13:50").tender.min, 9, "waiting in stand-by is not offload"); assert.equal(T("13:50").tender.src, "in the last hour"); assert.equal(T("13:50").hoist.min, 7);
});

test("last tender out: last arrival + offload + hoist, never before Last tender is back", () => {
  const r = run("17:00", five(), 1150), M5 = 5 * M;
  assert.ok(r.p.out.t >= r.p.done + 11 * M + M5);
  const early = run("16:30", five(), 300);
  assert.ok(early.p.out.t >= at("17:45") + 20 * M + 16 * M, "Last tender 17:45, run, offload, hoist");
  assert.ok(early.p.out.t <= at("17:45") + 20 * M + 40 * M);
  assert.equal(run("16:30", [shore("Reef", 300)], 100).p.out.t, null, "no tender of ours in the water");
  const back = run("17:50", [own(11), own(14)], 0);
  assert.equal(back.p.out.t, at("17:50") + 10 * M, "nobody ashore: two hoists");
});

test("last tender out: against Departure", () => {
  const day = {date: DATE, departure: "19:00", tz: 0}, line = hm => A.outLine(day, {t: at(hm)}).replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ");
  assert.equal(line("18:41"), "Last tender out of the water about 18:45");
  assert.equal(line("19:12"), "Last tender out of the water about 19:15 · 15 min after Departure 19:00");
  assert.equal(A.outLine(day, null), "");
});

test("last boat a shoretender: ours come up before, then its end of service", () => {
  const r = run("16:30", [own(11), own(14), shore("Reef", 200)], 300), day = {date: DATE, departure: "19:00", tz: 0};
  assert.equal(r.p.out.shore, at("17:45") + 20 * M + 20 * M, "Last tender 17:45, run, offload"); assert.ok(r.p.out.t < at("17:45") + 20 * M);
  const plain = o => A.outLine(day, o).replace(/<\/p>/g, "|").replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ");
  assert.equal(plain({t: at("17:20"), shore: at("18:25")}), "Last tender out of the water about 17:20|Last shoretender end of service about 18:25|");
  assert.equal(plain({t: null, shore: at("18:25")}), "Last shoretender end of service about 18:25|");
  assert.equal(plain({t: at("18:30"), shore: at("18:25")}), "Last tender out of the water about 18:30|", "only when it is the last");
  assert.equal(run("16:30", five(), 300).p.out.shore, null);
});
