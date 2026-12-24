/* Aggiornamento automatico dell'app (aggiunto solo in pubblicazione, index.html non lo contiene).
   Ogni 5 minuti, e quando l'app torna in primo piano, legge version.json. Se c'e' una versione nuova
   ricarica la pagina SOLO in un momento sicuro:
     - c'e' rete;
     - nessuna finestra aperta (modal, pop-up da confermare) e nessun campo in cui si sta scrivendo;
     - Firebase non ha registrazioni in attesa di invio;
     - l'app e' appena tornata in primo piano, oppure nessuno la tocca da 3 minuti.
   Se il momento sicuro non arriva entro 15 minuti compare il pulsante "New version available · Tap to update". */
(function () {
  var V = "__VERSIONE__", CHECK = 5 * 60e3, IDLE = 3 * 60e3, FALLBACK = 15 * 60e3;
  var pending = null, seenAt = 0, lastInput = Date.now(), btn = null;

  ["pointerdown", "keydown", "touchstart", "wheel", "input"].forEach(function (e) {
    addEventListener(e, function () { lastInput = Date.now(); }, {passive: true, capture: true});
  });

  function busy() {
    if (document.querySelector("#rpbar, [data-act=prac-exit]")) return true;   /* replay o prova in corso */
    var m = document.getElementById("modal-root");
    if (m && m.children.length) return true;
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    return document.body.classList.contains("printing");
  }
  function nothingToSend() {
    try {
      if (window.firebase && firebase.apps && firebase.apps.length) {
        return Promise.race([
          firebase.firestore().waitForPendingWrites().then(function () { return true; }),
          new Promise(function (r) { setTimeout(function () { r(false); }, 2000); })
        ]).catch(function () { return false; });
      }
    } catch (e) { return Promise.resolve(false); }
    return Promise.resolve(true);
  }
  function tried() { try { return sessionStorage.getItem("tom.upd.tried") === pending; } catch (e) { return false; } }
  function reload() {
    try { sessionStorage.setItem("tom.upd.tried", pending); } catch (e) {}
    location.replace(location.pathname + "?v=" + encodeURIComponent(pending) + location.hash);
  }
  function showButton() {
    if (btn) return;
    btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "New version available · Tap to update";
    btn.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom));z-index:99998;background:#13212f;color:#fff;border:0;border-radius:999px;padding:10px 18px;font:600 14px/1.2 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3);cursor:pointer;white-space:nowrap";
    btn.onclick = reload;
    document.body.appendChild(btn);
  }
  function fallback() { if (Date.now() - seenAt > FALLBACK || tried()) showButton(); }
  function attempt(justBack) {
    if (!pending || !navigator.onLine || document.hidden) return;
    if (tried() || busy() || (!justBack && Date.now() - lastInput < IDLE)) return fallback();
    nothingToSend().then(function (ok) { if (ok && !busy()) reload(); else fallback(); });
  }
  function check(justBack) {
    if (!navigator.onLine) return;
    fetch("version.json?t=" + Date.now(), {cache: "no-store"})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.v || j.v === V) return;
        if (pending !== j.v) { pending = j.v; seenAt = Date.now(); if (btn) { btn.remove(); btn = null; } }
        attempt(justBack);
      })
      .catch(function () {});
  }

  /* copia dell'app sul dispositivo, per aprirla senza internet (vedi sw.js) */
  if ("serviceWorker" in navigator) {
    var reg = function () { navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).catch(function () {}); };
    if (document.readyState === "complete") reg(); else addEventListener("load", reg);
  }

  setTimeout(function () { check(false); }, 5000);
  setInterval(function () { check(false); }, CHECK);
  setInterval(function () { attempt(false); }, 30e3);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) check(true); });
  addEventListener("online", function () { check(false); });
})();
