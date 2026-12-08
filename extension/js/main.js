/* Meowton — interfaccia del pannello. Comandi, pannelli e scorciatoie seguono quelli di Newton. */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['main.js'] = '0.7.1';   // controllato dalla Diagnostica

  var $ = function (id) { return document.getElementById(id); };
  var IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent);
  var CTRL = IS_MAC ? '⌘' : 'Ctrl';
  var DEG = Math.PI / 180;

  var state = {
    scene: null,
    rec: null,           // registrazione dell'ultima simulazione
    simMs: null,         // durata dell'ultima simulazione
    frame: 0,
    playing: false,
    loop: false,
    selected: new Set(), // corpi selezionati, in ordine di selezione (Shift+clic)
    jsel: new Set(),     // giunti selezionati
    tool: 'select',
    spaceTool: null,     // strumento da ripristinare al rilascio della barra spaziatrice
    history: [],         // Actions History: [{ label, snap }]
    hpos: -1,            // posizione attuale nella cronologia
    clipBody: null,      // Copy Body Settings
    clipJoint: null      // Copy Joint Settings
  };

  var preview = new N.Preview($('preview'));

  /* ---------- Schemi dei moduli ---------- */
  var isAem = function (p) { return p.type === 'aematic'; };
  var isTrig = function (p) { return p.type === 'triggermatic'; };
  var GROUPS = ['A', 'B', 'C', 'D', 'E'];
  var hasOpenPath = function () { var b = selectedBodies()[0]; return !!(b && b.layer.paths && b.layer.paths.some(function (p) { return !p.closed; })); };   // Collision Group di Newton 4
  var VEL_OPTIONS = [{ value: 'initial', label: 'Initial' }, { value: 'current', label: 'Current' },
    { value: 'destInitial', label: 'From Destination - Initial' }, { value: 'destCurrent', label: 'From Destination - Current' }];
  function bodyOptions(first) {
    return first.concat(state.scene ? state.scene.bodies.map(function (b) { return { value: b.id, label: b.layer.index + '. ' + b.layer.name }; }) : []);
  }
  var BODY_FIELDS = [
    // ---- General (come la scheda General di Newton 4) ----
    { tab: 'general', key: 'type', label: 'Type', type: 'select', options: N.BODY_TYPES.map(function (t) { return { value: t.id, label: t.label, disabled: t.disabled }; }) },
    { tab: 'general', rand: 'density', key: 'density', label: 'Density', type: 'number', step: 0.1, min: 0 },
    { tab: 'general', rand: 'friction', key: 'friction', label: 'Friction', type: 'number', step: 0.05, min: 0 },
    { tab: 'general', rand: 'bounciness', key: 'bounciness', label: 'Bounciness', type: 'number', step: 0.05, min: 0 },
    { tab: 'general', rand: 'color', key: 'color', label: 'Color', type: 'color' },
    { tab: 'general', key: 'meshPrecision', label: 'Mesh Precision', type: 'number', step: 1, min: 0.5 },
    { tab: 'general', rand: 'velMag', key: 'velMag', label: 'Velocity Magnitude', type: 'number', step: 10, min: 0, unit: 'px/s' },
    { tab: 'general', rand: 'velDir', key: 'velDir', label: 'Velocity Direction', type: 'number', step: 5, unit: '°' },
    { tab: 'general', rand: 'angVel', key: 'angVel', label: 'Angular Velocity', type: 'number', step: 10, unit: '°/s' },
    { tab: 'general', rand: 'linearDamping', key: 'linearDamping', label: 'Linear Damping', type: 'number', step: 0.05, min: 0 },
    { tab: 'general', rand: 'angularDamping', key: 'angularDamping', label: 'Angular Damping', type: 'number', step: 0.05, min: 0 },
    { tab: 'general', rand: 'aemDamping', key: 'aemDamping', label: 'AEmatic Damping', type: 'number', step: 0.05, min: 0 },
    { tab: 'general', rand: 'aemTension', key: 'aemTension', label: 'AEmatic Tension', type: 'number', step: 0.5, min: 0.1 },
    { tab: 'general', key: 'aemAnchorX', label: 'AEmatic Anchor X', type: 'number', step: 1, unit: 'px', when: isAem },
    { tab: 'general', key: 'aemAnchorY', label: 'AEmatic Anchor Y', type: 'number', step: 1, unit: 'px', when: isAem },
    { tab: 'general', section: 'Trigger', when: isTrig },
    { tab: 'general', key: 'trigSensor', label: 'Sensor', type: 'select', when: isTrig, options: function () { return bodyOptions([{ value: 'self', label: 'Self' }]); } },
    { tab: 'general', key: 'trigLoop', label: 'Loop Type', type: 'select', when: isTrig, options: [
      { value: 'cycle', label: 'Cycle' }, { value: 'pingpong', label: 'Pingpong' }, { value: 'offset', label: 'Offset' }, { value: 'continue', label: 'Continue' }] },
    { tab: 'general', rand: 'hidden', key: 'hidden', label: 'Hidden', type: 'check' },
    // ---- Advanced ----
    { tab: 'advanced', rand: 'collisionGroup', key: 'collisionGroup', label: 'Collision Group', type: 'select', options: GROUPS.map(function (g, i) { return { value: i + 1, label: 'Group ' + g }; }) },
    { tab: 'advanced', rand: 'collideWith', key: 'collideWith', label: 'Collide With', type: 'groups' },
    { tab: 'advanced', rand: 'fixedRotation', key: 'fixedRotation', label: 'Fixed Rotation', type: 'check' },
    { tab: 'advanced', rand: 'gravityScale', key: 'gravityScale', label: 'Gravity Scale', type: 'number', step: 0.1 },
    { tab: 'advanced', key: 'useConvexHull', label: 'Use Convex Hull', type: 'check' },
    { tab: 'advanced', key: 'exportContacts', label: 'Export Contacts', type: 'check' },
    { tab: 'advanced', key: 'shape', label: 'Forma (Meowton)', type: 'select', options: [
      { value: 'auto', label: 'Forma del livello' }, { value: 'box', label: 'Rettangolo' }, { value: 'circle', label: 'Cerchio' }] },
    { tab: 'advanced', key: 'lineWidth', label: 'Spessore forme aperte (0 = tratto)', type: 'number', step: 1, min: 0, unit: 'px', when: hasOpenPath },
    { tab: 'advanced', section: 'Magnetism' },
    { tab: 'advanced', rand: 'magnetType', key: 'magnetType', label: 'Type', type: 'select', options: [
      { value: 'none', label: 'None' }, { value: 'attraction', label: 'Attraction' }, { value: 'repulsion', label: 'Repulsion' }] },
    { tab: 'advanced', rand: 'magnetIntensity', key: 'magnetIntensity', label: 'Intensity', type: 'number', step: 10 },
    { tab: 'advanced', rand: 'magnetDistance', key: 'magnetDistance', label: 'Distance', type: 'number', step: 50, min: 0, unit: 'px' },
    { tab: 'advanced', rand: 'magnetAccept', key: 'magnetAccept', label: 'Accept', type: 'check' },
    { tab: 'advanced', section: 'Waterlike' },
    { tab: 'advanced', key: 'waterEnable', label: 'Enable', type: 'check' },
    { tab: 'advanced', key: 'waterDensity', label: 'Density', type: 'number', step: 0.1, min: 0 },
    { tab: 'advanced', key: 'waterDrag', label: 'Drag Factor', type: 'number', step: 0.1, min: 0 },
    { tab: 'advanced', key: 'waterLift', label: 'Lift Factor', type: 'number', step: 0.1, min: 0 },
    { tab: 'advanced', section: 'Grenade' },
    { tab: 'advanced', key: 'grenade', label: 'Grenade', type: 'check', gear: function () { showGrenadeSettings(); } },
    { tab: 'advanced', section: 'Teleportation' },
    { tab: 'advanced', rand: 'teleportable', key: 'teleportable', label: 'Teleportable', type: 'check' },
    { tab: 'advanced', key: 'tpTrigger', label: 'Trigger', type: 'select', options: [{ value: 'begin', label: 'Begin Contact' }, { value: 'end', label: 'End Contact' }] },
    { tab: 'advanced', key: 'tpDest', label: 'Destination', type: 'select', options: function () { return bodyOptions([{ value: 'self', label: 'Self' }]); } },
    { tab: 'advanced', key: 'tpDestPos', label: 'Destination Position', type: 'select', options: [{ value: 'initial', label: 'Initial' }, { value: 'current', label: 'Current' }] },
    { tab: 'advanced', key: 'tpLinVel', label: 'Linear Velocity', type: 'select', options: VEL_OPTIONS },
    { tab: 'advanced', key: 'tpAngVel', label: 'Angular Velocity', type: 'select', options: VEL_OPTIONS },
    { tab: 'advanced', rand: 'tpVelFactor', key: 'tpVelFactor', label: 'Velocity Factor', type: 'number', step: 0.1 },
    { tab: 'advanced', key: 'tpRotation', label: 'Rotation', type: 'select', options: [{ value: 'initial', label: 'Initial' }, { value: 'current', label: 'Current' }] },
    { tab: 'advanced', key: 'portal', label: 'Portal', type: 'check' },
    { tab: 'advanced', key: 'portalDest', label: 'Portal Destination', type: 'select', options: function () { return bodyOptions([{ value: 'teleported', label: 'From Teleported' }]); } },
    { tab: 'advanced', key: 'portalInvertAng', label: 'Portal Inverts Angular Velocity', type: 'check' }
  ];

  var GLOBAL_FIELDS = [
    { section: 'Gravity' },
    { key: 'gravity', label: 'Magnitude', type: 'number', step: 0.1 },
    { key: 'gravityAngle', label: 'Direction (90 = giù)', type: 'number', step: 5, unit: '°' },
    { section: 'Solver' },
    { key: 'timeDivider', label: 'Time Divider', type: 'number', step: 0.1, min: 0.01 },
    { key: 'substeps', label: 'Sub-steps', type: 'number', step: 1, min: 1 },
    { key: 'collisionTolerance', label: 'Collision Tolerance', type: 'number', step: 1, min: 0.5 },
    { section: 'Meowton (extra)' },
    { key: 'velIterations', label: 'Iterazioni velocità', type: 'number', step: 1, min: 1 },
    { key: 'posIterations', label: 'Iterazioni posizione', type: 'number', step: 1, min: 1 },
    { key: 'pxPerMeter', label: 'Pixel per metro (Newton: 100)', type: 'number', step: 5, min: 1 }
  ];

  var EXPORT_FIELDS = [
    { key: 'startFrame', label: 'Start frame', type: 'number', step: 1 },
    { key: 'endFrame', label: 'End frame', type: 'number', step: 1 },
    { key: 'bakeStep', label: 'Un keyframe ogni N frame', type: 'number', step: 1, min: 1 },
    { key: 'duplicate', label: 'Apply to a copy of the comp', type: 'check' },
    { key: 'motionBlur', label: 'Motion blur', type: 'check' }
  ];

  var COLLIDE = { key: 'collide', label: 'Collide Connected', type: 'check' };
  var ACTIVE = { key: 'active', label: 'Active', type: 'check' };
  var JOINT_FIELDS = {
    distance: [ACTIVE,
      { key: 'elasticity', label: 'Tension (Hz, 0 = rigido)', type: 'number', step: 0.5, min: 0 },
      { key: 'damping', label: 'Damping', type: 'number', step: 0.05, min: 0 }, COLLIDE],
    spring: [ACTIVE,
      { key: 'frequency', label: 'Springiness (Hz)', type: 'number', step: 0.5, min: 0 },
      { key: 'damping', label: 'Damping', type: 'number', step: 0.05, min: 0 },
      { key: 'desiredLength', label: 'Desired Length', type: 'number', step: 5, min: 0, unit: 'px' }, COLLIDE],
    pivot: [ACTIVE,
      { key: 'enableLimit', label: 'Enable Limit', type: 'check' },
      { key: 'lowerAngle', label: 'Lower Angle', type: 'number', step: 5, unit: '°' },
      { key: 'upperAngle', label: 'Upper Angle', type: 'number', step: 5, unit: '°' },
      { key: 'enableMotor', label: 'Enable Motor', type: 'check' },
      { key: 'motorSpeed', label: 'Motor Speed', type: 'number', step: 10, unit: '°/s' },
      { key: 'maxMotorTorque', label: 'Max Motor Torque', type: 'number', step: 100, min: 0 },
      { key: 'friction', label: 'Attrito (senza motore)', type: 'number', step: 10, min: 0 }, COLLIDE],
    piston: [ACTIVE,
      { key: 'axisAngle', label: 'Direzione asse (0 = destra)', type: 'number', step: 5, unit: '°' },
      { key: 'enableLimit', label: 'Enable Limit', type: 'check' },
      { key: 'lower', label: 'Lower Translation', type: 'number', step: 10, unit: 'px' },
      { key: 'upper', label: 'Upper Translation', type: 'number', step: 10, unit: 'px' },
      { key: 'enableMotor', label: 'Enable Motor', type: 'check' },
      { key: 'motorSpeed', label: 'Motor Speed', type: 'number', step: 10, unit: 'px/s' },
      { key: 'maxMotorForce', label: 'Max Motor Force', type: 'number', step: 100, min: 0 }, COLLIDE],
    wheel: [ACTIVE,
      { key: 'axisAngle', label: 'Asse sospensione (90 = giù)', type: 'number', step: 5, unit: '°' },
      { key: 'frequency', label: 'Suspension (Hz)', type: 'number', step: 0.5, min: 0 },
      { key: 'damping', label: 'Damping', type: 'number', step: 0.05, min: 0 },
      { key: 'enableMotor', label: 'Enable Motor', type: 'check' },
      { key: 'motorSpeed', label: 'Motor Speed', type: 'number', step: 30, unit: '°/s' },
      { key: 'maxMotorTorque', label: 'Max Motor Torque', type: 'number', step: 100, min: 0 }, COLLIDE],
    blob: [ACTIVE,
      { key: 'frequency', label: 'Tension (Hz)', type: 'number', step: 0.5, min: 0 },
      { key: 'damping', label: 'Damping', type: 'number', step: 0.05, min: 0 }, COLLIDE],
    weld: [ACTIVE,
      { key: 'flexibility', label: 'Flessibilità (Hz, 0 = rigido)', type: 'number', step: 0.5, min: 0 },
      { key: 'damping', label: 'Damping', type: 'number', step: 0.05, min: 0 }, COLLIDE]
  };

  function getPath(obj, path) { return path.split('.').reduce(function (o, k) { return o && o[k]; }, obj); }
  function setPath(obj, path, v) {
    var keys = path.split('.'), last = keys.pop();
    keys.reduce(function (o, k) { return o[k]; }, obj)[last] = v;
  }
  function decimals(step) { var s = String(step); return s.indexOf('.') < 0 ? 0 : s.length - s.indexOf('.') - 1; }
  function fieldLabel(fields, key) { var f = fields.filter(function (x) { return x.key === key; })[0]; return f ? f.label : key; }

  /* Campo numerico come in Newton: si scrive il valore oppure lo si trascina in orizzontale (Shift = ×10). */
  function scrubbable(input, step, min, onCommit) {
    input.addEventListener('mousedown', function (e) {
      if (document.activeElement === input || e.button !== 0) return;
      e.preventDefault();
      var x0 = e.clientX, v0 = parseFloat(input.value) || 0, moved = false, dec = decimals(step);
      function move(ev) {
        var dx = ev.clientX - x0;
        if (!moved && Math.abs(dx) < 3) return;
        moved = true;
        var val = v0 + Math.round(dx / 2) * step * (ev.shiftKey ? 10 : 1);
        if (min !== undefined) val = Math.max(min, val);
        input.value = val.toFixed(dec);
      }
      function up() {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
        if (moved) onCommit(parseFloat(input.value)); else { input.focus(); input.select(); }
      }
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    });
  }

  /* Menu a tendina disegnato nel pannello (sostituisce <select>). */
  var openDropdown = null;
  function closeDropdown() { if (openDropdown) { openDropdown.remove(); openDropdown = null; } }
  function makeDropdown(options, value, onChange) {
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dd';
    var cur = options.filter(function (o) { return String(o.value) === String(value); })[0];
    btn.textContent = cur ? cur.label : String(value);
    btn.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (openDropdown && openDropdown._owner === btn) { closeDropdown(); return; }
      closeDropdown();
      var list = document.createElement('div');
      list.className = 'dd-list'; list._owner = btn;
      options.forEach(function (o) {
        var it = document.createElement('div');
        it.textContent = o.label;
        it.className = (o.disabled ? 'disabled' : '') + (String(o.value) === String(value) ? ' current' : '');
        it.addEventListener('mousedown', function (ev) { ev.stopPropagation(); });
        it.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (o.disabled) return;
          closeDropdown();
          if (String(o.value) !== String(value)) onChange(o.value);
        });
        list.appendChild(it);
      });
      document.body.appendChild(list);
      var r = btn.getBoundingClientRect();
      list.style.minWidth = r.width + 'px';
      var h = list.offsetHeight, w = list.offsetWidth;
      list.style.left = Math.max(4, Math.min(r.left, window.innerWidth - w - 4)) + 'px';
      list.style.top = (r.bottom + h + 4 > window.innerHeight ? Math.max(4, r.top - h - 2) : r.bottom + 2) + 'px';
      openDropdown = list;
    });
    return btn;
  }
  window.addEventListener('mousedown', function () { closeDropdown(); });
  window.addEventListener('blur', closeDropdown);

  /* Costruisce un modulo da uno schema. getter(key) legge, setter(key, value) scrive,
     def(key) (facoltativo) restituisce il valore predefinito: le proprietà diverse vengono evidenziate.
     ctx (facoltativo) è passato a f.when(ctx) per mostrare un campo solo in certi casi. */
  function buildForm(form, fields, getter, setter, def, ctx) {
    form.innerHTML = '';
    var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
    fields.forEach(function (f) {
      if (f.when && !f.when(ctx)) return;
      if (f.section) {
        var s = document.createElement('div'); s.className = 'section'; s.textContent = f.section; form.appendChild(s);
        return;
      }
      var row = document.createElement('div');
      row.className = 'row' + (f.type === 'check' || f.type === 'groups' ? ' check' : '');
      var label = document.createElement('label'); label.textContent = f.label;
      if (f.unit) { var u = document.createElement('span'); u.className = 'unit'; u.textContent = f.unit; label.appendChild(u); }
      var input;
      if (f.type === 'select') {
        // menu disegnato dal pannello: i <select> nativi non si aprono nei pannelli CEP di After Effects su macOS
        input = makeDropdown(typeof f.options === 'function' ? f.options() : f.options, getter(f.key), function (v) { setter(f.key, v); });
      } else if (f.type === 'groups') {
        // Collide With: caselle A–E come in Newton 4
        input = document.createElement('span'); input.className = 'groups';
        var arr = (getter(f.key) || [true, true, true, true, true]).slice();
        GROUPS.forEach(function (g, gi) {
          var lab = document.createElement('label'), cb = document.createElement('input');
          cb.type = 'checkbox'; cb.checked = !!arr[gi];
          cb.addEventListener('change', function () { arr[gi] = cb.checked; setter(f.key, arr.slice()); });
          lab.appendChild(cb); lab.appendChild(document.createTextNode(g)); input.appendChild(lab);
        });
      } else if (f.type === 'check') {
        input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!getter(f.key);
      } else {
        input = document.createElement('input'); input.type = f.type;
        if (f.step !== undefined) input.step = f.step;
        if (f.min !== undefined) input.min = f.min;
        input.value = getter(f.key);
      }
      var dv = def ? def(f.key) : undefined;
      if (dv !== undefined && !same(dv, getter(f.key))) row.classList.add('modified');
      if (f.type !== 'select' && f.type !== 'groups') input.addEventListener('change', function () {
        var v = f.type === 'check' ? input.checked : (f.type === 'number' ? parseFloat(input.value) : input.value);
        if (f.type === 'number' && isNaN(v)) { input.value = getter(f.key); return; }
        if (f.type === 'number' && f.min !== undefined && v < f.min) { v = f.min; input.value = v; }
        setter(f.key, v);
      });
      if (f.type === 'number') scrubbable(input, f.step || 1, f.min, function (v) { setter(f.key, v); });
      row.appendChild(label); row.appendChild(input);
      // Property Anatomy di Newton: • Reset (valore predefinito) e ⤨ Randomize accanto alla proprietà
      var tools = document.createElement('span'); tools.className = 'prop-tools';
      if (dv !== undefined) {
        var rs = document.createElement('button');
        rs.type = 'button'; rs.className = 'reset-btn'; rs.textContent = '•'; rs.title = 'Reset: valore predefinito (' + (Array.isArray(dv) ? dv.map(function (x, k) { return x ? GROUPS[k] : ''; }).join('') : dv) + ')';
        rs.addEventListener('click', function () { setter(f.key, Array.isArray(dv) ? dv.slice() : dv); });
        tools.appendChild(rs);
      }
      if (f.gear) {   // ⚙ finestra di impostazioni (es. Grenade Settings)
        var gb = document.createElement('button');
        gb.type = 'button'; gb.className = 'kf-btn'; gb.textContent = '⚙'; gb.title = f.label + ' Settings';
        gb.addEventListener('click', f.gear);
        tools.appendChild(gb);
      }
      if (f.kf) {   // ◆ Keyframe: apre il pannello Keyframes della proprietà (arancione se è animata)
        var kb = document.createElement('button');
        kb.type = 'button'; kb.className = 'kf-btn' + (kfHas(f.kf, f.key) ? ' on' : ''); kb.textContent = '◆'; kb.title = 'Keyframe: anima ' + f.label;
        kb.addEventListener('click', function () { openKeyframes(f.kf, f.key, f.label); });
        tools.appendChild(kb);
      }
      if (f.rand) {
        var rb = document.createElement('button');
        rb.type = 'button'; rb.className = 'rand-btn'; rb.title = 'Randomize: valori casuali per ' + f.label;
        rb.innerHTML = '<svg viewBox="0 0 16 16"><path d="M1 4h3.2l6 8H13v-2l3 2.75L13 15.5v-2h-3.5l-6-8H1zM10 4h3V2l3 2.75L13 7.5v-2h-2.3L9 7.8 8.1 6.6zM1 12h2.4l1.8-2.3.9 1.2L4.2 13.5H1z"/></svg>';
        rb.addEventListener('click', function () { showRandomizer(f.rand); });
        tools.appendChild(rb);
      }
      row.classList.add('has-tools'); row.appendChild(tools);
      form.appendChild(row);
    });
  }


  /* ---------- Stato, Actions History, undo e redo ---------- */
  function setStatus(msg, kind) {
    var el = $('status'); el.textContent = msg; el.className = 'status' + (kind ? ' ' + kind : '');
    if (N.log) N.log(kind === 'error' ? 'error' : 'debug', 'stato', msg);   // ogni errore mostrato finisce nel registro della Diagnostica
  }

  function resetHistory(label) {
    state.history = [{ label: label, snap: N.snapshot(state.scene) }];
    state.hpos = 0;
  }

  /* Registra lo stato attuale come nuova azione (se è cambiato qualcosa). */
  function record(label) {
    if (!state.scene) return false;
    var snap = N.snapshot(state.scene);
    if (state.hpos >= 0 && state.history[state.hpos].snap === snap) return false;
    state.history.splice(state.hpos + 1);
    state.history.push({ label: label, snap: snap });
    state.hpos = state.history.length - 1;
    var max = Math.max(1, Math.round(N.prefs.undoLevels)) + 1;
    while (state.history.length > max) { state.history.shift(); state.hpos--; }
    invalidate();
    renderHistory();
    return true;
  }

  /* Ogni modifica passa da qui: applica e registra l'azione nella cronologia. */
  function commit(label, change) {
    if (!state.scene) return;
    change();
    record(label);
  }

  function jumpTo(i) {
    if (!state.scene || i < 0 || i >= state.history.length || i === state.hpos) return;
    state.hpos = i;
    N.restore(state.scene, state.history[i].snap);
    var ids = new Set(state.scene.joints.map(function (j) { return j.id; }));
    Array.from(state.jsel).forEach(function (id) { if (!ids.has(id)) state.jsel.delete(id); });
    renderAll(); invalidate();
  }
  function undo() { jumpTo(state.hpos - 1); }
  function redo() { jumpTo(state.hpos + 1); }

  function renderHistory() {
    var ul = $('historyList');
    ul.innerHTML = '';
    state.history.forEach(function (h, i) {
      var li = document.createElement('li');
      li.className = i === state.hpos ? 'current' : (i > state.hpos ? 'future' : '');
      li.textContent = h.label;
      li.addEventListener('click', function () { jumpTo(i); });
      ul.appendChild(li);
    });
    var cur = ul.querySelector('.current');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  /* Le impostazioni sono cambiate: la simulazione va rifatta. */
  function invalidate() {
    if (state.rec) {
      state.rec = null; stop();
      state.frame = 0;
      setStatus('Scena modificata: premi Play per simulare di nuovo.');
    }
    if (state.scene) { N.saveSettings(state.scene); scheduleAutoSave(); }
    refreshControls();
    render();
  }

  function refreshControls() {
    var has = !!state.scene, rec = state.rec;
    ['btnPlay', 'btnStep', 'btnRestart', 'btnBake'].forEach(function (id) { $(id).disabled = !has; });
    $('btnUndo').disabled = state.hpos <= 0;
    $('btnRedo').disabled = state.hpos >= state.history.length - 1;
    $('btnUndo').title = 'Annulla (' + (IS_MAC ? 'Alt Z' : 'Ctrl Z') + ')';
    $('btnRedo').title = 'Ripeti (' + (IS_MAC ? 'Alt Shift Z' : 'Ctrl Y') + ')';
    $('btnLoop').classList.toggle('on', state.loop);
    var tl = $('timeline');
    tl.disabled = !rec;
    tl.max = rec ? rec.frameCount - 1 : 0;
    tl.value = state.frame;
    $('btnPlay').textContent = state.playing ? '❚❚' : '▶';
    if (rec) $('frameLabel').textContent = 'Frame ' + (rec.startFrame + state.frame);
    else $('frameLabel').textContent = has ? 'Frame ' + Math.round(state.scene.globals.startFrame) : '—';
    $('zoomSlider').value = Math.log2(preview.zoom);
    $('zoomLabel').textContent = Math.round(preview.zoom * 100) + '%';
    $('btnRemoveJoint').disabled = !state.jsel.size;
    refreshWallButtons();
    $('bgColor').disabled = !has;
    if (has) $('bgColor').value = state.scene.globals.bgColor || '#000000';
    renderInfo();
  }

  /* ---------- Pannelli (Alt 1–8 mostra/nasconde, Alt 0 ripristina, Ctrl/⌘ Alt 1 tutti) ---------- */
  var PANEL_NAMES = { 1: 'Bodies', 2: 'Joints', 3: 'Global Properties', 4: 'Body Properties', 5: 'Joint Properties', 6: 'Export', 7: 'Info', 8: 'Actions History' };
  var DEFAULT_COLLAPSED = { 7: true, 8: true };
  function panelEl(n) { return document.querySelector('.panel[data-panel="' + n + '"]'); }
  function updateColumns() {
    var leftVisible = [1, 2].some(function (n) { return !panelEl(n).classList.contains('hidden'); });
    var rightVisible = [3, 4, 5, 6, 7, 8].some(function (n) { return !panelEl(n).classList.contains('hidden'); });
    $('layout').classList.toggle('no-left', !leftVisible);
    $('layout').classList.toggle('no-right', !rightVisible);
    setTimeout(function () { preview.resize(); render(); }, 0);
    saveLayout();
  }
  function togglePanel(n) {
    var el = panelEl(n);
    el.classList.toggle('hidden');
    if (!el.classList.contains('hidden')) el.classList.remove('collapsed');
    updateColumns();
  }
  function resetLayout() {
    for (var n = 1; n <= 8; n++) { panelEl(n).classList.remove('hidden'); panelEl(n).classList.toggle('collapsed', !!DEFAULT_COLLAPSED[n]); }
    updateColumns();
  }
  function toggleAllPanels() {
    var anyVisible = false;
    for (var n = 1; n <= 8; n++) if (!panelEl(n).classList.contains('hidden')) anyVisible = true;
    for (n = 1; n <= 8; n++) panelEl(n).classList.toggle('hidden', anyVisible);
    updateColumns();
  }
  function saveLayout() {
    var l = {};
    for (var n = 1; n <= 8; n++) l[n] = { h: panelEl(n).classList.contains('hidden'), c: panelEl(n).classList.contains('collapsed') };
    try { localStorage.setItem('meowton:layout', JSON.stringify(l)); } catch (e) { }
  }
  function loadLayout() {
    var l = null;
    try { l = JSON.parse(localStorage.getItem('meowton:layout') || 'null'); } catch (e) { }
    for (var n = 1; n <= 8; n++) {
      var s = l && l[n];
      panelEl(n).classList.toggle('hidden', !!(s && s.h));
      panelEl(n).classList.toggle('collapsed', s ? !!s.c : !!DEFAULT_COLLAPSED[n]);
    }
    updateColumns();
  }
  document.querySelectorAll('.panel-head').forEach(function (h) {
    h.addEventListener('click', function () { h.parentNode.classList.toggle('collapsed'); saveLayout(); });
  });

  /* ---------- Strumenti dell'anteprima ---------- */
  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll('#tools button').forEach(function (b) { b.classList.toggle('active', b.dataset.tool === tool); });
    var c = $('preview');
    c.className = c.className.replace(/\btool-\w+/g, '').trim();
    c.classList.add('tool-' + tool);
    if (tool === 'anchor' && !state.jsel.size && !selectedBodies().some(function (b) { return isAem(b.props); })) {
      setStatus('Anchor (Y): seleziona prima almeno un giunto o un corpo AEmatic.');
    }
    if (tool === 'velocity' && !state.selected.size) setStatus('Velocity (P): seleziona prima almeno un corpo (Alt+clic).');
    render();
  }

  /* ---------- Corpi ---------- */
  function renderBodyList() {
    var ul = $('bodyList'); ul.innerHTML = '';
    if (!state.scene) { $('bodyCount').textContent = ''; return; }
    $('bodyCount').textContent = '(' + state.scene.bodies.length + ')';
    var order = Array.from(state.selected);
    state.scene.bodies.forEach(function (b) {
      var info = N.typeInfo(b.props.type);
      var li = document.createElement('li');
      if (state.selected.has(b.id)) li.className = 'selected';
      if (b.props.hidden) { li.classList.add('hidden-body'); li.title = 'Hidden (Alt U per mostrare tutti)'; }
      // colonne come la tabella Bodies di Newton: visibilità (Hidden), gruppo di collisione, colore, nome
      li.innerHTML = '<span class="eye"></span><span class="grp"></span><span class="dot"></span><span class="name"></span><span class="type"></span>';
      var eye = li.querySelector('.eye');
      eye.textContent = b.props.hidden ? '–' : '👁'; eye.title = b.props.hidden ? 'Hidden: clic per mostrare' : 'Clic per nascondere (Hidden)';
      eye.addEventListener('click', function (ev) {
        ev.stopPropagation();
        commit(b.props.hidden ? 'Unhide' : 'Hide', function () { b.props.hidden = !b.props.hidden; });
        renderBodyList(); renderBodyForm(); render();
      });
      li.querySelector('.grp').textContent = GROUPS[(b.props.collisionGroup || 1) - 1];
      li.querySelector('.dot').style.background = N.bodyColor(b);
      li.querySelector('.dot').style.boxShadow = 'inset 0 0 0 2px ' + info.color;
      li.querySelector('.name').textContent = b.layer.index + '. ' + b.layer.name;
      li.querySelector('.type').textContent = (order.length > 1 && state.selected.has(b.id) ? '#' + (order.indexOf(b.id) + 1) + ' · ' : '') + info.label.split(' ')[0];
      if (b.layer.hasParent) {
        var w = document.createElement('span'); w.className = 'warn'; w.textContent = '⚠';
        w.title = 'Il livello ha un parent: per un risultato corretto va simulato senza parent.';
        li.appendChild(w);
      }
      li.addEventListener('click', function (e) { selectBody(b.id, e.shiftKey); });
      ul.appendChild(li);
    });
  }

  /* Clic = seleziona solo questo corpo · Shift+clic = aggiunge/toglie mantenendo l'ordine di selezione */
  function selectBody(id, add) {
    if (id === null) { if (!add) state.selected.clear(); }
    else if (add) { if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id); }
    else { state.selected.clear(); state.selected.add(id); }
    afterSelection();
  }
  function setSelection(ids) { state.selected = new Set(ids); afterSelection(); }
  function afterSelection() { renderBodyList(); renderBodyForm(); renderJointsPanel(); refreshControls(); render(); if (kf) renderKeyframes(); }

  function selectedBodies() {
    if (!state.scene) return [];
    return Array.from(state.selected).map(function (id) { return N.bodyById(state.scene, id); }).filter(Boolean);
  }

  /* C, L, Q, T: stesso colore, etichetta, gruppo di collisione, tipo. I: inverte. */
  function selectSame(what) {
    var sel = selectedBodies();
    if (!sel.length) return;
    var key = {
      color: function (b) { return N.bodyColor(b).toLowerCase(); },
      label: function (b) { return b.layer.label; },
      group: function (b) { return b.props.collisionGroup; },
      type: function (b) { return b.props.type; }
    }[what];
    var values = new Set(sel.map(key));
    setSelection(state.scene.bodies.filter(function (b) { return values.has(key(b)); }).map(function (b) { return b.id; }));
  }
  function invertSelection() {
    setSelection(state.scene.bodies.filter(function (b) { return !state.selected.has(b.id); }).map(function (b) { return b.id; }));
  }

  function renderBodyForm() {
    var sel = selectedBodies(), form = $('bodyForm'), defaults = N.defaultBody();
    $('bodyEmpty').classList.toggle('hidden', sel.length > 0);
    $('bodyTabs').classList.toggle('hidden', sel.length === 0);
    form.classList.toggle('hidden', sel.length === 0);
    if (!sel.length) return;
    var p0 = sel[0].props, tab = state.bodyTab || 'general';
    Array.prototype.forEach.call($('bodyTabs').children, function (t) { t.classList.toggle('on', t.dataset.tab === tab); });
    buildForm(form, BODY_FIELDS.filter(function (f) { return f.tab === tab; }),
      function (k) {
        if (k === 'color') return N.bodyColor(sel[0]);
        if (k === 'velMag') return Math.round(Math.hypot(p0.velX || 0, p0.velY || 0) * 10) / 10;
        if (k === 'velDir') return Math.round(Math.atan2(p0.velY || 0, p0.velX || 0) / DEG * 10) / 10;
        return getPath(p0, k);
      },
      function (k, v) {
        commit('Body: ' + fieldLabel(BODY_FIELDS, k), function () {
          sel.forEach(function (b) {
            var p = b.props;
            if (k === 'velMag' || k === 'velDir') {
              // Velocity Magnitude / Direction come in Newton (0° = destra, 90° = giù)
              var mag = k === 'velMag' ? v : Math.hypot(p.velX || 0, p.velY || 0);
              var dir = (k === 'velDir' ? v : Math.atan2(p.velY || 0, p.velX || 0) / DEG) * DEG;
              p.velX = Math.round(Math.cos(dir) * mag * 100) / 100; p.velY = Math.round(Math.sin(dir) * mag * 100) / 100;
            } else if (k.indexOf('.') > 0) { p.collideWith = p.collideWith.slice(); setPath(p, k, v); }
            else p[k] = (k === 'collisionGroup') ? +v : (Array.isArray(v) ? v.slice() : v);
            if (k === 'grenade' && v && !(p.grenadeBlasts && p.grenadeBlasts.length)) p.grenadeBlasts = [{ f: curCompFrame(), radius: 400, intensity: 100 }];
          });
        });
        renderBodyList(); renderBodyForm();
      },
      function (k) { return (k === 'color' || k === 'velDir') ? undefined : (k === 'velMag' ? 0 : getPath(defaults, k)); },
      p0);
    var notes = [];
    if (sel.length > 1) notes.push(sel.length + ' corpi selezionati: le modifiche valgono per tutti.');
    if (sel[0].props.shape === 'auto' && !N.hasContour(sel[0].layer) && sel[0].layer.kind !== 'null') notes.push('Questo livello non ha tracciati o maschere: Newton lo interpreta come rettangolo.');
    if (sel[0].props.type === 'aematic' && !sel[0].layer.animated) notes.push('AEmatic segue l\'animazione di After Effects, ma questo livello non ha keyframe di posizione o rotazione.');
    if (sel[0].props.type === 'kinematic') {
      notes.push(N.prefs.kinematicSwitch === 'inPoint'
        ? 'Kinematic: segue l\'animazione di After Effects e diventa dinamico all\'in-point del livello (Preferenze).'
        : 'Kinematic: segue l\'animazione di After Effects e diventa dinamico dopo l\'ultimo keyframe (Preferenze).');
    }
    notes.reverse().forEach(function (t) {
      var note = document.createElement('div'); note.className = 'note'; note.textContent = t;
      form.insertBefore(note, form.firstChild);
    });
    var moved = sel.filter(function (b) { return b.props.moveX || b.props.moveY || b.props.moveRot; });
    if (moved.length) {
      var m = document.createElement('div'); m.className = 'note';
      var p = moved[0].props;
      m.textContent = 'Posa iniziale spostata in Meowton (' + Math.round(p.moveX) + ', ' + Math.round(p.moveY) + ' px, ' + Math.round(p.moveRot * 10) / 10 + '°). ';
      var a = document.createElement('a'); a.href = '#'; a.textContent = 'Azzera';
      a.addEventListener('click', function (e) {
        e.preventDefault();
        commit('Azzera spostamento', function () { moved.forEach(function (b) { b.props.moveX = 0; b.props.moveY = 0; b.props.moveRot = 0; }); });
        renderBodyForm();
      });
      m.appendChild(a); form.appendChild(m);
    }
  }

  /* Frecce: sposta di 1 px (Shift 10) · +/-: ruota di 1° (Shift 10) */
  function nudge(dx, dy, drot) {
    var sel = selectedBodies();
    if (!sel.length) return;
    commit(drot ? 'Ruota corpi' : 'Sposta corpi', function () {
      sel.forEach(function (b) { b.props.moveX += dx; b.props.moveY += dy; b.props.moveRot += drot; });
    });
    renderBodyForm();
  }

  /* S, K, D, A, M, E: imposta il tipo dei corpi selezionati */
  function setTypeOfSelected(type) {
    var sel = selectedBodies();
    if (!sel.length) return;
    commit('Body type: ' + N.typeInfo(type).label, function () { sel.forEach(function (b) { b.props.type = type; }); });
    renderBodyList(); renderBodyForm();
    setStatus(sel.length + (sel.length === 1 ? ' corpo impostato ' : ' corpi impostati ') + 'come ' + N.typeInfo(type).label + '.', 'ok');
  }

  /* X: porta l'ancora AEmatic dei corpi selezionati al centro di massa */
  function aematicAnchorToCenter() {
    var sel = selectedBodies().filter(function (b) { return isAem(b.props); });
    if (!sel.length) { setStatus('X: seleziona almeno un corpo AEmatic.'); return; }
    commit('Ancora AEmatic al centro di massa', function () {
      sel.forEach(function (b) {
        var c = N.rotate(N.centerOfMass(b), N.startPose(b).rot);
        b.props.aemAnchorX = Math.round(c[0] * 10) / 10; b.props.aemAnchorY = Math.round(c[1] * 10) / 10;
      });
    });
    renderBodyForm();
  }

  /* ---------- Giunti ---------- */
  function primaryJoint() {
    if (!state.scene || !state.jsel.size) return null;
    var id = Array.from(state.jsel).pop();
    return state.scene.joints.filter(function (j) { return j.id === id; })[0] || null;
  }
  function selectedJoints() { return state.scene ? state.scene.joints.filter(function (j) { return state.jsel.has(j.id); }) : []; }

  function selectJoint(id, add) {
    if (id === null) { if (!add) state.jsel.clear(); }
    else if (add) { if (state.jsel.has(id)) state.jsel.delete(id); else state.jsel.add(id); }
    else { state.jsel.clear(); state.jsel.add(id); }
    renderJointsPanel(); refreshControls(); render();
  }

  function renderJointButtons() {
    var box = $('jointButtons');
    box.innerHTML = '';
    N.JOINT_TYPES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = t.label; b.style.borderLeftColor = N.prefs.jointColors[t.id] || t.color;
      b.title = 'Add ' + t.label + ' joint' + (t.id === 'distance'
        ? '\nAlt clic: distanza più corta · Alt Shift clic: sulla linea tra i corpi\n' + CTRL + ' Alt clic: tra ogni coppia · ' + CTRL + ' Alt Shift clic: triangolazione'
        : t.id === 'wheel' ? '\nSeleziona prima il veicolo, poi la ruota' : '');
      b.addEventListener('click', function (e) { addJoints(t.id, e); });
      box.appendChild(b);
    });
  }

  function renderJointsPanel() {
    var list = $('jointList'), sc = state.scene, sel = selectedBodies();
    document.querySelectorAll('#jointButtons button').forEach(function (b) { b.disabled = !sc || !sel.length; });
    $('jointHint').textContent = !sc ? 'Carica una comp.'
      : !sel.length ? 'Seleziona i corpi da unire (Shift+clic per l\'ordine), poi premi un pulsante.'
      : sel.length === 1 ? 'Il giunto unirà «' + sel[0].layer.name + '» a un punto fisso.'
      : sel.length === 2 ? 'Il giunto unirà i 2 corpi nell\'ordine di selezione.'
      : 'Verranno creati più giunti a catena tra i ' + sel.length + ' corpi (Blob: un unico gruppo).';
    $('jointCount').textContent = sc ? '(' + sc.joints.length + ')' : '';
    list.innerHTML = '';
    if (sc) {
      sc.joints.forEach(function (j) {
        var info = N.jointInfo(j.type), li = document.createElement('li');
        if (state.jsel.has(j.id)) li.className = 'selected';
        li.innerHTML = '<span class="dot"></span><span class="name"></span>';
        li.querySelector('.dot').style.background = N.prefs.jointColors[j.type] || info.color;
        li.querySelector('.name').textContent = N.jointLabel(sc, j);
        li.addEventListener('click', function (e) { selectJoint(j.id, e.shiftKey); });
        list.appendChild(li);
      });
      $('jointEmpty').classList.toggle('hidden', sc.joints.length > 0);
    }
    renderJointForm();
  }

  function renderJointForm() {
    var form = $('jointForm'), j = primaryJoint();
    form.classList.toggle('hidden', !j);
    $('jointFormEmpty').classList.toggle('hidden', !!j);
    if (!j) return;
    var info = N.jointInfo(j.type);
    // le modifiche valgono per tutti i giunti selezionati dello stesso tipo
    var targets = selectedJoints().filter(function (x) { return x.type === j.type; });
    var fields = [{ section: info.label + (targets.length > 1 ? ' (' + targets.length + ' giunti)' : '') }].concat(JOINT_FIELDS[j.type]);
    if (info.kind === 'two') {
      fields = fields.concat([{ section: 'Punti di aggancio (offset in px)' },
        { key: 'anchorA.0', label: 'A · X', type: 'number', step: 1 }, { key: 'anchorA.1', label: 'A · Y', type: 'number', step: 1 },
        { key: 'anchorB.0', label: (j.b === null ? 'Punto fisso' : 'B') + ' · X', type: 'number', step: 1 },
        { key: 'anchorB.1', label: (j.b === null ? 'Punto fisso' : 'B') + ' · Y', type: 'number', step: 1 }]);
    } else if (info.kind === 'point') {
      fields = fields.concat([{ section: 'Punto di aggancio (offset in px)' },
        { key: 'anchorA.0', label: 'X', type: 'number', step: 1 }, { key: 'anchorA.1', label: 'Y', type: 'number', step: 1 }]);
    }
    buildForm(form, fields,
      function (k) { return k.indexOf('anchor') === 0 ? getPath(j, k) : j.props[k]; },
      function (k, v) {
        commit('Joint: ' + fieldLabel(fields, k), function () {
          if (k.indexOf('anchor') === 0) setPath(j, k, v);
          else targets.forEach(function (t) { t.props[k] = v; });
        });
        renderJointForm();
      },
      function (k) { return k.indexOf('anchor') === 0 ? undefined : info.defaults[k]; });
  }

  /* Pulsanti Add Joint. Per Distance valgono i modificatori di Newton (Alt, Alt Shift, Ctrl/⌘ Alt, Ctrl/⌘ Alt Shift). */
  function addJoints(type, e) {
    var ids = Array.from(state.selected), created, opt = {};
    var ctrl = IS_MAC ? e.metaKey : e.ctrlKey;
    if (type === 'distance' && e.altKey) {
      if (ctrl && e.shiftKey) opt.triangulate = true;
      else if (ctrl) opt.pairs = true;
      else if (e.shiftKey) opt.anchors = 'line';
      else opt.anchors = 'shortest';
    }
    try {
      commit('Add ' + N.jointInfo(type).label + ' joint', function () { created = N.createJoints(state.scene, type, ids, opt); });
    } catch (err) { setStatus(err.message, 'error'); return; }
    if (created && created.length) {
      state.jsel = new Set(created.map(function (j) { return j.id; }));
      setStatus(created.length === 1 ? 'Giunto creato.' : created.length + ' giunti creati.', 'ok');
    }
    renderJointsPanel(); refreshControls(); render();
  }

  /* W: giunti dei corpi selezionati · F: giunti dello stesso tipo · Alt W: rimuove i giunti selezionati */
  function selectJointsOfBodies() {
    var ids = state.selected;
    state.jsel = new Set(state.scene.joints.filter(function (j) {
      return j.bodies ? j.bodies.some(function (id) { return ids.has(id); }) : (ids.has(j.a) || ids.has(j.b));
    }).map(function (j) { return j.id; }));
    renderJointsPanel(); refreshControls(); render();
  }
  function selectJointsSameType() {
    var types = new Set(selectedJoints().map(function (j) { return j.type; }));
    state.jsel = new Set(state.scene.joints.filter(function (j) { return types.has(j.type); }).map(function (j) { return j.id; }));
    renderJointsPanel(); refreshControls(); render();
  }
  /* Alt W: rimuove i giunti dei corpi selezionati (come in Newton); senza corpi selezionati, i giunti selezionati */
  function removeJointsOfSelectedBodies() {
    if (!state.scene) return;
    if (state.selected.size) selectJointsOfBodies();
    removeSelectedJoints();
  }
  function removeSelectedJoints() {
    if (!state.scene || !state.jsel.size) return;
    var n = state.jsel.size;
    commit('Remove Joint', function () { state.scene.joints = state.scene.joints.filter(function (j) { return !state.jsel.has(j.id); }); });
    state.jsel.clear();
    setStatus(n === 1 ? 'Giunto rimosso.' : n + ' giunti rimossi.', 'ok');
    renderJointsPanel(); refreshControls(); render();
  }

  /* ---------- Edit: Copy / Paste Body Settings e Joint Settings ---------- */
  function copyBodySettings() {
    var b = selectedBodies()[0];
    if (!b) { setStatus('Copy Body Settings: seleziona un corpo.'); return; }
    state.clipBody = N.copyBodySettings(b);
    setStatus('Impostazioni di «' + b.layer.name + '» copiate.', 'ok');
  }
  function pasteBodySettings() {
    var sel = selectedBodies();
    if (!state.clipBody || !sel.length) { setStatus('Paste Body Settings: copia prima le impostazioni e seleziona i corpi.'); return; }
    commit('Paste Body Settings', function () { N.pasteBodySettings(sel, state.clipBody); });
    renderBodyList(); renderBodyForm();
    setStatus('Impostazioni incollate su ' + sel.length + ' corpi.', 'ok');
  }
  function copyJointSettings() {
    var j = primaryJoint();
    if (!j) { setStatus('Copy Joint Settings: seleziona un giunto.'); return; }
    state.clipJoint = N.copyJointSettings(j);
    setStatus('Impostazioni del giunto ' + N.jointInfo(j.type).label + ' copiate.', 'ok');
  }
  function pasteJointSettings() {
    var sel = selectedJoints(), n = 0;
    if (!state.clipJoint || !sel.length) { setStatus('Paste Joint Settings: copia prima le impostazioni e seleziona i giunti.'); return; }
    commit('Paste Joint Settings', function () { n = N.pasteJointSettings(sel, state.clipJoint); });
    renderJointForm();
    setStatus(n ? 'Impostazioni incollate su ' + n + ' giunti.' : 'Nessun giunto selezionato è di tipo ' + N.jointInfo(state.clipJoint.type).label + '.', n ? 'ok' : 'error');
  }

  /* ---------- File: Load / Save Settings (Alt O / Alt S) ---------- */
  function saveSettingsFile() {
    if (!state.scene) return;
    var xml = N.settingsToXML(state.scene), name = state.scene.comp.name.replace(/[\\/:*?"<>|]/g, '_') + '_meowton.xml';
    if (!N.Bridge.inHost) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
      a.download = name; a.click();
      setStatus('Impostazioni salvate (download).', 'ok');
      return;
    }
    N.Bridge.call('Meowton.saveTextFile', encodeURIComponent(xml), name)
      .then(function (path) { if (path) setStatus('Impostazioni salvate: ' + path, 'ok'); })
      .catch(function (e) { setStatus(e.message, 'error'); });
  }
  function applySettingsText(text, path) {
    var res;
    commit('Load Settings', function () { res = N.applySettingsXML(state.scene, text); });
    state.jsel.clear();
    renderAll();
    setStatus('Impostazioni caricate' + (path ? ' da ' + path : '') + ': ' + res.matched + ' corpi su ' + res.total + '.', 'ok');
  }
  function applyNwtBytes(bytes, name) {
    N.decodeNwt(bytes).then(function (xml) {
      var res;
      dropSimulation();
      commit('Load Settings (Newton)', function () { res = N.importNwt(state.scene, xml); });
      renderAll();
      setStatus('Impostazioni di Newton caricate da ' + name + ': ' + res.matched + ' corpi su ' + res.total + '.' + (res.ignored.length ? ' Ignorati: ' + res.ignored.join(', ') + '.' : ''), 'ok');
      if (res.ignored.length) N.log('warn', 'nwt', 'Attributi di Newton non importati: ' + res.ignored.join(', '));
    }).catch(function (e) { setStatus('File .nwt non leggibile: ' + e.message, 'error'); });
  }
  function loadSettingsFile() {
    if (!state.scene) { setStatus('Carica prima una comp.'); return; }
    if (!N.Bridge.inHost) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.xml,.nwt';
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        if (/\.nwt$/i.test(f.name)) { f.arrayBuffer().then(function (buf) { applyNwtBytes(new Uint8Array(buf), f.name); }); return; }
        f.text().then(function (t) { try { applySettingsText(t, f.name); } catch (e) { setStatus(e.message, 'error'); } });
      });
      inp.click();
      return;
    }
    N.Bridge.call('Meowton.loadTextFile')
      .then(function (r) {
        if (!r) return;
        if (r.nwt) {
          var bytes = new Uint8Array(r.nwt.length / 2);
          for (var i = 0; i < bytes.length; i++) bytes[i] = parseInt(r.nwt.substr(i * 2, 2), 16);
          applyNwtBytes(bytes, r.path);
        } else applySettingsText(decodeURIComponent(r.text), r.path);
      })
      .catch(function (e) { setStatus(e.message, 'error'); });
  }


  /* ---------- Globali ed Export ---------- */
  function renderGlobalForm() {
    var form = $('globalForm'), ef = $('exportForm');
    if (!state.scene) { form.innerHTML = ef.innerHTML = '<div class="hint flat">Carica una comp.</div>'; return; }
    var defaults = N.defaultGlobals(state.scene.comp);
    var getter = function (k) { return getPath(state.scene.globals, k); };
    var def = function (k) { return getPath(defaults, k); };
    buildForm(form, GLOBAL_FIELDS, getter,
      function (k, v) { commit('Global: ' + fieldLabel(GLOBAL_FIELDS, k), function () { setPath(state.scene.globals, k, v); }); renderGlobalForm(); }, def);
    renderGravityWidget(form);
    buildForm(ef, EXPORT_FIELDS, getter,
      function (k, v) { commit('Export: ' + fieldLabel(EXPORT_FIELDS, k), function () { setPath(state.scene.globals, k, v); }); renderGlobalForm(); }, def);
  }

  /* ---------- Info ---------- */
  function renderInfo() {
    var el = $('info'), sc = state.scene;
    if (!sc) { el.innerHTML = '<span class="hint flat">Nessuna comp caricata.</span>'; return; }
    var rec = state.rec, f = state.frame, sel = selectedBodies(), lines;
    var simBodies = sc.bodies.filter(function (b) { return b.props.type !== 'dead' && b.props.type !== 'triggermatic'; });
    if (sel.length === 1) {
      // come Newton: con un corpo selezionato, indice, poligoni, posizione e rotazione
      var b = sel[0], t = preview.transformAt(b, rec, f);
      lines = [['Body Index', b.layer.index], ['Polygons', 1],
        ['Position', (Math.round(t.x * 10) / 10) + ', ' + (Math.round(t.y * 10) / 10)], ['Rotation', Math.round(t.rot * 10) / 10]];
    } else {
      lines = [['Bodies', simBodies.length], ['Polygons', rec ? rec.polygons : simBodies.length],
        ['Contacts', rec && rec.contacts ? rec.contacts[Math.min(f, rec.frameCount - 1)] : 0]];
    }
    var c = sc.comp;
    el.innerHTML = lines.map(function (r) { return r[0] + ': <b>' + r[1] + '</b>'; }).join('<br>') +
      '<div class="info-extra">' + esc(c.name) + ' · ' + c.width + '×' + c.height + ' · ' + Math.round(c.frameRate * 1000) / 1000 + ' fps · ' +
      (state.rec ? 'simulazione ' + state.simMs + ' ms' : 'da simulare') + '</div>';
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function renderAll() { renderBodyList(); renderBodyForm(); renderJointsPanel(); renderGlobalForm(); renderHistory(); refreshControls(); render(); }

  var gravityDrag = null;
  function render() {
    preview.draw(state.scene, state.rec, state.frame, state.selected, { jsel: state.jsel, tool: state.tool, gravityDrag: gravityDrag,
      view: viewOpts, bg: state.scene ? state.scene.globals.bgColor : null });
  }

  /* View Options (icona dell'occhio accanto allo zoom) */
  var VIEW_ITEMS = [['shapes', 'Shapes'], ['mesh', 'Mesh'], ['bbox', 'Bounding Box'], ['axes', 'Local Axes'], ['joints', 'Joints'], ['bounds', 'Comp Bounds']];
  var viewOpts = { shapes: true, mesh: false, bbox: false, axes: false, joints: true, bounds: true };
  try { Object.assign(viewOpts, JSON.parse(localStorage.getItem('meowton:view') || '{}')); } catch (e) { }
  $('btnView').addEventListener('click', function (e) {
    e.stopPropagation();
    var m = $('viewMenu');
    if (!m.classList.contains('hidden')) { m.classList.add('hidden'); return; }
    m.innerHTML = '';
    VIEW_ITEMS.forEach(function (it) {
      var l = document.createElement('label'), cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = !!viewOpts[it[0]];
      cb.addEventListener('change', function () {
        viewOpts[it[0]] = cb.checked;
        try { localStorage.setItem('meowton:view', JSON.stringify(viewOpts)); } catch (err) { }
        render();
      });
      l.appendChild(cb); l.appendChild(document.createTextNode(it[1])); m.appendChild(l);
    });
    m.classList.remove('hidden');
    var r = $('btnView').getBoundingClientRect();
    m.style.left = Math.min(r.left, window.innerWidth - m.offsetWidth - 4) + 'px';
    m.style.top = (r.top - m.offsetHeight - 4) + 'px';
  });
  window.addEventListener('mousedown', function (e) { if (!$('viewMenu').contains(e.target) && e.target !== $('btnView')) $('viewMenu').classList.add('hidden'); });
  $('bgColor').addEventListener('change', function () {
    if (!state.scene) return;
    var v = $('bgColor').value;
    commit('Background Color', function () { state.scene.globals.bgColor = v; });
    render();
  });

  /* ---------- Caricamento, simulazione, riproduzione, export ---------- */
  /* Carica la comp attiva (o una scena data: esempi nel browser). sample = esempio del Samples Browser da applicare. */
  function loadComp(given, sample) {
    stop();
    setStatus('Lettura della comp…');
    var source = given ? Promise.resolve(given) : (N.Bridge.inHost ? N.Bridge.call('Meowton.getScene') : Promise.resolve(N.demoScene()));
    source.then(function (data) {
      if (!data.layers.length) throw new Error('Nessun livello utilizzabile nella comp.');
      // Separating Shapes: se l'utente separa i livelli, la comp cambia e si rilegge
      return (sample ? Promise.resolve(false) : askSeparation(data)).then(function (separated) {
        if (separated) return N.Bridge.call('Meowton.getScene');
        return data;
      });
    }).then(function (data) {
      state.scene = N.createScene(data);
      if (sample) N.applySample(state.scene, sample);
      return (sample ? Promise.resolve(false) : autoLoad(state.scene)).then(function (loadedFrom) { return { data: data, loadedFrom: loadedFrom }; });
    }).then(function (o) {
      var data = o.data;
      state.rec = null; state.frame = 0; state.selected.clear(); state.jsel.clear();
      closeKeyframes();
      resetHistory(sample ? 'Sample: ' + data.comp.name : 'Carica comp «' + data.comp.name + '»');
      preview.resetView();
      renderAll(); renderSnaps();
      var parented = data.layers.filter(function (l) { return l.hasParent; }).length;
      var animated = state.scene.bodies.filter(function (b) { return b.props.type === 'aematic'; }).length;
      setStatus('«' + data.comp.name + '»: ' + data.layers.length + ' livelli' + (data.fromSelection ? ' selezionati' : '') +
        (data.skipped ? ' · ' + data.skipped + ' ignorati (guida, 3D, solo audio o video spento)' : '') +
        (animated ? ' · ' + animated + ' AEmatic' : '') +
        (o.loadedFrom ? ' · Auto Load' : '') +
        (parented ? ' · ' + parented + ' con parent (⚠)' : '') + (N.Bridge.inHost ? '' : ' · modalità demo'), parented ? 'error' : 'ok');
      N.log('info', 'carica', data.comp.name + ': ' + data.layers.length + ' livelli');
    }).catch(function (e) { setStatus(e.message, 'error'); });
  }


  /* Animazione dei livelli AEmatic e Kinematic, letta da After Effects (in demo: movimento verso destra). */
  function fetchSamples(scene) {
    var indices = N.drivenIndices(scene), g = scene.globals, gi = N.Bridge.inHost ? N.inheritIndex(scene) : null;
    if (gi !== null && indices.indexOf(gi) < 0) indices = indices.concat([gi]);
    if (!indices.length) return Promise.resolve(null);
    if (N.Bridge.inHost) {
      var req0 = { compId: scene.comp.id, indices: indices, startFrame: Math.round(g.startFrame), endFrame: Math.round(g.endFrame) };
      return N.Bridge.call('Meowton.sampleLayers', encodeURIComponent(JSON.stringify(req0))).then(function (res) {
        if (gi !== null && res[String(gi)]) res.gravity = res[String(gi)];   // Gravity > Inherit From
        return res;
      });
    }
    if (!N.Bridge.inHost) {
      var out = {}, n = g.endFrame - g.startFrame + 1;
      scene.bodies.forEach(function (b) {
        if (indices.indexOf(b.layer.index) < 0) return;
        var s = { x: [], y: [], rot: [] }, L = b.layer, fps = scene.comp.frameRate;
        for (var f = 0; f < n; f++) {
          if (L.anim && L.anim.length > 1) {   // esempi: animazione descritta nel Samples Browser
            var t = (g.startFrame + f) / fps, A = L.anim, k = 0;
            while (k < A.length - 2 && t > A[k + 1].t) k++;
            var u = Math.max(0, Math.min(1, (t - A[k].t) / (A[k + 1].t - A[k].t)));
            s.x.push(A[k].x + (A[k + 1].x - A[k].x) * u); s.y.push(A[k].y + (A[k + 1].y - A[k].y) * u); s.rot.push((A[k].rot || 0) + ((A[k + 1].rot || 0) - (A[k].rot || 0)) * u);
          } else { s.x.push(L.position[0] + f * 6); s.y.push(L.position[1]); s.rot.push(L.rotation); }
        }
        out[String(L.index)] = s;
      });
      return Promise.resolve(out);
    }
    var req = { compId: scene.comp.id, indices: indices, startFrame: Math.round(g.startFrame), endFrame: Math.round(g.endFrame) };
    return N.Bridge.call('Meowton.sampleLayers', encodeURIComponent(JSON.stringify(req)));
  }

  /* Restituisce la simulazione, calcolandola se serve (come il Play di Newton). */
  var simulating = null;
  function ensureSim() {
    if (state.rec) return Promise.resolve(state.rec);
    if (simulating) return simulating;
    var bar = $('progress').firstElementChild, t0 = performance.now();
    setStatus('Simulazione in corso…');
    simulating = fetchSamples(state.scene)
      .then(function (samples) { return N.simulate(state.scene, samples, function (p) { bar.style.width = (p * 100).toFixed(1) + '%'; }); })
      .then(function (rec) {
        state.rec = rec; state.frame = 0; state.simMs = Math.round(performance.now() - t0);
        var maxC = 0; if (rec.contacts) for (var ci = 0; ci < rec.contacts.length; ci++) maxC = Math.max(maxC, rec.contacts[ci]);
        N.log('debug', 'simulazione', rec.frameCount + ' frame, ' + Object.keys(rec.bodies).length + ' corpi, ' + rec.polygons + ' poligoni, contatti max ' + maxC + ', ' + state.simMs + ' ms');
        setStatus('Simulati ' + rec.frameCount + ' frame in ' + state.simMs + ' ms.', 'ok');
        refreshControls(); render();
        return rec;
      })
      .catch(function (e) { N.log('error', 'simulazione', e && e.stack ? e.stack : e); setStatus('Simulazione fallita: ' + e.message, 'error'); throw e; })
      .then(function (r) { simulating = null; setTimeout(function () { bar.style.width = '0'; }, 400); return r; },
        function (e) { simulating = null; bar.style.width = '0'; throw e; });
    return simulating;
  }

  var lastTick = 0;
  function tick(now) {
    if (!state.playing || !state.rec) return;
    if (now - lastTick >= 1000 / state.rec.fps) {
      lastTick = now;
      if (state.frame + 1 >= state.rec.frameCount) {
        if (state.loop) state.frame = 0; else { stop(); return; }
      } else state.frame++;
      refreshControls(); render();
    }
    requestAnimationFrame(tick);
  }
  function play() {
    if (!state.scene) return;
    ensureSim().then(function () {
      if (state.frame >= state.rec.frameCount - 1) state.frame = 0;
      state.playing = true; lastTick = 0; refreshControls(); requestAnimationFrame(tick);
    }, function () { });
  }
  function stop() { state.playing = false; refreshControls(); }
  function togglePlay() { if (state.playing) stop(); else play(); }
  function restart() { if (!state.scene) return; state.frame = 0; refreshControls(); render(); }
  function step() {
    if (!state.scene) return;
    stop();
    ensureSim().then(function (rec) {
      state.frame = Math.min(rec.frameCount - 1, state.frame + 1);
      refreshControls(); render();
    }, function () { });
  }
  function toggleLoop() { state.loop = !state.loop; refreshControls(); setStatus('Loop ' + (state.loop ? 'attivo' : 'disattivato') + '.'); }

  /* Render: simula (se serve) e scrive i keyframe nell'intervallo scelto */
  function bake() {
    if (!state.scene) return;
    stop();
    ensureSim().then(function (rec) {
      var payload = N.bakePayload(state.scene, rec);
      if (!payload.layers.length && !payload.still.length) { setStatus('Nessun corpo da esportare.', 'error'); return; }
      if (!N.Bridge.inHost) { setStatus('Modalità demo: il Render funziona solo dentro After Effects.', 'error'); return; }
      setStatus('Scrittura dei keyframe…');
      $('btnBake').disabled = true;
      return N.Bridge.call('Meowton.bake', encodeURIComponent(JSON.stringify(payload)))
        .then(function (res) { setStatus('Fatto: ' + res.layers + ' livelli in «' + res.compName + '».', 'ok'); })
        .catch(function (e) { setStatus(e.message, 'error'); })
        .then(refreshControls);
    }, function () { });
  }

  /* Torna alla posa iniziale senza simulazione (serve per modificare la scena nell'anteprima). */
  function dropSimulation() {
    if (!state.rec) return;
    state.rec = null; stop(); state.frame = 0;
    setStatus('Scena modificata: premi Play per simulare di nuovo.');
    refreshControls();
  }

  /* Scena di prova usata solo quando il pannello è aperto fuori da After Effects (es. in un browser). */
  N.demoScene = function () {
    var layers = [], i;
    function box(index, name, x, y, w, h, rot) {
      return { index: index, name: name, kind: 'shape', label: 1 + (index % 3), position: [x, y], anchor: [0, 0], scale: [1, 1], rotation: rot || 0,
        rect: { left: -w / 2, top: -h / 2, width: w, height: h }, contour: null, animated: false, lastKeyTime: -1, layerId: 100 + index,
        inPoint: 0, hasParent: false };
    }
    layers.push(box(1, 'Rampa', 700, 640, 900, 40, -12));
    for (i = 0; i < 8; i++) layers.push(box(i + 2, 'Cubo ' + (i + 1), 500 + i * 90, 150 - i * 40, 70, 70, i * 11));
    var star = box(10, 'Stella', 1500, 200, 160, 160, 0), pts = [];
    for (i = 0; i < 10; i++) { var r = i % 2 ? 35 : 80, a = i / 10 * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    star.contour = pts;
    layers.push(star);
    var mover = box(11, 'Spintore animato', 200, 900, 120, 120, 0);
    mover.animated = true; mover.lastKeyTime = 2;
    layers.push(mover);
    return {
      comp: { id: -1, name: 'Demo', width: 1920, height: 1080, frameRate: 25, duration: 10, workStart: 0, workDuration: 6, time: 0 },
      fromSelection: false, layers: layers
    };
  };

  /* ---------- Mouse nell'anteprima ---------- */
  var canvas = $('preview'), drag = null;
  function localPoint(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function compPoint(e) { return preview.toComp.apply(preview, localPoint(e)); }

  canvas.addEventListener('mousedown', function (e) {
    hideMenus();
    if (!state.scene) return;
    var pt = localPoint(e), c = compPoint(e);

    // Hand: strumento H, barra spaziatrice tenuta premuta o tasto centrale del mouse
    if (e.button === 1 || state.tool === 'hand') {
      e.preventDefault();
      drag = { type: 'pan', x: e.clientX, y: e.clientY };
      canvas.classList.add('panning');
      state.spacePanned = true;
      return;
    }
    if (e.button !== 0) return;

    if (state.tool === 'anchor') {
      var h = preview.hitJointHandle(state.scene, state.rec, state.frame, pt[0], pt[1], state.jsel, state.selected);
      if (h) {
        e.preventDefault();
        dropSimulation();
        drag = { type: 'anchor', handle: h, last: c };
        return;
      }
      var jid = preview.hitJoint(state.scene, state.rec, state.frame, pt[0], pt[1]);
      if (jid !== null) { selectJoint(jid, e.shiftKey); return; }
      selectBody(preview.hitTest(state.scene, state.rec, state.frame, pt[0], pt[1]), e.shiftKey);
      return;
    }

    if (state.tool === 'gravity') {
      drag = { type: 'gravity', x0: pt[0], y0: pt[1], c0: c };
      return;
    }

    if (state.tool === 'velocity') {
      var vid = preview.hitTest(state.scene, state.rec, state.frame, pt[0], pt[1]);
      if (e.altKey) { selectBody(vid, e.shiftKey); return; }  // Alt+clic: seleziona
      var sel = selectedBodies();
      if (!sel.length) { setStatus('Velocity (P): seleziona prima almeno un corpo (Alt+clic).'); return; }
      dropSimulation();
      var origin = vid !== null && state.selected.has(vid) ? N.bodyById(state.scene, vid) : sel[0];
      drag = { type: 'velocity', origin: N.startPose(origin) };
      return;
    }

    // Selection (V): seleziona e sposta i corpi
    var id = preview.hitTest(state.scene, state.rec, state.frame, pt[0], pt[1]);
    if (id === null) {
      var j2 = preview.hitJoint(state.scene, state.rec, state.frame, pt[0], pt[1]);
      if (j2 !== null) { selectJoint(j2, e.shiftKey); return; }
      if (!e.shiftKey) { state.jsel.clear(); renderJointsPanel(); refreshControls(); }
      selectBody(null, e.shiftKey);
      return;
    }
    if (e.shiftKey) { selectBody(id, true); return; }
    if (!state.selected.has(id)) selectBody(id, false);
    drag = { type: 'move', start: c, last: c, moved: false };
  });

  window.addEventListener('mousemove', function (e) {
    if (!drag) return;
    var c = compPoint(e), pt = localPoint(e);

    if (drag.type === 'pan') {
      preview.pan(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
      refreshControls(); render();
      return;
    }

    if (drag.type === 'move') {
      if (!drag.moved && Math.hypot(c[0] - drag.start[0], c[1] - drag.start[1]) * preview.view.k < 3) return;
      if (!drag.moved) { drag.moved = true; dropSimulation(); drag.last = drag.start; }
      var dx = c[0] - drag.last[0], dy = c[1] - drag.last[1];
      selectedBodies().forEach(function (b) { b.props.moveX += dx; b.props.moveY += dy; });
      drag.last = c;
      render();
      return;
    }

    if (drag.type === 'gravity') {
      var ex = pt[0], ey = pt[1];
      if (e.shiftKey) { if (Math.abs(ex - drag.x0) > Math.abs(ey - drag.y0)) ey = drag.y0; else ex = drag.x0; }
      gravityDrag = [drag.x0, drag.y0, ex, ey]; render(); return;
    }

    if (drag.type === 'velocity') {
      var vx = (c[0] - drag.origin.x) * N.VELOCITY_SCALE, vy = (c[1] - drag.origin.y) * N.VELOCITY_SCALE;
      selectedBodies().forEach(function (b) { b.props.velX = Math.round(vx); b.props.velY = Math.round(vy); });
      render();
      return;
    }

    if (drag.type === 'anchor') {
      var h = drag.handle, ctrl = IS_MAC ? e.metaKey : e.ctrlKey;
      // Ctrl/⌘: aggancia al vertice del contorno più vicino del corpo
      var snap = function (body) {
        var s0 = N.startPose(body), best = c, bd = Infinity;
        N.worldVertices(body, s0).concat([[s0.x, s0.y]]).forEach(function (v) {
          var d = Math.hypot(v[0] - c[0], v[1] - c[1]);
          if (d < bd) { bd = d; best = v; }
        });
        return best;
      };

      if (h.index === 'aem') {
        // ancora della connessione AEmatic
        var body = N.bodyById(state.scene, h.bodyId), s0 = N.startPose(body), p = ctrl ? snap(body) : c;
        if (e.altKey) {
          var ddx = c[0] - drag.last[0], ddy = c[1] - drag.last[1];
          selectedBodies().forEach(function (b) { if (isAem(b.props)) { b.props.aemAnchorX += ddx; b.props.aemAnchorY += ddy; } });
        } else {
          body.props.aemAnchorX = Math.round((p[0] - s0.x) * 10) / 10;
          body.props.aemAnchorY = Math.round((p[1] - s0.y) * 10) / 10;
        }
        drag.last = c; render();
        return;
      }

      var j = state.scene.joints.filter(function (x) { return x.id === h.jointId; })[0];
      if (!j) return;
      if (h.index === 'axis') {
        // asse di Piston e Wheel: direzione dal punto di aggancio al mouse
        var anchor = N.jointAnchors(state.scene, j, function (id) { return N.startPose(N.bodyById(state.scene, id)); })[0];
        j.props.axisAngle = Math.round(Math.atan2(c[1] - anchor[1], c[0] - anchor[0]) / DEG * 10) / 10;
        render();
        return;
      }
      var target = N.anchorTarget(j, h.index), host = N.bodyById(state.scene, target.bodyId), hs = N.startPose(host);
      if (e.altKey) {
        // Alt: sposta della stessa quantità i punti di aggancio di tutti i giunti selezionati
        // Alt: spostamento relativo dei punti di aggancio dei giunti selezionati
        // (Distance e Spring: anchorA e anchorB insieme; Pivot e gli altri: il loro punto)
        var ax = c[0] - drag.last[0], ay = c[1] - drag.last[1];
        var shift = function (v) { return [Math.round((v[0] + ax) * 10) / 10, Math.round((v[1] + ay) * 10) / 10]; };
        selectedJoints().forEach(function (x) {
          var kind = N.jointInfo(x.type).kind;
          if (kind === 'multi') return;
          x.anchorA = shift(x.anchorA);
          if (kind === 'two') x.anchorB = shift(x.anchorB);
        });
      } else {
        var q = ctrl ? snap(host) : c;
        j[target.key] = [Math.round((q[0] - hs.x) * 10) / 10, Math.round((q[1] - hs.y) * 10) / 10];
      }
      drag.last = c;
      render();
    }
  });

  window.addEventListener('mouseup', function (e) {
    if (!drag) return;
    var d = drag;
    drag = null;
    canvas.classList.remove('panning');

    if (d.type === 'move') { if (d.moved) record('Sposta corpi'); renderBodyForm(); }
    if (d.type === 'velocity') { record('Velocity'); renderBodyForm(); }
    if (d.type === 'anchor') {
      record(d.handle.index === 'aem' ? 'Ancora AEmatic' : d.handle.index === 'axis' ? 'Asse del giunto' : 'Anchor');
      renderBodyForm(); renderJointForm();
    }
    if (d.type === 'gravity') {
      gravityDrag = null;
      var c = compPoint(e), gx = c[0] - d.c0[0], gy = c[1] - d.c0[1], len = Math.hypot(gx, gy);
      if (len * preview.view.k > 4) {
        var ang = Math.atan2(gy, gx) / DEG;
        if (e.shiftKey) ang = Math.round(ang / 90) * 90;   // Shift: solo orizzontale o verticale
        commit('Gravity', function () {
          state.scene.globals.gravityAngle = Math.round(ang * 10) / 10;
          state.scene.globals.gravity = Math.round(len / N.GRAVITY_SCALE * 100) / 100;
        });
        renderGlobalForm();
        setStatus('Gravità: ' + state.scene.globals.gravity + ' m/s², direzione ' + state.scene.globals.gravityAngle + '°.', 'ok');
      }
      render();
    }
  });

  canvas.addEventListener('wheel', function (e) {
    if (!state.scene) return;
    e.preventDefault();
    var p = localPoint(e);
    preview.zoomAt(p[0], p[1], Math.exp(-e.deltaY * 0.0015));
    refreshControls(); render();
  }, { passive: false });

  N.GRAVITY_SCALE = 20; // strumento Gravity: 20 px trascinati nella comp = 1 m/s²

  /* ---------- Menu (☰ e menu del pannello di After Effects) e menu contestuale ---------- */
  var MENU = [
    ['File'],
    ['Load Settings…', 'Alt O', function () { loadSettingsFile(); }],
    ['Save Settings…', 'Alt S', function () { saveSettingsFile(); }],
    ['Samples Browser…', '', function () { showSamples(); }],
    ['Edit'],
    ['Undo', IS_MAC ? 'Alt Z' : 'Ctrl Z', function () { undo(); }],
    ['Redo', IS_MAC ? 'Alt Shift Z' : 'Ctrl Y', function () { redo(); }],
    ['Copy Body Settings', '', function () { copyBodySettings(); }],
    ['Paste Body Settings', '', function () { pasteBodySettings(); }],
    ['Copy Joint Settings', '', function () { copyJointSettings(); }],
    ['Paste Joint Settings', '', function () { pasteJointSettings(); }],
    ['Randomizer…', CTRL + ' Alt Shift R', function () { showRandomizer(); }],
    ['Comp Wall Settings…', '', function () { showWallSettings(); }],
    ['Preferences…', CTRL + ' Alt P', function () { showPrefs(); }],
    ['Window'],
    [PANEL_NAMES[1], 'Alt 1', function () { togglePanel(1); }],
    [PANEL_NAMES[2], 'Alt 2', function () { togglePanel(2); }],
    [PANEL_NAMES[3], 'Alt 3', function () { togglePanel(3); }],
    [PANEL_NAMES[4], 'Alt 4', function () { togglePanel(4); }],
    [PANEL_NAMES[5], 'Alt 5', function () { togglePanel(5); }],
    [PANEL_NAMES[6], 'Alt 6', function () { togglePanel(6); }],
    [PANEL_NAMES[7], 'Alt 7', function () { togglePanel(7); }],
    [PANEL_NAMES[8], 'Alt 8', function () { togglePanel(8); }],
    ['Mostra/nascondi tutti i pannelli', CTRL + ' Alt 1', function () { toggleAllPanels(); }],
    ['Reset Layout', 'Alt 0', function () { resetLayout(); }],
    ['Help'],
    ['Keyboard Shortcuts…', 'Alt .', function () { showHelp('keys'); }],
    ['User Guide', IS_MAC ? '⌘ ?' : 'F1', function () { showHelp('guide'); }],
    ['Diagnostica…', '', function () { showDebug(); }]
  ];

  function showMenuAt(el, items, x, y, isSub) {
    el.innerHTML = '';
    if (!isSub) document.querySelectorAll('.menu.submenu').forEach(function (m) { m.remove(); });
    items.forEach(function (it) {
      if (!it) { el.appendChild(document.createElement('hr')); return; }
      var d = document.createElement('div');
      if (it.length === 1) { d.className = 'sub'; d.textContent = it[0]; el.appendChild(d); return; }
      d.innerHTML = '<span></span><span class="key"></span>';
      d.firstChild.textContent = it[0]; d.lastChild.textContent = it[4] ? '▸' : it[1];
      if (it[3]) d.className = 'disabled';
      if (it[4]) {
        // sottomenu (▸), come Select Bodies, Set Type e Reset nel menu di Newton
        d.addEventListener('mouseenter', function () {
          document.querySelectorAll('.menu.submenu').forEach(function (m) { m.remove(); });
          if (it[3]) return;
          var sm = document.createElement('div'); sm.className = el.className.replace('hidden', '') + ' menu submenu';
          document.body.appendChild(sm);
          var r = d.getBoundingClientRect();
          showMenuAt(sm, it[4], r.right - 2, r.top - 3, true);
          if (sm.getBoundingClientRect().right > window.innerWidth - 2) sm.style.left = Math.max(4, r.left - sm.offsetWidth + 2) + 'px';
        });
      } else {
        d.addEventListener('mouseenter', function () { if (!isSub) document.querySelectorAll('.menu.submenu').forEach(function (m) { m.remove(); }); });
        d.addEventListener('click', function () { if (it[3]) return; hideMenus(); it[2](); });
      }
      el.appendChild(d);
    });
    el.classList.remove('hidden');
    var w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 4)) + 'px';
    el.style.top = Math.max(4, Math.min(y, window.innerHeight - h - 4)) + 'px';
  }

  function hideMenus() {
    $('contextMenu').classList.add('hidden'); $('menu').classList.add('hidden');
    document.querySelectorAll('.menu.submenu').forEach(function (m) { m.remove(); });
  }

  $('btnMenu').addEventListener('click', function (e) {
    e.stopPropagation();
    var r = $('btnMenu').getBoundingClientRect();
    if (!$('menu').classList.contains('hidden')) { hideMenus(); return; }
    showMenuAt($('menu'), MENU, r.left, r.bottom + 2);
  });

  /* Tastiera dentro After Effects: un pannello CEP riceve solo i tasti che registra con registerKeyEventsInterest,
     altrimenti After Effects li usa per sé. Si registrano tutti i tasti, da soli e con i modificatori usati da Meowton
     (solo mentre il pannello ha il focus: fuori dal pannello le scorciatoie di After Effects restano invariate). */
  if (N.Bridge.inHost) {
    try {
      var csk = new CSInterface(), keys = [], mods = [
        {}, { shiftKey: true }, { altKey: true }, { altKey: true, shiftKey: true }
      ];
      var C = IS_MAC ? 'metaKey' : 'ctrlKey', m1 = {}, m2 = {}, m3 = {}, m4 = {};
      m1[C] = true; m2[C] = true; m2.altKey = true; m3[C] = true; m3.altKey = true; m3.shiftKey = true; m4[C] = true; m4.shiftKey = true;
      mods.push(m1, m2, m3, m4);
      for (var kc = 0; kc < 256; kc++) {
        mods.forEach(function (m) { keys.push(Object.assign({ keyCode: kc }, m)); });
      }
      csk.registerKeyEventsInterest(JSON.stringify(keys));
    } catch (e) { /* versione di CEP senza registerKeyEventsInterest */ }
  }

  // Menu del pannello di After Effects (icona ≡ in alto a destra del pannello)
  if (N.Bridge.inHost) {
    try {
      var cs = new CSInterface(), xml = '<Menu>', group = '';
      MENU.forEach(function (it, i) {
        if (it.length === 1) { if (group) xml += '</MenuItem>'; group = it[0]; xml += '<MenuItem Label="' + it[0] + '">'; return; }
        xml += '<MenuItem Id="m' + i + '" Label="' + it[0].replace(/&/g, '&amp;') + (it[1] ? '   (' + it[1] + ')' : '') + '"/>';
      });
      xml += '</MenuItem></Menu>';
      cs.setPanelFlyoutMenu(xml);
      cs.addEventListener('com.adobe.csxs.events.flyoutMenuClicked', function (ev) {
        var id = ev.data && (ev.data.menuId || (typeof ev.data === 'string' && /menuId="?(m\d+)/.exec(ev.data) && RegExp.$1));
        var it = id && MENU[parseInt(String(id).slice(1), 10)];
        if (it && it[2]) it[2]();
      });
    } catch (e) { /* menu del pannello non disponibile: resta il pulsante ☰ */ }
  }

  /* Menu contestuale dei corpi, come in Newton 4 (anteprima e tabella dei corpi) */
  function bodyContextItems() {
    var none = !state.selected.size, sel = selectedBodies();
    return [
      ['Copy Body Settings', '', copyBodySettings, state.selected.size !== 1],
      ['Paste Body Settings', '', pasteBodySettings, none || !state.clipBody],
      ['Copy Joint Settings', '', copyJointSettings, state.jsel.size !== 1],
      ['Paste Joint Settings', '', pasteJointSettings, !state.jsel.size || !state.clipJoint],
      ['Copy Keyframes', '', copyKeyframes, !kf || !kfHas(kf.target, kf.key)],
      ['Paste Keyframes', '', pasteKeyframes, !state.clipKeys],
      null,
      ['Hide', 'Alt+H', hideSelected, none],
      ['Unhide', 'Alt+U', unhideAll, !state.scene.bodies.some(function (b) { return b.props.hidden; })],
      null,
      ['Select Bodies', '', null, false, [
        ['Select Bodies with the Same Color', 'C', function () { selectSame('color'); }, none],
        ['Select Bodies with the Same Label', 'L', function () { selectSame('label'); }, none],
        ['Select Bodies with the Same Collision Group', 'Q', function () { selectSame('group'); }, none],
        ['Select Bodies with the Same Type', 'T', function () { selectSame('type'); }, none],
        ['Invert Selection', 'I', invertSelection]]],
      ['Select Joints', '', null, false, [
        ['Select Joints of Selected Bodies', 'W', selectJointsOfBodies, none],
        ['Select Similar Joints', 'F', selectJointsSameType, !state.jsel.size]]],
      null,
      ['Set Color…', '', function () { showValueDialog('color'); }, none],
      ['Set Position…', '', function () { showValueDialog('position'); }, none],
      ['Set Rotation…', '', function () { showValueDialog('rotation'); }, none],
      ['Set Type', '', null, none, N.BODY_TYPES.filter(function (t) { return !t.disabled; }).map(function (t) {
        return [t.label, { static: 'S', kinematic: 'K', dynamic: 'D', dormant: 'A', aematic: 'M', dead: 'E', triggermatic: 'R' }[t.id] || '', function () { setTypeOfSelected(t.id); }];
      })],
      null,
      ['Randomizer…', CTRL + '+Alt+Shift+R', function () { showRandomizer('position'); }],
      null,
      ['Reset', '', null, none, [
        ['Position', '', function () { resetSelected('position'); }],
        ['Rotation', '', function () { resetSelected('rotation'); }],
        ['Body Settings', '', function () { resetSelected('settings'); }]]],
      null,
      ['Meowton'],
      ['Ancora AEmatic al centro di massa', 'X', aematicAnchorToCenter, !sel.some(function (b) { return isAem(b.props); })],
      ['Ripristina pan e zoom', 'Z', function () { preview.resetView(); refreshControls(); render(); }],
      ['Clear (cancella la cronologia)', '', function () { resetHistory('Clear'); renderHistory(); refreshControls(); setStatus('Cronologia cancellata.'); }]
    ];
  }
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (!state.scene) return;
    var r = canvas.getBoundingClientRect();
    var hit = preview.hitTest(state.scene, state.rec, state.frame, e.clientX - r.left, e.clientY - r.top);
    if (hit !== null && !state.selected.has(hit)) selectBody(hit, false);   // come in Newton: il clic destro seleziona il corpo
    showMenuAt($('contextMenu'), bodyContextItems(), e.clientX, e.clientY);
  });
  $('bodyList').addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (!state.scene) return;
    showMenuAt($('contextMenu'), bodyContextItems(), e.clientX, e.clientY);
  });

  /* Hide (Alt H) / Unhide (Alt U): il corpo nascosto non si vede nell'anteprima ma partecipa alla simulazione */
  function hideSelected() {
    var sel = selectedBodies();
    if (!sel.length) return;
    commit('Hide', function () { sel.forEach(function (b) { b.props.hidden = true; }); });
    state.selected.clear();
    renderAll();
  }
  function unhideAll() {
    if (!state.scene) return;
    commit('Unhide All', function () { state.scene.bodies.forEach(function (b) { b.props.hidden = false; }); });
    renderAll();
  }

  /* Reset ▸ Position / Rotation / Body Settings dei corpi selezionati */
  function resetSelected(what) {
    var sel = selectedBodies();
    if (!sel.length) return;
    dropSimulation();
    commit('Reset ' + { position: 'Position', rotation: 'Rotation', settings: 'Body Settings' }[what], function () {
      sel.forEach(function (b) {
        var p = b.props, d = N.defaultBody();
        if (what === 'position') { p.moveX = 0; p.moveY = 0; }
        else if (what === 'rotation') p.moveRot = 0;
        else Object.keys(d).forEach(function (k) { if (k !== 'moveX' && k !== 'moveY' && k !== 'moveRot' && k !== 'type' && k !== 'shape') p[k] = d[k]; });
      });
    });
    renderAll();
  }

  /* Set Color… / Set Position… / Set Rotation… */
  var valMode = null, valDraft = null;
  function showValueDialog(mode) {
    var sel = selectedBodies();
    if (!sel.length) return;
    hideMenus();
    valMode = mode;
    var s0 = N.startPose(sel[0]), body = $('valBody');
    body.innerHTML = '';
    $('valTitle').textContent = { color: 'Set Color', position: 'Set Position', rotation: 'Set Rotation' }[mode];
    var addRow = function (label, el) {
      var l = document.createElement('span'); l.className = 'l'; l.textContent = label; body.appendChild(l);
      body.appendChild(el); body.appendChild(document.createElement('span'));
    };
    if (mode === 'color') {
      valDraft = N.bodyColor(sel[0]);
      var c = document.createElement('input'); c.type = 'color'; c.value = valDraft;
      c.addEventListener('input', function () { valDraft = c.value; });
      addRow('Color:', c);
    } else if (mode === 'position') {
      valDraft = [Math.round(s0.x * 100) / 100, Math.round(s0.y * 100) / 100];
      addRow('X:', numField(valDraft[0], function (n) { valDraft[0] = n; }));
      addRow('Y:', numField(valDraft[1], function (n) { valDraft[1] = n; }));
    } else {
      valDraft = Math.round(s0.rot * 100) / 100;
      addRow('Rotation:', numField(valDraft, function (n) { valDraft = n; }));
    }
    $('valDialog').classList.remove('hidden');
  }
  function hideValueDialog() { $('valDialog').classList.add('hidden'); }
  $('btnValClose').addEventListener('click', hideValueDialog);
  $('btnValCancel').addEventListener('click', hideValueDialog);
  $('btnValOk').addEventListener('click', function () {
    var sel = selectedBodies(), mode = valMode, v = valDraft;
    hideValueDialog();
    if (!sel.length) return;
    dropSimulation();
    commit({ color: 'Set Color', position: 'Set Position', rotation: 'Set Rotation' }[mode], function () {
      sel.forEach(function (b) {
        var p = b.props, s0 = N.startPose(b);
        if (mode === 'color') p.color = v;
        else if (mode === 'position') { p.moveX = Math.round((v[0] - (s0.x - (p.moveX || 0))) * 100) / 100; p.moveY = Math.round((v[1] - (s0.y - (p.moveY || 0))) * 100) / 100; }
        else p.moveRot = Math.round((v - (s0.rot - (p.moveRot || 0))) * 100) / 100;
      });
    });
    renderAll();
  });

  /* Schede General / Advanced di Body Properties */
  Array.prototype.forEach.call($('bodyTabs').children, function (t) {
    t.addEventListener('click', function () { state.bodyTab = t.dataset.tab; renderBodyForm(); });
  });

  window.addEventListener('mousedown', function (e) {
    if (!$('contextMenu').contains(e.target) && !$('menu').contains(e.target) && e.target !== $('btnMenu') && !(e.target.closest && e.target.closest('.submenu'))) hideMenus();
  });

  /* ---------- Gravity view (Global Properties > Gravity), Capture/Apply e Inherit From, come in Newton 4 ---------- */
  var capture = { armed: false, running: false, data: [], vec: null };
  function gravVec() { var g = state.scene.globals, a = g.gravityAngle * DEG; return [Math.cos(a) * g.gravity, Math.sin(a) * g.gravity]; }
  function renderGravityWidget(form) {
    var g = state.scene.globals, box = document.createElement('div');
    box.className = 'grav-widget';
    box.innerHTML = '<canvas class="grav-view" width="110" height="110" title="Trascina per cambiare la gravità (Shift: solo orizzontale o verticale). Il cerchio grigio indica 10."></canvas>' +
      '<div class="grav-side"><button type="button" class="grav-capture' + (capture.armed ? ' on' : '') + '" title="Capture: trascinando nella vista la gravità viene registrata frame per frame mentre la timeline scorre">Capture</button>' +
      '<button type="button" class="grav-apply" title="Apply: crea un null «Gravity» in After Effects con la gravità registrata e lo usa in Inherit From">Apply</button>' +
      '<label class="grav-inh"><input type="checkbox"> Inherit From:</label><span class="grav-layer"></span>' +
      '<div class="hint flat grav-note"></div></div>';
    form.insertBefore(box, form.children[3] || null);
    var cv = box.querySelector('canvas'), dpr = window.devicePixelRatio || 1;
    cv.width = 110 * dpr; cv.height = 110 * dpr; cv.style.width = '110px'; cv.style.height = '110px';
    var draw = function (v) {
      var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#111'; c.fillRect(0, 0, 110, 110);
      c.strokeStyle = '#333'; c.beginPath(); c.moveTo(55, 0); c.lineTo(55, 110); c.moveTo(0, 55); c.lineTo(110, 55); c.stroke();
      c.strokeStyle = '#555'; c.beginPath(); c.arc(55, 55, 40, 0, Math.PI * 2); c.stroke();   // magnitudine 10
      var x = 55 + v[0] * 4, y = 55 + v[1] * 4;
      c.strokeStyle = '#2f8ff2'; c.lineWidth = 2; c.beginPath(); c.moveTo(55, 55); c.lineTo(x, y); c.stroke();
      c.fillStyle = '#ddd'; c.beginPath(); c.arc(55, 55, 3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f8ff2'; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
    };
    draw(capture.vec || gravVec());
    var vecAt = function (e) {
      var r = cv.getBoundingClientRect(), dx = (e.clientX - r.left - 55) / 4, dy = (e.clientY - r.top - 55) / 4;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      return [Math.round(dx * 100) / 100, Math.round(dy * 100) / 100];
    };
    cv.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var v = vecAt(e);
      if (capture.armed) startCapture(v);
      var move = function (ev) {
        v = vecAt(ev); draw(v);
        if (capture.running) capture.vec = v;
      };
      var up = function () {
        window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
        if (capture.running) { stopCapture(); return; }
        var mag = Math.round(Math.hypot(v[0], v[1]) * 100) / 100, dir = Math.round(Math.atan2(v[1], v[0]) / DEG * 10) / 10;
        dropSimulation();
        commit('Gravity', function () { state.scene.globals.gravity = mag; if (mag > 0) state.scene.globals.gravityAngle = dir; });
        renderGlobalForm(); render();
      };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      move(e);
    });
    box.querySelector('.grav-capture').addEventListener('click', function () {
      capture.armed = !capture.armed;
      setStatus(capture.armed ? 'Capture attivo: trascina nella vista della gravità; la timeline parte e ogni frame registra la gravità.' : 'Capture spento.');
      renderGlobalForm();
    });
    var applyBtn = box.querySelector('.grav-apply');
    applyBtn.disabled = !(g.gravityCapture && g.gravityCapture.length);
    applyBtn.addEventListener('click', applyCapture);
    // Inherit From
    var inh = box.querySelector('.grav-inh input'), layerBox = box.querySelector('.grav-layer');
    var layers = (state.scene.allLayers || []).map(function (l) { return { value: l.layerId !== null && l.layerId !== undefined ? 'id:' + l.layerId : 'i:' + l.index, label: l.index + '. ' + l.name }; });
    inh.checked = !!g.gravityInherit;
    inh.disabled = !layers.length;
    inh.addEventListener('change', function () {
      var v = inh.checked ? (g.gravityInherit || (layers[0] && layers[0].value) || '') : '';
      dropSimulation(); commit('Gravity Inherit From', function () { state.scene.globals.gravityInherit = v; }); renderGlobalForm();
    });
    if (layers.length) layerBox.appendChild(makeDropdown(layers, g.gravityInherit || layers[0].value, function (v) {
      dropSimulation(); commit('Gravity Inherit From', function () { state.scene.globals.gravityInherit = v; }); renderGlobalForm();
    }));
    var note = box.querySelector('.grav-note');
    if (!N.Bridge.inHost) note.textContent = 'Inherit From e Apply funzionano dentro After Effects.';
    else if (g.gravityInherit) note.textContent = 'La gravità segue la posizione del livello scelto ([0,10] = 10 verso il basso).';
    else if (g.gravityCapture && g.gravityCapture.length) note.textContent = 'Gravità registrata: ' + g.gravityCapture.length + ' frame (usata nella simulazione). Apply la salva in un null.';
  }
  function startCapture(v) {
    var g = state.scene.globals, total = Math.round(g.endFrame) - Math.round(g.startFrame) + 1, fps = state.scene.comp.frameRate;
    dropSimulation();
    capture.running = true; capture.data = []; capture.vec = v;
    state.frame = 0;
    var last = performance.now();
    (function tickCap(now) {
      if (!capture.running) return;
      while (now - last >= 1000 / fps && capture.data.length < total) {
        capture.data.push(capture.vec.slice()); last += 1000 / fps;
        state.frame = capture.data.length - 1; $('frameLabel').textContent = 'Capture · frame ' + (Math.round(g.startFrame) + state.frame);
      }
      if (capture.data.length >= total) { stopCapture(); return; }
      requestAnimationFrame(tickCap);
    })(last);
  }
  function stopCapture() {
    if (!capture.running) return;
    capture.running = false;
    var data = capture.data.slice();
    capture.vec = null;
    commit('Gravity Capture', function () { state.scene.globals.gravityCapture = data; state.scene.globals.gravityInherit = ''; });
    setStatus('Gravità registrata per ' + data.length + ' frame: premi Play per simularla, Apply per salvarla in un null.', 'ok');
    state.frame = 0; renderGlobalForm(); refreshControls();
    play();
  }
  function applyCapture() {
    var sc = state.scene, g = sc.globals;
    if (!g.gravityCapture || !g.gravityCapture.length) return;
    if (!N.Bridge.inHost) { setStatus('Apply crea un null in After Effects: funziona solo dentro After Effects.'); return; }
    var req = { compId: sc.comp.id, startFrame: Math.round(g.startFrame), values: g.gravityCapture, name: 'Gravity' };
    N.Bridge.call('Meowton.createGravityNull', encodeURIComponent(JSON.stringify(req))).then(function (res) {
      // il nuovo livello sposta gli indici: si salvano le impostazioni e si ricarica la comp
      g.gravityCapture = [];
      g.gravityInherit = res.layerId !== null && res.layerId !== undefined ? 'id:' + res.layerId : 'i:' + res.index;
      N.saveSettings(sc);
      setStatus('Creato il null «' + res.name + '» con la gravità registrata: ricarico la comp.', 'ok');
      loadComp();
    }).catch(function (e) { setStatus(e.message, 'error'); });
  }

  /* ---------- Settings (Load / Save, Auto Load, Auto Save, Show Shapes Separation At Startup) ---------- */
  function renderSettingsPanel() {
    $('setAutoLoad').checked = !!N.prefs.autoLoad;
    $('setAutoSave').checked = !!N.prefs.autoSave;
    $('setShapesSep').checked = !!N.prefs.showShapesSeparation;
  }
  [['setAutoLoad', 'autoLoad'], ['setAutoSave', 'autoSave'], ['setShapesSep', 'showShapesSeparation']].forEach(function (x) {
    $(x[0]).addEventListener('change', function () { N.prefs[x[1]] = $(x[0]).checked; N.savePrefs(); if (x[1] === 'autoSave' && N.prefs.autoSave) scheduleAutoSave(); });
  });
  $('setLoad').addEventListener('click', function () { loadSettingsFile(); });
  $('setSave').addEventListener('click', function () { saveSettingsFile(); });

  /* Auto Save: come Newton, un file di impostazioni accanto al progetto (o nella cartella delle Preferenze)
     e un identificativo nel commento della comp; Auto Load lo ritrova quando la comp viene caricata. */
  var autoSaveTimer = null, lastAutoSavePath = null;
  function scheduleAutoSave() {
    if (!N.Bridge.inHost || !N.prefs.autoSave || !state.scene) return;
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(function () {
      var sc = state.scene;
      if (!sc) return;
      var req = { compId: sc.comp.id, xml: N.settingsToXML(sc), location: N.prefs.autoSaveLocation, custom: N.prefs.autoSaveFolder };
      N.Bridge.call('Meowton.autoSaveSettings', encodeURIComponent(JSON.stringify(req))).then(function (r) {
        if (r && r.path && r.path !== lastAutoSavePath) { lastAutoSavePath = r.path; N.log('info', 'auto-save', 'Impostazioni salvate in ' + r.path); }
        if (r && r.skipped) N.log('debug', 'auto-save', 'Non salvato: ' + r.skipped);
      }).catch(function (e) { N.log('warn', 'auto-save', e.message); });
    }, 1500);
  }
  function autoLoad(scene) {
    if (!N.Bridge.inHost || !N.prefs.autoLoad) return Promise.resolve(false);
    var req = { compId: scene.comp.id, location: N.prefs.autoSaveLocation, custom: N.prefs.autoSaveFolder };
    return N.Bridge.call('Meowton.autoLoadSettings', encodeURIComponent(JSON.stringify(req))).then(function (r) {
      if (!r) return false;
      var res = N.applySettingsXML(scene, decodeURIComponent(r.text));
      N.log('info', 'auto-load', 'Impostazioni caricate da ' + r.path + ' (' + res.matched + ' corpi su ' + res.total + ')');
      return r.path;
    }).catch(function (e) { N.log('warn', 'auto-load', e.message); return false; });
  }
  function chooseAutoSaveFolder() {
    if (!N.Bridge.inHost) { setStatus('La scelta della cartella funziona dentro After Effects.'); return; }
    N.Bridge.call('Meowton.chooseFolder').then(function (path) {
      if (!path || !prefsDraft) return;
      prefsDraft.autoSaveFolder = path; prefsDraft.autoSaveLocation = 'custom'; renderPrefsForm();
    });
  }

  /* ---------- Scene Snapshots (📷 sopra l'anteprima): impostazioni salvate per confrontare versioni della scena ---------- */
  var snapSel = -1, snapFocus = false;
  window.addEventListener('mousedown', function (e) { snapFocus = !!(e.target.closest && e.target.closest('#snapList')); });
  function snapKey() { return state.scene ? 'meowton:snaps:' + state.scene.comp.id : null; }
  function loadSnaps() { try { return JSON.parse(localStorage.getItem(snapKey()) || '[]'); } catch (e) { return []; } }
  function saveSnaps(list) { try { localStorage.setItem(snapKey(), JSON.stringify(list)); } catch (e) { setStatus('Spazio esaurito per le Scene Snapshots.', 'error'); } }
  function renderSnaps() {
    var ul = $('snapList'); ul.innerHTML = '';
    if (!state.scene) return;
    var list = loadSnaps();
    list.forEach(function (sn, i) {
      var li = document.createElement('li'); li.textContent = sn.name; li.title = 'Doppio clic: ripristina · Canc/Backspace: elimina';
      if (i === snapSel) li.className = 'selected';
      li.addEventListener('click', function () { snapSel = i; renderSnaps(); });
      li.addEventListener('dblclick', function () { restoreSnap(i); });
      li.addEventListener('contextmenu', function (e) {
        e.preventDefault(); snapSel = i; renderSnaps();
        showMenuAt($('contextMenu'), [['Delete', 'Canc', function () { deleteSnap(i); }]], e.clientX, e.clientY);
      });
      ul.appendChild(li);
    });
    if (!list.length) ul.insertAdjacentHTML('beforeend', '<li class="hint flat">Nessuna snapshot: premi 📷 sopra l\'anteprima.</li>');
  }
  function takeSnap() {
    if (!state.scene) return;
    var list = loadSnaps(), d = new Date();
    list.push({ name: 'Snapshot ' + (list.length + 1) + ' · ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), snap: N.snapshot(state.scene) });
    saveSnaps(list); snapSel = list.length - 1; renderSnaps();
    setStatus('Scene Snapshot salvata (doppio clic per ripristinarla).', 'ok');
  }
  function restoreSnap(i) {
    var sn = loadSnaps()[i];
    if (!sn) return;
    dropSimulation();
    commit('Scene Snapshot: ' + sn.name, function () { N.restore(state.scene, sn.snap); });
    renderAll();
    setStatus('Ripristinata «' + sn.name + '».', 'ok');
  }
  function deleteSnap(i) {
    var list = loadSnaps(); list.splice(i, 1); saveSnaps(list); snapSel = -1; renderSnaps();
  }
  $('btnSnap').addEventListener('click', takeSnap);
  $('snapList').addEventListener('keydown', function (e) { if ((e.key === 'Delete' || e.key === 'Backspace') && snapSel >= 0) { e.preventDefault(); deleteSnap(snapSel); } });

  /* ---------- Samples Browser (File → Samples Browser…) ---------- */
  var sampleSel = 0, initialComp = null;
  function showSamples() {
    hideMenus();
    var ul = $('sampleList'); ul.innerHTML = '';
    N.SAMPLES.forEach(function (sm, i) {
      var li = document.createElement('li');
      li.innerHTML = '<b></b><span></span>'; li.firstChild.textContent = sm.name; li.lastChild.textContent = sm.desc;
      if (i === sampleSel) li.className = 'selected';
      li.addEventListener('click', function () { sampleSel = i; showSamples(); });
      li.addEventListener('dblclick', function () { sampleSel = i; openSample(); });
      ul.appendChild(li);
    });
    $('btnSampleReload').disabled = !initialComp;
    $('samplesDialog').classList.remove('hidden');
  }
  function hideSamples() { $('samplesDialog').classList.add('hidden'); }
  function openSample() {
    var sm = N.SAMPLES[sampleSel], def = sm.build();
    hideSamples();
    // come Newton: aprire un esempio sostituisce la scena attuale (salvala prima con Save se ti serve)
    if (!N.Bridge.inHost) {
      loadComp(N.sampleScene(def), def);
      return;
    }
    N.Bridge.call('Meowton.createSampleComp', encodeURIComponent(JSON.stringify(def))).then(function (r) {
      if (!initialComp && r.previousCompId) initialComp = r.previousCompId;
      loadComp(null, def);
    }).catch(function (e) { setStatus(e.message, 'error'); });
  }
  $('btnSampleOpen').addEventListener('click', openSample);
  $('btnSampleClose').addEventListener('click', hideSamples);
  $('btnSampleReload').addEventListener('click', function () {
    if (!initialComp) return;
    hideSamples();
    N.Bridge.call('Meowton.openComp', initialComp).then(function () { initialComp = null; loadComp(); }).catch(function (e) { setStatus(e.message, 'error'); });
  });

  /* ---------- Separating Shapes: livelli con più maschere o più gruppi di forme ---------- */
  function askSeparation(data) {
    var multi = data.layers.filter(function (l) { return l.shapeCount > 1; });
    if (!multi.length || !N.prefs.showShapesSeparation || !N.Bridge.inHost) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var ul = $('sepList'); ul.innerHTML = '';
      multi.forEach(function (l) {
        var li = document.createElement('li'), cb = document.createElement('input');
        cb.type = 'checkbox'; cb.checked = true; cb.dataset.index = l.index;
        li.appendChild(cb); li.appendChild(document.createTextNode(' ' + l.index + '. ' + l.name + ' — ' + l.shapeCount + ' forme'));
        ul.appendChild(li);
      });
      $('sepDialog').classList.remove('hidden');
      var done = function (sep) {
        $('sepDialog').classList.add('hidden');
        $('btnSepYes').onclick = $('btnSepNo').onclick = null;
        if (!sep) { resolve(false); return; }
        var idx = Array.prototype.filter.call(ul.querySelectorAll('input'), function (c) { return c.checked; }).map(function (c) { return +c.dataset.index; });
        if (!idx.length) { resolve(false); return; }
        N.Bridge.call('Meowton.separateShapes', encodeURIComponent(JSON.stringify({ compId: data.comp.id, indices: idx })))
          .then(function (r) { setStatus(r.separated + ' livelli separati in livelli singoli.', 'ok'); resolve(true); })
          .catch(function (e) { setStatus(e.message, 'error'); resolve(false); });
      };
      $('btnSepYes').onclick = function () { done(true); };
      $('btnSepNo').onclick = function () { done(false); };
    });
  }

  /* ---------- Grenade Settings (⚙ accanto a Grenade): Frame, Blast Radius, Blast Intensity, Number of Rays ---------- */
  var grenDraft = null;
  function showGrenadeSettings() {
    var b = selectedBodies()[0];
    if (!b) return;
    grenDraft = { blasts: JSON.parse(JSON.stringify(b.props.grenadeBlasts || [])), rays: b.props.grenadeRays || 64 };
    renderGrenade();
    $('grenadeDialog').classList.remove('hidden');
  }
  function hideGrenade() { $('grenadeDialog').classList.add('hidden'); }
  function renderGrenade() {
    var tb = $('grenTable');
    tb.innerHTML = '<div class="kf-row head"><span></span><span>Frame</span><span>Blast Radius</span><span>Blast Intensity</span></div>';
    grenDraft.blasts.forEach(function (bl, i) {
      var row = document.createElement('div'); row.className = 'kf-row';
      var sel = document.createElement('input'); sel.type = 'checkbox'; sel.className = 'gren-sel'; sel.dataset.i = i;
      row.appendChild(sel);
      row.appendChild(numField(bl.f, function (n) { bl.f = Math.round(n); }));
      row.appendChild(numField(bl.radius, function (n) { bl.radius = Math.max(1, n); }));
      row.appendChild(numField(bl.intensity, function (n) { bl.intensity = n; }));
      tb.appendChild(row);
    });
    if (!grenDraft.blasts.length) tb.insertAdjacentHTML('beforeend', '<div class="hint flat">Nessuno scoppio: premi + per aggiungerne uno al frame attuale.</div>');
    var r = $('grenRays'); r.innerHTML = ''; r.appendChild(numField(grenDraft.rays, function (n) { grenDraft.rays = Math.max(4, Math.round(n)); }));
  }
  $('grenAdd').addEventListener('click', function () {
    var f = curCompFrame();
    while (grenDraft.blasts.some(function (b) { return b.f === f; })) f++;
    grenDraft.blasts.push({ f: f, radius: 400, intensity: 100 });
    grenDraft.blasts.sort(function (a, b) { return a.f - b.f; });
    renderGrenade();
  });
  $('grenRemove').addEventListener('click', function () {
    var idx = Array.prototype.map.call(document.querySelectorAll('#grenTable .gren-sel'), function (cb) { return cb.checked ? +cb.dataset.i : -1; });
    grenDraft.blasts = grenDraft.blasts.filter(function (_, i) { return idx.indexOf(i) < 0; });
    renderGrenade();
  });
  $('grenRemoveAll').addEventListener('click', function () { grenDraft.blasts = []; renderGrenade(); });
  $('btnGrenClose').addEventListener('click', hideGrenade);
  $('btnGrenCancel').addEventListener('click', hideGrenade);
  $('btnGrenOk').addEventListener('click', function () {
    var sel = selectedBodies(), d = grenDraft;
    hideGrenade();
    dropSimulation();
    commit('Grenade Settings', function () { sel.forEach(function (b) { b.props.grenadeBlasts = JSON.parse(JSON.stringify(d.blasts)); b.props.grenadeRays = d.rays; }); });
    renderAll();
  });

  /* ---------- Pannello Keyframes (icona ◆ accanto alle proprietà, come in Newton 4) ---------- */
  var KF_BOOL = { fixedRotation: 1, magnetAccept: 1, active: 1, enableLimit: 1, enableMotor: 1, collide: 1 };
  var KF_ENUM = { magnetType: [{ value: 'none', label: 'None' }, { value: 'attraction', label: 'Attraction' }, { value: 'repulsion', label: 'Repulsion' }] };
  var kf = null;   // { target: 'body'|'joint', key, label }
  BODY_FIELDS.forEach(function (f) { if (N.KEYABLE_BODY.indexOf(f.key) >= 0) f.kf = 'body'; });
  Object.keys(JOINT_FIELDS).forEach(function (t) { JOINT_FIELDS[t].forEach(function (f) { if (f.key && (f.type === 'number' || f.type === 'check') && f.key !== 'collide') f.kf = 'joint'; }); });

  function kfOwners(target) {
    if (!state.scene) return [];
    if (target === 'joint') { var j0 = selectedJoints()[0]; return j0 ? selectedJoints().filter(function (x) { return x.type === j0.type; }).map(function (x) { return x.props; }) : []; }
    return selectedBodies().map(function (b) { return b.props; });
  }
  function kfTrack(target, key) { var o = kfOwners(target)[0]; return o && o.keys && o.keys[key]; }
  function kfHas(target, key) { var t = kfTrack(target, key); return !!(t && t.items && t.items.length); }
  function baseValue(props, key) {
    if (key === 'velMag') return Math.round(Math.hypot(props.velX || 0, props.velY || 0) * 10) / 10;
    if (key === 'velDir') return Math.round(Math.atan2(props.velY || 0, props.velX || 0) / DEG * 10) / 10;
    return props[key];
  }
  function curCompFrame() { return state.scene ? Math.round(state.scene.globals.startFrame) + state.frame : 0; }
  /* Scrive la traccia su tutti i proprietari selezionati (corpi o giunti dello stesso tipo) */
  function kfWrite(label, fn) {
    var owners = kfOwners(kf.target), first = owners[0];
    if (!first) return;
    var track = JSON.parse(JSON.stringify((first.keys && first.keys[kf.key]) || { loop: 'constant', items: [] }));
    fn(track);
    track.items.sort(function (a, b) { return a.f - b.f; });
    dropSimulation();
    commit(label, function () {
      owners.forEach(function (o) {
        o.keys = Object.assign({}, o.keys || {});
        if (track.items.length) o.keys[kf.key] = JSON.parse(JSON.stringify(track)); else delete o.keys[kf.key];
      });
    });
    renderKeyframes(); renderBodyForm(); renderJointForm();
  }
  function openKeyframes(target, key, label) {
    kf = { target: target, key: key, label: label };
    $('kfPanel').classList.remove('hidden');
    renderKeyframes();
  }
  function closeKeyframes() { kf = null; $('kfPanel').classList.add('hidden'); }
  function kfValueEditor(v, onSet) {
    if (KF_BOOL[kf.key]) { var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!v; cb.addEventListener('change', function () { onSet(cb.checked); }); return cb; }
    if (KF_ENUM[kf.key]) return makeDropdown(KF_ENUM[kf.key], v, onSet);
    return numField(v, onSet);
  }
  function renderKeyframes() {
    if (!kf) return;
    var owners = kfOwners(kf.target);
    if (!owners.length) { closeKeyframes(); return; }
    var track = (owners[0].keys && owners[0].keys[kf.key]) || { loop: 'constant', items: [] };
    $('kfTitle').textContent = kf.label + ' Keyframes' + (owners.length > 1 ? ' (' + owners.length + ')' : '');
    var loopBox = $('kfLoop'); loopBox.innerHTML = '';
    loopBox.appendChild(makeDropdown(N.LOOP_TYPES, track.loop || 'constant', function (v) { kfWrite('Keyframes: Loop Type', function (t) { t.loop = v; }); }));
    var tb = $('kfTable'); tb.innerHTML = '<div class="kf-row head"><span></span><span>Frame</span><span>Value</span><span>Interpolation</span></div>';
    track.items.forEach(function (it, i) {
      var row = document.createElement('div'); row.className = 'kf-row';
      var sel = document.createElement('input'); sel.type = 'checkbox'; sel.className = 'kf-sel'; sel.dataset.i = i;
      row.appendChild(sel);
      row.appendChild(numField(it.f, function (n) { kfWrite('Keyframes: Frame', function (t) { t.items[i].f = Math.round(n); }); }));
      row.appendChild(kfValueEditor(it.v, function (n) { kfWrite('Keyframes: Value', function (t) { t.items[i].v = n; }); }));
      row.appendChild(makeDropdown(N.INTERPS, it.interp || 'linear', function (n) { kfWrite('Keyframes: Interpolation', function (t) { t.items[i].interp = n; }); }));
      tb.appendChild(row);
    });
    if (!track.items.length) tb.insertAdjacentHTML('beforeend', '<div class="hint flat">Nessun keyframe: premi + per aggiungerne uno al frame attuale.</div>');
    drawKfGraph(track);
  }
  function drawKfGraph(track) {
    var cv = $('kfGraph'), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    c.fillStyle = '#1b1b1b'; c.fillRect(0, 0, w, h);
    var g = state.scene.globals, f0 = Math.round(g.startFrame), f1 = Math.round(g.endFrame), items = track.items;
    var num = function (v) { return typeof v === 'number' ? v : (v === true ? 1 : v === false ? 0 : Math.max(0, (KF_ENUM[kf.key] || []).map(function (o) { return o.value; }).indexOf(v))); };
    var vals = [];
    for (var f = f0; f <= f1; f++) vals.push(items.length ? num(N.keyValue(track, f)) : 0);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    var X = function (f) { return 6 + (f - f0) / Math.max(1, f1 - f0) * (w - 12); }, Y = function (v) { return h - 8 - (v - lo) / (hi - lo) * (h - 16); };
    c.strokeStyle = '#555'; c.beginPath(); c.moveTo(X(curCompFrame()), 0); c.lineTo(X(curCompFrame()), h); c.stroke();   // frame attuale
    c.strokeStyle = '#2f8ff2'; c.lineWidth = 1.5; c.beginPath();
    vals.forEach(function (v, i) { if (i) c.lineTo(X(f0 + i), Y(v)); else c.moveTo(X(f0), Y(v)); }); c.stroke();
    c.fillStyle = '#ffffff';
    items.forEach(function (it) { c.fillRect(X(it.f) - 3, Y(num(it.v)) - 3, 6, 6); });
    c.fillStyle = '#8a8a8a'; c.font = '10px sans-serif';
    c.fillText(String(Math.round(hi * 100) / 100), 4, 10); c.fillText(String(Math.round(lo * 100) / 100), 4, h - 2);
    c.fillText(f0 + 'f', 4, h / 2); c.textAlign = 'right'; c.fillText(f1 + 'f', w - 4, h / 2); c.textAlign = 'left';
  }
  $('kfClose').addEventListener('click', closeKeyframes);
  $('kfAdd').addEventListener('click', function () {
    if (!kf) return;
    var owner = kfOwners(kf.target)[0], track = owner.keys && owner.keys[kf.key];
    kfWrite('Keyframes: Add', function (t) {
      // come Newton: al frame attuale, oppure al primo frame libero dopo
      var f = curCompFrame();
      while (t.items.some(function (it) { return it.f === f; })) f++;
      var v = track && track.items.length ? N.keyValue(track, f) : baseValue(owner, kf.key);
      t.items.push({ f: f, v: v, interp: KF_BOOL[kf.key] || KF_ENUM[kf.key] ? 'hold' : 'linear' });
    });
  });
  $('kfRemove').addEventListener('click', function () {
    if (!kf) return;
    var idx = Array.prototype.map.call(document.querySelectorAll('#kfTable .kf-sel'), function (cb) { return cb.checked ? +cb.dataset.i : -1; }).filter(function (i) { return i >= 0; });
    if (!idx.length) { setStatus('Seleziona i keyframe da togliere (casella a sinistra).'); return; }
    kfWrite('Keyframes: Remove', function (t) { t.items = t.items.filter(function (_, i) { return idx.indexOf(i) < 0; }); });
  });
  $('kfRemoveAll').addEventListener('click', function () { if (kf) kfWrite('Keyframes: Remove All', function (t) { t.items = []; }); });
  /* Copy/Paste Keyframes (menu del tasto destro): la traccia aperta nel pannello Keyframes */
  function copyKeyframes() {
    if (!kf || !kfHas(kf.target, kf.key)) { setStatus('Apri prima i keyframe di una proprietà (◆).'); return; }
    state.clipKeys = { target: kf.target, key: kf.key, label: kf.label, track: JSON.parse(JSON.stringify(kfTrack(kf.target, kf.key))) };
    setStatus('Keyframe di ' + kf.label + ' copiati.', 'ok');
  }
  function pasteKeyframes() {
    var c = state.clipKeys;
    if (!c) return;
    var owners = kfOwners(c.target);
    if (!owners.length) { setStatus('Seleziona i ' + (c.target === 'joint' ? 'giunti' : 'corpi') + ' su cui incollare.'); return; }
    dropSimulation();
    // come Newton: i keyframe esistenti della proprietà vengono sostituiti
    commit('Paste Keyframes', function () { owners.forEach(function (o) { o.keys = Object.assign({}, o.keys || {}); o.keys[c.key] = JSON.parse(JSON.stringify(c.track)); }); });
    renderAll();
    setStatus('Keyframe di ' + c.label + ' incollati su ' + owners.length + (c.target === 'joint' ? ' giunti.' : ' corpi.'), 'ok');
  }

  /* ---------- Randomizer (Ctrl/⌘ Alt Shift R, menu contestuale, icona ⤨ in Body Properties) ----------
     Come la finestra «Randomizer» di Newton 4: si sceglie una Property, si danno Min e Max, OK applica
     un valore casuale diverso a ogni corpo selezionato (a tutti, se nessuno è selezionato).
     Position: X e Y; il valore casuale sposta il corpo attorno alla sua posizione attuale entro un'area larga Max − Min
     (nel tutorial popcorn X 0–500 e Y 0–300 raccolgono i corpi in un riquadro 500×300 attorno al centro).
     La finestra riparte ogni volta dai valori predefiniti, come in Newton. */
  function compSize() { var c = state.scene.comp; return [c.width, c.height]; }
  var RAND_PROPS = [
    { id: 'position', label: 'Position', xy: true, def: function () { var c = compSize(); return [[0, c[0]], [0, c[1]]]; } },
    { id: 'rotation', label: 'Rotation', def: function () { return [0, 360]; } },
    { id: 'density', label: 'Density', def: function () { return [0.5, 2]; } },
    { id: 'friction', label: 'Friction', def: function () { return [0, 1]; } },
    { id: 'bounciness', label: 'Bounciness', def: function () { return [0, 1]; } },
    { id: 'color', label: 'Color', none: true },
    { id: 'velMag', label: 'Velocity Magnitude', def: function () { return [0, 500]; } },
    { id: 'velDir', label: 'Velocity Direction', def: function () { return [0, 360]; } },
    { id: 'angVel', label: 'Angular Velocity', def: function () { return [-180, 180]; } },
    { id: 'linearDamping', label: 'Linear Damping', def: function () { return [0, 1]; } },
    { id: 'angularDamping', label: 'Angular Damping', def: function () { return [0, 1]; } },
    { id: 'aemDamping', label: 'AEmatic Damping', def: function () { return [0, 1]; } },
    { id: 'aemTension', label: 'AEmatic Tension', def: function () { return [1, 20]; } },
    { id: 'collisionGroup', label: 'Collision Group', int: true, def: function () { return [1, 5]; } },
    { id: 'collideWith', label: 'Collide With', none: true },
    { id: 'fixedRotation', label: 'Fixed Rotation', none: true },
    { id: 'gravityScale', label: 'Gravity Scale', def: function () { return [0, 2]; } },
    { id: 'magnetType', label: 'Magnetism Type', none: true, choice: ['none', 'attraction', 'repulsion'] },
    { id: 'magnetIntensity', label: 'Magnet Intensity', def: function () { return [0, 200]; } },
    { id: 'magnetDistance', label: 'Magnet Distance', def: function () { return [0, 2000]; } },
    { id: 'magnetAccept', label: 'Magnet Accept', none: true },
    { id: 'hidden', label: 'Hidden', none: true },
    { id: 'teleportable', label: 'Teleportable', none: true },
    { id: 'tpVelFactor', label: 'Teleport Velocity Factor', def: function () { return [0, 2]; } },
    { id: 'inPoint', label: 'In Point (frame del livello)', int: true, extra: true,
      def: function () { var g = state.scene.globals; return [Math.round(g.startFrame), Math.round(g.endFrame)]; } }
  ];
  var rand = { prop: 'position', vals: null };
  /* Proprietà dei giunti selezionati (sezione «Joint» del Randomizer): i campi numerici dei loro tipi */
  function jointRandProps() {
    var out = [], seen = {};
    state.scene.joints.filter(function (j) { return state.jsel.has(j.id); }).forEach(function (j) {
      (JOINT_FIELDS[j.type] || []).forEach(function (f) {
        if (f.type !== 'number' || seen[f.key]) return;
        seen[f.key] = true;
        out.push({ id: 'joint:' + f.key, key: f.key, label: f.label, joint: true,
          def: function () { var cur = +j.props[f.key] || 0; return [0, Math.max(1, Math.abs(cur) * 2)]; } });
      });
    });
    return out;
  }
  function allRandProps() { return state.scene ? RAND_PROPS.concat(jointRandProps()) : RAND_PROPS; }
  function randProp() { return allRandProps().filter(function (r) { return r.id === rand.prop; })[0] || RAND_PROPS[0]; }
  function randTargets() {
    var sel = selectedBodies();
    return sel.length ? sel : (state.scene ? state.scene.bodies.slice() : []);
  }
  function numField(v, onSet) {
    var inp = document.createElement('input'); inp.type = 'number'; inp.value = v; inp.step = 'any';
    inp.addEventListener('change', function () { var n = parseFloat(inp.value); if (isNaN(n)) { inp.value = v; return; } v = n; onSet(n); });
    scrubbable(inp, 1, undefined, function (n) { v = n; onSet(n); });
    return inp;
  }
  function renderRandomizer() {
    var rp = randProp(), body = $('randBody');
    body.innerHTML = '';
    var item = function (r) { return { value: r.id, label: r.label }; };
    var jp = jointRandProps();
    var opts = [{ value: '-b', label: 'Body', disabled: true }]
      .concat(RAND_PROPS.filter(function (r) { return !r.extra; }).map(item))
      .concat(jp.length ? [{ value: '-j', label: 'Joint', disabled: true }].concat(jp.map(item)) : [])
      .concat([{ value: '-n', label: 'Meowton (extra)', disabled: true }])
      .concat(RAND_PROPS.filter(function (r) { return r.extra; }).map(item));
    var row = document.createElement('div'); row.className = 'rand-prop';
    var lab = document.createElement('label'); lab.textContent = 'Property:';
    row.appendChild(lab);
    row.appendChild(makeDropdown(opts, rand.prop, function (v) { rand.prop = v; rand.vals = randProp().def ? randProp().def() : null; renderRandomizer(); }));
    body.appendChild(row);
    var grid = document.createElement('div'); grid.className = 'rand-grid';
    if (rp.none) {
      var t = document.createElement('div'); t.className = 'hint flat';
      t.textContent = rp.id === 'color' ? 'Un colore casuale per ogni corpo.' : rp.choice ? 'Un valore scelto a caso per ogni corpo.' : 'Acceso o spento a caso per ogni corpo.';
      grid.appendChild(t);
    } else {
      grid.innerHTML = '<span></span><span class="h">Min</span><span class="h">Max</span>';
      var rows = rp.xy ? [['X Value:', 0], ['Y Value:', 1]] : [['Value:', -1]];
      rows.forEach(function (r) {
        var l = document.createElement('span'); l.className = 'l'; l.textContent = r[0]; grid.appendChild(l);
        [0, 1].forEach(function (m) {
          var cur = r[1] < 0 ? rand.vals[m] : rand.vals[r[1]][m];
          grid.appendChild(numField(cur, function (n) { if (r[1] < 0) rand.vals[m] = n; else rand.vals[r[1]][m] = n; }));
        });
      });
    }
    body.appendChild(grid);
    var n = randTargets().length;
    $('randTarget').textContent = rp.joint ? 'Giunti selezionati: ' + state.jsel.size
      : state.selected.size ? (n === 1 ? 'Corpo selezionato: 1' : 'Corpi selezionati: ' + n) : 'Nessun corpo selezionato: tutti i ' + n + ' corpi';
  }
  function showRandomizer(prop) {
    if (!state.scene) { setStatus('Carica prima una comp.'); return; }
    hideMenus();
    // come Newton: dal menu e dalla scorciatoia si apre su Position, dal pulsante ⤨ sulla proprietà del pulsante
    rand.prop = prop && allRandProps().some(function (r) { return r.id === prop; }) ? prop : 'position';
    rand.vals = randProp().def ? randProp().def() : null;
    renderRandomizer();
    $('randDialog').classList.remove('hidden');
  }
  function hideRandomizer() { $('randDialog').classList.add('hidden'); }
  function randomHex() {
    var h = Math.random() * 360, s = 0.55 + Math.random() * 0.35, l = 0.45 + Math.random() * 0.2;
    var f = function (n) { var k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255); };
    return '#' + [f(0), f(8), f(4)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function applyRandomizer() {
    var rp = randProp(), v = rand.vals, targets = randTargets(), c = state.scene.comp;
    var rnd = function (a, b) { var x = a + Math.random() * (b - a); return rp.int ? Math.round(x) : Math.round(x * 1000) / 1000; };
    var inItems = [];
    hideRandomizer();
    dropSimulation();
    if (rp.joint) {
      var js = state.scene.joints.filter(function (j) { return state.jsel.has(j.id) && j.props[rp.key] !== undefined; });
      commit('Randomizer: ' + rp.label, function () { js.forEach(function (j) { j.props[rp.key] = rnd(v[0], v[1]); }); });
      renderAll();
      setStatus('Randomizer (' + rp.label + '): ' + js.length + (js.length === 1 ? ' giunto.' : ' giunti.'), 'ok');
      return;
    }
    commit('Randomizer: ' + rp.label, function () {
      targets.forEach(function (b) {
        var p = b.props, L = b.layer;
        switch (rp.id) {
          case 'position':
            p.moveX = Math.round(((p.moveX || 0) + rnd(v[0][0], v[0][1]) - (v[0][0] + v[0][1]) / 2) * 100) / 100;
            p.moveY = Math.round(((p.moveY || 0) + rnd(v[1][0], v[1][1]) - (v[1][0] + v[1][1]) / 2) * 100) / 100;
            break;
          case 'rotation': p.moveRot = Math.round((rnd(v[0], v[1]) - (L.rotation || 0)) * 100) / 100; break;
          case 'color': p.color = randomHex(); break;
          case 'collideWith': p.collideWith = [0, 1, 2, 3, 4].map(function () { return Math.random() < 0.5; }); break;
          case 'fixedRotation': case 'magnetAccept': case 'hidden': case 'teleportable': p[rp.id] = Math.random() < 0.5; break;
          case 'magnetType': p.magnetType = rp.choice[Math.floor(Math.random() * rp.choice.length)]; break;
          case 'velMag': case 'velDir':
            var mag = Math.hypot(p.velX || 0, p.velY || 0), dir = Math.atan2(p.velY || 0, p.velX || 0) / DEG;
            if (rp.id === 'velMag') mag = rnd(v[0], v[1]); else dir = rnd(v[0], v[1]);
            p.velX = Math.round(Math.cos(dir * DEG) * mag * 100) / 100; p.velY = Math.round(Math.sin(dir * DEG) * mag * 100) / 100;
            break;
          case 'collisionGroup': p.collisionGroup = Math.max(1, Math.min(5, rnd(v[0], v[1]))); break;
          case 'inPoint': inItems.push({ index: L.index, frame: rnd(v[0], v[1]) }); break;
          default: p[rp.id] = rnd(v[0], v[1]);
        }
      });
    });
    var done = function (n) {
      renderAll();
      setStatus('Randomizer (' + rp.label + '): ' + (targets.length === 1 ? '1 corpo' : targets.length + ' corpi') +
        (n ? (N.Bridge.inHost ? ', in-point spostati in After Effects.' : ', in-point spostati.') : '.'), 'ok');
    };
    if (!inItems.length) { done(0); return; }
    var byIndex = function (idx) { return state.scene.bodies.filter(function (x) { return x.layer.index === idx; })[0]; };
    if (!N.Bridge.inHost) {
      inItems.forEach(function (it) {
        var b = byIndex(it.index), dur = (b.layer.outPoint === undefined ? c.duration : b.layer.outPoint) - (b.layer.inPoint || 0);
        b.layer.inPoint = it.frame / c.frameRate; b.layer.outPoint = b.layer.inPoint + dur;
      });
      done(inItems.length); return;
    }
    N.Bridge.call('Meowton.setInPoints', encodeURIComponent(JSON.stringify({ compId: c.id, items: inItems })))
      .then(function (res) {
        res.forEach(function (it) { var b = byIndex(it.index); if (b) { b.layer.inPoint = it.inPoint; b.layer.outPoint = it.outPoint; } });
        done(res.length);
      })
      .catch(function (e) { setStatus('In Point: ' + e.message, 'error'); });
  }
  $('btnRandClose').addEventListener('click', hideRandomizer);
  $('btnRandCancel').addEventListener('click', hideRandomizer);
  $('btnRandApply').addEventListener('click', applyRandomizer);

  /* ---------- Comp Walls (pulsanti sotto l'anteprima e finestra «Comp Wall Settings», come in Newton 4) ---------- */
  var WALL_LABEL = { bottom: 'Bottom', top: 'Top', left: 'Left', right: 'Right' };
  var wallDraft = null;
  function refreshWallButtons() {
    var g = state.scene ? state.scene.globals : null;
    N.WALL_SIDES.forEach(function (side) {
      var b = $('wall_' + side);
      b.classList.toggle('on', !!(g && g.walls[side]));
      b.disabled = !g;
    });
    $('btnWallSettings').disabled = !g;
  }
  N.WALL_SIDES.forEach(function (side) {
    $('wall_' + side).addEventListener('click', function () {
      if (!state.scene) return;
      dropSimulation();
      commit('Comp Wall ' + WALL_LABEL[side], function () { state.scene.globals.walls[side] = !state.scene.globals.walls[side]; });
      refreshWallButtons(); render();
    });
  });
  var WALL_ROWS = [
    { key: 'friction', label: 'Friction', type: 'number' },
    { key: 'bounciness', label: 'Bounciness', type: 'number' },
    { key: 'infinite', label: 'Infinite Wall', type: 'check' },
    { key: 'oneSided', label: 'One-Sided Wall', type: 'check' },
    { key: 'teleport', label: 'Teleportation Portal', type: 'check' },
    { key: 'destination', label: 'Teleport Destination', type: 'select', options: [{ value: 'loop', label: 'Looping World' }, { value: 'body', label: 'From Body' }] }
  ];
  function renderWallSettings() {
    var t = $('wallTable'), cols = ['all'].concat(N.WALL_SIDES);
    t.innerHTML = '';
    var head = document.createElement('div'); head.className = 'wt-row head';
    head.innerHTML = '<span></span>' + cols.map(function (c) { return '<span>' + (c === 'all' ? 'All' : WALL_LABEL[c]) + '</span>'; }).join('');
    t.appendChild(head);
    WALL_ROWS.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'wt-row';
      var l = document.createElement('span'); l.className = 'l'; l.textContent = r.label; row.appendChild(l);
      var first = wallDraft[N.WALL_SIDES[0]][r.key];
      var same = N.WALL_SIDES.every(function (s2) { return wallDraft[s2][r.key] === first; });
      cols.forEach(function (c) {
        var cur = c === 'all' ? first : wallDraft[c][r.key];
        var set = function (v) {
          (c === 'all' ? N.WALL_SIDES : [c]).forEach(function (s2) { wallDraft[s2][r.key] = v; });
          renderWallSettings();
        };
        var el;
        if (r.type === 'number') {
          el = numField(c === 'all' && !same ? '' : cur, set);
        } else if (r.type === 'check') {
          el = document.createElement('input'); el.type = 'checkbox'; el.checked = !!cur;
          if (c === 'all' && !same) el.indeterminate = true;
          el.addEventListener('change', function () { set(el.checked); });
        } else {
          el = makeDropdown(r.options, cur, set);
        }
        row.appendChild(el);
      });
      t.appendChild(row);
    });
  }
  function showWallSettings() {
    if (!state.scene) { setStatus('Carica prima una comp.'); return; }
    hideMenus();
    wallDraft = JSON.parse(JSON.stringify(state.scene.globals.wallSettings || N.defaultWallSettings()));
    renderWallSettings();
    $('wallDialog').classList.remove('hidden');
  }
  function hideWallSettings() { $('wallDialog').classList.add('hidden'); }
  $('btnWallSettings').addEventListener('click', showWallSettings);
  $('btnWallClose').addEventListener('click', hideWallSettings);
  $('btnWallCancel').addEventListener('click', hideWallSettings);
  $('btnWallReset').addEventListener('click', function () { wallDraft = N.defaultWallSettings(); renderWallSettings(); });
  $('btnWallOk').addEventListener('click', function () {
    var d = wallDraft;
    hideWallSettings();
    dropSimulation();
    commit('Comp Wall Settings', function () { state.scene.globals.wallSettings = d; });
    render();
  });

  /* ---------- Preferenze (Ctrl/⌘ Alt P) ---------- */
  var prefsDraft = null;
  function prefsFields() {
    var f = [
      { section: 'Generale' },
      { key: 'undoLevels', label: 'Livelli di undo', type: 'number', step: 1, min: 1 },
      { key: 'kinematicSwitch', label: 'Kinematic diventa dinamico', type: 'select', options: [
        { value: 'lastKey', label: 'Dopo l\'ultimo keyframe' }, { value: 'inPoint', label: 'All\'in-point del livello' }] },
      { key: 'dormantMode', label: 'Dormant prima della collisione', type: 'select', options: [
        { value: 'zeroGravity', label: 'Senza gravità' }, { value: 'static', label: 'Statico' }] },
      { key: 'pasteColor', label: 'Paste Body Settings incolla anche Color', type: 'check' },
      { key: 'bodyId', label: 'Identificazione corpi (salvataggio automatico)', type: 'select', options: [
        { value: 'layerId', label: 'ID del livello' }, { value: 'index', label: 'Indice del livello' }] },
      { key: 'nullSize', label: 'Null Object Size', type: 'number', step: 1, min: 1, unit: 'px' },
      { key: 'suffix', label: 'Exported Composition Suffix Name', type: 'text' },
      { key: 'autoSaveLocation', label: 'Auto-Save Location', type: 'select', options: [
        { value: 'project', label: 'Next to Project' }, { value: 'meowton', label: 'Cartella «Meowton Settings» (in Documenti)' }, { value: 'custom', label: 'Custom Location' }] },
      { key: 'autoSaveFolder', label: 'Custom Location', type: 'text', gear: function () { chooseAutoSaveFolder(); }, when: function () { return prefsDraft && prefsDraft.autoSaveLocation === 'custom'; } },
      { section: 'Anteprima' },
      { key: 'selColor', label: 'Evidenziazione selezione', type: 'color' },
      { key: 'selWidth', label: 'Spessore contorno selezione', type: 'number', step: 0.5, min: 0.5 },
      { key: 'staticColor', label: 'Evidenziazione corpi Static', type: 'color' }
    ];
    N.JOINT_TYPES.forEach(function (t) { f.push({ key: 'jointColors.' + t.id, label: 'Colore giunto ' + t.label, type: 'color' }); });
    return f.concat([
      { key: 'selJointColor', label: 'Colore giunto selezionato', type: 'color' },
      { key: 'jointWidth', label: 'Spessore giunti', type: 'number', step: 0.5, min: 0.5 },
      { key: 'compBoundsColor', label: 'Colore bordi della comp', type: 'color' }
    ]);
  }
  function renderPrefsForm() {
    buildForm($('prefsForm'), prefsFields(),
      function (k) { return getPath(prefsDraft, k); },
      function (k, v) { setPath(prefsDraft, k, v); renderPrefsForm(); },
      function (k) { return getPath(N.defaultPrefs(), k); });
  }
  function showPrefs() {
    prefsDraft = JSON.parse(JSON.stringify(N.prefs));
    renderPrefsForm();
    $('prefsDialog').classList.remove('hidden');
  }
  function hidePrefs() { $('prefsDialog').classList.add('hidden'); prefsDraft = null; }
  $('btnPrefsClose').addEventListener('click', hidePrefs);
  $('btnPrefsReset').addEventListener('click', function () { prefsDraft = N.defaultPrefs(); renderPrefsForm(); });
  $('btnPrefsOk').addEventListener('click', function () {
    var simChanged = prefsDraft.kinematicSwitch !== N.prefs.kinematicSwitch || prefsDraft.dormantMode !== N.prefs.dormantMode;
    N.prefs = prefsDraft; N.savePrefs(); hidePrefs();
    var max = Math.max(1, Math.round(N.prefs.undoLevels)) + 1;
    while (state.history.length > max) { state.history.shift(); state.hpos--; }
    if (state.hpos < 0) state.hpos = 0;
    if (simChanged) dropSimulation();
    renderJointButtons(); renderAll();
    setStatus('Preferenze salvate.', 'ok');
  });

  /* ---------- Guida e scorciatoie (Alt . · F1 / ⌘ ?) ---------- */
  function showHelp(which) {
    var groups = [
      ['Strumenti dell\'anteprima', [
        ['V', 'Selection: seleziona e sposta i corpi'],
        ['H · barra spaziatrice (tenuta) · tasto centrale', 'Hand: sposta la vista'],
        ['Y', 'Anchor: punti di aggancio dei giunti e ancora dei corpi AEmatic selezionati'],
        ['G', 'Gravity: trascina per impostare la gravità'],
        ['P', 'Velocity: trascina per impostare la velocità dei corpi selezionati'],
        ['Alt clic (Velocity)', 'Seleziona un corpo'],
        ['Rotella del mouse', 'Zoom'],
        ['Z', 'Ripristina pan e zoom']]],
      ['Riproduzione', [
        ['0', 'Play / pausa (simula se serve)'],
        ['Home · Invio (tastierino)', 'Restart'],
        ['1 · Pag giù', 'Step: un frame avanti'],
        ['2', 'Loop']]],
      ['Selezione', [
        ['Shift clic', 'Selezione ordinata (conta per i giunti)'],
        ['C', 'Corpi dello stesso colore'],
        ['L', 'Corpi con la stessa etichetta'],
        ['Q', 'Corpi dello stesso gruppo di collisione'],
        ['T', 'Corpi dello stesso tipo'],
        ['I', 'Inverti selezione'],
        ['W', 'Giunti dei corpi selezionati'],
        ['F', 'Giunti dello stesso tipo']]],
      ['Tipo dei corpi selezionati', [
        ['S · K · D', 'Static · Kinematic · Dynamic'],
        ['A · M · E · R', 'Dormant · AEmatic · Dead · Triggermatic']]],
      ['Spostare e ruotare i corpi', [
        ['Frecce', 'Sposta di 1 pixel'],
        ['Shift frecce', 'Sposta di 10 pixel'],
        ['+ / −', 'Ruota di 1 grado'],
        ['Shift + / −', 'Ruota di 10 gradi']]],
      ['Giunti e ancore', [
        ['Pulsanti Add Joint', 'Crea un giunto tra i corpi selezionati'],
        ['Alt clic su Distance', 'Distanza più corta'],
        ['Alt Shift clic su Distance', 'Distanza più corta sulla linea tra i corpi'],
        [CTRL + ' Alt clic su Distance', 'Un giunto tra ogni coppia di corpi'],
        [CTRL + ' Alt Shift clic su Distance', 'Triangolazione'],
        [CTRL + ' (Anchor)', 'Aggancia al vertice del contorno più vicino'],
        ['Alt (Anchor)', 'Sposta insieme i punti di aggancio selezionati'],
        ['X', 'Ancora AEmatic al centro di massa'],
        ['Alt W', 'Rimuovi i giunti dei corpi selezionati'],
        ['Shift (Gravity)', 'Solo orizzontale o verticale']]],
      ['Pannelli', [
        ['Alt 1 … Alt 8', 'Mostra/nascondi Bodies, Joints, Global Properties, Body Properties, Joint Properties, Export, Info, Actions History'],
        ['Alt 0', 'Ripristina il layout'],
        [CTRL + ' Alt 1', 'Mostra/nascondi tutti i pannelli']]],
      ['File, Edit, Help', [
        ['Alt O · Alt S', 'Load Settings · Save Settings'],
        [IS_MAC ? 'Alt Z · Alt Shift Z' : 'Ctrl Z · Ctrl Y', 'Annulla · Ripeti'],
        [CTRL + ' Alt P', 'Preferenze'],
        [CTRL + ' Alt Shift R', 'Randomizer'],
        [CTRL + ' Alt W / X', 'Spessore della forma aperta selezionata +1 / −1'],
        ['Spazio (premuto e rilasciato)', 'Start / Pause, come 0'],
        ['Alt H', 'Hide: nasconde i corpi selezionati'],
        ['Alt U', 'Unhide: mostra tutti i corpi'],
        ['Alt .', 'Scorciatoie da tastiera'],
        [IS_MAC ? '⌘ ?' : 'F1', 'Guida'],
        ['Trascina un valore in orizzontale', 'Modifica il valore (Shift = ×10)'],
        ['Clic destro nell\'anteprima', 'Menu contestuale']]]
    ];
    var keysHtml = groups.map(function (g) {
      return '<h4>' + g[0] + '</h4><table>' + g[1].map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
    }).join('');
    var guideHtml = [
      '<h4>Flusso di lavoro</h4><table>',
      '<tr><td>1. Carica comp</td><td>Legge i livelli selezionati della comp attiva (o tutti, se non ne selezioni).</td></tr>',
      '<tr><td>2. Bodies</td><td>Seleziona i corpi e impostane tipo e proprietà in Body Properties.</td></tr>',
      '<tr><td>3. Joints</td><td>Seleziona i corpi (Shift+clic per l\'ordine) e premi un pulsante Add Joint.</td></tr>',
      '<tr><td>4. Global Properties</td><td>Gravità, muri della comp, precisione.</td></tr>',
      '<tr><td>5. Play (0)</td><td>Simula e riproduce l\'anteprima.</td></tr>',
      '<tr><td>6. Export → Render</td><td>Scrive i keyframe di posizione e rotazione nell\'intervallo scelto.</td></tr></table>',
      '<h4>Tipi di corpo</h4><table>',
      '<tr><td>Dynamic</td><td>Simulato completamente.</td></tr>',
      '<tr><td>Static</td><td>Fermo; gli altri ci sbattono contro.</td></tr>',
      '<tr><td>Dormant</td><td>Fermo finché un altro corpo non lo tocca (senza gravità o statico: Preferenze).</td></tr>',
      '<tr><td>Kinematic</td><td>Segue l\'animazione di After Effects, poi diventa dinamico (dopo l\'ultimo keyframe o all\'in-point: Preferenze).</td></tr>',
      '<tr><td>AEmatic</td><td>Animato in After Effects ma influenzato dalla fisica: è legato al suo percorso da una connessione con ancora, Tension e Damping.</td></tr>',
      '<tr><td>Dead</td><td>Ignorato dalla simulazione.</td></tr></table>'
    ].join('');
    $('helpTitle').textContent = which === 'guide' ? 'Guida' : 'Scorciatoie da tastiera';
    $('helpBody').innerHTML = which === 'guide' ? guideHtml : keysHtml;
    $('helpDialog').classList.remove('hidden');
  }
  function hideHelp() { $('helpDialog').classList.add('hidden'); }

  /* ---------- Tastiera ---------- */
  /* Cattura della tastiera. After Effects tiene per sé frecce, +, −, Home, Pag giù e altri tasti,
     a meno che nel pannello non sia attivo un campo di testo: per questo, quando si clicca fuori dai campi,
     il focus va a un campo invisibile e le scorciatoie arrivano tutte al pannello. */
  var keyCatcher = $('keyCatcher');
  function catchKeys() {
    var a = document.activeElement;
    if (a && a !== keyCatcher && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    keyCatcher.focus({ preventScroll: true });
  }
  document.addEventListener('mouseup', function (e) {
    var t = e.target;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
    setTimeout(catchKeys, 0);
  });
  window.addEventListener('focus', function () { setTimeout(catchKeys, 0); });
  keyCatcher.addEventListener('input', function () { keyCatcher.value = ''; });
  // se il focus si perde (finestra chiusa, Esc, campo disattivato) il pannello lo riprende
  document.addEventListener('focusout', function () {
    setTimeout(function () { var a = document.activeElement; if (!a || a === document.body) catchKeys(); }, 0);
  });
  document.addEventListener('change', function (e) { if (e.target.tagName === 'INPUT' && e.target !== keyCatcher) setTimeout(function () { e.target.blur(); catchKeys(); }, 0); });

  /* Su macOS, con un campo di testo attivo, Opzione+tasto non genera "keydown" (diventa un carattere speciale, es. Alt Z → ∑):
     arriva solo il "keyup" con il codice del tasto. Per queste combinazioni la scorciatoia si esegue al rilascio. */
  var downCodes = new Set();
  document.addEventListener('keydown', function (e) { downCodes.add(e.code); }, true);
  document.addEventListener('keyup', function (e) {
    var had = downCodes.has(e.code);
    downCodes.delete(e.code);
    if (had || !e.altKey || e.target !== keyCatcher || /^(Alt|Shift|Control|Meta)/.test(e.code)) return;
    handleKey({
      code: e.code, key: e.key, altKey: true, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
      target: keyCatcher, preventDefault: function () { }
    });
  });

  // CEP su macOS a volte consegna due volte la stessa pressione (succede con ⌘): i doppioni entro 100 ms si ignorano
  var lastSig = '', lastTime = 0;
  document.addEventListener('keydown', function (e) {
    var sig = e.code + (e.altKey ? 'a' : '') + (e.shiftKey ? 's' : '') + (e.metaKey ? 'm' : '') + (e.ctrlKey ? 'c' : '');
    var now = performance.now();
    var combo = e.target === keyCatcher && e.code && (e.metaKey || e.ctrlKey || e.altKey);
    if (combo && !e.repeat && sig === lastSig && now - lastTime < 100) { e.preventDefault(); return; }
    lastSig = sig; lastTime = now;
    handleKey(e);
  });
  function handleKey(e) {
    var typing = e.target !== keyCatcher && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');
    if (e.target === keyCatcher && e.key.length === 1 && !e.metaKey && !e.ctrlKey) e.preventDefault(); // non scrive nel campo invisibile
    var ctrl = IS_MAC ? e.metaKey : e.ctrlKey;

    // Undo / Redo (Mac: Alt Z / Alt Shift Z · Windows: Ctrl Z / Ctrl Y)
    if (e.code === 'KeyZ' && (IS_MAC ? (e.altKey && !e.metaKey) : (e.ctrlKey && !e.altKey))) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (!IS_MAC && e.ctrlKey && !e.altKey && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
    // Help
    if (e.altKey && !ctrl && e.code === 'Period') { e.preventDefault(); showHelp('keys'); return; }
    if ((!IS_MAC && e.key === 'F1') || (IS_MAC && e.metaKey && (e.key === '?' || (e.shiftKey && e.code === 'Slash')))) { e.preventDefault(); showHelp('guide'); return; }
    if (e.key === 'Escape') { closeDropdown(); hideHelp(); hidePrefs(); hideRandomizer(); hideWallSettings(); hideValueDialog(); hideDebug(); hideGrenade(); hideSamples(); hideMenus(); return; }
    // Preferenze, pannelli, file
    if (ctrl && e.altKey && e.code === 'KeyP') { e.preventDefault(); showPrefs(); return; }
    if (ctrl && e.altKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); showRandomizer(); return; }
    // Ctrl/⌘ Alt W / X: spessore della forma aperta selezionata (+1 / −1 px)
    if (ctrl && e.altKey && !e.shiftKey && (e.code === 'KeyW' || e.code === 'KeyX') && state.scene) {
      e.preventDefault();
      var openSel = selectedBodies().filter(function (b) { return b.layer.paths && b.layer.paths.some(function (p) { return !p.closed; }); });
      if (!openSel.length) { setStatus('Seleziona un corpo con una forma aperta.'); return; }
      var d = e.code === 'KeyW' ? 1 : -1;
      dropSimulation();
      commit('Line width', function () { openSel.forEach(function (b) {
        var cur = b.props.lineWidth || Math.max.apply(null, b.layer.paths.map(function (p) { return p.stroke || 4; }));
        b.props.lineWidth = Math.max(1, cur + d);
      }); });
      renderBodyForm(); render();
      setStatus('Spessore della forma aperta: ' + openSel[0].props.lineWidth + ' px.');
      return;
    }
    // Exit di Newton: in un pannello CEP su macOS la chiusura via codice (closeExtension) può lasciare la finestra
    // invisibile alla riapertura, quindi il pannello si chiude con il pulsante della finestra o da Finestra → Estensioni.
    if (ctrl && e.altKey && e.code === 'KeyQ') { e.preventDefault(); setStatus('Per chiudere Meowton usa il pulsante di chiusura della finestra o Finestra → Estensioni → Meowton.'); return; }
    if (ctrl && e.altKey && e.code === 'Digit1') { e.preventDefault(); toggleAllPanels(); return; }
    if (e.altKey && !ctrl && /^Digit[0-8]$/.test(e.code)) {
      e.preventDefault();
      var n = +e.code.slice(5);
      if (n === 0) resetLayout(); else togglePanel(n);
      return;
    }
    if (e.altKey && !ctrl && e.code === 'KeyO') { e.preventDefault(); loadSettingsFile(); return; }
    if (e.altKey && !ctrl && e.code === 'KeyS') { e.preventDefault(); saveSettingsFile(); return; }
    if (typing || !state.scene) return;
    if (e.altKey && !ctrl && e.code === 'KeyW') { e.preventDefault(); removeJointsOfSelectedBodies(); return; }
    if (e.altKey && !ctrl && e.code === 'KeyH') { e.preventDefault(); hideSelected(); return; }
    if (e.altKey && !ctrl && e.code === 'KeyU') { e.preventDefault(); unhideAll(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.spaceTool === null) { state.spaceTool = state.tool; state.spaceDown = Date.now(); state.spacePanned = false; setTool('hand'); }
      return;
    }
    // Scene Snapshots: Canc / Backspace elimina la snapshot selezionata
    if ((e.key === 'Delete' || e.key === 'Backspace') && snapFocus && snapSel >= 0) { e.preventDefault(); deleteSnap(snapSel); return; }

    var big = e.shiftKey ? 10 : 1;
    switch (e.code) {
      case 'ArrowLeft': e.preventDefault(); nudge(-big, 0, 0); return;
      case 'ArrowRight': e.preventDefault(); nudge(big, 0, 0); return;
      case 'ArrowUp': e.preventDefault(); nudge(0, -big, 0); return;
      case 'ArrowDown': e.preventDefault(); nudge(0, big, 0); return;
      case 'NumpadAdd': e.preventDefault(); nudge(0, 0, big); return;
      case 'NumpadSubtract': e.preventDefault(); nudge(0, 0, -big); return;
      case 'Home': case 'NumpadEnter': e.preventDefault(); restart(); return;
      case 'PageDown': e.preventDefault(); step(); return;
      case 'Digit0': case 'Numpad0': e.preventDefault(); togglePlay(); return;
      case 'Digit1': case 'Numpad1': e.preventDefault(); step(); return;
      case 'Digit2': case 'Numpad2': e.preventDefault(); toggleLoop(); return;
      case 'KeyV': setTool('select'); return;
      case 'KeyH': setTool('hand'); return;
      case 'KeyY': setTool('anchor'); return;
      case 'KeyG': setTool('gravity'); return;
      case 'KeyP': setTool('velocity'); return;
      case 'KeyZ': preview.resetView(); refreshControls(); render(); return;
      case 'KeyC': selectSame('color'); return;
      case 'KeyL': selectSame('label'); return;
      case 'KeyQ': selectSame('group'); return;
      case 'KeyT': selectSame('type'); return;
      case 'KeyI': invertSelection(); return;
      case 'KeyW': selectJointsOfBodies(); return;
      case 'KeyF': selectJointsSameType(); return;
      case 'KeyX': aematicAnchorToCenter(); return;
      // tipo dei corpi selezionati (come in Newton)
      case 'KeyS': setTypeOfSelected('static'); return;
      case 'KeyK': setTypeOfSelected('kinematic'); return;
      case 'KeyD': setTypeOfSelected('dynamic'); return;
      case 'KeyA': setTypeOfSelected('dormant'); return;
      case 'KeyM': setTypeOfSelected('aematic'); return;
      case 'KeyE': setTypeOfSelected('dead'); return;
      case 'KeyR': setTypeOfSelected('triggermatic'); return;
    }
    // + e − della tastiera principale (con o senza Shift, su qualsiasi layout)
    if (e.key === '+' || e.key === '=' || e.key === '*') { e.preventDefault(); nudge(0, 0, big); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); nudge(0, 0, -big); }
  }

  document.addEventListener('keyup', function (e) {
    if (e.code === 'Space' && state.spaceTool !== null) {
      setTool(state.spaceTool); state.spaceTool = null;
      // come Newton: premere e rilasciare la barra spaziatrice avvia o mette in pausa; tenerla premuta dà la mano
      if (!state.spacePanned && Date.now() - state.spaceDown < 250 && state.scene) togglePlay();
    }
  });

  /* ---------- Pulsanti ---------- */
  $('btnLoad').addEventListener('click', function () { loadComp(); });
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnStep').addEventListener('click', step);
  $('btnRestart').addEventListener('click', restart);
  $('btnLoop').addEventListener('click', toggleLoop);
  $('btnBake').addEventListener('click', bake);
  $('btnUndo').addEventListener('click', undo);
  $('btnRedo').addEventListener('click', redo);
  $('btnHelp').addEventListener('click', function () { showHelp('keys'); });
  $('btnHelpClose').addEventListener('click', hideHelp);
  $('helpDialog').addEventListener('click', function (e) { if (e.target === $('helpDialog')) hideHelp(); });
  $('btnFit').addEventListener('click', function () { preview.resetView(); refreshControls(); render(); });
  $('btnZoomIn').addEventListener('click', function () { preview.setZoom(preview.zoom * 1.25); refreshControls(); render(); });
  $('btnZoomOut').addEventListener('click', function () { preview.setZoom(preview.zoom / 1.25); refreshControls(); render(); });
  $('zoomSlider').addEventListener('input', function (e) { preview.setZoom(Math.pow(2, +e.target.value)); $('zoomLabel').textContent = Math.round(preview.zoom * 100) + '%'; render(); });
  $('btnRemoveJoint').addEventListener('click', removeSelectedJoints);
  $('btnReset').addEventListener('click', function () {
    commit('Ripristina valori predefiniti', function () { N.resetSettings(state.scene); });
    state.jsel.clear(); renderAll();
  });
  $('timeline').addEventListener('input', function (e) { var f = +e.target.value; stop(); state.frame = f; refreshControls(); render(); });
  document.querySelectorAll('#tools button').forEach(function (b) { b.addEventListener('click', function () { setTool(b.dataset.tool); }); });

  window.addEventListener('resize', function () { preview.resize(); render(); });

  /* ---------- Diagnostica (Help → Diagnostica…): versioni, ambiente, autotest, registro, report ---------- */
  var hostInfo = null, lastTests = null;
  function checkHost() {
    if (!N.Bridge.inHost) return Promise.resolve(null);
    return N.Bridge.call('Meowton.ping').then(function (info) {
      hostInfo = info;
      if (info.version !== N.VERSION) {
        N.log('error', 'versioni', 'host.jsx è della versione ' + info.version + ', il pannello della ' + N.VERSION + ': chiudi e riapri il pannello.');
      }
      return info;
    }, function (e) {
      hostInfo = { error: e.message };
      N.log('error', 'versioni', 'host.jsx non risponde (versione precedente alla 0.5?): chiudi e riapri il pannello. ' + e.message);
      return null;
    });
  }
  function versionProblems() {
    var bad = N.Debug.versions().filter(function (v) { return !v.ok; }).map(function (v) { return v.name + ' ' + v.version; });
    if (hostInfo && hostInfo.version && hostInfo.version !== N.VERSION) bad.push('host.jsx ' + hostInfo.version);
    if (hostInfo && hostInfo.error) bad.push('host.jsx non risponde');
    return bad;
  }
  function envRows() {
    var rows = [['Pannello', 'Meowton ' + N.VERSION], ['Ambiente', N.Bridge.inHost ? 'dentro After Effects (CEP)' : 'browser (scena demo)'],
      ['Browser del pannello', navigator.userAgent.replace(/^.*?(Chrome\/[\d.]+).*$/, '$1')], ['Motore fisico', N.P ? N.engineName + (N.engineError ? ' — motore C++ non partito: ' + N.engineError : '') : 'NON CARICATO']];
    if (hostInfo && !hostInfo.error) rows.push(['After Effects', hostInfo.ae + ' (build ' + hostInfo.build + ')'], ['Sistema', hostInfo.os], ['Progetto', hostInfo.project], ['Comp attiva', hostInfo.activeComp]);
    if (state.scene) {
      var sc = state.scene, c = sc.comp;
      rows.push(['Scena caricata', c.name + ' · ' + c.width + '×' + c.height + ' · ' + c.frameRate + ' fps · ' + sc.bodies.length + ' corpi · ' + sc.joints.length + ' giunti']);
      rows.push(['Simulazione', state.rec ? state.rec.frameCount + ' frame in ' + state.simMs + ' ms' : 'non calcolata']);
    }
    rows.push(['Modalità debug', N.Debug.isEnabled() ? 'attiva' : 'spenta']);
    return rows;
  }
  function renderDebug() {
    $('dbgVersions').innerHTML = N.Debug.versions().concat(hostInfo ? [{ name: 'host.jsx', version: hostInfo.version || ('errore: ' + hostInfo.error), ok: hostInfo.version === N.VERSION }]
      : [{ name: 'host.jsx', version: N.Bridge.inHost ? 'in verifica…' : 'non usato fuori da After Effects', ok: !N.Bridge.inHost }])
      .map(function (v) { return '<div class="dbg-row"><span>' + esc(v.name) + '</span><span>' + esc(v.version) + '</span><span class="' + (v.ok ? 'ok">✓' : 'ko">✕') + '</span></div>'; }).join('');
    $('dbgEnv').innerHTML = envRows().map(function (r) { return '<div class="dbg-row"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span><span></span></div>'; }).join('');
    if (lastTests) $('dbgTests').innerHTML = lastTests.map(function (t) {
      return '<div class="dbg-row"><span>' + esc(t.name) + '</span><span>' + esc(t.detail) + ' · ' + t.ms + ' ms</span><span class="' + (t.ok ? 'ok">✓' : 'ko">✕') + '</span></div>';
    }).join('');
    $('dbgMode').checked = N.Debug.isEnabled();
    renderDebugLog();
  }
  function renderDebugLog() {
    var only = $('dbgOnlyErrors').checked, el = $('dbgLog');
    var list = N.Debug.entries().filter(function (e) { return !only || e.level === 'error' || e.level === 'warn'; }).slice(-300);
    el.innerHTML = list.length ? list.map(function (e) {
      return '<div class="' + e.level + '">' + e.t + '  ' + e.level.toUpperCase() + '  [' + esc(e.source) + '] ' + esc(e.msg) + '</div>';
    }).join('') : '<span class="hint flat">Registro vuoto.</span>';
    el.scrollTop = el.scrollHeight;
  }
  function updateDebugBadge() {
    var n = N.Debug.errorCount(), b = $('btnDebug');
    b.classList.toggle('hidden', !n);
    b.textContent = '⚠ ' + n;
  }
  function debugReport() {
    var lines = ['Meowton — report di diagnostica', 'Data: ' + new Date().toString(), ''];
    lines.push('== Versioni');
    N.Debug.versions().forEach(function (v) { lines.push((v.ok ? 'ok  ' : 'NO  ') + v.name + ' ' + v.version); });
    if (hostInfo) lines.push((hostInfo.version === N.VERSION ? 'ok  ' : 'NO  ') + 'host.jsx ' + (hostInfo.version || hostInfo.error));
    lines.push('', '== Ambiente');
    envRows().forEach(function (r) { lines.push(r[0] + ': ' + r[1]); });
    if (state.scene) {
      var g = state.scene.globals;
      lines.push('', '== Impostazioni globali', JSON.stringify(g));
    }
    if (lastTests) { lines.push('', '== Autotest'); lastTests.forEach(function (t) { lines.push((t.ok ? 'ok  ' : 'NO  ') + t.name + ' — ' + t.detail); }); }
    lines.push('', '== Registro');
    N.Debug.entries().forEach(function (e) { lines.push(e.t + ' ' + e.level.toUpperCase() + ' [' + e.source + '] ' + e.msg); });
    return lines.join('\n');
  }
  function showDebug() {
    hideMenus();
    renderDebug();
    $('debugDialog').classList.remove('hidden');
    if (N.Bridge.inHost) checkHost().then(renderDebug);
  }
  function hideDebug() { $('debugDialog').classList.add('hidden'); }
  N.Debug.onLog(function () { updateDebugBadge(); if (!$('debugDialog').classList.contains('hidden')) renderDebugLog(); });
  $('btnDebug').addEventListener('click', showDebug);
  $('btnDebugClose').addEventListener('click', hideDebug);
  $('dbgOnlyErrors').addEventListener('change', renderDebugLog);
  $('dbgMode').addEventListener('change', function () { N.Debug.setEnabled($('dbgMode').checked); renderDebug(); });
  $('btnDbgClear').addEventListener('click', function () { N.Debug.clear(); renderDebug(); });
  $('btnDbgTest').addEventListener('click', function () {
    $('btnDbgTest').disabled = true;
    $('dbgTests').textContent = 'Autotest in corso…';
    N.Debug.selfTest().then(function (res) {
      lastTests = res;
      var bad = res.filter(function (t) { return !t.ok; }).length;
      setStatus(bad ? 'Autotest: ' + bad + ' prove non superate (vedi Diagnostica).' : 'Autotest: tutte le ' + res.length + ' prove superate.', bad ? 'error' : 'ok');
      $('btnDbgTest').disabled = false;
      renderDebug();
    });
  });
  $('btnDbgCopy').addEventListener('click', function () {
    var ta = document.createElement('textarea');
    ta.value = debugReport(); document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { }
    ta.remove();
    setStatus(ok ? 'Report copiato negli appunti.' : 'Copia non riuscita: usa «Salva report…».', ok ? 'ok' : 'error');
  });
  $('btnDbgSave').addEventListener('click', function () {
    var text = debugReport(), name = 'Meowton_diagnostica_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.txt';
    if (!N.Bridge.inHost) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      a.download = name; a.click();
      setStatus('Report salvato (download).', 'ok');
      return;
    }
    N.Bridge.call('Meowton.saveReport', encodeURIComponent(text), name)
      .then(function (path) { if (path) setStatus('Report salvato: ' + path, 'ok'); })
      .catch(function (e) { setStatus(e.message, 'error'); });
  });

  renderJointButtons();
  renderSettingsPanel();
  loadLayout();
  preview.resize();
  setTool('select');
  renderAll();
  if (!N.Bridge.inHost) setStatus('Aperto fuori da After Effects: «Carica comp» usa una scena demo.');
  // Controllo all'avvio: tutti i file del pannello e host.jsx devono essere della stessa versione
  checkHost().then(function () {
    var bad = versionProblems();
    if (bad.length) {
      N.log('error', 'versioni', 'File di versioni diverse: ' + bad.join(', '));
      setStatus('Attenzione: file di versioni diverse (' + bad.join(', ') + '). Chiudi e riapri il pannello; se resta, apri Help → Diagnostica.', 'error');
    } else N.log('info', 'versioni', 'Tutti i file sono della versione ' + N.VERSION);
    updateDebugBadge();
  });

})(window.Meowton = window.Meowton || {});
