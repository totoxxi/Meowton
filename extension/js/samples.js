/* Meowton — Samples Browser: scene dimostrative (File → Samples Browser…).
   Ogni esempio descrive una comp con livelli forma, le impostazioni dei corpi, i giunti e le impostazioni globali.
   Dentro After Effects la comp viene creata davvero; nel browser diventa una scena demo. */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['samples.js'] = '0.6.2';   // controllato dalla Diagnostica

  var COLORS = [[0.95, 0.42, 0.29], [0.98, 0.78, 0.25], [0.36, 0.78, 0.46], [0.3, 0.72, 0.95], [0.93, 0.36, 0.55], [0.74, 0.5, 0.95]];
  function rnd(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  N.SAMPLES = [
    {
      id: 'popcorn', name: 'Popcorn', desc: 'Il tutorial di Motion Boutique: pillole che entrano a frame casuali e si spingono via (gravità 0, Sub-steps 50, attrito 50).',
      build: function () {
        var r = rnd(7), layers = [], props = {};
        for (var i = 0; i < 60; i++) {
          var hello = i % 2 === 0, w = hello ? 300 : 210;
          layers.push({ name: (hello ? 'hello ' : 'you ') + (i + 1), shape: 'roundrect', w: w, h: 96, round: 48, color: COLORS[i % COLORS.length],
            pos: [960 + (r() * 500 - 250), 540 + (r() * 300 - 150)], rot: r() * 60 - 30, inPoint: Math.round(r() * 250) / 30 });
          props[i + 1] = { friction: 50 };
        }
        return { comp: { name: 'Meowton Sample - Popcorn', width: 1920, height: 1080, fps: 30, duration: 10, bg: [0, 0, 0] }, layers: layers, props: props,
          globals: { gravity: 0, substeps: 50, walls: { bottom: true }, wallFriction: 50 } };
      }
    },
    {
      id: 'chain', name: 'Catena', desc: 'Anelli collegati da giunti Pivot appesi a un perno statico.',
      build: function () {
        var layers = [{ name: 'Perno', shape: 'ellipse', w: 30, h: 30, color: [0.6, 0.6, 0.6], pos: [400, 200], rot: 0 }], props = { 1: { type: 'static' } }, joints = [];
        for (var i = 0; i < 14; i++) {
          layers.push({ name: 'Anello ' + (i + 1), shape: 'roundrect', w: 70, h: 22, round: 11, color: COLORS[i % COLORS.length], pos: [450 + i * 62, 200], rot: 0 });
          joints.push({ type: 'pivot', a: i + 1, b: i + 2, at: [419 + i * 62, 200] });
        }
        return { comp: { name: 'Meowton Sample - Catena', width: 1920, height: 1080, fps: 30, duration: 8, bg: [0.08, 0.08, 0.1] }, layers: layers, props: props, joints: joints,
          globals: { walls: { bottom: true } } };
      }
    },
    {
      id: 'car', name: 'Auto', desc: 'Telaio con due ruote (giunti Wheel con motore) su un terreno inclinato.',
      build: function () {
        var layers = [
          { name: 'Terreno', shape: 'rect', w: 1700, h: 40, color: [0.4, 0.4, 0.45], pos: [960, 900], rot: -4 },
          { name: 'Telaio', shape: 'roundrect', w: 260, h: 60, round: 18, color: [0.95, 0.42, 0.29], pos: [500, 760], rot: 0 },
          { name: 'Ruota posteriore', shape: 'ellipse', w: 80, h: 80, color: [0.15, 0.15, 0.15], pos: [420, 810], rot: 0 },
          { name: 'Ruota anteriore', shape: 'ellipse', w: 80, h: 80, color: [0.15, 0.15, 0.15], pos: [580, 810], rot: 0 }];
        return { comp: { name: 'Meowton Sample - Auto', width: 1920, height: 1080, fps: 30, duration: 8, bg: [0.85, 0.9, 0.95] }, layers: layers,
          props: { 1: { type: 'static' }, 3: { friction: 1 }, 4: { friction: 1 } },
          joints: [{ type: 'wheel', a: 2, b: 3, props: { enableMotor: true, motorSpeed: 360, maxMotorTorque: 2000 } },
            { type: 'wheel', a: 2, b: 4, props: { enableMotor: true, motorSpeed: 360, maxMotorTorque: 2000 } }],
          globals: { walls: { left: true, right: true } } };
      }
    },
    {
      id: 'blob', name: 'Soft body (Blob)', desc: 'Un anello di cerchi tenuti insieme da un giunto Blob cade e si deforma.',
      build: function () {
        var layers = [], ids = [];
        for (var i = 0; i < 16; i++) {
          var a = i / 16 * Math.PI * 2;
          layers.push({ name: 'Blob ' + (i + 1), shape: 'ellipse', w: 36, h: 36, color: [0.36, 0.78, 0.46], pos: [960 + Math.cos(a) * 140, 300 + Math.sin(a) * 140], rot: 0 });
          ids.push(i + 1);
        }
        return { comp: { name: 'Meowton Sample - Blob', width: 1920, height: 1080, fps: 30, duration: 6, bg: [0.08, 0.08, 0.1] }, layers: layers, props: {},
          joints: [{ type: 'blob', bodies: ids }], globals: { walls: { bottom: true, left: true, right: true } } };
      }
    },
    {
      id: 'magnet', name: 'Magnetism', desc: 'Un magnete al centro attira 40 pezzi; a metà diventa repulsivo (keyframe su Magnetism Type).',
      build: function () {
        var r = rnd(3), layers = [{ name: 'Magnete', shape: 'ellipse', w: 120, h: 120, color: [0.93, 0.36, 0.55], pos: [960, 540], rot: 0 }];
        for (var i = 0; i < 40; i++) layers.push({ name: 'Pezzo ' + (i + 1), shape: 'rect', w: 30, h: 30, color: COLORS[i % COLORS.length], pos: [200 + r() * 1520, 100 + r() * 880], rot: r() * 90 });
        return { comp: { name: 'Meowton Sample - Magnetism', width: 1920, height: 1080, fps: 30, duration: 8, bg: [0, 0, 0] }, layers: layers,
          props: { 1: { type: 'static', magnetType: 'attraction', magnetIntensity: 100, magnetDistance: 1100,
            keys: { magnetType: { loop: 'constant', items: [{ f: 0, v: 'attraction', interp: 'hold' }, { f: 150, v: 'repulsion', interp: 'hold' }] } } } },
          globals: { gravity: 0 } };
      }
    },
    {
      id: 'water', name: 'Waterlike', desc: 'Scatole di densità diverse cadono in una vasca d’acqua: le leggere galleggiano, le pesanti affondano.',
      build: function () {
        var layers = [{ name: 'Acqua', shape: 'rect', w: 1920, h: 420, color: [0.2, 0.45, 0.9], pos: [960, 870], rot: 0 }], props = { 1: { type: 'static', waterEnable: true, waterDensity: 2 } };
        for (var i = 0; i < 8; i++) {
          layers.push({ name: 'Scatola ' + (i + 1), shape: 'rect', w: 90, h: 90, color: COLORS[i % COLORS.length], pos: [260 + i * 200, 200 + (i % 3) * 60], rot: i * 12 });
          props[i + 2] = { density: [0.3, 0.6, 1, 1.6, 0.4, 2.5, 0.8, 3][i] };
        }
        return { comp: { name: 'Meowton Sample - Waterlike', width: 1920, height: 1080, fps: 30, duration: 8, bg: [0.85, 0.9, 0.95] }, layers: layers, props: props,
          globals: { walls: { bottom: true, left: true, right: true } } };
      }
    },
    {
      id: 'grenade', name: 'Grenade', desc: 'Una pila di blocchi esplode al frame 45 (Grenade Settings).',
      build: function () {
        var layers = [{ name: 'Granata', shape: 'ellipse', w: 40, h: 40, color: [0.98, 0.3, 0.2], pos: [960, 1040], rot: 0 }], props = { 1: { grenade: true, grenadeBlasts: [{ f: 45, radius: 600, intensity: 300 }], grenadeRays: 64 } };
        for (var row = 0; row < 8; row++) for (var c = 0; c < 6; c++) layers.push({ name: 'Blocco ' + (row * 6 + c + 1), shape: 'rect', w: 70, h: 50, color: COLORS[(row + c) % COLORS.length], pos: [785 + c * 70, 1035 - 25 - 50 - row * 50], rot: 0 });
        return { comp: { name: 'Meowton Sample - Grenade', width: 1920, height: 1080, fps: 30, duration: 6, bg: [0.08, 0.08, 0.1] }, layers: layers, props: props,
          globals: { walls: { bottom: true } } };
      }
    },
    {
      id: 'portal', name: 'Teleportation', desc: 'Il muro in basso è un portale Looping World: le palline cadono e rientrano dall’alto.',
      build: function () {
        var layers = [], r = rnd(11);
        for (var i = 0; i < 25; i++) layers.push({ name: 'Pallina ' + (i + 1), shape: 'ellipse', w: 60, h: 60, color: COLORS[i % COLORS.length], pos: [300 + r() * 1320, 80 + r() * 500], rot: 0 });
        return { comp: { name: 'Meowton Sample - Teleportation', width: 1920, height: 1080, fps: 30, duration: 8, bg: [0, 0, 0] }, layers: layers, props: {},
          globals: { walls: { bottom: true, left: true, right: true }, portalBottom: true } };
      }
    },
    {
      id: 'trigger', name: 'Triggermatic', desc: 'Una pallina cade su un pulsante (sensore): la porta animata in After Effects si apre.',
      build: function () {
        var layers = [
          { name: 'Pallina', shape: 'ellipse', w: 60, h: 60, color: [0.98, 0.78, 0.25], pos: [700, 200], rot: 0 },
          { name: 'Pulsante', shape: 'rect', w: 160, h: 30, color: [0.93, 0.36, 0.55], pos: [700, 700], rot: 0 },
          { name: 'Porta', shape: 'rect', w: 40, h: 300, color: [0.3, 0.72, 0.95], pos: [1100, 560], rot: 0,
            anim: [{ t: 0, x: 1100, y: 560, rot: 0 }, { t: 1, x: 1100, y: 260, rot: 0 }] }];
        return { comp: { name: 'Meowton Sample - Triggermatic', width: 1920, height: 1080, fps: 30, duration: 6, bg: [0.08, 0.08, 0.1] }, layers: layers,
          props: { 2: { type: 'static' }, 3: { type: 'triggermatic', trigSensor: 2, trigLoop: 'offset' } }, globals: { walls: { bottom: true } } };
      }
    }
  ];

  /* Applica impostazioni dei corpi, giunti e globali di un esempio alla scena caricata (corpi per indice del livello) */
  N.applySample = function (scene, def) {
    var g = scene.globals, G = def.globals || {};
    if (G.gravity !== undefined) g.gravity = G.gravity;
    if (G.substeps !== undefined) g.substeps = G.substeps;
    if (G.walls) Object.keys(G.walls).forEach(function (k) { g.walls[k] = G.walls[k]; });
    if (G.wallFriction !== undefined) N.WALL_SIDES.forEach(function (k) { g.wallSettings[k].friction = G.wallFriction; });
    if (G.portalBottom) g.wallSettings.bottom.teleport = true;
    var byIndex = {};
    scene.bodies.forEach(function (b) { byIndex[b.layer.index] = b; });
    def.layers.forEach(function (l, i) {   // colore dell'anteprima = colore del livello
      var b = byIndex[i + 1];
      if (b && l.color) b.props.color = '#' + l.color.map(function (v) { return ('0' + Math.round(v * 255).toString(16)).slice(-2); }).join('');
    });
    Object.keys(def.props || {}).forEach(function (i) { var b = byIndex[i]; if (b) Object.assign(b.props, JSON.parse(JSON.stringify(def.props[i]))); });
    (def.joints || []).forEach(function (j) {
      var created;
      if (j.bodies) created = N.createJoints(scene, j.type, j.bodies.filter(function (i) { return byIndex[i]; }), {});
      else created = N.createJoints(scene, j.type, [j.a, j.b], {});
      created.forEach(function (c) {
        if (j.props) Object.assign(c.props, j.props);
        if (j.at) {   // punto del perno nella comp → offset dal corpo che porta l'aggancio (nella posa iniziale)
          var tg = N.anchorTarget(c, 0), s0 = N.startPose(byIndex[tg.bodyId]);
          c[tg.key] = [j.at[0] - s0.x, j.at[1] - s0.y];
        }
      });
    });
  };

  /* Scena demo dal disegno dell'esempio (pannello aperto fuori da After Effects) */
  N.sampleScene = function (def) {
    var c = def.comp;
    return {
      comp: { id: 'sample-' + c.name, name: c.name, width: c.width, height: c.height, frameRate: c.fps, duration: c.duration, workStart: 0, workDuration: c.duration, time: 0, bgColor: c.bg },
      layers: def.layers.map(function (l, i) {
        var paths = null, K = 0.5522847498;
        var hw = l.w / 2, hh = l.h / 2;
        if (l.shape === 'ellipse') paths = [{ v: [[0, -hh], [hw, 0], [0, hh], [-hw, 0]], i: [[-hw * K, 0], [0, -hh * K], [hw * K, 0], [0, hh * K]], o: [[hw * K, 0], [0, hh * K], [-hw * K, 0], [0, -hh * K]], closed: true }];
        else if (l.shape === 'roundrect') {
          var r = Math.min(l.round || 0, hw, hh), c2 = r * K;
          paths = [{ v: [[-hw + r, -hh], [hw - r, -hh], [hw, -hh + r], [hw, hh - r], [hw - r, hh], [-hw + r, hh], [-hw, hh - r], [-hw, -hh + r]],
            i: [[-c2, 0], [0, 0], [0, -c2], [0, 0], [c2, 0], [0, 0], [0, c2], [0, 0]], o: [[0, 0], [c2, 0], [0, 0], [0, c2], [0, 0], [-c2, 0], [0, 0], [0, -c2]], closed: true }];
        }
        var anim = l.anim && l.anim.length > 1;
        return { index: i + 1, name: l.name, kind: 'shape', label: 1 + (i % 8), position: l.pos.slice(), anchor: [0, 0], scale: [1, 1], rotation: l.rot || 0,
          rect: { left: -hw, top: -hh, width: l.w, height: l.h }, contour: null, paths: paths, shapeCount: 1, animated: !!anim,
          firstKeyTime: anim ? l.anim[0].t : -1, lastKeyTime: anim ? l.anim[l.anim.length - 1].t : -1, layerId: null,
          inPoint: l.inPoint || 0, outPoint: c.duration, hasParent: false, color: l.color, anim: l.anim || null };
      })
    };
  };
})(window.Meowton = window.Meowton || {});
