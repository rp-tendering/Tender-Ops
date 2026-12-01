import re,sys
p='demo/phone-layout.html'
import re
s=open('index.html').read()
s=re.sub(r'  firebase: \{.*?\n  \},\n','  firebase: null,\n',s,count=1,flags=re.S)
assert 'apiKey' not in s
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:60],s.count(a))
    s=s.replace(a,b)

# 1. pax text under the boat (phone only)
rep('<div class="vis">${u.paxTbd ? ringQ(u.cap) : ringSVG(u.pax, u.cap)}${boatSVG(flip, u.kind === "shore" ? "shore" : "", u.num)}</div>',
    '<div class="vis">${u.paxTbd ? ringQ(u.cap) : ringSVG(u.pax, u.cap)}${boatSVG(flip, u.kind === "shore" ? "shore" : "", u.num)}<span class="paxt mono">${u.paxTbd ? "?" : u.pax}/${u.cap}</span></div>')

# 2. bottom navigation + More sheet
rep('''  </div></header>${demo}''', '''  </div></header>${bottomNavHTML(d, openIssues)}${demo}''')
rep('function headerHTML(){', r'''/* phone layout (demo): bottom bar with Board / Log / Tenders / Chat / More */
const NAV_I = {
  board:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>',
  log:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 6h14M5 12h14M5 18h9"/></svg>',
  issues:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15h18l-2 4H5z"/><path d="M6 15v-4h12v4M9 11V8h5v3M12 8V5"/></svg>',
  chat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
};
function bottomNavHTML(d, openIssues){
  const cur = id => S.view === id || (id === "history" && S.view === "reports");
  const it = (id, label, badge="") => `<a href="#${id}" ${cur(id) ? 'aria-current="page"' : ""}>${NAV_I[id] || NAV_I.board}${badge}<span>${label}</span></a>`;
  const unread = CONFIG.standalone ? 0 : unreadCount();
  const moreOn = ["feedback","history","reports","ports"].includes(S.view);
  const mi = (id, label) => `<a href="#${id}" ${cur(id) ? 'aria-current="page"' : ""}>${label}</a>`;
  return `<nav class="bnav" aria-label="Sections">${it("board", d.currentDay ? "Board" : "Home")}${d.currentDay ? it("log","Log") : ""}${it("issues","Tenders", openIssues ? `<i class="bdg warnb">${openIssues}</i>` : "")}${!CONFIG.standalone && d.currentDay ? it("chat","Chat", unread ? `<i class="bdg">${unread}</i>` : "") : ""}
    <details class="more"${moreOn ? ' data-on="1"' : ""}><summary>${NAV_I.more}<span>More</span></summary><div class="msheet">
      ${CONFIG.standalone ? "" : mi("feedback","Feedback")}${mi("history","History")}${mi("ports","Ports")}
      <div class="mrow">${CONFIG.standalone ? "" : `<button data-act="online">${Math.max(1, onlineList().length)} online</button>`}<button data-act="theme">${isDark() ? "Light" : "Dark"}</button>${fsOK() ? `<button data-act="fs">${fsOn() ? "Exit full screen" : "Full screen"}</button>` : ""}<button data-act="anim">Animations ${animOn() ? "on" : "off"}</button></div>
      ${isAdmin() && d.currentDay ? `<div class="mrow"><button data-act="edit-day">Edit day</button><button data-act="close-day" class="dang">Close day…</button></div>` : ""}
    </div></details></nav>`;
}
function headerHTML(){''')

# 3. at-a-glance for view-only roles (phone only)
rep('''  return `<div class="pinwrap${pinned() ? " pinned" : ""}">${dayline}${em}${ot}${panel}${editBar}</div>` + board + stats;''',
'''  return `<div class="pinwrap${pinned() ? " pinned" : ""}">${dayline}${em}${ot}${panel}${editBar}</div>` + glanceHTML(st, now) + board + stats;''')
rep('function rowHTML(u){', r'''/* phone layout (demo): next boat at the ship and at the shore, for Hotel / Tech / Shore */
function glanceHTML(st, now){
  if (isAdmin()) return "";
  const act = st.list.filter(u => u.active), moving = dir => act.filter(u => u.loc === "transit" && u.dir === dir)
    .map(u => ({u, eta: dir === "shore" ? etaShore(st, u) : etaShip(st, u)})).sort((a, b) => (a.eta || 9e15) - (b.eta || 9e15));
  const at = loc => act.filter(u => u.loc === loc && u.berth !== "SB" && u.berth !== "FALLS");
  const tile = (title, list, here, cls) => {
    const n = list[0];
    const main = n ? `<b>${esc(n.u.full || n.u.name)}</b><span>${n.u.pax} pax · ETA <b class="mono">${n.eta ? fmtT(n.eta) : "—"}</b>${n.eta ? ` · ${etaRel(n.eta, now)}` : ""}</span>` : `<b class="none">No boat on the way</b>`;
    const more = list.length > 1 ? `<em>then ${list.slice(1, 3).map(x => `${esc(x.u.name)} <b class="mono">${x.eta ? fmtT(x.eta) : "—"}</b>`).join(" · ")}</em>` : "";
    const al = here.length ? `<em class="al">Alongside now: ${here.map(u => esc(u.name)).join(", ")}</em>` : "";
    return `<div class="gt ${cls}"><small>${title}</small>${main}${more}${al}</div>`;
  };
  return `<section class="glance">${tile("Next at the ship", moving("ship"), at("ship"), "toship")}${tile("Next at the shore", moving("shore"), at("shore"), "toshore")}</section>`;
}
function rowHTML(u){''')

THEME = r'''
<style id="princess-colours">
/* =========== PRINCESS COLOURS (demo) — navy + light blue; boats stay orange =========== */
:root{
  --bg:#e8f2fa; --surface:#ffffff; --surface-2:#f1f7fc; --ink:#0b2545; --muted:#4f6680; --line:#cddcea;
  --accent:#0a74c4; --accent-ink:#ffffff; --accent-soft:#dbeefb;
  --sea:#2f97d8; --sea-tint:#e0f0fb; --pr-navy:#0b2545; --pr-sky:#7fc8f2;
  --f-display:"Inter Tight","Inter",system-ui,sans-serif; --f-body:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
}
@media (prefers-color-scheme: dark){
  :root:not([data-theme="light"]){
    --bg:#051426; --surface:#0b2140; --surface-2:#081a33; --ink:#e3eefa; --muted:#8fa9c4; --line:#1c3a5e;
    --accent:#5cb6ee; --accent-ink:#03162b; --accent-soft:#0f3358;
    --sea:#7cc6f2; --sea-tint:#0c2a4a; --pr-navy:#03101f; --pr-sky:#7fc8f2;
  }
}
:root[data-theme="dark"]{
  --bg:#051426; --surface:#0b2140; --surface-2:#081a33; --ink:#e3eefa; --muted:#8fa9c4; --line:#1c3a5e;
  --accent:#5cb6ee; --accent-ink:#03162b; --accent-soft:#0f3358;
  --sea:#7cc6f2; --sea-tint:#0c2a4a; --pr-navy:#03101f; --pr-sky:#7fc8f2;
}
/* navy top bar */
.top{background:var(--pr-navy);border-bottom:3px solid var(--pr-sky)}
body::before{background:var(--pr-navy)}
.top .brand b{color:#fff}
.top .brand b span{font:inherit;letter-spacing:inherit;text-transform:inherit;color:#fff}
.brand b .ln{display:inline} .brand b .sn{display:none}
@media (max-width:760px){ .brand b .ln{display:none} .brand b .sn{display:inline} }
.top .brand span{color:#a9c7e3}
.top .chip{background:transparent;color:#fff;border-color:rgba(255,255,255,.35)}
.top .chip.role{background:var(--pr-sky);color:#062040;border-color:var(--pr-sky)}
.top .icon-btn{color:#fff;border-color:rgba(255,255,255,.35);background:transparent}
.top .tabs{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18)}
.top .tabs a{color:#bcd4ea}
.top .tabs a[aria-current="page"]{background:#fff;color:#0b2545}
/* off ship tile: navy with light blue number */
/* Off ship tile keeps the original colours (dark ink, orange number) */
.m.ashore{--ink:#13212f;--accent:#e4570f;--surface:#ffffff}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]) .m.ashore{--ink:#e4ecf3;--accent:#ff7a33;--surface:#112131} }
:root[data-theme="dark"] .m.ashore{--ink:#e4ecf3;--accent:#ff7a33;--surface:#112131}
.demo{background:var(--accent-soft)}
/* statistics charts: "back" bars stay orange so the two series differ */
.fg-back{fill:#e4570f} .fg-lg em.b{background:#e4570f}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]) .fg-back{fill:#ff7a33} :root:not([data-theme="light"]) .fg-lg em.b{background:#ff7a33} }
:root[data-theme="dark"] .fg-back{fill:#ff7a33} :root[data-theme="dark"] .fg-lg em.b{background:#ff7a33}
/* the tenders keep their own colours (orange canopy, dark outline, blue sea line) */
.boat{--accent:#e4570f;--ink:#13212f;--sea:#1f6391}
.boat.shore{--sea:#1f6391}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]) .boat{--accent:#ff7a33;--ink:#e4ecf3;--sea:#5aaee0} }
:root[data-theme="dark"] .boat{--accent:#ff7a33;--ink:#e4ecf3;--sea:#5aaee0}
</style>
'''
css = r'''
<style id="phone-layout">
/* =========== PHONE LAYOUT (demo) — only below 761px, desktop/tablet unchanged =========== */
.bnav,.glance,.paxt{display:none}
@media (max-width:760px){
  body{padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))}
  /* compact header: name, clock, role. The rest moves to More */
  .top .wrap{flex-wrap:nowrap;padding-block:6px;gap:8px}
  .brand svg,.brand > div > span{display:none}
  .brand b{font-size:17px}
  .top .tabs{display:none}
  .who{flex-wrap:nowrap;width:auto;gap:6px}
  .who > .chip:not(.tzbtn):not(.ot), .who .onlbtn, .who .fsbtn, .who .themebtn{display:none}
  .who .chip.ot{display:none}
  .who .tzbtn{padding:3px 8px;font-size:11px}
  .who .tzbtn b{font-size:15px}
  .acct .chip.role{font-size:12px;padding:4px 9px}
  .acct .icon-btn{font-size:11px;padding:4px 6px}
  .demo .wrap{gap:6px;padding-block:5px;font-size:12px}
  .demo .wrap > span:first-child{display:none}
  .demo .seg button{padding:5px 8px;font-size:12px}
  /* bottom bar */
  .bnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:40;background:var(--surface);border-top:1px solid var(--line);
    padding:4px 4px calc(4px + env(safe-area-inset-bottom,0px));box-shadow:0 -6px 16px -10px rgba(6,14,22,.35)}
  .bnav > a,.bnav summary{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 0 4px;min-height:52px;justify-content:center;
    color:var(--muted);text-decoration:none;font-family:var(--f-display);font-weight:600;font-size:12px;letter-spacing:.06em;text-transform:uppercase;position:relative;cursor:pointer;list-style:none;border-radius:10px}
  .bnav summary::-webkit-details-marker{display:none}
  .bnav svg{width:24px;height:24px}
  .bnav > a[aria-current="page"], .bnav .more[data-on] summary, .bnav .more[open] summary{color:var(--accent)}
  .bnav .bdg{position:absolute;top:2px;left:calc(50% + 6px);min-width:18px;height:18px;border-radius:9px;background:var(--accent);color:#fff;font-style:normal;font-size:11px;font-family:var(--f-body,inherit);display:flex;align-items:center;justify-content:center;padding:0 4px;letter-spacing:0}
  .bnav .bdg.warnb{background:var(--crit)}
  .bnav .more{flex:1;display:flex}
  .bnav .more summary{width:100%}
  .msheet{position:fixed;left:8px;right:8px;bottom:calc(70px + env(safe-area-inset-bottom,0px));background:var(--surface);border:1px solid var(--line);border-radius:16px;
    box-shadow:0 12px 40px rgba(6,14,22,.35);padding:8px;display:flex;flex-direction:column;gap:2px}
  .msheet > a{padding:14px 12px;border-radius:10px;text-decoration:none;color:var(--ink);font-weight:600;font-size:16px}
  .msheet > a[aria-current="page"]{background:var(--sea-tint);color:var(--sea)}
  .msheet .mrow{display:flex;flex-wrap:wrap;gap:6px;border-top:1px solid var(--line);padding:8px 4px 4px;margin-top:4px}
  .msheet .mrow button{flex:1 1 auto;min-height:42px;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);border-radius:10px;font-weight:600;font-size:14px}
  .toast{bottom:calc(80px + env(safe-area-inset-bottom,0px))}

  /* day line: port name, then one swipeable row of chips, then one row of buttons */
  .dayline{gap:6px 8px;align-items:center}
  .dayline h1{font-size:26px}
  .dayline > .sub{display:none}
  .dayline .dinfo{order:5;flex:1 0 100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -12px;padding:0 12px}
  .dayline .dinfo::-webkit-scrollbar{display:none}
  .dayline .spacer{display:none}
  .dayline .animbtn{display:none}
  .dayline > .pinbtn, .dayline > .btn{order:6}
  .dayline > .btn.small{min-height:38px;padding:6px 12px;font-size:14px}
  .dayline > [data-act="edit-day"], .dayline > [data-act="close-day"]{display:none}
  .dayline .dinfo .otchip{order:-1}
  .msheet .mrow button.dang{color:var(--crit);border-color:color-mix(in srgb,var(--crit) 40%,transparent)}

  /* big numbers */
  .m.ashore .v{font-size:44px}

  /* glance (Hotel / Tech / Shore) */
  .glance{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 0}
  .gt{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:3px;border-top:4px solid var(--sea)}
  .gt.toshore{border-top-color:var(--accent)}
  .gt small{font-family:var(--f-display);font-weight:600;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .gt > b{font-family:var(--f-display);font-size:26px;line-height:1}
  .gt > b.none{font-size:16px;color:var(--muted);font-weight:600}
  .gt > span{font-size:13px;color:var(--muted)} .gt > span b{color:var(--ink);font-size:15px}
  .gt em{font-style:normal;font-size:12px;color:var(--muted)} .gt em b{color:var(--ink)}
  .gt em.al{color:var(--ok);font-weight:600}

  /* board: one card per boat, lanes Ship · In transit · Shore kept, boat image kept */
  .board{background:transparent;border:0;box-shadow:none;display:flex;flex-direction:column;gap:8px;overflow:visible}
  .board .grow.head{background:transparent;border:0;position:sticky;top:var(--toph,48px);z-index:5;background:var(--bg)}
  .board .grow.head .cb{visibility:hidden}
  .board .grow:not(.head){background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden;box-shadow:var(--shadow)}
  .board.ro .grow:not(.head):not(.off){grid-template-columns:74px repeat(3,minmax(0,1fr));grid-template-areas:"b s t h" "a a a a"}
  .board .grow > div,.board .grow > button{border-bottom:0}
  .cs,.ct,.ch{min-height:0;padding:8px 2px}
  .tok .ring{display:none}
  .tok .boat{width:84px}
  .paxt{display:block;font-size:12px;color:var(--muted);text-align:center;margin-top:-2px}
  .tok .tag{font-size:10.5px;padding:2px 5px;max-width:100%;white-space:normal;text-align:center}
  .cb{padding:8px 4px}
  .bn{font-size:24px}
  /* the next move as one big button on each card (Deck / Admin) */
  .board.ro .grow:not(.head) .ca{display:flex;border-top:1px solid var(--line);padding:8px;gap:8px;flex-wrap:wrap}
  .board.ro .grow:not(.head) .ca:empty{display:none}
  .ca .btn{flex:1 1 0;min-height:50px;font-size:17px;font-weight:700;border-radius:12px}
  .ca .btn.small.ghost{flex:0 0 auto;min-height:50px;font-size:14px}
  .ca .wait{flex:1;text-align:center;color:var(--muted);font-size:14px;padding:12px 0}
  .board .sep{border:0;background:transparent;padding:10px 2px 0}
  .board.ro .grow.off{grid-template-columns:74px minmax(0,1fr);grid-template-areas:"b o" "a a"}
  .board.ro .grow.off .offc{grid-area:o;grid-column:auto;padding:8px 10px;justify-content:flex-start}
  .board.ro .grow.off .offc b{white-space:nowrap}

  /* departure / arrival sheets: bigger keypad */
  .kp{gap:8px}
  .kp button{min-height:58px;font-size:26px}
  .modal{border-radius:18px 18px 14px 14px}
}
</style>
'''
rep('<div id="app"></div>', css + THEME + '<div id="app"></div>')
s=s.replace('<title>','<title>DEMO phone · ',1)
rep('family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600;700&', 'family=Inter+Tight:wght@500;600;700&family=Inter:wght@400;500;600;700&')
rep('<b>Tendering Operations</b>', '<b><span class="ln">Tendering Operations</span><span class="sn">Tender Ops</span></b>')
open(p,'w').write(s)
