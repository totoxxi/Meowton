/* Meowton — modello della scena: corpi, giunti, valori predefiniti, geometria, salvataggio, undo */
(function (N) {
  'use strict';

  N.VERSION = '0.7.0';
  (N.MODULES = N.MODULES || {})['scene.js'] = '0.7.0';   // controllato dalla Diagnostica

  N.WALL_SIDES = ['bottom', 'top', 'left', 'right'];
  N.defaultWallSettings = function () {
    var o = {};
    N.WALL_SIDES.forEach(function (k) {
      // destination: 'loop' = Looping World (lato opposto) · 'body' = From Body (impostazione Teleportation del corpo)
      o[k] = { friction: 0.5, bounciness: 0.3, infinite: true, oneSided: false, teleport: false, destination: 'loop' };
    });
    return o;
  };
  var DEG = Math.PI / 180;

  /* ---------- Tipi di corpo ---------- */
  N.BODY_TYPES = [
    { id: 'dynamic', label: 'Dynamic', color: '#4fa3ff' },
    { id: 'static', label: 'Static', color: '#8d8d8d' },
    { id: 'dormant', label: 'Dormant', color: '#b28cff' },
    { id: 'kinematic', label: 'Kinematic', color: '#ffb547' },
    { id: 'aematic', label: 'AEmatic', color: '#4fd69c' },
    { id: 'dead', label: 'Dead', color: '#555555' },
    { id: 'triggermatic', label: 'Triggermatic', color: '#ff6b8a' }
  ];

  N.typeInfo = function (id) {
    for (var i = 0; i < N.BODY_TYPES.length; i++) if (N.BODY_TYPES[i].id === id) return N.BODY_TYPES[i];
    return N.BODY_TYPES[0];
  };

  N.defaultBody = function () {
    return {
      type: 'dynamic',
      shape: 'auto',        // 'auto' = forma del livello come Newton · 'box' / 'circle' = forma semplificata (Meowton)
      density: 1,
      friction: 0.5,       // valori iniziali di Newton 4 (visti nel tutorial popcorn di Motion Boutique)
      bounciness: 0.3,
      gravityScale: 1,
      linearDamping: 0,
      angularDamping: 0.05,
      velX: 0,
      velY: 0,
      angVel: 0,
      fixedRotation: false,
      collisionGroup: 1,                       // Collision Group: 1–5 = gruppi A–E di Newton
      collideWith: [true, true, true, true, true], // Collide With: gruppi con cui collide
      color: '',            // colore nell'anteprima ('' = colore dell'etichetta del livello)
      aemTension: 10,       // AEmatic Tension: rigidità della connessione al percorso di After Effects (Hz)
      aemDamping: 0.7,      // AEmatic Damping: smorzamento della connessione
      aemAnchorX: 0,        // ancora della connessione AEmatic (offset dal punto di ancoraggio, px)
      aemAnchorY: 0,
      // spostamento della posa iniziale fatto nell'anteprima (strumento Selection, frecce, +/-)
      moveX: 0,
      moveY: 0,
      moveRot: 0,
      keys: {},               // keyframe delle proprietà (pannello Keyframes)
      exportContacts: false,  // Export Contacts: un keyframe per contatto nello slider «Contacts» del livello
      waterEnable: false,     // Waterlike > Enable: galleggiamento
      waterDensity: 2,        // Waterlike > Density
      waterDrag: 1,           // Waterlike > Drag Factor
      waterLift: 1,           // Waterlike > Lift Factor
      grenade: false,         // Grenade: esplosioni (Grenade Settings)
      grenadeBlasts: [],      // [{ f: frame della comp, radius: px, intensity }]
      grenadeRays: 64,        // Number of Rays
      trigSensor: 'self',     // Trigger > Sensor (Triggermatic): 'self' o l'id del corpo sensore
      trigLoop: 'cycle',      // Trigger > Loop Type: 'cycle' | 'pingpong' | 'offset' | 'continue'
      useConvexHull: false,   // Use Convex Hull (Advanced): contorno convesso al posto della forma esatta
      meshPrecision: 2,       // Mesh Precision (General): precisione delle curve, come in Newton
      lineWidth: 0,           // spessore delle forme aperte (0 = spessore del tratto in After Effects)
      hidden: false,          // Hidden: non si vede nell'anteprima ma partecipa alla simulazione
      // Magnetism (Advanced): il corpo diventa un magnete che attira o respinge gli altri
      magnetType: 'none',     // 'none' | 'attraction' | 'repulsion'
      magnetIntensity: 100,
      magnetDistance: 1000,   // px: distanza massima a cui il magnete agisce
      magnetAccept: true,     // il corpo sente il magnetismo degli altri
      // Teleportation (Advanced)
      teleportable: true,
      tpTrigger: 'begin',     // 'begin' | 'end' del contatto con il portale
      tpDest: 'self',         // 'self' oppure l'id di un corpo
      tpDestPos: 'initial',   // 'initial' | 'current' (posizione del corpo di destinazione)
      tpLinVel: 'current',    // 'initial' | 'current' | 'destInitial' | 'destCurrent'
      tpAngVel: 'current',
      tpVelFactor: 1,
      tpRotation: 'current',  // 'initial' | 'current'
      portal: false,
      portalDest: 'teleported', // 'teleported' (From Teleported) oppure l'id di un corpo
      portalInvertAng: false
    };
  };

  /* ---------- Colori ---------- */
  // colori predefiniti delle etichette di After Effects (1–16); 0 = nessuna etichetta
  N.LABEL_COLORS = ['#8a8a8a', '#b53838', '#e4d84c', '#a9cbc7', '#e5bcc9', '#a9a9ca', '#e7c19e', '#b3c7b3', '#677de0',
    '#4aa44c', '#8e2c9a', '#e8920d', '#7f452a', '#f46dd6', '#3da2a5', '#a89677', '#1e401e'];
  N.bodyColor = function (b) {
    return b.props.color || N.LABEL_COLORS[b.layer.label || 0] || N.LABEL_COLORS[0];
  };

  /* ---------- Preferenze (come la finestra Preferences di Newton) ---------- */
  N.defaultPrefs = function () {
    // colori delle Preferenze di Newton 4 (Preview), letti dalla figura della guida ufficiale
    var jc = { distance: '#ffff00', pivot: '#1fc43a', piston: '#d4dcd6', spring: '#5555ff', wheel: '#2aa8a8', blob: '#ff8a00', weld: '#b09c7e' };
    N.JOINT_TYPES.forEach(function (t) { if (!jc[t.id]) jc[t.id] = t.color; });
    return {
      undoLevels: 100,
      kinematicSwitch: 'lastKey',    // Kinematic diventa dinamico: 'lastKey' dopo l'ultimo keyframe, 'inPoint' all'in-point del livello
      dormantMode: 'zeroGravity',    // Dormant prima della collisione: 'zeroGravity' o 'static'
      pasteColor: false,             // Newton: «Ignore Body Color» attivo, il colore non si incolla
      bodyId: 'layerId',             // identificazione dei corpi per il salvataggio automatico: 'layerId' o 'index'
      selColor: '#2f8ff2',
      selWidth: 2,
      staticColor: '#dd3fdd',
      jointColors: jc,
      selJointColor: '#ff0000',
      jointWidth: 1,
      compBoundsColor: '#505050',
      nullSize: 5,                   // Null Object Size: lato del quadrato usato per i livelli null
      suffix: '_Sim_',               // Exported Composition Suffix Name («Comp 1_Sim_01»)
      autoSaveLocation: 'project',   // Auto-Save Location: 'project' (accanto al progetto) | 'meowton' (Documenti/Meowton Settings) | 'custom'
      autoSaveFolder: '',            // cartella scelta per 'custom'
      autoLoad: true,                // Settings > Auto Load
      autoSave: true,                // Settings > Auto Save
      showShapesSeparation: true     // Settings > Show Shapes Separation At Startup
    };
  };
  /* Valori predefiniti delle preferenze nella 0.4: se una preferenza salvata ha ancora quel valore
     non è una scelta dell'utente, quindi passa al nuovo valore predefinito (quello di Newton 4). */
  var PREFS_04 = { pasteColor: true, selColor: '#ffffff', selWidth: 2.5, staticColor: '#8d8d8d', selJointColor: '#ffffff', jointWidth: 1.5, compBoundsColor: '#6f6f6f',
    jointColors: { distance: '#ffd166', pivot: '#06d6a0', piston: '#ef476f' } };
  N.loadPrefs = function () {
    try {
      var s = JSON.parse(localStorage.getItem('meowton:prefs') || 'null');
      if (s && !s.prefsVersion) {
        Object.keys(PREFS_04).forEach(function (k) {
          if (k === 'jointColors') { if (s.jointColors) Object.keys(PREFS_04.jointColors).forEach(function (t) { if (s.jointColors[t] === PREFS_04.jointColors[t]) delete s.jointColors[t]; }); }
          else if (s[k] === PREFS_04[k]) delete s[k];
        });
        if (s.jointColors) N.JOINT_TYPES.forEach(function (t) { if (s.jointColors[t.id] === t.color) delete s.jointColors[t.id]; });
      }
      if (s) Object.keys(N.prefs).forEach(function (k) {
        if (s[k] === undefined) return;
        if (k === 'jointColors') Object.keys(N.prefs.jointColors).forEach(function (t) { if (s.jointColors[t]) N.prefs.jointColors[t] = s.jointColors[t]; });
        else N.prefs[k] = s[k];
      });
    } catch (e) { }
  };
  N.savePrefs = function () { try { localStorage.setItem('meowton:prefs', JSON.stringify(Object.assign({ prefsVersion: 2 }, N.prefs))); } catch (e) { } };

  /* Posa iniziale del corpo: quella del livello più gli spostamenti fatti in Meowton. */
  N.startPose = function (b) {
    var L = b.layer, p = b.props;
    return { x: L.position[0] + (p.moveX || 0), y: L.position[1] + (p.moveY || 0), rot: L.rotation + (p.moveRot || 0) };
  };

  function compBg(comp) {
    var c = comp.bgColor;
    if (!c || c.length < 3) return '#000000';
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(Math.max(0, Math.min(1, c[i])) * 255).toString(16)).slice(-2); }).join('');
  }
  N.defaultGlobals = function (comp) {
    var fps = comp.frameRate;
    // come Newton: lo Start Frame è 0 e l'End Frame è l'ultimo frame della comp
    var start = 0;
    var end = Math.round((comp.duration || (comp.workStart + comp.workDuration)) * fps) - 1;
    return {
      gravity: 10,           // Newton: Magnitude 10, Direction 90°
      gravityAngle: 90,      // Gravity Direction come in Newton: 90° = verso il basso
      pxPerMeter: 100,       // Newton: 100 px = 1 m
      timeDivider: 1,        // Time Divider (Solver): 5 = rallenta come uno slow motion
      collisionTolerance: 50, // Collision Tolerance (Solver)
      substeps: 2,           // Substeps: predefinito 2 come in Newton
      velIterations: 8,
      posIterations: 3,
      startFrame: start,
      endFrame: Math.max(start + 1, end),
      walls: { left: false, right: false, top: false, bottom: false },
      // Comp Wall Settings (come in Newton 4): per ogni muro attrito, rimbalzo, muro infinito, a senso unico, portale
      wallSettings: N.defaultWallSettings(),
      duplicate: true,
      suffix: '_Sim_',       // come Newton: «Comp 1_Sim_01», «Comp 1_Sim_02»…
      bakeStep: 1,
      motionBlur: false,     // Export: attiva il motion blur sui corpi in movimento
      bgColor: compBg(comp), // Background Color dell'anteprima: come Newton, parte dal colore della comp
      gravityInherit: '',    // Gravity > Inherit From: '' oppure 'id:<layerId>' / 'i:<indice>' del livello la cui posizione è la gravità
      gravityCapture: []     // Gravity > Capture: gravità registrata per ogni frame [gx, gy] (m/s²)
    };
  };

  /* ---------- Tipi di giunto ----------
     kind: 'two'   = due punti di aggancio (uno per corpo)
           'point' = un solo punto di aggancio condiviso
           'multi' = gruppo di corpi (Blob)                     */
  N.JOINT_TYPES = [
    { id: 'distance', label: 'Distance', kind: 'two', color: '#ffd166',
      defaults: { active: true, elasticity: 0, damping: 0.3, lengthScale: 1, collide: false } },
    { id: 'pivot', label: 'Pivot', kind: 'point', color: '#06d6a0',
      defaults: { active: true, enableLimit: false, lowerAngle: -45, upperAngle: 45, enableMotor: false, motorSpeed: 90, maxMotorTorque: 1000, friction: 0, collide: false } },
    { id: 'piston', label: 'Piston', kind: 'point', color: '#ef476f',
      defaults: { active: true, axisAngle: 0, enableLimit: true, lower: -100, upper: 100, enableMotor: false, motorSpeed: 100, maxMotorForce: 1000, collide: false } },
    { id: 'spring', label: 'Spring', kind: 'two', color: '#f78c6b',
      defaults: { active: true, frequency: 2, damping: 0.2, desiredLength: 0, collide: false } },
    { id: 'wheel', label: 'Wheel', kind: 'point', anchorOn: 'b', color: '#118ab2',
      defaults: { active: true, axisAngle: 90, frequency: 4, damping: 0.7, enableMotor: false, motorSpeed: 360, maxMotorTorque: 500, collide: false } },
    { id: 'blob', label: 'Blob', kind: 'multi', color: '#c77dff',
      defaults: { active: true, frequency: 3, damping: 0.5, collide: true } },
    { id: 'weld', label: 'Weld', kind: 'point', color: '#a3a3a3',
      defaults: { active: true, flexibility: 0, damping: 0.5, collide: false } }
  ];

  N.jointInfo = function (id) {
    for (var i = 0; i < N.JOINT_TYPES.length; i++) if (N.JOINT_TYPES[i].id === id) return N.JOINT_TYPES[i];
    return null;
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Crea i giunti a partire dai corpi selezionati (in ordine di selezione, Shift+clic).
     1 corpo  → agganciato al mondo
     2+ corpi → un giunto tra ogni corpo e il successivo (catena); Blob: un unico gruppo
     opt (solo Distance, come i modificatori del pulsante in Newton):
       pairs: true        → un giunto tra ogni coppia di corpi             (Ctrl/⌘ Alt clic)
       triangulate: true  → giunti lungo la triangolazione dei corpi       (Ctrl/⌘ Alt Shift clic)
       anchors: 'shortest'→ punti di aggancio alla distanza più corta      (Alt clic)
       anchors: 'line'    → punti più vicini sulla linea tra i due corpi   (Alt Shift clic)        */
  N.createJoints = function (scene, type, ids, opt) {
    var info = N.jointInfo(type), out = [];
    opt = opt || {};
    if (!info || !ids.length) return out;
    function make(a, b) {
      var j = { id: scene.nextJointId++, type: type, a: a, b: b, props: clone(info.defaults), anchorA: [0, 0], anchorB: [0, 0] };
      if (b === null && info.kind === 'two') j.anchorB = [0, -200];  // fune verso l'alto
      if (b === null && info.kind === 'point' && type === 'pivot') j.anchorA = [0, -150]; // pendolo
      if (type === 'spring') {
        // Desired Length (lunghezza a riposo, px): all'inizio è la distanza tra i punti di aggancio
        var tfs = function (id) { return N.startPose(N.bodyById(scene, id)); };
        var an = N.jointAnchors(scene, j, tfs);
        j.props.desiredLength = Math.round(Math.hypot(an[1][0] - an[0][0], an[1][1] - an[0][1]) * 10) / 10;
      }
      if (b !== null && type === 'distance' && opt.anchors) {
        var pts = opt.anchors === 'shortest' ? N.closestPoints(scene, a, b) : N.linePoints(scene, a, b);
        var sa = N.startPose(N.bodyById(scene, a)), sb = N.startPose(N.bodyById(scene, b));
        var r1 = function (v) { return Math.round(v * 10) / 10; };
        j.anchorA = [r1(pts[0][0] - sa.x), r1(pts[0][1] - sa.y)];
        j.anchorB = [r1(pts[1][0] - sb.x), r1(pts[1][1] - sb.y)];
      }
      return j;
    }
    var i, k;
    if (info.kind === 'multi') {
      if (ids.length < 3) throw new Error('Il Blob richiede almeno 3 corpi selezionati.');
      out.push({ id: scene.nextJointId++, type: type, bodies: ids.slice(), props: clone(info.defaults) });
    } else if (ids.length === 1) {
      out.push(make(ids[0], null));
    } else if (type === 'distance' && opt.triangulate && ids.length >= 3) {
      var edges = N.triangulationEdges(ids.map(function (id) { var s = N.startPose(N.bodyById(scene, id)); return [s.x, s.y]; }));
      if (!edges.length) edges = ids.slice(1).map(function (x, n) { return [n, n + 1]; }); // corpi allineati: catena
      edges.forEach(function (e) { out.push(make(ids[e[0]], ids[e[1]])); });
    } else if (type === 'distance' && opt.pairs) {
      for (i = 0; i < ids.length; i++) for (k = i + 1; k < ids.length; k++) out.push(make(ids[i], ids[k]));
    } else {
      for (i = 0; i < ids.length - 1; i++) out.push(make(ids[i], ids[i + 1]));
    }
    scene.joints = scene.joints.concat(out);
    return out;
  };

  /* ---------- Contorni nella posa iniziale (per i modificatori del giunto Distance e lo snap) ---------- */

  /* Vertici della forma di collisione nello spazio locale del corpo (pixel). */
  N.shapeVertices = function (b) {
    var geo = N.bodyGeometry(b.layer, b.props), out = [], i;
    if (geo.kind === 'poly') return geo.pts.slice();
    if (geo.kind === 'multi') { geo.outline.forEach(function (o) { out = out.concat(o.pts); }); return out; }
    if (geo.kind === 'circle') {
      for (i = 0; i < 24; i++) out.push([geo.cx + Math.cos(i / 24 * Math.PI * 2) * geo.r, geo.cy + Math.sin(i / 24 * Math.PI * 2) * geo.r]);
      return out;
    }
    return [[geo.cx - geo.hw, geo.cy - geo.hh], [geo.cx + geo.hw, geo.cy - geo.hh], [geo.cx + geo.hw, geo.cy + geo.hh], [geo.cx - geo.hw, geo.cy + geo.hh]];
  };

  /* Vertici nel mondo, data la trasformazione {x, y, rot} del corpo. */
  N.worldVertices = function (b, t) {
    return N.shapeVertices(b).map(function (v) { var r = N.rotate(v, t.rot); return [t.x + r[0], t.y + r[1]]; });
  };

  function closestOnSegment(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return [a[0] + dx * t, a[1] + dy * t];
  }

  /* Coppia di punti più vicini tra i contorni di due corpi (posa iniziale). */
  N.closestPoints = function (scene, idA, idB) {
    var A = N.worldVertices(N.bodyById(scene, idA), N.startPose(N.bodyById(scene, idA)));
    var B = N.worldVertices(N.bodyById(scene, idB), N.startPose(N.bodyById(scene, idB)));
    var best = null, bestD = Infinity;
    function test(P, Q, swap) {
      P.forEach(function (p) {
        for (var i = 0; i < Q.length; i++) {
          var c = closestOnSegment(p, Q[i], Q[(i + 1) % Q.length]), d = Math.hypot(c[0] - p[0], c[1] - p[1]);
          if (d < bestD) { bestD = d; best = swap ? [c, p] : [p, c]; }
        }
      });
    }
    test(A, B, false); test(B, A, true);
    return best;
  };

  /* Punti in cui la linea tra i due punti di ancoraggio esce dai rispettivi contorni. */
  N.linePoints = function (scene, idA, idB) {
    var ba = N.bodyById(scene, idA), bb = N.bodyById(scene, idB), sa = N.startPose(ba), sb = N.startPose(bb);
    function exit(poly, from, to) {
      var best = from, bestT = -1, dx = to[0] - from[0], dy = to[1] - from[1];
      for (var i = 0; i < poly.length; i++) {
        var p = poly[i], q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ey = q[1] - p[1];
        var den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        var t = ((p[0] - from[0]) * ey - (p[1] - from[1]) * ex) / den;
        var u = ((p[0] - from[0]) * dy - (p[1] - from[1]) * dx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t > bestT) { bestT = t; best = [from[0] + dx * t, from[1] + dy * t]; }
      }
      return best;
    }
    return [exit(N.worldVertices(ba, sa), [sa.x, sa.y], [sb.x, sb.y]), exit(N.worldVertices(bb, sb), [sb.x, sb.y], [sa.x, sa.y])];
  };

  /* Triangolazione di Delaunay (Bowyer-Watson): restituisce gli spigoli come coppie di indici. */
  N.triangulationEdges = function (pts) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(function (p) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); });
    var d = Math.max(maxX - minX, maxY - minY, 1) * 20, mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
    var P = pts.concat([[mx - d, my - d], [mx, my + d], [mx + d, my - d]]), n = pts.length;
    var tris = [[n, n + 1, n + 2]];
    function circ(t) {
      var a = P[t[0]], b = P[t[1]], c = P[t[2]];
      var D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
      if (Math.abs(D) < 1e-12) return { x: 0, y: 0, r2: Infinity };
      var a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1];
      var x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / D;
      var y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / D;
      return { x: x, y: y, r2: (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y) };
    }
    for (var i = 0; i < n; i++) {
      var p = P[i], bad = [], keep = [];
      tris.forEach(function (t) { var c = circ(t); ((p[0] - c.x) * (p[0] - c.x) + (p[1] - c.y) * (p[1] - c.y) < c.r2 ? bad : keep).push(t); });
      var edges = {};
      bad.forEach(function (t) {
        [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(function (e) {
          var key = Math.min(e[0], e[1]) + '-' + Math.max(e[0], e[1]);
          edges[key] = edges[key] ? null : e;
        });
      });
      Object.keys(edges).forEach(function (k) { if (edges[k]) keep.push([edges[k][0], edges[k][1], i]); });
      tris = keep;
    }
    var out = {}, res = [];
    tris.forEach(function (t) {
      if (t[0] >= n || t[1] >= n || t[2] >= n) return;
      [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(function (e) {
        var key = Math.min(e[0], e[1]) + '-' + Math.max(e[0], e[1]);
        if (!out[key]) { out[key] = true; res.push([Math.min(e[0], e[1]), Math.max(e[0], e[1])]); }
      });
    });
    return res;
  };

  N.jointLabel = function (scene, j) {
    var name = function (id) { var b = N.bodyById(scene, id); return b ? b.layer.name : '?'; };
    var info = N.jointInfo(j.type);
    if (info.kind === 'multi') return info.label + ' · ' + j.bodies.length + ' corpi';
    return info.label + ' · ' + name(j.a) + ' → ' + (j.b === null ? 'Mondo' : name(j.b));
  };

  N.bodyById = function (scene, id) {
    for (var i = 0; i < scene.bodies.length; i++) if (scene.bodies[i].id === id) return scene.bodies[i];
    return null;
  };

  /* Ruota un vettore [x,y] di un angolo in gradi (senso orario, come in After Effects). */
  N.rotate = function (v, deg) {
    var a = deg * DEG, c = Math.cos(a), s = Math.sin(a);
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
  };

  /* Posizione nel mondo dei punti di aggancio di un giunto.
     tf(bodyId) restituisce {x, y, rot} del corpo nel frame da disegnare. */
  N.jointAnchors = function (scene, j, tf) {
    var info = N.jointInfo(j.type);
    function attach(bodyId, offset) {
      var s = N.startPose(N.bodyById(scene, bodyId));
      var local = N.rotate(offset, -s.rot), t = tf(bodyId), w = N.rotate(local, t.rot);
      return [t.x + w[0], t.y + w[1]];
    }
    function fixed(bodyId, offset) {
      var s = N.startPose(N.bodyById(scene, bodyId));
      return [s.x + offset[0], s.y + offset[1]];
    }
    if (info.kind === 'two') {
      return [attach(j.a, j.anchorA), j.b === null ? fixed(j.a, j.anchorB) : attach(j.b, j.anchorB)];
    }
    var host = (info.anchorOn === 'b' && j.b !== null) ? j.b : j.a;
    return [attach(host, j.anchorA)];
  };

  /* Centro di massa nello spazio locale del corpo (pixel, relativo al punto di ancoraggio). */
  N.centerOfMass = function (b) {
    var geo = N.bodyGeometry(b.layer, b.props);
    if (geo.kind !== 'poly') return [geo.cx, geo.cy];
    var p = geo.pts, a = 0, cx = 0, cy = 0;
    for (var i = 0; i < p.length; i++) {
      var q = p[i], r = p[(i + 1) % p.length], c = q[0] * r[1] - r[0] * q[1];
      a += c; cx += (q[0] + r[0]) * c; cy += (q[1] + r[1]) * c;
    }
    return a ? [cx / (3 * a), cy / (3 * a)] : [0, 0];
  };

  /* Ancora della connessione AEmatic nel mondo, data la trasformazione {x, y, rot} del corpo. */
  N.aematicAnchor = function (b, t) {
    var s0 = N.startPose(b), local = N.rotate([b.props.aemAnchorX || 0, b.props.aemAnchorY || 0], -s0.rot), w = N.rotate(local, t.rot);
    return [t.x + w[0], t.y + w[1]];
  };

  /* Quale offset modifica il punto di aggancio n. index di un giunto, e rispetto a quale corpo. */
  N.anchorTarget = function (j, index) {
    var info = N.jointInfo(j.type);
    if (info.kind === 'two') {
      return index === 0 ? { key: 'anchorA', bodyId: j.a } : { key: 'anchorB', bodyId: j.b === null ? j.a : j.b };
    }
    return { key: 'anchorA', bodyId: (info.anchorOn === 'b' && j.b !== null) ? j.b : j.a };
  };

  /* ---------- Keyframe delle proprietà (pannello Keyframes di Newton 4) ----------
     props.keys = { proprietà: { loop: 'constant'|'cycle'|'pingpong'|'offset'|'continue', items: [{ f: frame della comp, v: valore, interp: 'linear'|'hold'|'ease' }] } } */
  N.KEYABLE_BODY = ['density', 'friction', 'bounciness', 'velMag', 'velDir', 'angVel', 'linearDamping', 'angularDamping',
    'aemDamping', 'aemTension', 'fixedRotation', 'gravityScale', 'magnetType', 'magnetIntensity', 'magnetDistance', 'magnetAccept'];
  N.LOOP_TYPES = [{ value: 'constant', label: 'Constant' }, { value: 'cycle', label: 'Cycle' }, { value: 'pingpong', label: 'Ping Pong' },
    { value: 'offset', label: 'Offset' }, { value: 'continue', label: 'Continue' }];
  N.INTERPS = [{ value: 'linear', label: 'Linear' }, { value: 'hold', label: 'Hold' }, { value: 'ease', label: 'Ease' }];
  function lerpKey(a, b, f) {
    if (typeof a.v !== 'number' || typeof b.v !== 'number' || a.interp === 'hold') return a.v;
    var t = (f - a.f) / (b.f - a.f);
    if (a.interp === 'ease') t = t * t * (3 - 2 * t);
    return a.v + (b.v - a.v) * t;
  }
  function rawKey(items, f) {
    if (f <= items[0].f) return items[0].v;
    for (var i = 0; i < items.length - 1; i++) if (f < items[i + 1].f) return lerpKey(items[i], items[i + 1], f);
    return items[items.length - 1].v;
  }
  /* Valore della traccia al frame f della comp, con il Loop Type (come le espressioni loopOut di After Effects) */
  N.keyValue = function (track, f) {
    var it = track && track.items;
    if (!it || !it.length) return undefined;
    var f0 = it[0].f, f1 = it[it.length - 1].f, span = f1 - f0;
    if (f <= f1 || it.length < 2 || span <= 0) return rawKey(it, f);
    var loop = track.loop || 'constant', n = Math.floor((f - f0) / span), local = f0 + (f - f0) - n * span;
    var v0 = it[0].v, v1 = it[it.length - 1].v, num = typeof v0 === 'number' && typeof v1 === 'number';
    switch (loop) {
      case 'cycle': return rawKey(it, local);
      case 'pingpong': return rawKey(it, n % 2 ? f1 - (local - f0) : local);
      case 'offset': return num ? rawKey(it, local) + (v1 - v0) * n : rawKey(it, local);
      case 'continue':
        if (!num) return v1;
        var a = it[it.length - 2], slope = (v1 - a.v) / Math.max(1e-9, (f1 - a.f));
        return v1 + slope * (f - f1);
      default: return v1;
    }
  };
  /* Proprietà con i valori animati al frame f della comp (copia: l'originale non cambia) */
  N.propsAt = function (props, f) {
    if (!props.keys) return props;
    var out = null;
    Object.keys(props.keys).forEach(function (k) {
      var v = N.keyValue(props.keys[k], f);
      if (v === undefined) return;
      if (!out) out = Object.assign({}, props);
      if (k === 'velMag' || k === 'velDir') {
        var mag = Math.hypot(out.velX || 0, out.velY || 0), dir = Math.atan2(out.velY || 0, out.velX || 0);
        if (k === 'velMag') mag = v; else dir = v * Math.PI / 180;
        out.velX = Math.cos(dir) * mag; out.velY = Math.sin(dir) * mag;
      } else out[k] = v;
    });
    return out || props;
  };

  /* ---------- Import dei file di impostazioni di Newton 4 (.nwt) ----------
     Il file è un XML compresso (formato Qt: 4 byte di lunghezza + zlib). Newton salva solo i valori diversi da quelli predefiniti.
     Coordinate di Newton: metri (100 px = 1 m) dal centro della comp, Y verso il basso (gravità 90° = giù); angoli in radianti.
     Si importano i valori di cui il significato è noto; gli altri attributi vengono elencati come ignorati. */
  N.decodeNwt = function (bytes) {
    var body = bytes.subarray(4);   // salta la lunghezza (formato qCompress)
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Questo After Effects non sa decomprimere i file .nwt (manca DecompressionStream).'));
    var ds = new DecompressionStream('deflate');
    var stream = new Blob([body]).stream().pipeThrough(ds);
    return new Response(stream).text();
  };
  N.importNwt = function (scene, xml) {
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var root = doc.getElementsByTagName('NewtonSettings')[0];
    if (!root) throw new Error('Il file non contiene impostazioni di Newton.');
    var g = scene.globals, ignored = {}, num = function (el, k) { var v = el.getAttribute(k); return v === null ? null : parseFloat(v); };
    var note = function (el, known) {
      Array.prototype.forEach.call(el.attributes, function (a) { if (known.indexOf(a.name) < 0) ignored[el.tagName + '.' + a.name] = true; });
    };
    var hex = function (r, gg, b) { return '#' + [r, gg, b].map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16)).slice(-2); }).join(''); };
    var pv = doc.getElementsByTagName('preview')[0];
    if (pv) {
      var sideAttr = { bottom: 'Bottom', top: 'Top', left: 'Left', right: 'Right' };
      N.WALL_SIDES.forEach(function (s) {
        var on = pv.getAttribute(s + 'Wall'); if (on !== null) g.walls[s] = on === '1';
        var fr = num(pv, 'wallFriction' + sideAttr[s]); if (fr === null) fr = num(pv, 'wallFrictionAll'); if (fr !== null) g.wallSettings[s].friction = fr;
        var bo = num(pv, 'wallBounciness' + sideAttr[s]); if (bo === null) bo = num(pv, 'wallBouncinessAll'); if (bo !== null) g.wallSettings[s].bounciness = bo;
      });
      if (pv.getAttribute('bgColorR') !== null) g.bgColor = hex(num(pv, 'bgColorR'), num(pv, 'bgColorG'), num(pv, 'bgColorB'));
      if (num(pv, 'startFrame') !== null) g.startFrame = num(pv, 'startFrame');
      if (num(pv, 'endFrame') !== null) g.endFrame = num(pv, 'endFrame');
      note(pv, ['compName', 'compItemID', 'compNumLayers', 'compW', 'compH', 'compNumFrames', 'compFPS', 'zoom', 'panX', 'panY', 'bgColorR', 'bgColorG', 'bgColorB',
        'startFrame', 'endFrame', 'bottomWall', 'topWall', 'leftWall', 'rightWall', 'wallFrictionAll', 'wallFrictionBottom', 'wallFrictionTop', 'wallFrictionLeft', 'wallFrictionRight',
        'wallBouncinessAll', 'wallBouncinessBottom', 'wallBouncinessTop', 'wallBouncinessLeft', 'wallBouncinessRight']);
    }
    var sv = doc.getElementsByTagName('solver')[0];
    if (sv) {
      if (num(sv, 'stepsPerFrame') !== null) g.substeps = num(sv, 'stepsPerFrame');
      if (num(sv, 'tolerance') !== null) g.collisionTolerance = Math.round(num(sv, 'tolerance') / 0.00002 * 100) / 100;
      if (num(sv, 'timeDivider') !== null) g.timeDivider = num(sv, 'timeDivider');
      note(sv, ['stepsPerFrame', 'tolerance', 'timeDivider']);
    }
    var gv = doc.getElementsByTagName('gravity')[0];
    if (gv) {
      if (num(gv, 'magnitude') !== null) g.gravity = num(gv, 'magnitude');
      if (num(gv, 'direction') !== null) g.gravityAngle = num(gv, 'direction');
      note(gv, ['magnitude', 'direction']);
    }
    var byId = {}, byIndex = {}, matched = 0, els = doc.getElementsByTagName('body');
    scene.bodies.forEach(function (b) { if (b.layer.layerId !== null && b.layer.layerId !== undefined) byId[b.layer.layerId] = b; byIndex[b.layer.index] = b; });
    var cx = scene.comp.width / 2, cy = scene.comp.height / 2;
    var simple = { friction: 'friction', density: 'density', bounciness: 'bounciness', linearDamping: 'linearDamping', angularDamping: 'angularDamping',
      gravityScale: 'gravityScale', angularVelocity: 'angVel' };
    Array.prototype.forEach.call(els, function (el) {
      var b = byId[el.getAttribute('layerID')] || byIndex[(+el.getAttribute('layerIndex') || 0) + 1];
      if (!b) return;
      matched++;
      var p = b.props;
      Object.keys(simple).forEach(function (k) { var v = num(el, k); if (v !== null) p[simple[k]] = v; });
      if (el.getAttribute('colorR') !== null) p.color = hex(num(el, 'colorR'), num(el, 'colorG'), num(el, 'colorB'));
      if (el.getAttribute('fixedRotation') !== null) p.fixedRotation = el.getAttribute('fixedRotation') === '1';
      var x = num(el, 'positionX'), y = num(el, 'positionY'), a = num(el, 'angle');
      if (x !== null) p.moveX = Math.round((cx + x * 100 - b.layer.position[0]) * 100) / 100;
      if (y !== null) p.moveY = Math.round((cy + y * 100 - b.layer.position[1]) * 100) / 100;
      if (a !== null) p.moveRot = Math.round((a * 180 / Math.PI - b.layer.rotation) * 100) / 100;
      note(el, ['layerID', 'layerIndex', 'index', 'name', 'startFrame', 'endFrame', 'friction', 'density', 'bounciness', 'linearDamping', 'angularDamping',
        'gravityScale', 'angularVelocity', 'colorR', 'colorG', 'colorB', 'fixedRotation', 'positionX', 'positionY', 'angle']);
    });
    var nj = doc.getElementsByTagName('joint').length;
    if (nj) ignored['joints (' + nj + ')'] = true;
    return { matched: matched, total: els.length, ignored: Object.keys(ignored) };
  };

  /* ---------- Geometria di collisione ---------- */
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }

  N.convexHull = function (pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (p.length < 3) return p;
    var lower = [], upper = [], i;
    for (i = 0; i < p.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop();
      lower.push(p[i]);
    }
    for (i = p.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop();
      upper.push(p[i]);
    }
    upper.pop(); lower.pop();
    return lower.concat(upper);
  };

  /* Riduce un poligono convesso a max vertici togliendo quelli che contano meno. */
  N.simplifyHull = function (hull, max) {
    var h = hull.slice();
    while (h.length > max) {
      var best = 0, bestArea = Infinity;
      for (var i = 0; i < h.length; i++) {
        var a = h[(i - 1 + h.length) % h.length], b = h[i], c = h[(i + 1) % h.length];
        var area = Math.abs(cross(a, b, c));
        if (area < bestArea) { bestArea = area; best = i; }
      }
      h.splice(best, 1);
    }
    return h;
  };

  function polygonArea(p) {
    var s = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }

  /* ---------- Forme come in Newton 4: forma esatta (anche concava, divisa in triangoli e poligoni convessi),
     Use Convex Hull, Mesh Precision per le curve, forme aperte con spessore, null ---------- */

  /* Tracciati del livello nello spazio del corpo (pixel, relativi al punto di ancoraggio, con la scala del livello).
     precision = Mesh Precision: segmenti per ogni curva = 3 × precision. */
  N.layerPathsFlat = function (layer, precision) {
    var sx = layer.scale[0], sy = layer.scale[1], ax = layer.anchor[0], ay = layer.anchor[1];
    var tx = function (p) { return [(p[0] - ax) * sx, (p[1] - ay) * sy]; };
    var steps = Math.max(1, Math.round(3 * Math.max(0.34, +precision || 2)));
    var src = layer.paths;
    if (!src && layer.contour && layer.contour.length >= 3) src = [{ v: layer.contour, closed: true }];
    if (!src) return [];
    return src.map(function (P) {
      var v = P.v, n = v.length, pts = [], k;
      if (!P.i) { pts = v.map(tx); return { pts: pts, closed: P.closed !== false, stroke: P.stroke || 0, hole: !!P.hole, curved: false }; }
      var curved = false;
      for (k = 0; k < n; k++) {
        pts.push(tx(v[k]));
        var j = (k + 1) % n;
        if (j === 0 && !P.closed) break;
        var o = P.o[k], ii = P.i[j];
        if (o[0] || o[1] || ii[0] || ii[1]) {
          curved = true;
          var p0 = v[k], p1 = [v[k][0] + o[0], v[k][1] + o[1]], p2 = [v[j][0] + ii[0], v[j][1] + ii[1]], p3 = v[j];
          for (var s = 1; s < steps; s++) {
            var t = s / steps, u = 1 - t;
            pts.push(tx([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
              u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]));
          }
        }
      }
      return { pts: cleanPoly(pts, P.closed), closed: !!P.closed, stroke: (P.stroke || 0) * (Math.abs(sx) + Math.abs(sy)) / 2, hole: !!P.hole, curved: curved,
        circle: circleOf(P, tx) };
    }).filter(function (p) { return p.pts.length >= 2; });
  };
  // un'ellisse con assi uguali (4 vertici con tangenti di cerchio) diventa un cerchio vero, come fa Newton
  function circleOf(P, tx) {
    if (!P.i || P.v.length !== 4 || !P.closed) return null;
    var c = tx([(P.v[0][0] + P.v[2][0]) / 2, (P.v[1][1] + P.v[3][1]) / 2]);
    var r = P.v.map(function (v) { var q = tx(v); return Math.hypot(q[0] - c[0], q[1] - c[1]); });
    if (Math.max.apply(null, r) - Math.min.apply(null, r) > 0.01 * r[0]) return null;
    var kap = Math.hypot(P.o[0][0], P.o[0][1]) * Math.abs(tx([1, 0])[0] - tx([0, 0])[0]) / r[0];
    return Math.abs(kap - 0.5523) < 0.02 ? { cx: c[0], cy: c[1], r: r[0] } : null;
  }
  function cleanPoly(pts, closed) {
    var out = [];
    pts.forEach(function (p) { var q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) out.push(p); });
    if (closed && out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.5) out.pop();
    return out;
  }
  function signedArea(p) { var s = 0; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function isConvex(p) {
    var sign = 0;
    for (var i = 0; i < p.length; i++) {
      var c = cross(p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]);
      if (Math.abs(c) < 1e-9) continue;
      if (!sign) sign = c > 0 ? 1 : -1; else if ((c > 0 ? 1 : -1) !== sign) return false;
    }
    return true;
  }
  function pointInTri(p, a, b, c) {
    var d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  }
  /* Triangolazione a orecchie di un poligono semplice (anche concavo), in senso antiorario */
  N.triangulate = function (pts) {
    var p = pts.slice();
    if (signedArea(p) < 0) p.reverse();
    var idx = p.map(function (_, i) { return i; }), tris = [], guard = 0;
    while (idx.length > 3 && guard++ < 5000) {
      var found = false;
      for (var i = 0; i < idx.length; i++) {
        var a = p[idx[(i - 1 + idx.length) % idx.length]], b = p[idx[i]], c = p[idx[(i + 1) % idx.length]];
        if (cross(a, b, c) <= 1e-9) continue;
        var ok = true;
        for (var j = 0; j < idx.length && ok; j++) {
          var q = p[idx[j]];
          if (q === a || q === b || q === c) continue;
          if (pointInTri(q, a, b, c)) ok = false;
        }
        if (!ok) continue;
        tris.push([a, b, c]); idx.splice(i, 1); found = true; break;
      }
      if (!found) break;   // poligono che si autointerseca: Newton non lo supporta
    }
    if (idx.length === 3) tris.push(idx.map(function (i) { return p[i]; }));
    return tris;
  };
  /* Unisce i triangoli vicini in poligoni convessi (al massimo 8 vertici): meno pezzi, simulazione più veloce */
  function mergeConvex(tris) {
    var polys = tris.map(function (t) { return t.slice(); }), merged = true;
    var key = function (p) { return p[0].toFixed(3) + ',' + p[1].toFixed(3); };
    while (merged) {
      merged = false;
      for (var i = 0; i < polys.length && !merged; i++) {
        for (var j = i + 1; j < polys.length && !merged; j++) {
          var A = polys[i], B = polys[j];
          if (A.length + B.length - 2 > 8) continue;
          for (var a = 0; a < A.length && !merged; a++) {
            var a1 = A[a], a2 = A[(a + 1) % A.length];
            for (var b = 0; b < B.length; b++) {
              if (key(B[b]) !== key(a2) || key(B[(b + 1) % B.length]) !== key(a1)) continue;
              var P = [];
              for (var k = 0; k < A.length; k++) { P.push(A[(a + 1 + k) % A.length]); }   // a2 … a1
              for (k = 2; k < B.length; k++) { P.push(B[(b + k) % B.length]); }           // resto di B
              if (isConvex(P)) { polys[i] = P; polys.splice(j, 1); merged = true; }
              break;
            }
          }
        }
      }
    }
    return polys;
  }
  /* Forma aperta: ogni segmento diventa un rettangolo sottile largo come lo spessore (Ctrl/⌘ Alt W/X) */
  function strokeParts(pts, width) {
    var parts = [], hw = Math.max(0.5, width / 2);
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l < 0.5) continue;
      var nx = -dy / l * hw, ny = dx / l * hw;
      parts.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
    }
    return parts;
  }

  function rectGeometry(layer) {
    var r = layer.rect, sx = layer.scale[0], sy = layer.scale[1];
    var w = Math.max(2, Math.abs(r.width * sx)), h = Math.max(2, Math.abs(r.height * sy));
    return { cx: (r.left + r.width / 2 - layer.anchor[0]) * sx, cy: (r.top + r.height / 2 - layer.anchor[1]) * sy, w: w, h: h };
  }

  /* Geometria di collisione nello spazio locale del livello (pixel, relativa al punto di ancoraggio).
     Restituisce { kind: 'box' | 'circle' | 'poly' | 'multi', … , outline: [tracciati da disegnare] }. */
  N.bodyGeometry = function (layer, props) {
    var key = [props.shape, props.useConvexHull ? 1 : 0, props.meshPrecision, props.lineWidth, N.prefs ? N.prefs.nullSize : 5].join('|');
    if (!layer._geo) Object.defineProperty(layer, '_geo', { value: {}, enumerable: false, writable: true });
    if (layer._geo[key]) return layer._geo[key];
    var geo = computeGeometry(layer, props);
    layer._geo[key] = geo;
    return geo;
  };
  function computeGeometry(layer, props) {
    var R = rectGeometry(layer);
    if (layer.kind === 'null') {   // Newton supporta i null: un quadrato grande come Null Object Size (Preferenze)
      var ns = Math.max(1, N.prefs ? +N.prefs.nullSize || 5 : 5);
      return { kind: 'box', cx: 0, cy: 0, hw: ns / 2, hh: ns / 2 };
    }
    if (props.shape === 'circle') return { kind: 'circle', cx: R.cx, cy: R.cy, r: (R.w + R.h) / 4 };
    if (props.shape === 'box') return { kind: 'box', cx: R.cx, cy: R.cy, hw: R.w / 2, hh: R.h / 2 };
    var paths = N.layerPathsFlat(layer, props.meshPrecision).filter(function (p) { return !p.hole; });
    var useHull = props.useConvexHull || props.shape === 'hull';   // 'hull' = impostazione salvata con Meowton 0.4
    if (!paths.length) return { kind: 'box', cx: R.cx, cy: R.cy, hw: R.w / 2, hh: R.h / 2 };
    var outline = paths.map(function (p) { return { pts: p.pts, closed: p.closed }; });
    if (useHull) {
      var all = [];
      paths.forEach(function (p) { all = all.concat(p.pts); });
      var hull = N.simplifyHull(N.convexHull(all), 12);
      if (hull.length >= 3 && polygonArea(hull) >= 4) return { kind: 'poly', pts: hull, outline: [{ pts: hull, closed: true }] };
      return { kind: 'box', cx: R.cx, cy: R.cy, hw: R.w / 2, hh: R.h / 2 };
    }
    if (paths.length === 1 && paths[0].circle) { var c = paths[0].circle; return { kind: 'circle', cx: c.cx, cy: c.cy, r: c.r, outline: outline }; }
    var parts = [];
    paths.forEach(function (p) {
      if (!p.closed) { parts = parts.concat(strokeParts(p.pts, props.lineWidth || p.stroke || 4)); return; }
      if (p.pts.length < 3 || Math.abs(signedArea(p.pts)) < 4) return;
      var pts = signedArea(p.pts) < 0 ? p.pts.slice().reverse() : p.pts;
      if (pts.length <= 8 && isConvex(pts)) { parts.push(pts); return; }
      parts = parts.concat(mergeConvex(N.triangulate(pts)));
    });
    parts = parts.filter(function (q) { return Math.abs(signedArea(q)) >= 1; });
    if (!parts.length) return { kind: 'box', cx: R.cx, cy: R.cy, hw: R.w / 2, hh: R.h / 2 };
    if (parts.length === 1 && paths.length === 1 && paths[0].closed) return { kind: 'poly', pts: parts[0], outline: outline };
    return { kind: 'multi', parts: parts, outline: outline };
  }

  N.hasContour = function (layer) { return !!(layer.paths && layer.paths.length) || !!(layer.contour && layer.contour.length >= 3); };


  /* ---------- Scena ---------- */
  N.createScene = function (data) {
    var scene = {
      comp: data.comp,
      fromSelection: data.fromSelection,
      allLayers: data.allLayers || [],
      globals: N.defaultGlobals(data.comp),
      bodies: data.layers.map(function (layer) {
        var props = N.defaultBody();
        if (layer.animated) props.type = 'aematic';  // i livelli già animati seguono la loro animazione
        return { id: layer.index, layer: layer, props: props };
      }),
      joints: [],
      nextJointId: 1
    };
    N.loadSettings(scene);
    return scene;
  };

  /* Istantanea delle impostazioni modificabili (per undo/redo e salvataggio). */
  N.snapshot = function (scene) {
    var props = {};
    scene.bodies.forEach(function (b) { props[b.id] = b.props; });
    return JSON.stringify({ globals: scene.globals, props: props, joints: scene.joints, nextJointId: scene.nextJointId });
  };

  N.restore = function (scene, snap) {
    var s = JSON.parse(snap);
    scene.globals = s.globals;
    scene.bodies.forEach(function (b) { if (s.props[b.id]) b.props = s.props[b.id]; });
    scene.joints = s.joints;
    scene.nextJointId = s.nextJointId;
  };

  /* ---------- Salvataggio automatico per composizione ---------- */
  function storageKey(scene) { return 'meowton:comp:' + scene.comp.id; }
  function bodyKey(layer) {
    if (N.prefs.bodyId === 'layerId' && layer.layerId !== null && layer.layerId !== undefined) return 'id:' + layer.layerId;
    return layer.index + '|' + layer.name;
  }

  N.saveSettings = function (scene) {
    try {
      var bodies = {}, keyOf = {};
      scene.bodies.forEach(function (b) { bodies[bodyKey(b.layer)] = b.props; keyOf[b.id] = bodyKey(b.layer); });
      var joints = scene.joints.map(function (j) {
        var c = clone(j);
        if (c.bodies) c.bodies = c.bodies.map(function (id) { return keyOf[id]; });
        else { c.a = keyOf[c.a]; c.b = c.b === null ? null : keyOf[c.b]; }
        return c;
      });
      localStorage.setItem(storageKey(scene), JSON.stringify({ v: 5, globals: scene.globals, bodies: bodies, joints: joints }));
    } catch (e) { /* storage non disponibile: si continua senza salvare */ }
  };

  N.loadSettings = function (scene) {
    var saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey(scene)) || 'null'); } catch (e) { saved = null; }
    if (!saved) return false;
    if (saved.globals && (saved.v || 1) < 3 && typeof saved.globals.gravityAngle === 'number') {
      saved.globals.gravityAngle += 90; // prima della 0.4 la direzione 0 indicava il basso
    }
    if ((saved.v || 1) < 4) {
      // impostazioni salvate con la 0.4: i vecchi valori predefiniti passano a quelli di Newton 4
      var G = saved.globals || {};
      if (G.pxPerMeter === 50) G.pxPerMeter = 100;
      if (G.gravity === 9.8) G.gravity = 10;
      delete G.wallFriction; delete G.wallBounciness;
      Object.keys(saved.bodies || {}).forEach(function (k) {
        var p = saved.bodies[k];
        if (p.friction === 0.3) p.friction = 0.5;
        if (p.bounciness === 0.2) p.bounciness = 0.3;
      });
    }
    if ((saved.v || 1) < 5) {
      // fino alla 0.5 la forma del livello era sempre il contorno convesso: dalla 0.6 si usa la forma esatta, come Newton
      Object.keys(saved.bodies || {}).forEach(function (k) { if (saved.bodies[k].shape === 'hull') saved.bodies[k].shape = 'auto'; });
    }
    if (saved.globals) {
      var g = scene.globals, s = saved.globals;
      Object.keys(g).forEach(function (k) {
        if (k === 'startFrame' || k === 'endFrame') return; // l'intervallo riparte sempre da quello della comp
        if (s[k] === undefined) return;
        if (k === 'wallSettings') {
          N.WALL_SIDES.forEach(function (w) { if (s[k][w]) Object.assign(g[k][w], s[k][w]); });
        } else g[k] = s[k];
      });
    }
    var idOf = {};
    scene.bodies.forEach(function (b) {
      idOf[bodyKey(b.layer)] = b.id;
      var p = saved.bodies && saved.bodies[bodyKey(b.layer)];
      if (p) Object.keys(b.props).forEach(function (k) { if (p[k] !== undefined) b.props[k] = p[k]; });
    });
    (saved.joints || []).forEach(function (j) {
      var info = N.jointInfo(j.type);
      if (!info) return;
      if (j.bodies) {
        j.bodies = j.bodies.map(function (k) { return idOf[k]; }).filter(function (id) { return id !== undefined; });
        if (j.bodies.length < 3) return;
      } else {
        j.a = idOf[j.a];
        j.b = j.b === null ? null : idOf[j.b];
        if (j.a === undefined || j.b === undefined) return; // un livello del giunto non c'è più
      }
      j.props = Object.assign(clone(info.defaults), j.props);
      j.id = scene.nextJointId++;
      scene.joints.push(j);
    });
    return true;
  };

  N.resetSettings = function (scene) {
    try { localStorage.removeItem(storageKey(scene)); } catch (e) { }
    scene.globals = N.defaultGlobals(scene.comp);
    scene.bodies.forEach(function (b) {
      b.props = N.defaultBody();
      if (b.layer.animated) b.props.type = 'aematic';
    });
    scene.joints = [];
  };

  /* ---------- Load / Save Settings (file XML, come in Newton) ----------
     Contiene impostazioni globali, impostazioni dei corpi con posizione e rotazione, giunti.
     Al caricamento ogni corpo viene associato a un livello per ID, poi per nome, poi per indice. */
  function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function attrs(obj) {
    return Object.keys(obj).map(function (k) {
      var v = obj[k];
      if (v && typeof v === 'object' && (!Array.isArray(v) || (v.length && typeof v[0] === 'object'))) v = JSON.stringify(v);   // keyframe, liste
      else if (Array.isArray(v)) v = v.join(',');
      return k + '="' + esc(v) + '"';
    }).join(' ');
  }
  function flatten(obj, prefix, out) {
    out = out || {};
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, prefix + k + '.', out); else out[prefix + k] = v;
    });
    return out;
  }
  function typed(raw, like) {
    if (like && typeof like === 'object' && !Array.isArray(like)) { try { return JSON.parse(raw); } catch (e) { return like; } }
    if (Array.isArray(like) && raw === '') return [];
    if (Array.isArray(like) && /^\s*\[/.test(raw)) { try { return JSON.parse(raw); } catch (e2) { return like; } }
    if (typeof like === 'number') { var n = parseFloat(raw); return isNaN(n) ? like : n; }
    if (typeof like === 'boolean') return raw === 'true';
    if (Array.isArray(like)) return raw.split(',').map(function (x) { return typeof like[0] === 'boolean' ? x === 'true' : parseFloat(x); });
    return raw;
  }

  N.settingsToXML = function (scene) {
    var out = ['<?xml version="1.0" encoding="UTF-8"?>', '<meowton version="' + N.VERSION + '" comp="' + esc(scene.comp.name) + '">'];
    out.push('  <globals ' + attrs(flatten(scene.globals, '', {})) + '/>');
    var ref = {};
    scene.bodies.forEach(function (b, i) {
      ref[b.id] = i;
      var s0 = N.startPose(b), p = clone(b.props);
      delete p.moveX; delete p.moveY; delete p.moveRot;
      out.push('  <body ' + attrs(Object.assign({ ref: i, layerId: b.layer.layerId === null || b.layer.layerId === undefined ? '' : b.layer.layerId,
        name: b.layer.name, index: b.layer.index, x: Math.round(s0.x * 1000) / 1000, y: Math.round(s0.y * 1000) / 1000, rotation: Math.round(s0.rot * 1000) / 1000 }, p)) + '/>');
    });
    scene.joints.forEach(function (j) {
      var a = { type: j.type };
      if (j.bodies) a.bodies = j.bodies.map(function (id) { return ref[id]; });
      else { a.a = ref[j.a]; a.b = j.b === null ? 'world' : ref[j.b]; a.anchorA = j.anchorA; a.anchorB = j.anchorB; }
      out.push('  <joint ' + attrs(Object.assign(a, j.props)) + '/>');
    });
    out.push('</meowton>');
    return out.join('\n');
  };

  /* Applica un file XML alla scena. Restituisce { matched, total }. */
  N.applySettingsXML = function (scene, text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length || !doc.getElementsByTagName('meowton').length) throw new Error('Il file non è un file di impostazioni Meowton.');
    var get = function (el, k) { return el.hasAttribute(k) ? el.getAttribute(k) : null; };

    var gEl = doc.getElementsByTagName('globals')[0];
    if (gEl) {
      var flat = flatten(scene.globals, '', {});
      Object.keys(flat).forEach(function (k) {
        var raw = get(gEl, k);
        if (raw !== null) setPathObj(scene.globals, k, typed(raw, flat[k]));
      });
    }

    var byRef = {}, used = new Set(), bodies = doc.getElementsByTagName('body'), matched = 0;
    Array.prototype.forEach.call(bodies, function (el) {
      var lid = get(el, 'layerId'), name = get(el, 'name'), idx = parseInt(get(el, 'index'), 10);
      var b = scene.bodies.filter(function (x) { return !used.has(x.id) && lid && String(x.layer.layerId) === lid; })[0]
        || scene.bodies.filter(function (x) { return !used.has(x.id) && x.layer.name === name; })[0]
        || scene.bodies.filter(function (x) { return !used.has(x.id) && x.layer.index === idx; })[0];
      if (!b) return;
      used.add(b.id); matched++;
      byRef[get(el, 'ref')] = b.id;
      var def = N.defaultBody();
      Object.keys(def).forEach(function (k) {
        if (k === 'moveX' || k === 'moveY' || k === 'moveRot') return;
        var raw = get(el, k);
        if (raw !== null) b.props[k] = typed(raw, def[k]);
      });
      var x = parseFloat(get(el, 'x')), y = parseFloat(get(el, 'y')), r = parseFloat(get(el, 'rotation'));
      if (!isNaN(x)) b.props.moveX = x - b.layer.position[0];
      if (!isNaN(y)) b.props.moveY = y - b.layer.position[1];
      if (!isNaN(r)) b.props.moveRot = r - b.layer.rotation;
    });

    scene.joints = [];
    Array.prototype.forEach.call(doc.getElementsByTagName('joint'), function (el) {
      var info = N.jointInfo(get(el, 'type'));
      if (!info) return;
      var props = clone(info.defaults);
      Object.keys(props).forEach(function (k) { var raw = get(el, k); if (raw !== null) props[k] = typed(raw, props[k]); });
      if (get(el, 'keys') !== null) { try { props.keys = JSON.parse(get(el, 'keys')); } catch (e) { } }
      var j = { id: scene.nextJointId++, type: info.id, props: props };
      if (info.kind === 'multi') {
        j.bodies = (get(el, 'bodies') || '').split(',').map(function (r) { return byRef[r]; }).filter(function (id) { return id !== undefined; });
        if (j.bodies.length < 3) return;
      } else {
        j.a = byRef[get(el, 'a')];
        j.b = get(el, 'b') === 'world' ? null : byRef[get(el, 'b')];
        if (j.a === undefined || j.b === undefined) return;
        j.anchorA = typed(get(el, 'anchorA') || '0,0', [0, 0]);
        j.anchorB = typed(get(el, 'anchorB') || '0,0', [0, 0]);
      }
      scene.joints.push(j);
    });
    return { matched: matched, total: bodies.length };
  };

  function setPathObj(obj, path, v) {
    var keys = path.split('.'), last = keys.pop();
    keys.reduce(function (o, k) { return o[k]; }, obj)[last] = v;
  }

  /* ---------- Copy / Paste Body Settings e Joint Settings ---------- */
  N.copyBodySettings = function (b) {
    var p = clone(b.props);
    delete p.moveX; delete p.moveY; delete p.moveRot; delete p.aemAnchorX; delete p.aemAnchorY;
    return p;
  };
  N.pasteBodySettings = function (bodies, settings) {
    bodies.forEach(function (b) {
      Object.keys(settings).forEach(function (k) {
        if (k === 'color' && !N.prefs.pasteColor) return;
        b.props[k] = settings[k];
      });
    });
  };
  N.copyJointSettings = function (j) { return { type: j.type, props: clone(j.props) }; };
  N.pasteJointSettings = function (joints, settings) {
    var n = 0;
    joints.forEach(function (j) { if (j.type === settings.type) { j.props = clone(settings.props); n++; } });
    return n;
  };

  N.prefs = N.defaultPrefs();
  N.loadPrefs();

})(window.Meowton = window.Meowton || {});
