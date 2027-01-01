/* Still in Preparation: which departures make the app ask "Operation started?" */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {loadApp} = require("./load-app.js");

const A = loadApp();
const asks = ev => { A.S.data.events = ev; return Array.from(A.paxDeps(), e => e.id).join(" "); };

test("Operation started?: departures with passengers only, the first one first", () => {
  assert.equal(asks([{id: "a", type: "activate", t: 1}, {id: "b", type: "depart", dir: "shore", pax: 0, t: 2}]), "", "no passengers, no question");
  assert.equal(asks([{id: "b", type: "depart", dir: "shore", pax: 90, t: 9}, {id: "a", type: "depart", dir: "shore", pax: 120, t: 5}]), "a b");
});
test("Operation started?: Pax later counts until it is confirmed as empty", () => {
  assert.equal(asks([{id: "a", type: "depart", dir: "shore", pax: 0, paxTbd: true, t: 1}]), "a");
  assert.equal(asks([{id: "a", type: "depart", dir: "shore", pax: 0, paxTbd: false, t: 1}]), "");
});
