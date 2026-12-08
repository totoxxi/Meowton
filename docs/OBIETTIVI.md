# Meowton — Obiettivi e stato del lavoro

Cosa deve fare Meowton, a che punto è ogni funzione e cosa manca per arrivare alla versione 1.0.
Aggiornato alla versione **0.6.2** (7 dicembre 2026). Cosa è cambiato versione per versione è in `../CHANGELOG.md`.

---

## 1. Obiettivo
- **Base (fino alla 1.0):** tutte le funzioni di **Newton 4** di Motion Boutique, riprodotte 1:1 con gli stessi nomi, valori predefiniti e comportamenti.
- **Dopo la 1.0:** funzioni nuove di Meowton (sezione 7).
- **Piattaforme:** After Effects 2020 e successivi, su macOS e Windows.
- **Il nome:** Meowton è Newton con il «meow» dei gattini. Il gioco di parole tiene il legame con la fisica, e il gattino è l'icona.

## 2. Com'è fatto
Meowton è un'**estensione CEP**: un pannello che si apre da **Finestra → Estensioni → Meowton** e si aggancia all'interfaccia di After Effects.

| Parte | Tecnologia | Cosa fa |
|---|---|---|
| Pannello | HTML, CSS, JavaScript (`extension/index.html`, `css/`, `js/`) | Liste, proprietà, anteprima, timeline, finestre |
| Motore fisico | planck.js, cioè Box2D in JavaScript (licenza MIT) | Calcola la simulazione |
| Parte dentro After Effects | ExtendScript (`extension/jsx/host.jsx`) | Legge i livelli, scrive i keyframe, crea comp e livelli |

Il codice è lo stesso su Mac e Windows; cambia solo lo script di installazione.
Newton invece è un plugin nativo in C++. Per chi lo usa la differenza è minima: anche Newton apre una finestra, simula e scrive il risultato in keyframe.

## 3. Funzioni di Newton 4 e stato in Meowton

Legenda:
- ✅ provato in After Effects;
- 🟡 nel codice e provato fuori da After Effects, da provare in After Effects con `PROVE.md`;
- ⬜ non ancora fatto.

L'ultima prova in After Effects risale al 26 novembre 2026, con la versione 0.3. Tutto quello che è arrivato dopo è 🟡.

### 3.1 Tipi di corpo
| Funzione | Stato |
|---|---|
| Dynamic, Static, Dormant, Kinematic, Dead | ✅ |
| AEmatic (ancora, Tension, Damping, tasto X) | ✅ |
| Triggermatic (Sensor, Loop Type) | 🟡 |

### 3.2 Proprietà dei corpi
| Funzione | Stato |
|---|---|
| Density, Friction, Bounciness, Color | ✅ |
| Velocity Magnitude e Direction, Angular Velocity, Linear e Angular Damping | ✅ |
| Fixed Rotation, Gravity Scale, Collision Group A–E e Collide With | ✅ |
| Schede General / Advanced, • Reset, ⤨ Randomize accanto alle proprietà | 🟡 |
| Hidden (Alt H, Alt U) | 🟡 |
| Magnetism (Type, Intensity, Distance, Accept) | 🟡 |
| Waterlike (Density, Drag Factor, Lift Factor) | 🟡 |
| Grenade e Grenade Settings | 🟡 |
| Teleportation (Teleportable, Trigger, Destination, velocità, Portal) | 🟡 |
| Export Contacts | 🟡 |
| In-point e out-point dei livelli (il corpo entra ed esce dalla simulazione) | 🟡 |

### 3.3 Forme di collisione
| Funzione | Stato |
|---|---|
| Contorno del livello (forme, maschere) | ✅ convesso, 🟡 anche concavo |
| Forme concave divise in pezzi convessi, ellissi come cerchi veri | 🟡 |
| Mesh Precision, Use Convex Hull | 🟡 |
| Forme aperte con spessore (⌘/Ctrl Alt W / X) | 🟡 |
| Testo (contorno dei caratteri), null (Null Object Size) | 🟡 |
| Separating Shapes all'avvio | 🟡 |
| Contorno ricavato dalla trasparenza (alpha) di footage e immagini | ⬜ |

### 3.4 Giunti
| Funzione | Stato |
|---|---|
| Distance (con le varianti Alt e ⌘/Ctrl), Pivot, Spring | ✅ |
| Piston, Wheel, Blob, Weld | 🟡 |
| Strumento Anchor (agganci, asse, aggancio al vertice con ⌘/Ctrl) | ✅ |
| Active e parametri animabili con i keyframe | 🟡 |

### 3.5 Impostazioni globali
| Funzione | Stato |
|---|---|
| Gravity Magnitude e Direction, strumento G | ✅ |
| Gravity view, Capture, Apply, Inherit From | 🟡 |
| Solver: Sub-steps, iterazioni | ✅ |
| Solver: Time Divider, Collision Tolerance | 🟡 |
| Start e End frame | ✅ |
| Comp Walls e Comp Wall Settings (Infinite, One-Sided, Teleportation Portal, Looping World, From Body) | 🟡 |

### 3.6 Animazione delle proprietà
| Funzione | Stato |
|---|---|
| Pannello Keyframes con grafico, Add / Remove / Remove All | 🟡 |
| Loop Type: Constant, Cycle, Ping Pong, Offset, Continue | 🟡 |
| Interpolazioni: Linear, Hold, Ease | 🟡 |
| Le altre 2 interpolazioni di Newton (i nomi non sono nella guida) | ⬜ |
| Copy / Paste Keyframes | 🟡 |

### 3.7 Interfaccia e flusso di lavoro
| Funzione | Stato |
|---|---|
| Anteprima con timeline, play, step, loop, pan e zoom | ✅ |
| Pannelli numerati (Alt 1–8), menu ☰ File / Edit / Window / Help | ✅ |
| Undo / Redo e Actions History | ✅ |
| Copy / Paste Body Settings e Joint Settings | ✅ |
| Preferenze | ✅ |
| Load / Save Settings in XML | ✅ |
| Menu del tasto destro come nella guida di Newton 4 (Set Color/Position/Rotation, Reset ▸…) | 🟡 |
| Randomizer | 🟡 |
| View Options, Background Color | 🟡 |
| Info: Bodies, Polygons, Contacts | 🟡 |
| Auto Load e Auto Save su file, Show Shapes Separation At Startup | 🟡 |
| Lettura dei file .nwt di Newton | 🟡 |
| Scene Snapshots | 🟡 |
| Samples Browser (9 esempi) | 🟡 |
| Tabella Bodies con occhio e gruppo; barra spaziatrice premuta e rilasciata = Start/Pause | 🟡 |

### 3.8 Esportazione
| Funzione | Stato |
|---|---|
| Render in keyframe di posizione e rotazione, in una copia della comp con suffisso «_Sim_» | ✅ |
| Motion blur | ✅ |
| Keyframe scritti dall'in-point di ogni livello | 🟡 |
| Un keyframe ogni N frame | 🟡 |
| Slider «Contacts» (Export Contacts) | 🟡 |

### 3.9 Strumenti in più rispetto a Newton
| Funzione | Stato |
|---|---|
| Diagnostica: versioni dei file, ambiente, 14 autotest, registro, report | 🟡 |
| Randomizer → In Point: sposta gli in-point dei livelli (nel tutorial di Newton serve lo script Rift) | 🟡 |
| Forma semplificata a scelta (Rettangolo o Cerchio) | ✅ |

## 4. Valori confermati dalle fonti
- Gravità 10 a 90° (verso il basso), 100 px = 1 m, Friction 0.5, Bounciness 0.3, Start Frame 0, End Frame = ultimo frame della comp, nessun muro acceso, suffisso «_Sim_». Fonte: guida ufficiale di Newton 4.
- Collision Tolerance: 50 nell'interfaccia corrisponde a 0.001 nel file .nwt. Meowton usa valore × 0.00002.
- Randomizer Position: sposta i corpi in un'area larga Max − Min centrata sulla posizione di partenza. Confermato dai file del tutorial (hello_you.aep e .nwt).
- Newton scrive i keyframe dall'in-point di ogni livello in poi. Confermato da hello_you.aep.
- Prova con i 96 corpi del tutorial: Meowton e Newton finiscono con la stessa dispersione (X circa da −1600 a 3500 px, Y circa da −2200 a 980 px) e 14 corpi dentro la comp.

## 5. Scelte fatte senza conferma (da confrontare con Newton)
La guida di Newton non le spiega. Le ho decise io, e vanno controllate con Newton appena possibile.
- Interpolazioni dei keyframe: Linear, Hold, Ease.
- Forze di Waterlike (stima con i riquadri dei corpi), Grenade (impulso con raggi) e Magnetism (formula della forza).
- Valori iniziali:
  - Magnetism: Intensity 100, Distance 1000 px;
  - Waterlike: Density 2, Drag Factor 1, Lift Factor 1;
  - scoppi della Grenade: Radius 400 px, Intensity 100;
  - proprietà di Teleportation;
  - Min e Max del Randomizer per le proprietà diverse da Position e Rotation.
- Voci del sottomenu Reset ▸: Position, Rotation, Body Settings.
- Un portale lascia passare i corpi che non sono Teleportable.
- Teleport Destination dei muri: nel video si vede solo Looping World; From Body è dedotto dalla guida.
- Lo slider «Contacts» prende come valore il numero progressivo del contatto.
- Il null «Gravity» creato da Apply è un livello guida.
- I livelli creati da Separating Shapes si chiamano «nome 1», «nome 2»…
- Auto Save scrive file XML di Meowton. I file .nwt di Newton si possono aprire ma non scrivere.
- Asse Y delle posizioni nei file .nwt: Meowton lo legge come «dal centro della comp verso il basso». Va verificato con un file in cui i corpi non siano centrati.
- Sensor del Triggermatic, Destination e Portal Destination si scelgono da un menu. In Newton c'è uno strumento per prenderli cliccando nell'anteprima.

## 6. Limiti noti
- **Livelli con parent:** vanno simulati senza parent. Meowton li segnala.
- **Livelli 3D:** si usano solo X e Y.
- **Tastiera dentro After Effects:** dopo Esc torna ad After Effects; basta un clic nel pannello.
- **Chiusura:** ⌘/Ctrl Alt Q di Newton non chiude il pannello, perché su macOS la chiusura via codice lo faceva riaprire invisibile.
- **Firma:** il plugin non è firmato. Lo script di installazione attiva la modalità debug di CEP. Per distribuirlo come pacchetto .zxp va firmato con ZXPSignCmd.
- **Windows:** lo script esiste ma non è ancora stato provato su un PC Windows.
- **Prestazioni:** planck.js regge centinaia di corpi. Se servirà di più si valuterà Box2D v3 in WebAssembly.

## 7. Strada verso la versione 1.0
1. Provare la 0.6.x in After Effects con `PROVE.md`, su Mac. Ogni correzione è una versione 0.6.x.
2. Confrontare con Newton le scelte della sezione 5 e correggere quelle diverse.
3. Aggiungere le funzioni ⬜:
   - contorno dall'alpha;
   - le 2 interpolazioni mancanti;
   - strumento di prelievo per Sensor e Destination.
   Ogni blocco di funzioni nuove è una versione 0.x.0.
4. Provare tutto su Windows (fisso dell'accademia).
5. Firmare e creare il pacchetto .zxp.
6. Quando tutte le funzioni sono ✅ su Mac e Windows, esce la **1.0.0**: la prima versione da pubblicare e condividere.

## 8. Funzioni nuove (dopo la 1.0, da decidere insieme)
- Corpi morbidi automatici da un livello forma, senza script esterni.
- Vento e campi di forza disegnati nell'anteprima.
- Frattura di un livello in pezzi.
- Preset di materiali: gomma, legno, metallo, carta.
- Contatti esportati come marker, per il sound design.

## 9. Fonti
- «Newton 4.0 User Guide» di Motion Boutique: https://www.motionboutique.com/files/newton4/ (testo e figure).
- Pagina prodotto aescripts e changelog di Newton 4.0 e 4.0.77.
- Video «Quickly create this popcorn animation style using Adobe After Effects and Newton 4» (Motion Boutique): https://youtu.be/SanXToG7_70
- File del tutorial: hello_you.aep e hello_you.nwt.
- Tabella delle scorciatoie della guida di Newton 3, per le parti della guida di Newton 4 non leggibili.

## 10. Come lavoriamo
- Ogni versione nuova si chiude con le prove di `PROVE.md` in After Effects e con una voce in `CHANGELOG.md`.
- L'installazione crea un collegamento alla cartella `extension`, quindi ogni modifica è subito attiva: basta chiudere e riaprire il pannello. Se è cambiato `host.jsx`, riavvia After Effects.
