/* Meowton — debug: registro degli errori, controllo delle versioni, autotest e report.
   Si carica per primo, così registra anche gli errori degli altri file. */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['debug.js'] = '0.7.1';   // controllato dalla Diagnostica

  var LOG = [], MAX = 500, listeners = [];
  var enabled = false;
  try { enabled = localStorage.getItem('meowton:debug') === '1'; } catch (e) { }

  function stamp() {
    var d = new Date(), p = function (n, l) { return ('000' + n).slice(-(l || 2)); };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '.' + p(d.getMilliseconds(), 3);
  }

  /* level: 'error' | 'warn' | 'info' | 'debug'. I messaggi 'debug' si registrano solo in modalità debug. */
  N.log = function (level, source, msg) {
    if (level === 'debug' && !enabled) return;
    var e = { t: stamp(), level: level, source: source || '', msg: String(msg) };
    LOG.push(e);
    if (LOG.length > MAX) LOG.shift();
    listeners.forEach(function (fn) { try { fn(e); } catch (err) { } });
  };

  // errori non gestiti (anche quelli degli altri file del pannello)
  window.addEventListener('error', function (ev) {
    var where = ev.filename ? ev.filename.split('/').pop() + ':' + ev.lineno : '';
    N.log('error', where || 'pannello', ev.message || String(ev.error));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    N.log('error', 'promise', r && r.message ? r.message : String(r));
  });
  ['error', 'warn'].forEach(function (lv) {
    var orig = console[lv];
    console[lv] = function () {
      N.log(lv, 'console', Array.prototype.map.call(arguments, function (a) { return a && a.message ? a.message : String(a); }).join(' '));
      if (orig) orig.apply(console, arguments);
    };
  });

  N.Debug = {
    entries: function () { return LOG.slice(); },
    errorCount: function () { return LOG.filter(function (e) { return e.level === 'error'; }).length; },
    clear: function () { LOG.length = 0; listeners.forEach(function (fn) { fn(null); }); },
    onLog: function (fn) { listeners.push(fn); },
    isEnabled: function () { return enabled; },
    setEnabled: function (on) {
      enabled = !!on;
      try { localStorage.setItem('meowton:debug', enabled ? '1' : '0'); } catch (e) { }
      N.log('info', 'debug', 'Modalità debug ' + (enabled ? 'attiva' : 'disattivata'));
    },

    /* Versioni: ogni file del pannello registra la sua; devono coincidere tra loro, con il manifest e con host.jsx. */
    versions: function () {
      var expected = N.VERSION, files = ['debug.js', 'engine.js', 'scene.js', 'simulator.js', 'preview.js', 'samples.js', 'bridge.js', 'main.js'];
      var rows = files.map(function (f) {
        var v = N.MODULES[f];
        return { name: f, version: v || 'non caricato', ok: v === expected };
      });
      var manifest = N.Debug.manifestVersion();
      if (manifest) rows.push({ name: 'manifest.xml', version: manifest, ok: manifest === expected });
      return rows;
    },
    manifestVersion: function () {
      try {
        if (!window.cep || !window.cep.fs || typeof CSInterface === 'undefined') return null;
        var base = new CSInterface().getSystemPath(SystemPath.EXTENSION);
        var r = window.cep.fs.readFile(base + '/CSXS/manifest.xml');
        var m = r && r.data && /ExtensionBundleVersion="([^"]+)"/.exec(r.data);
        return m ? m[1] : null;
      } catch (e) { return null; }
    },

    /* Autotest: piccole simulazioni con risultato noto. Non toccano la scena aperta né le impostazioni salvate. */
    selfTest: function () {
      var comp = { id: 'meowton-selftest', name: 'Autotest', width: 1000, height: 1000, frameRate: 25, workStart: 0, workDuration: 2, duration: 2, time: 0 };
      var L = function (i, x, y, w, h, extra) {
        return Object.assign({ index: i, name: 'T' + i, position: [x, y], anchor: [0, 0], scale: [1, 1], rotation: 0,
          rect: { left: -w / 2, top: -h / 2, width: w, height: h }, contour: null, label: 1, lastKeyTime: -1, layerId: null, inPoint: 0, outPoint: 2 }, extra || {});
      };
      var scene = function (layers) {
        var sc = { comp: comp, globals: N.defaultGlobals(comp), joints: [], nextJointId: 1,
          bodies: layers.map(function (l) { return { id: l.index, layer: l, props: N.defaultBody() }; }) };
        return sc;
      };
      var tests = [
        { name: 'Motore fisico caricato (C++ WebAssembly, oppure planck.js di riserva)', run: function () {
          return N.engineReady.then(function () {
            var wasm = !!(N.P && N.P._wasm);
            return { ok: typeof planck !== 'undefined' && !!N.P && !!N.P.World, detail: N.engineName + (wasm ? '' : (N.engineError ? ' — motore C++ non partito: ' + N.engineError : '')) };
          });
        } },
        { name: 'Motore attivo: una scatola cade e si appoggia sul piano', run: function () {
          return N.engineReady.then(function () { var t = N.engineSelfTest(); return { ok: t.ok, detail: 'y = ' + t.y.toFixed(3) + ' (atteso 9.000)' }; });
        } },
        { name: 'Caduta libera: 1 s con gravità 10 = 500 px', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20)]);
          return N.simulate(sc, null).then(function (r) {
            var d = r.bodies[1].y[25] - r.bodies[1].y[0];
            return { ok: Math.abs(d - 500) < 25, detail: Math.round(d) + ' px' };
          });
        } },
        { name: 'Comp Wall Bottom: il corpo si ferma sul fondo', run: function () {
          var sc = scene([L(1, 500, 100, 100, 100)]); sc.globals.walls.bottom = true;
          sc.bodies[0].props.bounciness = 0; sc.globals.wallSettings.bottom.bounciness = 0;   // senza rimbalzo, per misurare la posa ferma
          return N.simulate(sc, null).then(function (r) {
            var y = r.bodies[1].y[49] + 50;
            return { ok: Math.abs(y - 1000) < 3, detail: 'bordo inferiore a ' + Math.round(y * 10) / 10 + ' px (comp alta 1000)' };
          });
        } },
        { name: 'Collision Group: B non urta A se Collide With A è spento', run: function () {
          var sc = scene([L(1, 500, 600, 800, 40), L(2, 500, 300, 100, 100)]);
          sc.bodies[0].props.type = 'static';
          sc.bodies[1].props.collisionGroup = 2; sc.bodies[1].props.collideWith = [false, true, true, true, true];
          return N.simulate(sc, null).then(function (r) {
            var y = r.bodies[2].y[49];
            return { ok: y > 700, detail: 'il corpo è sceso a ' + Math.round(y) + ' px (attraversa il pavimento)' };
          });
        } },
        { name: 'Distance joint: la distanza resta costante', run: function () {
          var sc = scene([L(1, 500, 300, 20, 20), L(2, 700, 300, 20, 20)]);
          sc.bodies[0].props.type = 'static';
          N.createJoints(sc, 'distance', [1, 2], {});
          return N.simulate(sc, null).then(function (r) {
            var dx = r.bodies[2].x[49] - 500, dy = r.bodies[2].y[49] - 300, d = Math.sqrt(dx * dx + dy * dy);
            return { ok: Math.abs(d - 200) < 4, detail: 'distanza ' + Math.round(d * 10) / 10 + ' px (attesa 200)' };
          });
        } },
        { name: 'In-point: il corpo resta fermo prima di entrare', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20, { inPoint: 1 })]);
          return N.simulate(sc, null).then(function (r) {
            var b = r.bodies[1], still = b.y[24] === b.y[0], moved = b.y[49] > b.y[25] + 10;
            return { ok: still && moved, detail: 'frame 0–24 fermo: ' + (still ? 'sì' : 'no') + ', dopo l\'in-point cade: ' + (moved ? 'sì' : 'no') };
          });
        } },
        { name: 'Teleportation Portal (Looping World)', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20)]);
          sc.globals.walls.bottom = true; sc.globals.wallSettings.bottom.teleport = true;
          return N.simulate(sc, null).then(function (r) {
            var y = Array.prototype.slice.call(r.bodies[1].y), jumps = y.filter(function (v, i) { return i && v < y[i - 1] - 300; }).length;
            return { ok: jumps >= 1, detail: jumps + ' passaggi dal fondo alla cima' };
          });
        } },
        { name: 'Bake: keyframe dall\'in-point del livello', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20, { inPoint: 1 })]);
          return N.simulate(sc, null).then(function (r) {
            var pl = N.bakePayload(sc, r), n = pl.layers[0].times.length, t0 = pl.layers[0].times[0];
            return { ok: n === 25 && Math.abs(t0 - 1) < 1e-6, detail: n + ' keyframe, il primo a ' + Math.round(t0 * 100) / 100 + ' s' };
          });
        } },
        { name: 'Forma concava: divisa in pezzi convessi', run: function () {
          var z = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];
          var l = L(1, 500, 100, 200, 200, { kind: 'shape', paths: [{ v: [[-100, -100], [100, -100], [100, -50], [-50, -50], [-50, 100], [-100, 100]], i: z, o: z, closed: true }] });
          var geo = N.bodyGeometry(l, N.defaultBody());
          return Promise.resolve({ ok: geo.kind === 'multi' && geo.parts.length >= 2, detail: geo.kind + (geo.parts ? ', ' + geo.parts.length + ' pezzi' : '') });
        } },
        { name: 'Keyframe: Gravity Scale da 0 a 1 al frame 25', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20)]);
          sc.bodies[0].props.keys = { gravityScale: { loop: 'constant', items: [{ f: 0, v: 0, interp: 'hold' }, { f: 25, v: 1, interp: 'hold' }] } };
          return N.simulate(sc, null).then(function (r) {
            var y = r.bodies[1].y, still = y[24] === y[0], falls = y[49] > y[25] + 10;
            return { ok: still && falls, detail: 'fermo fino al 24: ' + (still ? 'sì' : 'no') + ', poi cade: ' + (falls ? 'sì' : 'no') };
          });
        } },
        { name: 'Waterlike: un corpo leggero galleggia', run: function () {
          var sc = scene([L(1, 500, 750, 1000, 500), L(2, 500, 300, 60, 60)]);
          sc.bodies[0].props.type = 'static'; sc.bodies[0].props.waterEnable = true; sc.bodies[1].props.density = 0.4;
          return N.simulate(sc, null).then(function (r) {
            var y = r.bodies[2].y[49];
            return { ok: y > 450 && y < 600, detail: 'centro a ' + Math.round(y) + ' px (superficie a 500)' };
          });
        } },
        { name: 'Grenade: lo scoppio spinge via i corpi', run: function () {
          var sc = scene([L(1, 500, 500, 40, 40), L(2, 600, 500, 40, 40)]);
          sc.globals.gravity = 0; sc.bodies[0].props.type = 'static'; sc.bodies[0].props.grenade = true; sc.bodies[0].props.grenadeBlasts = [{ f: 5, radius: 400, intensity: 100 }];
          return N.simulate(sc, null).then(function (r) {
            var x0 = r.bodies[2].x[4], x1 = r.bodies[2].x[40];
            return { ok: x1 > x0 + 50, detail: 'da ' + Math.round(x0) + ' a ' + Math.round(x1) + ' px' };
          });
        } },
        { name: 'Triggermatic: parte al contatto con il sensore', run: function () {
          var sc = scene([L(1, 500, 600, 200, 20, { firstKeyTime: 0, lastKeyTime: 1 }), L(2, 500, 300, 20, 20)]);
          sc.bodies[0].props.type = 'triggermatic';
          var smp = { '1': { x: [], y: [], rot: [] } };
          for (var f = 0; f < 50; f++) { smp['1'].x.push(500 + Math.min(f, 25) * 4); smp['1'].y.push(600); smp['1'].rot.push(0); }
          return N.simulate(sc, smp).then(function (r) {
            var x = r.bodies[1].x, moved = Array.prototype.some.call(x, function (v) { return v > 510; });
            return { ok: x[3] === 500 && moved, detail: 'fermo prima del contatto: ' + (x[3] === 500 ? 'sì' : 'no') + ', poi si anima: ' + (moved ? 'sì' : 'no') };
          });
        } },
        { name: 'Impostazioni: salva e ricarica (XML) senza perdite', run: function () {
          var sc = scene([L(1, 500, 100, 20, 20), L(2, 600, 100, 20, 20)]);
          sc.bodies[0].props.friction = 0.77; sc.bodies[1].props.magnetType = 'repulsion'; sc.globals.substeps = 7;
          var xml = N.settingsToXML(sc), sc2 = scene([L(1, 500, 100, 20, 20), L(2, 600, 100, 20, 20)]);
          N.applySettingsXML(sc2, xml);
          var ok = sc2.bodies[0].props.friction === 0.77 && sc2.bodies[1].props.magnetType === 'repulsion' && sc2.globals.substeps === 7;
          return Promise.resolve({ ok: ok, detail: ok ? 'ok' : 'valori diversi dopo il caricamento' });
        } }
      ];
      var results = [];
      return tests.reduce(function (p, t) {
        return p.then(function () {
          var t0 = Date.now();
          return t.run().then(function (r) { return r; }, function (e) { return { ok: false, detail: 'errore: ' + (e && e.message ? e.message : e) }; })
            .then(function (r) {
              r.name = t.name; r.ms = Date.now() - t0; results.push(r);
              N.log(r.ok ? 'info' : 'error', 'autotest', (r.ok ? 'OK   ' : 'FAIL ') + t.name + ' — ' + r.detail);
            });
        });
      }, Promise.resolve()).then(function () { return results; });
    }
  };

  N.log('info', 'avvio', 'Meowton in caricamento');
})(window.Meowton = window.Meowton || {});
