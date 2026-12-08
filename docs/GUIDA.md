# Meowton — Guida d'uso

Cosa fa Meowton oggi, versione **0.7.0**: interfaccia, funzioni, comandi e Diagnostica.
Cosa deve ancora fare e cosa va confrontato con Newton 4 è in `OBIETTIVI.md`; le prove da fare a mano sono in `PROVE.md`.

## Indice
1. L'interfaccia
2. Uso di base
3. Funzioni
4. Comandi da tastiera
5. Debug e Diagnostica

---

## 1. L'interfaccia
- **Barra in alto:**
  - **Carica comp**;
  - **☰ Menu** (File, Edit, Window, Help);
  - **↶ ↷** (Undo, Redo);
  - **?** (scorciatoie);
  - **⚠** rosso, che compare solo se c'è un errore e apre la Diagnostica.
- **Strumenti** (a sinistra dell'anteprima): Selection, Hand, Anchor, Gravity, Velocity.
- **Anteprima:**
  - sopra: 📷 Snapshot;
  - sotto: ⏮ Restart, ▶ Play, ⏭ Step, ⟲ Loop, frame, zoom, Best Fit, 👁 View Options;
  - accanto: i pulsanti dei muri Bottom/Top/Left/Right, ⚙ Comp Wall Settings e il quadrato del colore di sfondo.
- **Pannelli** (Alt 1–8 per mostrarli o nasconderli):
  1. **Bodies**: elenco dei corpi con occhio (Hidden) e gruppo di collisione.
  2. **Joints**: pulsanti dei 7 giunti ed elenco dei giunti.
  3. **Global Properties**: gravità (con vista, Capture, Apply, Inherit From), Solver, Comp Walls.
  4. **Body Properties**: schede General e Advanced. Accanto alle proprietà ci sono:
     - • Reset;
     - ◆ Keyframes;
     - ⤨ Randomize;
     - ⚙ impostazioni (solo dove servono).
  5. **Joint Properties**.
  6. **Export**: Start/End frame, Apply to a copy of the comp, Motion blur, **Render**.
  7. **Info**: Bodies, Polygons, Contacts; con un corpo selezionato, i suoi dati.
  8. **Actions History**: clic su una riga per tornare a quel punto.
  - **Settings**: Load, Save, Auto Load, Auto Save, Show Shapes Separation At Startup, Scene Snapshots.
  - **Keyframes**: si apre con ◆.

## 2. Uso di base
1. Apri una comp. Seleziona i livelli da simulare; se non ne selezioni nessuno, Meowton li prende tutti.
2. Premi **Carica comp**. Se ci sono livelli con più forme o maschere, Meowton chiede se separarli (Separate / Don't Separate).
3. In **Bodies** seleziona i corpi (clic; Shift+clic per la selezione ordinata) e scegli tipo e proprietà in **Body Properties**.
4. In **Joints** seleziona due o più corpi e premi il pulsante del giunto.
5. In **Global Properties** imposta gravità (90° = verso il basso), Solver e muri.
6. Premi **Play** (tasto 0) per simulare e vedere l'anteprima.
7. In **Export** premi **Render**. I keyframe di posizione e rotazione vengono scritti dall'in-point di ogni livello. Se è attivo Apply to a copy, il risultato va in una copia della comp, chiamata «nome_Sim_01».

Unità come Newton: 100 px = 1 m, gravità 10, Friction 0.5, Bounciness 0.3.

## 3. Funzioni

### 3.1 Tipi di corpo
Tasti: **D** Dynamic, **S** Static, **A** Dormant, **K** Kinematic, **M** AEmatic, **E** Dead, **R** Triggermatic.
- **Dynamic**: si muove con la fisica.
- **Static**: fermo, gli altri ci urtano contro.
- **Dormant**: fermo finché qualcosa non lo tocca (nelle Preferenze: senza gravità oppure statico prima del contatto).
- **Kinematic**: segue la sua animazione di After Effects, poi diventa dinamico (dopo l'ultimo keyframe o all'in-point, nelle Preferenze).
- **AEmatic**: segue l'animazione di After Effects come se fosse tirato da una molla. Si regola con AEmatic Damping, AEmatic Tension e AEmatic Anchor; **X** mette l'ancora al centro di massa.
- **Dead**: escluso dalla simulazione.
- **Triggermatic**: fermo finché il suo **Sensor** (sé stesso o un altro corpo) non viene toccato. Poi esegue la sua animazione di After Effects, ripetuta secondo il **Loop Type** (Cycle, Pingpong, Offset, Continue).

Un livello con keyframe di posizione o rotazione diventa AEmatic quando carichi la comp; puoi cambiarlo.

### 3.2 Body Properties
- **General:**
  - Type, Density, Friction, Bounciness, Color, Mesh Precision;
  - Velocity Magnitude, Velocity Direction, Angular Velocity;
  - Linear Damping, Angular Damping, AEmatic Damping, AEmatic Tension;
  - Hidden.
- **Advanced:**
  - Collision Group (A–E) e Collide With;
  - Fixed Rotation, Gravity Scale, Use Convex Hull, Export Contacts;
  - Magnetism, Waterlike, Grenade, Teleportation (sezioni sotto).

Ogni corpo entra nella simulazione all'in-point del suo livello ed esce all'out-point. Prima di entrare resta fermo e semitrasparente.

### 3.3 Forme
- La forma di collisione è quella del livello, anche concava, divisa in pezzi convessi. Le ellissi diventano cerchi veri.
- **Mesh Precision**: quanti punti si usano per le curve (più alto = più preciso).
- **Use Convex Hull**: usa il contorno convesso, più semplice.
- **Forme aperte** (tracciati senza riempimento): usano lo spessore del tratto. ⌘/Ctrl Alt **W** lo aumenta, ⌘/Ctrl Alt **X** lo diminuisce.
- **Testo**: usa il contorno dei caratteri. Meowton lo ricava con «Crea forme dal testo» di After Effects.
- **Null**: un quadrato grande quanto Null Object Size (Preferenze).
- **Forma (Meowton)**, nella scheda Advanced: Forma del livello, Rettangolo o Cerchio.
- **Shapes Separation**: un livello con più forme o maschere può essere diviso in livelli singoli al caricamento. La domanda si spegne con Show Shapes Separation At Startup.
- Per vedere i pezzi: 👁 → Mesh.

### 3.4 Giunti
**Distance, Pivot, Piston, Spring, Wheel, Blob, Weld.**
- **Creare un giunto:** seleziona i corpi e premi il pulsante.
  - Distance con Alt o ⌘/Ctrl: varianti di aggancio come in Newton.
  - **Alt W** rimuove i giunti dei corpi selezionati.
- **Strumento Anchor (Y):**
  - trascina i quadrati per spostare gli agganci e i cerchi per l'asse di Piston e Wheel;
  - ⌘/Ctrl aggancia al vertice più vicino;
  - Alt sposta insieme gli agganci.
- **Joint Properties:** Active, Collide Connected e i parametri del giunto (Tension, Springiness, Desired Length, Limit, Motor…). Si possono animare con ◆.

### 3.5 Global Properties
- **Gravity:**
  - **Magnitude** e **Direction** (90 = giù). Nella vista si trascina il vettore (Shift blocca sugli assi). Lo strumento **G** fa la stessa cosa nell'anteprima.
  - **Capture:** accendi Capture e trascina nella vista. La timeline parte e ogni frame registra la gravità.
  - **Apply:** crea in After Effects un null guida «Gravity» con la gravità registrata come keyframe di posizione, e lo usa in Inherit From.
  - **Inherit From:** la posizione del livello scelto diventa la gravità ([0, 10] = 10 verso il basso).
- **Solver:**
  - **Time Divider** (valori più alti = più lento);
  - **Sub-steps**;
  - **Collision Tolerance** (50 = predefinito; valori bassi = corpi più vicini quando si toccano);
  - iterazioni;
  - Pixel per metro (100).
- **Comp Walls:** i pulsanti Bottom, Top, Left, Right sotto l'anteprima.

### 3.6 Comp Wall Settings (⚙ sotto l'anteprima)
Per ogni muro, o per tutti nella colonna All:
- Friction e Bounciness;
- **Infinite Wall**;
- **One-Sided Wall**: si entra da fuori, non si esce;
- **Teleportation Portal**, con **Teleport Destination**:
  - Looping World: chi esce da un lato rientra dall'altro;
  - From Body: va a un corpo.

### 3.7 Keyframe delle proprietà (◆)
- **Aprire:** ◆ accanto alla proprietà apre il pannello Keyframes. Il ◆ diventa arancione quando la proprietà ha keyframe.
- **Comandi:**
  - **+** aggiunge un keyframe al frame attuale;
  - **−** toglie quelli selezionati;
  - **×** li toglie tutti.
- **Tabella:** Frame, Value, Interpolation (Linear, Hold, Ease).
- **Loop Type:** Constant, Cycle, Ping Pong, Offset, Continue.
- **Copy / Paste Keyframes:** nel menu del tasto destro.
- **Proprietà animabili:** quelle numeriche e di scelta dei corpi (per esempio Gravity Scale, Magnetism Type, Density) e Active e i parametri dei giunti.

### 3.8 Randomizer (⌘/Ctrl Alt Shift R, menu del tasto destro, oppure ⤨ accanto alla proprietà)
1. Scegli la **Property**, poi Min e Max (per Position anche X e Y).
2. Premi OK.

Ogni corpo selezionato (tutti, se nessuno è selezionato) riceve un valore diverso.
- **Position** sposta i corpi attorno alla posizione attuale, in un'area larga Max − Min.
- **Joint**: ci sono anche le proprietà dei giunti selezionati.
- **In Point** (in più rispetto a Newton) sposta i livelli nel tempo in After Effects, così entrano a frame casuali.

### 3.9 Magnetism, Waterlike, Grenade, Teleportation, Export Contacts (scheda Advanced)
- **Magnetism:** Type (None, Attraction, Repulsion), Intensity, Distance, Accept.
- **Waterlike:** Enable, Density, Drag Factor, Lift Factor. Il corpo diventa acqua: chi è più leggero galleggia, chi è più pesante affonda.
- **Grenade:** il corpo esplode e spinge via quelli vicini.
  - Il ⚙ apre **Grenade Settings**: una tabella di scoppi (Frame, Radius, Intensity) con i pulsanti + − × e Number of Rays.
  - Quando il corpo è selezionato, l'anteprima mostra i raggi.
- **Teleportation:**
  - Teleportable, Trigger (Begin/End Contact), Destination;
  - Destination Position, Linear e Angular Velocity, Velocity Factor, Rotation;
  - Portal, Portal Destination, Portal Inverts Angular Velocity.
- **Export Contacts:** al Render il livello riceve uno slider «Contacts» con un keyframe a ogni contatto.

### 3.10 Settings, salvataggio e file di Newton
- **Load / Save** (Alt O / Alt S): file XML con tutte le impostazioni dei corpi, dei giunti e globali.
- **Load** apre anche i file **.nwt** di Newton e porta in Meowton i valori noti. La barra di stato dice quanti corpi ha trovato e quali attributi ha ignorato.
- **Auto Save** (acceso di serie, come in Newton): quando il progetto è salvato, a ogni modifica scrive il file «MeowtonSettings_….xml» e un identificativo nel commento della comp.
  - La cartella si sceglie nelle Preferenze → Auto-Save Location: Next to Project, cartella «Meowton Settings» in Documenti, oppure Custom Location.
- **Auto Load:** quando ricarichi la stessa comp, ritrova le impostazioni salvate.
- **Scene Snapshots:**
  - 📷 salva lo stato attuale nella lista Scene Snapshots;
  - doppio clic su uno snapshot lo ripristina;
  - Canc lo elimina.

### 3.11 Samples Browser (☰ → File → Samples Browser…)
Gli esempi:
- **Popcorn**;
- **Catena**: Pivot;
- **Auto**: Wheel con motore;
- **Soft body**: Blob;
- **Magnetism**: con keyframe;
- **Waterlike**;
- **Grenade**;
- **Teleportation**;
- **Triggermatic**.

Come si usa:
- **Open** crea in After Effects una comp «Meowton Sample - …» con i livelli e la carica già impostata.
- Fuori da After Effects l'esempio si apre solo nell'anteprima.
- **Reload Initial Scene** torna alla comp di prima.

### 3.12 Anteprima e menu
- **View Options (👁):** Shapes, Mesh, Bounding Box, Local Axes, Joints, Comp Bounds.
- **Colore di sfondo:** il quadrato accanto ai muri; parte dal colore della comp.
- **Menu del tasto destro** (sull'anteprima o sulla lista dei corpi):
  - Copy/Paste Body Settings e Joint Settings;
  - Copy/Paste Keyframes;
  - Hide, Unhide;
  - Select Bodies ▸, Select Joints ▸;
  - Set Color…, Set Position…, Set Rotation…;
  - Set Type ▸, Randomizer…;
  - Reset ▸ (Position, Rotation, Body Settings).
- **Hidden:** Alt H nasconde i corpi selezionati, Alt U li mostra tutti. Un corpo nascosto non è disegnato ma partecipa alla simulazione, come in Newton.
- **Preferenze** (⌘/Ctrl Alt P):
  - livelli di undo;
  - comportamento di Kinematic e Dormant;
  - Paste Body Settings con o senza Color;
  - identificazione dei corpi;
  - Null Object Size;
  - suffisso delle comp esportate («_Sim_»);
  - Auto-Save Location;
  - colori e spessori dell'anteprima.

## 4. Comandi da tastiera
L'elenco completo è nel pannello: pulsante **?** oppure **Alt .**
- **Tipo dei corpi selezionati:** S Static · K Kinematic · D Dynamic · A Dormant · M AEmatic · E Dead · R Triggermatic.
- **Strumenti:**
  - V Selection · H Hand · Y Anchor · G Gravity · P Velocity;
  - Hand anche con il tasto centrale del mouse o tenendo premuta la barra spaziatrice.
- **Zoom:** rotella, slider, pulsanti − e +, Best Fit · Z ripristina pan e zoom.
- **Riproduzione:**
  - 0, oppure barra spaziatrice premuta e rilasciata: Start/Pause;
  - Home o Invio del tastierino: Restart;
  - 1 o Pag giù: un frame avanti;
  - 2: Loop.
- **Selezione:**
  - Shift+clic: selezione ordinata;
  - C: stesso colore · L: stessa etichetta · Q: stesso gruppo · T: stesso tipo · I: inverti;
  - W: giunti dei corpi selezionati · F: giunti dello stesso tipo.
- **Spostamento:** frecce = 1 px (con Shift 10) · + / − ruota di 1° (con Shift 10).
- **Hidden:** Alt H nasconde · Alt U mostra tutti.
- **Forme aperte:** ⌘/Ctrl Alt W aumenta lo spessore · ⌘/Ctrl Alt X lo diminuisce.
- **Randomizer:** ⌘/Ctrl Alt Shift R.
- **Annulla / ripeti:** Mac Alt Z / Alt Shift Z · Windows Ctrl Z / Ctrl Y.
- **Pannelli:** Alt 1–8 mostra/nasconde · Alt 0 ripristina il layout · ⌘/Ctrl Alt 1 tutti.
- **File:** Alt O Load Settings · Alt S Save Settings · ⌘/Ctrl Alt P Preferenze.
- **Guida:** F1 su Windows · ⌘ ? su Mac.
- **Valori numerici:** si scrivono o si trascinano in orizzontale (con Shift ×10).
- **Tastiera dentro After Effects:** i tasti arrivano a Meowton dopo un clic nel pannello. Dopo Esc serve un nuovo clic.

## 5. Debug e Diagnostica
- **Aprire la Diagnostica:** ☰ → Help → **Diagnostica…**. Se c'è un errore, si apre anche dal pulsante rosso ⚠.
- **Cosa mostra:**
  - **Versioni:** ogni file del pannello, `manifest.xml` e `host.jsx` con ✓ o ✕. Devono essere tutti 0.7.0. Se `host.jsx` è diverso, riavvia After Effects.
  - **Ambiente:** After Effects, sistema, **motore fisico attivo** («Box2D C++ (WebAssembly)» oppure «planck.js (JavaScript)», con il motivo se il C++ non è partito), progetto, comp attiva, scena caricata, ultima simulazione.
  - **Esegui autotest:** 16 prove del motore. Devono risultare tutte ✓.
    1. motore caricato (C++ o di riserva);
    2. caduta e appoggio di una scatola con il motore attivo;
    3. caduta libera;
    4. muro;
    5. Collision Group;
    6. giunto Distance;
    7. in-point;
    8. portale;
    9. keyframe dall'in-point;
    10. forma concava;
    11. keyframe di Gravity Scale;
    12. Waterlike;
    13. Grenade;
    14. Triggermatic;
    15. salvataggio e caricamento.
  - **Registro:** errori del pannello, errori di After Effects e avvisi.
- **Modalità debug:** registra anche ogni chiamata ad After Effects, con i tempi, e ogni simulazione.
- **Report:** **Copia report** e **Salva report…** producono un file di testo con tutto, da allegare quando qualcosa non va.
- **Per sviluppatori:** con il pannello aperto, `http://localhost:8099` in Chrome apre la console del pannello.
