// Uso: node prepara.js <cartella-del-sito> <versione>
// Scrive version.json e sw.js (copia dell'app per aprirla senza internet) e aggiunge aggiornamento.js in fondo a index.html.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const COPIA_OFFLINE = true;   // false = toglie la copia dai dispositivi e torna tutto come prima della copia
const [site, base] = process.argv.slice(2);
if (!site || !base) { console.error("uso: node prepara.js <cartella> <versione>"); process.exit(1); }
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const upd = read("aggiornamento.js"), sw = read(COPIA_OFFLINE ? "sw.js" : "sw-spento.js");
// la versione cambia se cambia l'app oppure uno di questi due script
const version = crypto.createHash("sha256").update(base + upd + sw).digest("hex").slice(0, 10);

const page = path.join(site, "index.html");
const html = fs.readFileSync(page, "utf8");
const i = html.lastIndexOf("</body>");
if (i < 0) { console.error("index.html senza </body>"); process.exit(1); }

// indirizzi da tenere sul dispositivo, letti da index.html
const v = html.match(/const V = "([\d.]+)"/), m = html.match(/for \(const m of (\[[^\]]+\])\) await loadScript/);
const libs = v && m ? JSON.parse(m[1]).map(n => `https://www.gstatic.com/firebasejs/${v[1]}/firebase-${n}-compat.js`) : [];
if (COPIA_OFFLINE && !libs.length) { console.error("Indirizzi di Firebase non trovati in index.html: senza, l'app non si aprirebbe offline"); process.exit(1); }
const fonts = [...html.matchAll(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/g)].map(x => x[1].replace(/&amp;/g, "&"));

const fill = (s, k, x) => s.split(k).join(x);
fs.writeFileSync(path.join(site, "version.json"), JSON.stringify({v: version}));
fs.writeFileSync(path.join(site, "sw.js"), fill(fill(fill(sw, "__VERSIONE__", version), "__LIBRERIE__", JSON.stringify(libs)), "__CARATTERI__", JSON.stringify(fonts)));
fs.writeFileSync(page, html.slice(0, i) + "<script>\n" + fill(upd, "__VERSIONE__", version) + "</script>\n" + html.slice(i));
console.log("versione", version, "->", page);
