# Meowton

<img src="extension/icons/meowton_icon_512.png" width="96" alt="Icona di Meowton: testa di gattino">

Plugin di fisica 2D per After Effects, su macOS e Windows. **Versione 0.7.1.**

Meowton riproduce **Newton 4** di Motion Boutique, con tutte le sue funzioni, e dopo la versione 1.0 ne aggiungerà di nuove. Il nome è Newton con il «meow» dei gattini: resta il legame con la fisica, e il gattino è l'icona.

**Stato:** le funzioni di base di Newton 4 sono tutte nel codice. Quelle aggiunte dopo il 26 novembre 2026 non sono ancora state provate in After Effects. Il dettaglio è in `docs/OBIETTIVI.md`.

---

## Cosa c'è nella cartella
```
Meowton/
├── README.md         questo file: cos'è, installazione, versioni
├── CHANGELOG.md      gli aggiornamenti, versione per versione
├── VERSION           il numero della versione attuale
├── install/          installazione
│   ├── install_mac.command
│   └── install_windows.bat
├── docs/             documentazione
│   ├── GUIDA.md      cosa fa Meowton: interfaccia, funzioni, comandi, Diagnostica
│   ├── OBIETTIVI.md  cosa deve fare, a che punto è ogni funzione, strada verso la 1.0
│   └── PROVE.md      prove da fare a mano in After Effects, e come segnalare un problema
├── src/engine/       il motore fisico in C++ (sorgente) e lo script per compilarlo
└── extension/        il plugin (codice del pannello)
    ├── CSXS/manifest.xml   registrazione in After Effects e versione
    ├── index.html, css/    interfaccia
    ├── js/                 pannello e motore fisico (js/lib/meowton_engine.js è il motore C++ già compilato)
    ├── jsx/host.jsx        la parte che lavora dentro After Effects
    └── icons/              icona del gattino
```

## Installazione
1. Chiudi After Effects.
2. Lancia lo script del tuo sistema:
   - **Mac:** doppio clic su `install/install_mac.command`. Se macOS lo blocca: clic destro → Apri.
   - **Windows:** doppio clic su `install/install_windows.bat`.
3. Apri After Effects → **Finestra → Estensioni → Meowton**.

L'installazione non copia i file: crea un collegamento alla cartella `extension`. Per questo:
- la cartella Meowton deve restare dove l'hai installata. Se la sposti, rilancia lo script;
- dopo un aggiornamento basta chiudere e riaprire il pannello. Se è cambiato `host.jsx`, riavvia After Effects.

Il plugin non è firmato: lo script attiva la modalità debug di CEP, che serve per caricare le estensioni non firmate.

## Condividerlo
Manda lo zip della cartella `Meowton` (o la cartella intera). Chi la riceve:
1. decomprime lo zip e mette la cartella `Meowton` dove vuole tenerla, per esempio in Documenti. Non va rinominata né spostata dopo l'installazione;
2. chiude After Effects e lancia lo script di `install/`;
3. riapre After Effects, apre **Finestra → Estensioni → Meowton** e segue `docs/PROVE.md` per provarlo.

**Se il sistema blocca lo script** (succede quando la cartella arriva da internet o da un'email):
- **Windows:** compare «Windows ha protetto il PC». Clic su **Ulteriori informazioni**, poi **Esegui comunque**. Lo script non chiede i permessi di amministratore. Se compare una finestra nera che chiede di premere un tasto, vuol dire che ha finito.
- **Mac:** clic destro sul file → **Apri** → **Apri**. In alternativa: Impostazioni di Sistema → Privacy e sicurezza → **Apri comunque**. Se il file non si apre nemmeno così, da Terminale: `bash install/install_mac.command` (scrivi `bash `, trascina il file nella finestra e premi Invio).

**Windows senza lo script:** se non si riesce a lanciare il `.bat`, copia la cartella `extension` in `%APPDATA%\Adobe\CEP\extensions\Meowton`, poi, in un Prompt dei comandi, attiva la modalità debug di CEP ripetendo questo comando per i numeri 11, 12, 13 e 14: `reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f`.

## Il motore fisico
La simulazione usa **Box2D 2.4.1 scritto in C++ e compilato in WebAssembly**, lo stesso tipo di motore di Newton. È un solo file, `extension/js/lib/meowton_engine.js`, uguale su Mac e Windows: non serve nessuna installazione in più. Se il file non si carica, Meowton usa planck.js e la Diagnostica lo segnala.

Per ricompilarlo (serve solo a chi modifica il motore): installa Emscripten, poi `bash src/engine/build.sh`. Lo script scarica Box2D, applica la modifica sulla tolleranza e rigenera il file.

## Numeri di versione
Meowton usa tre numeri, **A.B.C** (il sistema si chiama «versionamento semantico»):

| Numero | Quando cambia | Esempio |
|---|---|---|
| **C**, il terzo | Correzioni e piccoli ritocchi, nessuna funzione nuova | 0.7.1 → 0.7.2 |
| **B**, quello centrale | Funzioni nuove. Il terzo torna a 0 | 0.7.1 → 0.8.0 |
| **A**, il primo | Cambi grandi. Il secondo e il terzo tornano a 0 | 0.9.3 → 1.0.0 |

- Finché il primo numero è **0**, il plugin è in sviluppo. Dalla 0.9.x è in **Beta**: tutte le funzioni ci sono, si correggono gli errori.
- **1.0.0** è la prima versione da pubblicare e condividere: tutte le funzioni di Newton 4 provate in After Effects su Mac e Windows.
- Dopo la 1.0 il primo numero sale solo per cambi che rompono la compatibilità, per esempio se i file di impostazioni vecchi non si potessero più aprire.
- Quattro numeri, come 1.0.1.1, non servono: il quarto si usa a volte come numero automatico di compilazione.

### Come si pubblica una versione nuova
Il numero va cambiato in tutti questi punti insieme. La Diagnostica controlla che i punti da 2 a 6 coincidano.
1. `VERSION`.
2. `extension/CSXS/manifest.xml`: `ExtensionBundleVersion` e `Version`.
3. `extension/js/scene.js`: `N.VERSION`.
4. La riga `N.MODULES` all'inizio di ogni file in `extension/js/` (compreso `engine.js`).
5. `extension/jsx/host.jsx`: `Meowton.VERSION`.
6. `extension/index.html`: i `?v=` dei fogli di stile e degli script.
7. `CHANGELOG.md`: una voce nuova in cima.
8. `docs/OBIETTIVI.md`: aggiorna lo stato delle funzioni.
9. In After Effects: Diagnostica con tutte le versioni ✓, poi le prove di `docs/PROVE.md`.

## Problemi
☰ → Help → Diagnostica… → **Salva report…**, poi segui l'ultima sezione di `docs/PROVE.md`.
