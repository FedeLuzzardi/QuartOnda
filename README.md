# Quartonda

App web installabile per i subwoofer degli eventi live. Un percorso guidato porta alla configurazione consigliata per sub, palco e spazio a disposizione, scelta come miglior compromesso per la situazione, con le alternative, e raccoglie i calcoli rapidi da palco. Funziona senza rete.

**https://fedeluzzardi.github.io/QuartOnda/**

## Struttura

| File | Contenuto |
|---|---|
| `js/engine.js` | Motore di calcolo, senza dipendenze dall'interfaccia |
| `js/models.js` | Archivio dei sub, solo dati da scheda tecnica con fonte |
| `js/styles.js` | Colori, scuro e chiaro |
| `js/advice.js` | Motivazioni, pro e contro, avvisi, procedura di misura |
| `js/draw.js`, `js/sheet.js` | Pianta quotata, mappe di direttività, scheda A4 in immagine e PDF |
| `js/wave.js`, `js/scene.js` | Animazione d'ingresso e disegno della creazione guidata |
| `js/app.js`, `js/worker.js` | Interfaccia e calcolo in secondo piano |
| `sw.js` | Uso offline. A ogni pubblicazione va cambiata la versione `V` |

## Modello e limiti

I sub sono sorgenti puntiformi omnidirezionali su un piano, in campo libero. Pareti, palco, direttività propria, fase del preset e centro acustico non sono nel modello. Delay, polarità e livelli sono valori di partenza, da verificare con la misura.

## Test

`npm test` (servono Node 20+, Python con NumPy e gcc) lancia tre controlli.

1. **Motore**: formule, gruppi di impostazione, limiti di spazio, cabinet che non si sovrappongono.
2. **Somma nel tempo** (`test/independent_sim.py`): ogni sub emette un impulso, gli impulsi si sommano nel punto d'ascolto e una FFT dà la risposta. Non usa il codice del motore.
3. **Equazione delle onde 3D** (`test/fdtd.c`): gradiente ed end-fire risolti su griglia, senza formule di fase.

## Licenze

Carattere Host Grotesk, licenza SIL OFL (in `fonts/`). Il progetto non è affiliato ai marchi citati.
