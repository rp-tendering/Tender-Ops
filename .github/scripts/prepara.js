// Uso: node prepara.js <cartella-del-sito> <versione>
// Scrive version.json e aggiunge aggiornamento.js in fondo a index.html.
const fs = require("fs"), path = require("path");
const [site, version] = process.argv.slice(2);
if (!site || !version) { console.error("uso: node prepara.js <cartella> <versione>"); process.exit(1); }
fs.writeFileSync(path.join(site, "version.json"), JSON.stringify({v: version}));
const js = fs.readFileSync(path.join(__dirname, "aggiornamento.js"), "utf8").replace("__VERSIONE__", version);
const page = path.join(site, "index.html");
const html = fs.readFileSync(page, "utf8");
const i = html.lastIndexOf("</body>");
if (i < 0) { console.error("index.html senza </body>"); process.exit(1); }
fs.writeFileSync(page, html.slice(0, i) + "<script>\n" + js + "</script>\n" + html.slice(i));
console.log("versione", version, "->", page);
