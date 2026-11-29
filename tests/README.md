# Tests

Tests for the passenger counts (ashore, on tenders, back on board), the return
estimate (how many tenders are still needed) and the day and period report totals.

```
npm install   # once: installs acorn, used to read index.html
npm test
TENDER_OPS_HTML=../tendering-ops-deck-offline.html npm test   # same tests on the Deck offline file
```

The app is still one file with no build. `load-app.js` reads the `<script>` in
`index.html`, takes the functions it needs by name and runs them in a sandbox,
so the tests always check the code the app actually runs. If a function the
tests need is renamed or removed, the tests say which one.
