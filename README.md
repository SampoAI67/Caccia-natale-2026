# Caccia di Natale

Sito statico pubblicato su Vercel (progetto `caccia-natale-2026`).

## Cambiare l'immagine del pisello
1. Sostituisci `pisello.png` con la tua immagine (stesso nome, PNG con sfondo trasparente, in orizzontale, ~600 px di larghezza).
2. In `pisello.js` aumenta il numero in `pisello.png?v=1` (due volte) → `?v=2`, `?v=3`… così il telefono non usa la vecchia in cache.
3. Fai commit: se la repo è collegata a Vercel, il sito si aggiorna da solo in ~30 secondi.

Le soluzioni non sono qui: `data.js` è cifrato.
