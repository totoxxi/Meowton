# Meowton — Aggiornamenti per versione

Qui va ogni versione, dalla più recente. Come si leggono i numeri di versione è spiegato nel `README.md`.

Per ogni versione:
- **Nuovo**: funzioni aggiunte;
- **Cambiato**: funzioni che si comportano in modo diverso;
- **Corretto**: errori risolti;
- **Da sapere**: cosa deve fare chi aggiorna.

---

## 0.7.1 — 8 dicembre 2026
**Cambiato**
- `README.md`: istruzioni per chi riceve la cartella o lo zip, con cosa fare quando Windows o macOS bloccano lo script di installazione, e l'installazione a mano su Windows.
- Nessuna funzione cambiata rispetto alla 0.7.0.

**Da sapere**
- È la versione da dare al professore per le prove su Windows e su Mac: motore C++ compreso.

**Prove**
- Browser (Chrome): 16 autotest ✅ · After Effects su Mac: 🟡 · Windows: 🟡

## 0.7.0 — 8 dicembre 2026
**Nuovo**
- **Motore fisico in C++.** La simulazione gira su Box2D 2.4.1 compilato in WebAssembly, al posto di planck.js (JavaScript). Con la stessa scena la simulazione è circa 4,5 volte più veloce: 200 corpi per 250 frame in 0,26 s invece di 1,2 s, 600 corpi in 2,0 s invece di 9,0 s (misurato in Chrome, non ancora in After Effects).
- Se il motore C++ non parte (per esempio in una versione molto vecchia di After Effects), Meowton usa planck.js come prima e lo dice nella Diagnostica.
- Il codice del motore e lo script per ricompilarlo sono in `src/engine/`.
- Due autotest nuovi: motore C++ caricato e prova di caduta del motore attivo (16 in tutto).

**Cambiato**
- La Diagnostica mostra quale motore è attivo (Ambiente) e controlla anche la versione di `engine.js`.
- Collision Tolerance, giunti, contatti, muri One-Sided, magneti, acqua e Grenade usano lo stesso motore, con gli stessi valori di prima.
- Gli script di installazione per Mac e Windows attivano la modalità debug anche per CEP 14.
- Il codice della scena che controlla i contatti dei muri One-Sided ora si registra solo se c'è almeno un muro One-Sided (la simulazione è più leggera).

**Da sapere**
- I numeri sono in virgola mobile a 32 bit, come in Box2D nativo, mentre planck.js usava 64 bit. Su scene con tanti corpi che si urtano le traiettorie possono divergere di poco rispetto alla 0.6.2, ma restano fisicamente giuste.
- Sui limiti di Piston e Pivot il nuovo motore si ferma più vicino al limite impostato: 0,000 m contro 0,005 m su un Piston, 0,2° contro 1,4° su un Pivot (prove su scene semplici). Va confrontato con Newton.
- Chi aggiorna: chiudi e riapri il pannello. Se qualcuno non riesce a caricarlo, la Diagnostica dice quale motore è attivo.

**Prove**
- Browser (Chrome): 16 autotest ✅ con il motore C++ · 16 autotest ✅ con il motore di riserva · After Effects su Mac: 🟡 · Windows: 🟡

## 0.6.2 — 7 dicembre 2026
**Cambiato**
- Nome definitivo **Meowton**.
- Cartella ripartita da zero con la struttura del regolamento del progetto, senza file né istruzioni delle versioni precedenti.
- Tolta la compatibilità con il nome usato prima di Meowton: il plugin legge solo impostazioni e identificativi di Meowton.

**Da sapere**
- Installa con lo script della cartella `install/`.
- Nessuna funzione di simulazione è cambiata.

**Prove**
- Browser: 14 autotest ✅ · After Effects su Mac: 🟡 · Windows: 🟡

## 0.6.1 — 7 dicembre 2026
**Cambiato**
- Nuovo nome e icona del gattino (icone del pannello e logo nella barra in alto).
- Struttura della cartella: `README.md`, `CHANGELOG.md`, `VERSION`, `install/`, `docs/` con `GUIDA.md`, `OBIETTIVI.md` e `PROVE.md`.
- Il salvataggio automatico nella cartella di Meowton scrive in Documenti/Meowton Settings, fuori dalla cartella del plugin.

## 0.6.0 — 3 dicembre 2026
Tutte le funzioni di base di Newton 4 descritte nella guida ufficiale.

**Nuovo**
- Forme:
  - forme esatte anche concave, divise in pezzi convessi, ed ellissi come cerchi veri;
  - Mesh Precision, Use Convex Hull;
  - forme aperte con spessore (⌘/Ctrl Alt W / X);
  - testo, null (Null Object Size);
  - Separating Shapes all'avvio.
- Keyframe delle proprietà (◆):
  - pannello con grafico e Loop Type;
  - interpolazioni Linear, Hold, Ease;
  - Copy / Paste Keyframes;
  - anche per i giunti.
- Triggermatic (tasto R), con Sensor e Loop Type.
- Waterlike, Grenade con Grenade Settings, Export Contacts.
- Gravity: vista del vettore, Capture / Apply (null «Gravity»), Inherit From.
- View Options (👁) e Background Color.
- Pannello Settings: Load / Save anche dei file .nwt di Newton, Auto Load, Auto Save su file con identificativo nel commento della comp, Show Shapes Separation At Startup.
- Scene Snapshots (📷).
- Samples Browser con 9 esempi.
- Tabella Bodies con occhio e gruppo; barra spaziatrice premuta e rilasciata = Start / Pause.
- Diagnostica: 14 autotest.

**Da sapere**
- Non ancora provata in After Effects.

## 0.5.0 — 3 dicembre 2026
**Nuovo**
- Diagnostica (Help → Diagnostica…):
  - versioni di tutti i file con controllo che coincidano;
  - ambiente;
  - autotest;
  - registro degli errori;
  - modalità debug;
  - report da copiare o salvare;
  - pulsante ⚠ quando c'è un errore.
- Allineamento alla guida ufficiale di Newton 4:
  - Body Properties con schede General / Advanced, • Reset e ⤨ Randomize;
  - Collision Group A–E;
  - Hidden;
  - Solver con Time Divider e Collision Tolerance;
  - Magnetism;
  - Teleportation del corpo;
  - Comp Wall Settings con Looping World e From Body;
  - menu del tasto destro come nella guida;
  - pannello Info.

**Cambiato**
- Valori predefiniti di Newton: 100 px = 1 m, gravità 10, Friction 0.5, Bounciness 0.3, colori delle Preferenze. Le impostazioni salvate con la 0.4 vengono convertite da sole.
- Il Render scrive i keyframe dall'in-point di ogni livello, come Newton (confrontato con i file del tutorial hello_you).
- Collision Tolerance tarata sul file .nwt del tutorial (50 = 0.001).

**Corretto**
- Ogni file dichiara la sua versione e gli script si caricano con `?v=`, così After Effects non usa file vecchi rimasti in memoria. Il controllo è nato dopo aver trovato i file tornati alla versione del 26 novembre.

## 0.4.0 — dicembre 2026
**Nuovo**
- Effetto popcorn del tutorial di Motion Boutique.
- Randomizer (⌘/Ctrl Alt Shift R) con Position, Rotation e le altre proprietà, più In Point (extra di Meowton al posto dello script Rift).
- Comp Wall Settings: Friction, Bounciness, Infinite Wall, One-Sided Wall, Teleportation Portal (Looping World).
- I corpi entrano all'in-point del loro livello: prima restano fermi e semitrasparenti.
- Il Render crea «nome_Sim_01» con numerazione progressiva.

## 0.3.0 — 26 novembre 2026
Prima prova completa in After Effects 2027.

**Nuovo**
- Pannelli numerati (Alt 1–8, Alt 0, ⌘/Ctrl Alt 1).
- Menu File / Edit / Window / Help.
- Copy / Paste Body Settings e Joint Settings.
- Load / Save Settings (Alt O / Alt S).
- Preferenze (⌘/Ctrl Alt P).
- Actions History.
- Guida e finestra delle scorciatoie.
- Tasti C e X.

**Corretto (durante la prova in After Effects)**
- Menu a tendina sostituiti da menu disegnati dal pannello.
- Tastiera trattenuta da After Effects.
- Layout adattivo.
- Direzione della gravità come Newton (90° = giù).
- Velocità come Magnitude / Direction.
- Nomi dei parametri dei giunti come in Newton.
- Forma predefinita = contorno del livello.

## Prima della 0.3.0 — novembre 2026
- **Fase 1:**
  - struttura del pannello e installazione per Mac e Windows;
  - tipi di corpo Dynamic, Static, Dormant, Kinematic, Dead;
  - proprietà dei corpi, gravità, muri, anteprima;
  - Render in keyframe.
- **Fase 2:**
  - giunti Distance, Pivot, Piston, Spring, Wheel, Blob, Weld;
  - AEmatic;
  - forme dal contorno del livello;
  - undo / redo;
  - pan e zoom.
