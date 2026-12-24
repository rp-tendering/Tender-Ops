/* "Compared with last visit" in the Day report */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp} = require("./load-app.js");

const M = 60000;
const day = (id, date, x) => Object.assign({id, port:"Akaroa", date, status:"closed", tz:780, total:3000, fwd:true, mid:true, openedAt: Date.parse(date + "T18:00Z")}, x);
/* one tender, n round trips of run + pier + run minutes, 8 min at the ship */
function trips(date, n, pax, run, pier){
  let t = Date.parse(date + "T19:00Z"), c = 0; const ev = [], add = (type, x) => ev.push(Object.assign({id: type + c, c: c++, type, unit:"T11", t}, x));
  add("activate", {cap:170, berth:"FWD"}); t += 5 * M;
  for (let i = 0; i < n; i++){ add("depart", {dir:"shore", pax}); t += run * M; add("arrive", {at:"shore"}); t += pier * M; add("depart", {dir:"ship", pax}); t += run * M; add("arrive", {at:"ship", berth:"FWD"}); t += 8 * M; }
  add("deactivate"); return ev;
}

test("last visit: same port only, closed, before this day, latest first", () => {
  const days = [day("now", "2026-12-20"), day("later", "2026-12-28"), day("prev", "2026-11-02", {port:"akaroa "}), day("old", "2026-02-10"), day("other", "2026-12-10", {port:"Picton"}), day("open", "2026-12-01", {status:"open"})];
  const A = loadApp({S: {data: {days, currentDay:null, events:[], issues:[], ports:[]}}});
  assert.equal(A.visitsBefore(days[0]).map(d => d.id).join(), "prev,old");
  assert.equal(A.visitsBefore(days[3]).length, 0);
});

test("figures and differences of two visits", () => {
  const A = loadApp(), a = A.visitFigures(day("now", "2026-12-20"), trips("2026-12-20", 5, 120, 15, 11)), b = A.visitFigures(day("prev", "2026-11-02"), trips("2026-11-02", 4, 150, 14, 11));
  const row = k => A.visitRows(a, b).find(r => r.k === k), v = k => [row(k).now, row(k).was, row(k).diff].join(" ");
  assert.equal(v("round"), "41′ 39′ +2′");
  assert.equal(v("out"), "15′ 14′ +1′");
  assert.equal(v("pier"), "11′ 11′ same");
  assert.equal(v("paxOut"), "600 600 same");
  assert.equal(v("trips"), "10 8 +2");
  assert.equal(row("mid"), undefined, "a pontoon used on neither visit is left out");
});

test("each visit's times are in its own ship's time, and the clock in use is left as it was", () => {
  const A = loadApp(), ev = trips("2026-12-20", 2, 100, 15, 10); A.TZ = 600;
  assert.match(A.visitFigures(day("a", "2026-12-20", {tz:780}), ev).f.peakOut.t, /^08:05/);
  assert.match(A.visitFigures(day("a", "2026-12-20", {tz:660}), ev).f.peakOut.t, /^06:05/);
  assert.equal(A.TZ, 600);
});
