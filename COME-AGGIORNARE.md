# Come si aggiorna l'app

L'app è pubblicata su https://rp-tendering.github.io/Tender-Ops/ dal branch `main`.
Ogni modifica che arriva su `main` (merge di una pull request o caricamento diretto) viene pubblicata da sola in circa 1 minuto.
La pubblicazione si segue nella scheda **Actions** del repository: giallo = in corso, verde = fatto, rosso = errore.
Se c'è un errore, il sito resta online con l'ultima versione buona.

## Aggiornamento sui dispositivi: automatico

Non serve più aprire `?v=N`. L'app controlla da sola se c'è una versione nuova ogni 5 minuti e quando torna in primo piano.
Si ricarica da sola solo in un momento sicuro:

- c'è rete;
- non c'è nessuna finestra aperta (pop-up da confermare, modifiche in corso) e nessuno sta scrivendo in un campo;
- Firebase non ha registrazioni in attesa di invio;
- l'app è appena tornata in primo piano, oppure nessuno la tocca da 3 minuti.

Se questo momento non arriva entro 15 minuti (per esempio su un tablet usato di continuo), compare in basso il pulsante
**"New version available · Tap to update"**. Basta toccarlo.

Consiglio: pubblicare a giornata chiusa, così gli aggiornamenti arrivano a operazioni ferme.

## Apertura senza internet

Ogni dispositivo tiene una copia dell'app (`sw.js`, creato in pubblicazione). La copia si prepara da sola la prima volta che
l'app si apre con internet, e si aggiorna a ogni versione nuova o ripristinata.

- Con internet l'app arriva sempre dal sito, quindi aggiornamenti e ripristini funzionano come sopra.
- Senza internet si apre la copia, con gli ultimi dati ricevuti. Le registrazioni partono quando torna la linea.
- Serve aver già fatto l'accesso su quel dispositivo: senza internet non si può entrare con la password.

Per togliere la copia da tutti i dispositivi: in `.github/scripts/prepara.js` mettere `COPIA_OFFLINE = false` e pubblicare.
I dati non vengono toccati.

## Storico delle versioni

Ogni pubblicazione viene salvata nella pagina **Releases** del repository con il numero dell'app (`v33`, `v34`…, lo stesso
`APP_VERSION` che Admin vede nell'intestazione). Ci sono anche le versioni precedenti dalla v26.

## Tornare a una versione precedente

1. Apri https://github.com/rp-tendering/Tender-Ops/actions
2. A sinistra scegli **Pubblica app**, poi a destra **Run workflow**.
3. Nel campo **ripristina** scrivi la versione (es. `v32`) e premi il pulsante verde **Run workflow**.

Dopo circa un minuto l'app torna a quella versione e i dispositivi si aggiornano da soli come sopra.
Su `main` compare il commit "Ripristino versione …", così la prossima modifica parte da lì.
Si ripristina solo l'app, **non i dati** su Firebase. Il ripristino lo può lanciare solo chi ha accesso in scrittura al repository.

## Regole Firestore

Non sono toccate da questo sistema: si pubblicano a mano come sempre (Firestore → Regole → Pubblica, a giornata chiusa).

## Impostazione da fare una volta sola

**Settings → Pages → Build and deployment → Source: GitHub Actions.**
Finché resta "Deploy from a branch", il sito continua a pubblicarsi come prima, ma senza aggiornamento automatico e senza Releases.
