# Meowton — Prove manuali

Checklist per provare Meowton 0.7.0 in After Effects, da fare dopo ogni versione nuova. Come si usano le funzioni è spiegato in `GUIDA.md`.

Chiunque può seguirla, senza conoscere il codice. Ogni prova dice cosa fare e cosa deve succedere. Segna ✓ se va e ✕ se non va; per ogni ✕ annota cosa è successo e salva il report della Diagnostica (ultima sezione).

### Prima di iniziare
- [ ] Meowton installato con lo script della cartella `install/` (vedi `README.md`).
- [ ] After Effects riavviato dopo l'ultimo aggiornamento di Meowton.
- [ ] Un progetto nuovo **salvato** su disco: serve per Auto Save.
- [ ] Finestra → Estensioni → Meowton: il pannello si apre.

### A. Installazione e Diagnostica
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| A1 | ☰ → Help → Diagnostica… | Sezione Versioni: tutte le righe 0.7.0 con ✓, `host.jsx` compreso |
| A2 | Esegui autotest | 16 prove ✓ (la seconda dice il motore: «Box2D C++ (WebAssembly)») |
| A3 | Guarda la sezione Ambiente | Compaiono la versione di After Effects, il sistema, il nome del progetto e **Motore fisico: Box2D C++ (WebAssembly)**. Se c'è scritto planck.js, copia il motivo che compare e mandalo |
| A4 | Chiudi la Diagnostica | Il pulsante rosso ⚠ non c'è (nessun errore) |
| A5 | Finestra → Estensioni | C'è la voce «Meowton»; quando il pannello è agganciato, l'icona è il gattino |

### B. Samples Browser (crea comp in After Effects)
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| B1 | ☰ → File → Samples Browser… → Popcorn → Open | Nasce la comp «Meowton Sample - Popcorn» con circa 100 livelli; Meowton la carica |
| B2 | Play | Le pillole entrano a frame diversi al centro e si spingono via, come nel tutorial |
| B3 | Export → Render | Nasce «Meowton Sample - Popcorn_Sim_01» con i keyframe di posizione e rotazione dall'in-point di ogni livello |
| B4 | Ripeti B1–B2 con Catena, Auto, Soft body, Magnetism, Waterlike, Grenade, Teleportation, Triggermatic | Ogni esempio fa quello che dice la sua descrizione nel Samples Browser |
| B5 | Reload Initial Scene | Torna la comp aperta prima |

### C. Forme
Crea una comp 1920×1080 con questi livelli:
- un rettangolo, un'ellisse e una stella (livelli forma);
- una forma a «C» disegnata con la penna;
- un tracciato aperto con tratto spesso;
- un livello di testo;
- un null;
- un livello forma con due rettangoli.

| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| C1 | Carica comp | Chiede la separazione del livello con due rettangoli |
| C2 | Separate | Il livello diventa due livelli: l'originale prende il nome «nome 1» e nasce «nome 2» |
| C3 | 👁 → Mesh | La C e la stella sono divise in pezzi convessi; l'ellisse è un cerchio |
| C4 | Seleziona il testo, poi Play | Il testo urta con la forma dei caratteri (non con un rettangolo) |
| C5 | Seleziona il tracciato aperto, poi ⌘/Ctrl Alt W più volte | Lo spessore di collisione aumenta; ⌘/Ctrl Alt X lo riduce |
| C6 | Use Convex Hull sulla C | La C diventa piena |
| C7 | Mesh Precision da 2 a 0.5 e poi a 5 | Meno punti, poi più punti sulle curve |
| C8 | Preferenze → Null Object Size 50 | Il null diventa un quadrato di 50 px |

### D. Corpi e Body Properties
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| D1 | Rettangolo largo in basso → S (Static); muro Bottom acceso; Play | Gli altri cadono e si fermano sopra |
| D2 | Un livello con keyframe di posizione → Carica comp | Diventa AEmatic e segue la sua animazione |
| D3 | Un corpo → A (Dormant) | Resta fermo finché un altro non lo tocca |
| D4 | Un corpo → E (Dead) | Non partecipa |
| D5 | Un corpo in Collision Group B, con A spento in Collide With, che cade su un corpo del gruppo A | Lo attraversa |
| D6 | Friction, Bounciness, Density, Velocity, Gravity Scale, Fixed Rotation: cambiane uno per volta | L'effetto si vede subito nell'anteprima dopo Play |
| D7 | • accanto a una proprietà | Torna al valore predefinito |
| D8 | Sposta l'in-point di un livello a 2 secondi, Play | Il corpo resta semitrasparente e fermo fino a 2 s |

### E. Giunti
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| E1 | Due corpi → Distance | Restano a distanza costante |
| E2 | Ripeti con Pivot, Piston, Spring, Wheel, Weld; più corpi → Blob | Ogni giunto si comporta come in Newton |
| E3 | Strumento Anchor (Y), trascina gli agganci | Gli agganci si spostano; con ⌘/Ctrl si attaccano a un vertice |
| E4 | Joint Properties → ◆ su Active: acceso al frame 0, spento al frame 50 | Il giunto si stacca al frame 50 |
| E5 | Alt W | Tolti i giunti dei corpi selezionati |

### F. Gravità
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| F1 | Trascina il vettore nella vista Gravity | Magnitude e Direction cambiano; Play conferma la nuova gravità |
| F2 | Capture, poi trascina nella vista mentre la timeline scorre | Al termine compare «Gravità registrata: N frame» |
| F3 | Apply | In After Effects nasce il null guida «Gravity» con keyframe di posizione; Inherit From è acceso su quel livello |
| F4 | Sposta a mano i keyframe del null «Gravity», Play | La gravità segue il null |
| F5 | Spegni Inherit From | Torna la gravità fissa |

### G. Muri
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| G1 | Accendi i quattro muri | I corpi restano nella comp |
| G2 | ⚙ → Bottom: Teleportation Portal, Looping World | Chi esce dal basso rientra dall'alto |
| G3 | ⚙ → Top: One-Sided Wall | Si entra dall'alto ma non si esce |
| G4 | ⚙ → All: Friction 0 e Bounciness 1 | I corpi rimbalzano e scivolano sui muri |

### H. Keyframe delle proprietà
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| H1 | ◆ su Gravity Scale, + al frame 0 (valore 0), + al frame 30 (valore 1) | Il corpo sta fermo e cade dal frame 30; il ◆ è arancione |
| H2 | Loop Type Ping Pong | Il valore va avanti e indietro tra i keyframe |
| H3 | Clic destro → Copy Keyframes, poi su un altro corpo Paste Keyframes | Il secondo corpo riceve gli stessi keyframe |
| H4 | × (Remove All) | Il ◆ torna grigio |

### I. Randomizer
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| I1 | Seleziona 20 corpi, ⌘/Ctrl Alt Shift R, Position X 0–500 Y 0–300, OK | Sono sparsi in un'area 500×300 attorno a dove erano |
| I2 | Rotation da −30 a 30 | Rotazioni diverse |
| I3 | In Point da 0 a 100 | In After Effects gli in-point dei livelli cambiano |
| I4 | Color | Colori diversi nell'anteprima |

### J. Funzioni speciali
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| J1 | Triggermatic (R) su un livello animato, Sensor = un corpo che viene colpito | L'animazione parte solo al contatto |
| J2 | Waterlike su un rettangolo grande, Static; corpi con Density diverse sopra | I leggeri galleggiano, i pesanti affondano |
| J3 | Grenade su un corpo, ⚙, + uno scoppio al frame 30 | Al frame 30 i corpi vicini vengono spinti via; con il corpo selezionato si vedono i raggi |
| J4 | Magnetism Attraction su un corpo | Gli altri vengono attirati; Repulsion li allontana |
| J5 | Teleportable su un corpo, Destination = un altro corpo | Al contatto il corpo viene spostato alla destinazione |
| J6 | Export Contacts su un corpo che urta, Render | Nella comp esportata il livello ha lo slider «Contacts» con un keyframe a ogni contatto |

### K. Salvataggio e file
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| K1 | Con progetto salvato e Auto Save acceso, cambia una proprietà | Accanto al progetto compare «MeowtonSettings_….xml»; il commento della comp contiene «MeowtonSettings_…» |
| K2 | Chiudi e riapri il pannello, Carica comp | Con Auto Load le impostazioni tornano |
| K3 | Save… e poi Load… dello stesso file | Tutto torna uguale |
| K4 | Load… di `hello_you.nwt` (tutorial di Newton) | Corpi trovati, gravità 0, Sub-steps 50, attrito 50; la barra di stato dice cosa è stato ignorato |
| K5 | 📷, cambia qualcosa, doppio clic sullo snapshot | Le impostazioni tornano a quelle dello snapshot; Canc lo elimina |
| K6 | Preferenze → Auto-Save Location → Custom Location, ⚙ | Si apre la scelta della cartella; il file viene scritto lì |

### L. Interfaccia
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| L1 | 👁 View Options: accendi e spegni ogni voce | L'anteprima mostra o nasconde la voce |
| L2 | Quadrato del colore di sfondo | Cambia lo sfondo dell'anteprima |
| L3 | Alt H su un corpo, poi Alt U | Il corpo sparisce dall'anteprima e torna |
| L4 | Clic destro → Set Position… / Set Rotation… / Set Color… | Il valore viene applicato ai corpi selezionati |
| L5 | Barra spaziatrice premuta e rilasciata | Start/Pause; tenuta premuta = strumento Hand |
| L6 | Info (Alt 7) durante il Play | Bodies, Polygons, Contacts cambiano |
| L7 | Undo / Redo e Actions History | Le azioni si annullano e si ripetono |

### M. Motore fisico C++ (novità della 0.7.0)
| # | Cosa fare | Cosa deve succedere |
|---|---|---|
| M1 | Samples Browser → Popcorn, Play, poi Export → Render. Guarda nella Diagnostica (Modalità debug accesa) i tempi della simulazione | Il Popcorn si comporta come nella 0.6.2 (le pillole entrano e si spingono via). Il tempo della simulazione è scritto nel registro: annotalo |
| M2 | Samples Browser → l'esempio più pesante (Soft body o Catena), Play | Si muove in modo fluido, senza scatti e senza errori nella Diagnostica |
| M3 | Un corpo con un giunto Piston con limiti, o Pivot con limiti, spinto contro il limite | Si ferma al limite impostato (al massimo 1 px oltre) |
| M4 | Comp Wall Settings → Bottom con **One-Sided Wall** acceso. Un corpo parte da sotto la comp | Attraversa il muro dal basso verso l'alto e poi non ricade fuori |
| M5 | Diagnostica → sezione Ambiente | «Motore fisico: Box2D C++ (WebAssembly)». Se c'è scritto planck.js, manda il motivo indicato |

---

## Come segnalare un problema
1. ☰ → Help → Diagnostica… → accendi **Modalità debug**.
2. Ripeti l'azione che non funziona.
3. **Salva report…**, oppure Copia report.
4. Manda il report con:
   - il numero della prova (per esempio «C4»);
   - cosa ti aspettavi;
   - cosa è successo;
   - se puoi, uno screenshot.
