/* Key moments of the Day report PDF: what happened, not who declared it, and how the operation ended */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp} = require("./load-app.js");

const D = "2026-12-20", at = hm => Date.parse(`${D}T${hm}Z`);
const day = x => Object.assign({id:"d", port:"Akaroa", date:D, status:"closed", tz:0, total:3000, fwd:true, mid:true, openedAt: at("06:00")}, x);
const log = list => list.map(([hm, type, unit, x], i) => Object.assign({id:"e" + i, c:i, type, unit, t:at(hm)}, x));
const trip = (u, a, last) => [[a + ":00", "depart", u, {dir:"shore", pax:100}], [a + ":15", "arrive", u, {at:"shore"}], [a + ":25", "depart", u, {dir:"ship", pax:90, last}], [a + ":40", "arrive", u, {at:"ship", berth:"FWD"}]];
const rows = (d, ev) => { const A = loadApp(); A.TZ = 0; return [...A.keyRows(A.reportOf(d, log(ev))).map(k => `${A.fmtT(k.t)} ${k.unit} ${k.text}`.replace(/ +/g, " "))]; };
const up = u => ["07:00", "activate", u, {cap:170, berth:"FWD"}];

test("who declared or edited is left out, the event and its text stay", () => {
  const r = rows(day(), [up("T11"), ["07:10", "opstart", null, {by:"ADMIN"}], ["07:20", "opentender", null, {on:true, by:"HOTEL", edBy:"DECK"}], ...trip("T11", "08"), ["09:00", "status", "T11", {status:"tech", text:"Pump · DECK side"}], ["09:10", "status", "T11", {status:"ok", by:"DECK"}], ["09:20", "toursback", null, {on:true, by:"HOTEL", late:true}], ["10:00", "deactivate", "T11"]]);
  assert.deepEqual(r, ["07:10 OPERATION STARTED", "07:20 OPEN TENDER declared", "08:40 T11 Last tender back at the ship", "09:00 T11 Technical issue · Pump · DECK side", "09:10 T11 Status cleared · back to normal", "09:20 ALL TOURS BACK · added later", "10:00 OPERATION ENDED · last tender out of the water"]);
});

test("LAST TENDER back empty still counts, and the last hoisted tender ends the operation", () => {
  const ev = [up("T11"), up("T14"), ...trip("T14", "08"), ...trip("T11", "09", true), ["10:00", "deactivate", "T11"], ["10:20", "deactivate", "T14"]]; ev.find(e => e[3] && e[3].last)[3].pax = 0;
  assert.deepEqual(rows(day(), ev).slice(-2), ["09:40 T11 Last tender back at the ship", "10:20 OPERATION ENDED · last tender out of the water"]);
});

test("nothing is invented: day still open, or a tender never logged out of the water", () => {
  const ev = [up("T11"), ...trip("T11", "08")];
  assert.ok(!rows(day({status:"open"}), ev).some(x => /back at the ship|ENDED/.test(x)));
  const r = rows(day(), ev); assert.ok(r.some(x => /back at the ship/.test(x)) && !r.some(x => /ENDED/.test(x)));
});

test("only shoretenders: end of service, or the last trip if nobody ended it", () => {
  const add = ["07:00", "shore_add", "S1", {name:"Blue Cat", cap:200, berth:"FWD"}], ev = [add, ...trip("S1", "08")];
  assert.equal(rows(day(), [...ev, ["09:30", "deactivate", "S1"]]).pop(), "09:30 OPERATION ENDED · Blue Cat end of service");
  assert.equal(rows(day(), ev).pop(), "08:40 OPERATION ENDED · Blue Cat last trip");
});

test("shoretender last, own tenders already hoisted: both are shown", () => {
  const ev = [up("T11"), ["07:00", "shore_add", "S1", {name:"Blue Cat", cap:200, berth:"MID"}], ...trip("T11", "08"), ["09:00", "deactivate", "T11"], ...trip("S1", "10", true), ["11:00", "deactivate", "S1"]];
  assert.deepEqual(rows(day(), ev).filter(x => !/departed/.test(x)), ["09:00 T11 Last own tender out of the water", "10:40 Blue Cat Last tender back at the ship", "11:00 OPERATION ENDED · Blue Cat end of service"]);
});
