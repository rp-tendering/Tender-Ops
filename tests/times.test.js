/* A typed time (HH:MM) must land on the right moment: never in the future,
   on the next day after midnight, and in order with the boat's other entries. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp} = require("./load-app");

const A = loadApp();
const D = {date: "2026-12-26"}, OVN = {date: "2026-12-26", overnight: true};
const at = (day, hm) => A.hmToMs("2026-12-" + day, hm);
const say = t => t == null ? null : A.ymd(t).slice(-2) + " " + A.fmtT(t);
const place = (d, hm, day, now) => say(A.placeTime(d, hm, at(day, now)));

test("typed time on the same day", () => {
  assert.equal(place(D, "13:40", 26, "13:52"), "26 13:40");
  assert.equal(place(D, "07:05", 26, "13:52"), "26 07:05");
  assert.equal(place(D, "13:53", 26, "13:52"), "26 13:53");   // the other clock is a minute ahead
});
test("a time still to come is refused", () => {
  assert.equal(place(D, "14:50", 26, "13:52"), null);
  assert.equal(place(OVN, "00:25", 27, "00:20"), null);
  assert.equal(place(D, "00:30", 26, "23:50"), null);
});
test("after midnight", () => {
  for (const d of [D, OVN]){
    assert.equal(place(d, "00:15", 27, "00:20"), "27 00:15");
    assert.equal(place(d, "23:50", 27, "00:20"), "26 23:50");
    assert.equal(place(d, "22:30", 27, "01:00"), "26 22:30");
  }
  assert.equal(place(OVN, "09:00", 27, "14:00"), "27 09:00");
  assert.equal(place(OVN, "15:00", 27, "14:00"), null);
  assert.equal(place(OVN, "23:00", 27, "14:00"), "26 23:00");
});
test("a day left open, and a day opened the evening before", () => {
  assert.equal(place(D, "17:30", 28, "09:00"), "26 17:30");
  assert.equal(place(D, "21:45", 25, "22:00"), "25 21:45");
  assert.equal(place(D, "22:30", 25, "22:00"), null);
});

const ev = (id, c, type, t, unit = "T11") => ({id, c, type, t, unit});
const edit = (d, L, id, hm, now) => { const r = A.placeEdit(d, L.find(e => e.id === id), hm, now, L); return r.err ? r.err + (r.e ? " " + r.e.id : "") : say(r.t); };
const LOG = [ev("low", 1, "activate", at(26, "08:00")), ev("dep", 2, "depart", at(26, "10:00") + 40000), ev("arr", 3, "arrive", at(26, "10:15")), ev("back", 4, "depart", at(26, "23:50")), ev("sync", 5, "sync", at(26, "12:00"), null)];
test("correcting an entry", () => {
  const now = at(27, "02:00");
  assert.equal(edit(D, LOG, "dep", "09:55", now), "26 09:55");
  assert.equal(edit(D, LOG, "dep", "10:20", now), "after arr");
  assert.equal(edit(D, LOG, "dep", "07:00", now), "before low");
  assert.equal(edit(D, LOG, "arr", "10:00", now), "26 10:00");
  assert.ok(A.placeEdit(D, LOG[2], "10:00", now, LOG).t >= LOG[1].t);   // same minute: stays after the departure
  assert.equal(edit(D, LOG, "back", "00:10", now), "27 00:10");
  assert.equal(edit(D, LOG, "back", "03:00", now), "before arr");
  assert.equal(edit(D, LOG, "sync", "09:00", now), "26 09:00");
  assert.equal(edit(D, LOG, "low", "22:00", at(26, "23:55")), "after dep");
  assert.equal(edit(D, LOG, "back", "23:58", at(26, "23:55")), "future");
});
test("an entry already out of order can be put right", () => {
  const L = [ev("low", 1, "activate", at(26, "13:00")), ev("dep", 2, "depart", at(26, "14:50")), ev("arr", 3, "arrive", at(26, "14:05"))];
  assert.equal(edit(D, L, "dep", "13:50", at(26, "14:10")), "26 13:50");
});
test("missing entry on a closed day", () => {
  const E = [{t: at(26, "08:00")}, {t: at(27, "01:10")}];
  assert.equal(say(A.placeMissing(OVN, E, "18:28")), "26 18:28");
  assert.equal(say(A.placeMissing(OVN, E, "00:30")), "27 00:30");
  assert.equal(say(A.placeMissing(D, [{t: at(26, "08:00")}, {t: at(26, "17:00")}], "07:30")), "26 07:30");
});
