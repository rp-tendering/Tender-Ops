"""Builds the claude.ai Artifact copy of demo/phone-layout.html:
always the phone layout, shown inside a phone frame on wide screens."""
import re, sys
out = sys.argv[1]
s = open('demo/phone-layout.html').read()
s = re.sub(r'<!doctype html>\s*<html[^>]*>\s*<head>', '', s, count=1, flags=re.I)
s = re.sub(r'<link rel="(manifest|icon)"[^>]*>\n?', '', s)
s = re.sub(r'<meta name="viewport"[^>]*>', '<meta name="claude:viewport-fit-sides" content="cover">', s, count=1)
s = re.sub(r'<title>[^<]*</title>', '<title>Tender Ops phone demo</title>', s, count=1)
s = s.replace('</head>', '', 1); s = re.sub(r'<body[^>]*>', '', s, count=1)
s = s.replace('</body>', '').replace('</html>', '')
# media queries: behave as a 390px wide phone at any window size
def mq(m):
    kind, n = m.group(1), int(m.group(2))
    ok = n >= 390 if kind == 'max' else n <= 390
    return '@media ' + ('all' if ok else 'not all')
s = re.sub(r'@media \((max|min)-width:\s*(\d+)px\)', mq, s)
s = s.replace('matchMedia("(max-width: 640px)")', 'matchMedia("all")')
s = s.replace('window.scrollTo(0, 0)', '(window.scrollTo(0, 0), document.getElementById("scr").scrollTo(0, 0))')
# phone frame
assert s.count('<div id="app"></div>') == 1 and s.count('<div id="modal-root"></div>') == 1
s = s.replace('<div id="app"></div>', '<div id="phone"><div id="scr"><div id="app"></div></div>')
s = s.replace('<div id="modal-root"></div>', '<div id="modal-root"></div></div>')
frame = '''<style id="phone-frame">
@media (min-width:520px){
  html{background:#cfd8e2 !important;height:100%}
  body{background:#cfd8e2 !important;min-height:100%;display:flex;align-items:center;justify-content:center;padding:16px 0 !important}
  body::before{display:none}
  #phone{width:390px;height:min(844px,calc(100vh - 32px));flex:none;border:12px solid #1b1f24;border-radius:48px;overflow:hidden;
    transform:translateZ(0);background:var(--bg);box-shadow:0 24px 60px rgba(6,14,22,.35)}
  #scr{height:100%;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
  #scr::-webkit-scrollbar{display:none}
}
</style>'''
s = s.replace('<div id="phone">', frame + '\n<div id="phone">', 1)
open(out, 'w').write(s)
