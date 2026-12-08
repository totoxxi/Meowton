/* Meowton — adattatore del motore fisico.
   Dà a simulator.js la stessa interfaccia di planck.js, ma sopra il motore C++ (Box2D 2.4.1 in WebAssembly).
   Se il WebAssembly non si carica (per esempio in una versione molto vecchia di After Effects) si usa planck.js, come prima.
   N.P è il motore attivo; N.engineName dice quale: «Box2D C++ (WebAssembly)» oppure «planck.js (JavaScript)». */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['engine.js'] = '0.7.0';   // controllato dalla Diagnostica

  N.P = window.planck;                  // motore di riserva (JavaScript), sempre pronto
  N.engineName = 'planck.js (JavaScript)';
  N.engineError = null;

  function build(M) {
    /* ---------- Vettore ---------- */
    function Vec2(x, y) { return new Vec(x, y); }
    function Vec(x, y) { this.x = x || 0; this.y = y || 0; }
    Vec.prototype.clone = function () { return new Vec(this.x, this.y); };
    Vec2.distance = function (a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); };

    /* ---------- Forme (solo la descrizione: le crea Body.createFixture) ---------- */
    function Shape(o) { for (var k in o) this[k] = o[k]; }
    Shape.prototype.computeMass = null;   // lo imposta Fixture.getShape()
    function Box(hx, hy, c, a) { return new Shape({ t: 'box', hx: hx, hy: hy, cx: c ? c.x : 0, cy: c ? c.y : 0, a: a || 0 }); }
    function Circle(c, r) {
      if (typeof c === 'number') { r = c; c = null; }
      return new Shape({ t: 'circle', cx: c ? c.x : 0, cy: c ? c.y : 0, r: r });
    }
    function Polygon(pts) { return new Shape({ t: 'poly', pts: pts }); }

    /* ---------- Impostazioni globali ---------- */
    var Settings = {};
    Object.defineProperty(Settings, 'linearSlop', { get: function () { return M.getLinearSlop(); }, set: function (v) { M.setLinearSlop(v); } });

    /* ---------- Giunti: la funzione descrive il giunto, lo crea World.createJoint ---------- */
    function J(type, def, args) { return { _joint: type, def: def || {}, args: args }; }
    function DistanceJoint(def, a, b, pa, pb) { return J('distance', def, [a, b, pa, pb]); }
    function RevoluteJoint(def, a, b, pt) { return J('revolute', def, [a, b, pt]); }
    function PrismaticJoint(def, a, b, pt, ax) { return J('prismatic', def, [a, b, pt, ax]); }
    function WheelJoint(def, a, b, pt, ax) { return J('wheel', def, [a, b, pt, ax]); }
    function WeldJoint(def, a, b, pt) { return J('weld', def, [a, b, pt]); }
    function MouseJoint(def, a, b, target) { return J('mouse', def, [a, b, target]); }

    function Joint(world, h, hz, damp) { this._w = world; this.h = h; this._hz = hz; this._d = damp; }
    Joint.prototype.setTarget = function (p) { M.mouseSetTarget(this.h, p.x, p.y); };
    Joint.prototype.setFrequency = function (hz) { this._hz = hz; M.mouseSetSpring(this.h, this._hz, this._d); };
    Joint.prototype.setDampingRatio = function (d) { this._d = d; M.mouseSetSpring(this.h, this._hz, this._d); };

    /* ---------- Forma fisica (fixture) ---------- */
    function Fixture(world, h, shape) { this._w = world; this.h = h; this._shape = shape; this._ud = null; }
    Fixture.prototype.getBody = function () { return this._w._bodies[M.fixtureBody(this.h)]; };
    Fixture.prototype.getNext = function () { var n = M.fixtureNext(this.h); return n ? this._w._fix[n] : null; };
    Fixture.prototype.isSensor = function () { return M.fixtureIsSensor(this.h); };
    Fixture.prototype.getUserData = function () { return this._ud; };
    Fixture.prototype.setUserData = function (u) { this._ud = u; };
    Fixture.prototype.setDensity = function (v) { M.fixtureSetDensity(this.h, v); };
    Fixture.prototype.setFriction = function (v) { M.fixtureSetFriction(this.h, v); };
    Fixture.prototype.setRestitution = function (v) { M.fixtureSetRestitution(this.h, v); };
    Fixture.prototype.getAABB = function () {
      var h = this.h;
      return { lowerBound: { x: M.fixtureAABB(h, 0), y: M.fixtureAABB(h, 1) }, upperBound: { x: M.fixtureAABB(h, 2), y: M.fixtureAABB(h, 3) } };
    };
    Fixture.prototype.getShape = function () {
      var h = this.h;
      return { computeMass: function (md, density) { md.mass = M.fixtureArea(h) * (density === undefined ? 1 : density); } };
    };

    /* ---------- Corpo ---------- */
    var TYPES = ['static', 'kinematic', 'dynamic'];
    function Body(world, h) { this._w = world; this.h = h; this._ud = null; }
    var B = Body.prototype;
    B.getUserData = function () { return this._ud; };
    B.setUserData = function (u) { this._ud = u; };
    B.getPosition = function () { return new Vec(M.bodyX(this.h), M.bodyY(this.h)); };
    B.getAngle = function () { return M.bodyAngle(this.h); };
    B.getWorldCenter = function () { return new Vec(M.bodyWCX(this.h), M.bodyWCY(this.h)); };
    B.getLinearVelocity = function () { return new Vec(M.bodyVX(this.h), M.bodyVY(this.h)); };
    B.getAngularVelocity = function () { return M.bodyW(this.h); };
    B.getMass = function () { return M.bodyMass(this.h); };
    B.getInertia = function () { return M.bodyInertia(this.h); };
    B.getGravityScale = function () { return M.bodyGravityScale(this.h); };
    B.getType = function () { return TYPES[M.bodyType(this.h)]; };
    B.isStatic = function () { return M.bodyType(this.h) === 0; };
    B.isActive = function () { return M.bodyActive(this.h); };
    B.getLinearVelocityFromWorldPoint = function (p) {
      var c = this.getWorldCenter(), v = this.getLinearVelocity(), w = this.getAngularVelocity();
      return new Vec(v.x - w * (p.y - c.y), v.y + w * (p.x - c.x));
    };
    B.setTransform = function (p, a) { M.bodySetTransform(this.h, p.x, p.y, a); };
    B.setLinearVelocity = function (v) { M.bodySetLinVel(this.h, v.x, v.y); };
    B.setAngularVelocity = function (w) { M.bodySetAngVel(this.h, w); };
    B.setAwake = function (a) { M.bodySetAwake(this.h, !!a); };
    B.setActive = function (a) { M.bodySetActive(this.h, !!a); };
    B.setType = function (t) { M.bodySetType(this.h, TYPES.indexOf(t)); };
    B.setGravityScale = function (g) { M.bodySetGravityScale(this.h, g); };
    B.setLinearDamping = function (d) { M.bodySetLinDamp(this.h, d); };
    B.setAngularDamping = function (d) { M.bodySetAngDamp(this.h, d); };
    B.setFixedRotation = function (f) { M.bodySetFixedRotation(this.h, !!f); };
    B.resetMassData = function () { M.bodyResetMass(this.h); };
    B.applyForce = function (f, p, wake) { M.bodyApplyForce(this.h, f.x, f.y, p.x, p.y, wake !== false); };
    B.applyForceToCenter = function (f, wake) { M.bodyApplyForceCenter(this.h, f.x, f.y, wake !== false); };
    B.applyTorque = function (t, wake) { M.bodyApplyTorque(this.h, t, wake !== false); };
    B.applyLinearImpulse = function (i, p, wake) { M.bodyApplyImpulse(this.h, i.x, i.y, p.x, p.y, wake !== false); };
    B.getFixtureList = function () { var f = M.bodyFirstFixture(this.h); return f ? this._w._fix[f] : null; };
    B.createFixture = function (shape, def) {
      def = typeof def === 'number' ? { density: def } : (def || {});
      var d = def.density === undefined ? 0 : def.density, fr = def.friction === undefined ? 0.2 : def.friction;
      var re = def.restitution || 0, sn = !!def.isSensor;
      var cat = def.filterCategoryBits === undefined ? 1 : def.filterCategoryBits, mask = def.filterMaskBits === undefined ? 0xFFFF : def.filterMaskBits;
      var h;
      if (shape.t === 'box') h = M.bodyAddBox(this.h, shape.hx, shape.hy, shape.cx, shape.cy, shape.a, d, fr, re, sn, cat, mask);
      else if (shape.t === 'circle') h = M.bodyAddCircle(this.h, shape.cx, shape.cy, shape.r, d, fr, re, sn, cat, mask);
      else {
        var c = []; for (var i = 0; i < shape.pts.length; i++) c.push(shape.pts[i].x, shape.pts[i].y);
        h = M.bodyAddPolygon(this.h, c, d, fr, re, sn, cat, mask);
      }
      if (!h) throw new Error('forma troppo piccola o non valida');
      var f = new Fixture(this._w, h, shape);
      this._w._fix[h] = f;
      return f;
    };

    /* ---------- Contatto ---------- */
    function Contact(world, h) { this._w = world; this.h = h; }
    Contact.prototype.getFixtureA = function () { return this._w._fix[M.contactFixtureA(this.h)]; };
    Contact.prototype.getFixtureB = function () { return this._w._fix[M.contactFixtureB(this.h)]; };
    Contact.prototype.setEnabled = function (e) { M.contactSetEnabled(this.h, !!e); };
    Contact.prototype.isTouching = function () { return M.contactIsTouching(this.h); };
    Contact.prototype.getNext = function () { var n = M.contactNext(this.h); return n ? new Contact(this._w, n) : null; };

    /* ---------- Mondo ---------- */
    function World(opts) {
      var g = (opts && opts.gravity) || new Vec(0, 0);
      var w = { h: M.worldCreate(g.x, g.y), _bodies: {}, _fix: {}, _on: { 'begin-contact': [], 'end-contact': [], 'pre-solve': [] } };
      w.createBody = function (def) {
        def = def || {};
        var p = def.position || { x: 0, y: 0 };
        var t = Math.max(0, TYPES.indexOf(def.type || 'static'));
        var h = M.bodyCreate(w.h, t, p.x, p.y, def.angle || 0, def.linearDamping || 0, def.angularDamping || 0,
          def.gravityScale === undefined ? 1 : def.gravityScale, !!def.fixedRotation);
        var b = new Body(w, h); w._bodies[h] = b; return b;
      };
      w.createDynamicBody = function (p) { return w.createBody({ type: 'dynamic', position: p }); };
      w.createJoint = function (d) {
        var a = d.args, def = d.def, h, hz = +def.frequencyHz || 0, damp = def.dampingRatio === undefined ? 0 : +def.dampingRatio, col = !!def.collideConnected;
        switch (d._joint) {
          case 'distance':
            var len = def.length !== undefined ? def.length : Vec2.distance(a[2], a[3]);
            h = M.jointDistance(w.h, a[0].h, a[1].h, a[2].x, a[2].y, a[3].x, a[3].y, hz, damp, len, col); break;
          case 'revolute':
            h = M.jointRevolute(w.h, a[0].h, a[1].h, a[2].x, a[2].y, !!def.enableLimit, def.lowerAngle || 0, def.upperAngle || 0,
              !!def.enableMotor, def.motorSpeed || 0, def.maxMotorTorque || 0, col); break;
          case 'prismatic':
            h = M.jointPrismatic(w.h, a[0].h, a[1].h, a[2].x, a[2].y, a[3].x, a[3].y, !!def.enableLimit, def.lowerTranslation || 0, def.upperTranslation || 0,
              !!def.enableMotor, def.motorSpeed || 0, def.maxMotorForce || 0, col); break;
          case 'wheel':
            h = M.jointWheel(w.h, a[0].h, a[1].h, a[2].x, a[2].y, a[3].x, a[3].y, hz, damp, !!def.enableMotor, def.motorSpeed || 0, def.maxMotorTorque || 0, col); break;
          case 'weld':
            h = M.jointWeld(w.h, a[0].h, a[1].h, a[2].x, a[2].y, hz, damp, col); break;
          case 'mouse':
            h = M.jointMouse(w.h, a[0].h, a[1].h, a[2].x, a[2].y, def.maxForce || 0, hz, damp); break;
          default: throw new Error('giunto sconosciuto: ' + d._joint);
        }
        return new Joint(w, h, hz, damp);
      };
      w.destroyJoint = function (j) { M.jointDestroy(w.h, j.h); };
      w.step = function (dt, vi, pi) { M.worldStep(w.h, dt, vi, pi); };
      w.setGravity = function (v) { M.worldSetGravity(w.h, v.x, v.y); };
      w.getGravity = function () { return new Vec(M.worldGravityX(w.h), M.worldGravityY(w.h)); };
      w.touchingCount = function () { return M.worldTouchingCount(w.h); };
      w.getContactList = function () { var c = M.worldFirstContact(w.h); return c ? new Contact(w, c) : null; };
      w.rayCast = function (p1, p2, cb) {
        M.worldRayCast(w.h, p1.x, p1.y, p2.x, p2.y, function (fh, px, py, nx, ny, fr) {
          return cb(w._fix[fh], new Vec(px, py), new Vec(nx, ny), fr);
        });
      };
      /* Si passa a C++ solo il tipo di evento che ha ascoltatori: i contatti senza ascoltatore non costano nulla */
      function sync() {
        var on = w._on;
        function disp(list) {
          return list.length ? function (ch) { var c = new Contact(w, ch); for (var i = 0; i < list.length; i++) list[i](c); } : null;
        }
        M.worldSetCallbacks(w.h, disp(on['begin-contact']), disp(on['end-contact']), disp(on['pre-solve']));
      }
      w.on = function (name, fn) { w._on[name].push(fn); sync(); };
      w.destroy = function () { M.worldDestroy(w.h); w._bodies = {}; w._fix = {}; };
      return w;
    }

    return { Vec2: Vec2, Box: Box, Circle: Circle, Polygon: Polygon, Settings: Settings, World: World,
      DistanceJoint: DistanceJoint, RevoluteJoint: RevoluteJoint, PrismaticJoint: PrismaticJoint, WheelJoint: WheelJoint,
      WeldJoint: WeldJoint, MouseJoint: MouseJoint, _wasm: true };
  }

  /* Carica il motore C++. N.engineReady si risolve sempre: con il WebAssembly se parte, altrimenti con planck.js. */
  N.engineReady = (function () {
    if (typeof MeowtonEngine !== 'function') {
      N.engineError = 'meowton_engine.js non caricato';
      return Promise.resolve(N.engineName);
    }
    return MeowtonEngine().then(function (M) {
      N.P = build(M);
      N.engineName = 'Box2D C++ (WebAssembly)';
      return N.engineName;
    }).catch(function (e) {
      N.engineError = String(e && e.message || e);
      return N.engineName;
    });
  })();

  /* Prova il motore attivo con una caduta di una scatola (usata dalla Diagnostica) */
  N.engineSelfTest = function () {
    var P = N.P, w = P.World({ gravity: P.Vec2(0, 10) });
    var ground = w.createBody({ type: 'static', position: P.Vec2(0, 10) });
    ground.createFixture(P.Box(10, 0.5), { friction: 0.5 });
    var b = w.createBody({ type: 'dynamic', position: P.Vec2(0, 0) });
    b.createFixture(P.Box(0.5, 0.5), { density: 1, friction: 0.5 });
    for (var i = 0; i < 120; i++) w.step(1 / 60, 8, 3);
    var y = b.getPosition().y;
    if (w.destroy) w.destroy();
    return { ok: Math.abs(y - 9) < 0.05, y: y };   // la scatola appoggia sul piano a y = 9
  };
})(window.Meowton = window.Meowton || {});
