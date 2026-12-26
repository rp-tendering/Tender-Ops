/* Loads the calculation functions straight out of index.html, so the tests
   always run the code the app runs. The app stays one file with no build:
   this reads its <script>, picks the top-level declarations listed below by
   name, and runs them in a sandbox with a stand-in for the app state (S). */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const acorn = require("acorn");

/* TENDER_OPS_HTML=path/to/file.html npm test  checks another copy, e.g. the Deck offline file */
const HTML = process.env.TENDER_OPS_HTML ? path.resolve(process.env.TENDER_OPS_HTML) : path.join(__dirname, "..", "index.html");

/* what the calculations need, in the order they appear in index.html */
const NAMES = [
  "TENDERS", "DEFAULT_CAP", "SHORE_CAP", "RETURN_LEAD_H", "LOAD_FACTOR", "DEFAULT_MAX_WAIT", "PONTOONS",
  "esc", "_c", "uid", "seq", "pad", "DEV_TZ", "TZ", "tzp", "fmtT", "ymd", "hmToMs", "fmtDur", "num", "clean",
  "berthName", "fullName", "pontoonsOf", "paxOpen", "compute", "paxOnTenders", "ashoreFromOff", "inService", "isEm", "canCarry", "STATUS",
  "freeBerths", "dayTimes", "DAY_MS", "T_AHEAD", "minOf", "MOVES", "movesOf", "daySpan", "placeTime", "placeEdit", "placeMissing", "isOOS", "oosOf", "legAvg", "estRun", "recoverList", "returnWindow", "outRush", "RETURN_MARGIN", "returnPlan", "OFFLOAD", "HOIST_MIN", "turnTimes", "lastOut", "lastOutAfter", "outLine", "near5", "nbsp", "durH", "andList", "returnText", "estimate", "capacity", "legMed", "dayLegs", "summaryOf", "makeSample",
  "reportOf", "repCountCheck", "periodFactsOf", "periodTotals", "dayFlow", "OOS_FROM", "serviceSegs", "cutOos", "dayOps",
  "median", "portKey", "lev", "portMatch", "portIdOf", "portsAll", "portOf", "portDays",
  "notUsed", "KEY_TYPES", "repKeyEvents", "keyText", "opEndOf", "keyRows", "inDayTZ", "visitFigures", "CMP_ROWS", "visitRows", "visitsBefore",
];

function appScript(html){
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("No inline <script> found in index.html");
  return m[1];
}

function declName(node){
  if (node.type === "FunctionDeclaration") return [node.id.name];
  if (node.type === "VariableDeclaration") return node.declarations.map(d => d.id.name).filter(Boolean);
  return [];
}

/* opts.now: fixed clock (ms) · opts.random: seeded Math.random · opts.S: app state stand-in */
function loadApp(opts = {}){
  const src = appScript(fs.readFileSync(HTML, "utf8"));
  const ast = acorn.parse(src, {ecmaVersion: "latest", sourceType: "script"});
  const want = new Set(NAMES), found = new Set(), parts = [];
  for (const node of ast.body){
    const names = declName(node);
    if (!names.some(n => want.has(n))) continue;
    names.forEach(n => found.add(n));
    let code = src.slice(node.start, node.end);
    /* top-level let/const are not visible from outside a vm script: make them var */
    if (node.type === "VariableDeclaration" && node.kind !== "var") code = "var" + code.slice(node.kind.length);
    parts.push(code);
  }
  const missing = NAMES.filter(n => !found.has(n));
  if (missing.length) throw new Error("Not found in index.html: " + missing.join(", "));

  const RealDate = Date, now = opts.now;
  class FixedDate extends RealDate {
    constructor(...a){ if (a.length === 0 && now != null) super(now); else super(...a); }
    static now(){ return now != null ? now : RealDate.now(); }
  }
  const math = Object.create(Math);
  if (opts.random) math.random = opts.random;
  const S = opts.S || {data: {days: [], currentDay: null, events: [], issues: []}};
  const ctx = vm.createContext({
    S, Date: FixedDate, Math: math, console,
    lsGet: () => null, lsSet: () => false,
  });
  vm.runInContext(parts.join("\n"), ctx, {filename: "index.html"});
  return ctx;
}

/* a small deterministic random generator, for makeSample's event ids */
function seeded(seed = 1){ let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

module.exports = {loadApp, seeded, NAMES};
