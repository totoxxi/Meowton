/* Meowton — simulazione (usa il motore fisico scelto da engine.js: Box2D C++ in WebAssembly, oppure planck.js) */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['simulator.js'] = '0.7.0';   // controllato dalla Diagnostica

  var DEG = Math.PI / 180;
  var V = function (x, y) { return N.P.Vec2(x, y); };

  function gravityVector(g) {
    // Gravity Direction come in Newton: 0° = destra, 90° = basso (asse Y verso il basso come in After Effects)
    var a = g.gravityAngle * DEG;
    return V(Math.cos(a) * g.gravity, Math.sin(a) * g.gravity);
  }

  /* Comp Walls, come la finestra «Comp Wall Settings» di Newton 4: per ogni muro Friction, Bounciness,
     Infinite Wall (prosegue oltre la comp), One-Sided Wall (si attraversa da fuori verso dentro)
     e Teleportation Portal (Looping World: chi esce da un lato rientra dal lato opposto). */
  function addWalls(world, comp, g) {
    var S = g.pxPerMeter, W = comp.width / S, H = comp.height / S, T = Math.max(W, H) * 0.5;
    var ws = g.wallSettings || N.defaultWallSettings(), info = { portals: {}, W: W, H: H };
    var walls = world.createBody({ type: 'static' });
    N.WALL_SIDES.forEach(function (side) {
      if (!g.walls[side]) return;
      var c = ws[side], horiz = side === 'bottom' || side === 'top';
      if (c.teleport) { info.portals[side] = c.destination || 'loop'; return; }   // il portale non è un ostacolo
      var len = c.infinite ? (horiz ? W : H) * 50 : (horiz ? W : H) / 2;          // semi-lunghezza
      var shape = horiz
        ? N.P.Box(len, T / 2, V(W / 2, side === 'bottom' ? H + T / 2 : -T / 2))
        : N.P.Box(T / 2, len, V(side === 'left' ? -T / 2 : W + T / 2, H / 2));
      var f = walls.createFixture(shape, { friction: Math.max(0, +c.friction), restitution: Math.max(0, +c.bounciness),
        filterCategoryBits: N.WALL_BIT, filterMaskBits: 0xFFFF });
      f.setUserData({ wall: side, oneSided: !!c.oneSided });
    });
    // One-Sided Wall: il contatto vale solo per i corpi che sono già dentro la comp
    var anyOneSided = N.WALL_SIDES.some(function (sd) { return g.walls[sd] && ws[sd].oneSided && !ws[sd].teleport; });
    if (anyOneSided) world.on('pre-solve', function (contact) {
      var fa = contact.getFixtureA(), fb = contact.getFixtureB(), wf = fa, other = fb;
      var ua = fa.getUserData(), ub = fb.getUserData();
      if (!(ua && ua.wall)) { if (!(ub && ub.wall)) return; wf = fb; other = fa; }
      var u = wf.getUserData();
      if (!u.oneSided) return;
      var p = other.getBody().getPosition();
      var outside = u.wall === 'bottom' ? p.y > H : u.wall === 'top' ? p.y < 0 : u.wall === 'left' ? p.x < 0 : p.x > W;
      if (outside) contact.setEnabled(false);
    });
    return info;
  }

  /* Teletrasporto «Looping World»: un corpo uscito del tutto da un lato portale rientra dal lato opposto. */
  function teleport(info, tracked) {
    var P = info.portals, W = info.W, H = info.H;
    if (!P.bottom && !P.top && !P.left && !P.right) return;
    for (var i = 0; i < tracked.length; i++) {
      var body = tracked[i].body;
      if (!body.isActive() || body.isStatic()) continue;
      var aabb = null;
      for (var f = body.getFixtureList(); f; f = f.getNext()) {
        var bb = f.getAABB(0);
        aabb = aabb ? { lx: Math.min(aabb.lx, bb.lowerBound.x), ly: Math.min(aabb.ly, bb.lowerBound.y), ux: Math.max(aabb.ux, bb.upperBound.x), uy: Math.max(aabb.uy, bb.upperBound.y) }
          : { lx: bb.lowerBound.x, ly: bb.lowerBound.y, ux: bb.upperBound.x, uy: bb.upperBound.y };
      }
      if (!aabb) continue;
      var p = body.getPosition(), dx = 0, dy = 0, hw = (aabb.ux - aabb.lx) / 2, hh = (aabb.uy - aabb.ly) / 2;
      if (P.bottom && aabb.ly > H) dy = -(H + 2 * hh);
      else if (P.top && aabb.uy < 0) dy = H + 2 * hh;
      if (P.right && aabb.lx > W) dx = -(W + 2 * hw);
      else if (P.left && aabb.ux < 0) dx = W + 2 * hw;
      if (!dx && !dy) continue;
      var u = body.getUserData();
      if (u && u.props && u.props.teleportable === false) continue;
      var side = dy > 0 ? 'top' : dy < 0 ? 'bottom' : dx > 0 ? 'left' : 'right';
      if (P[side] === 'body' && info.teleportTo) info.teleportTo(body, null);   // From Body: decide il corpo
      else body.setTransform(V(p.x + dx, p.y + dy), body.getAngle());         // Looping World: lato opposto
    }
  }

  /* Collision Tolerance di Newton → tolleranza del solver Box2D (linearSlop, in metri).
     Il file di impostazioni del tutorial popcorn (hello_you.nwt) salva tolerance="0.001" con il valore 50 dell'interfaccia:
     quindi 50 → 0.001 m, cioè valore × 0.00002. */
  function applyTolerance(g) {
    var tol = g.collisionTolerance === undefined ? 50 : Math.max(0.5, +g.collisionTolerance);
    N.P.Settings.linearSlop = tol * 0.00002;
  }

  /* Forme di Box2D per la geometria del corpo: una sola, oppure una per ogni pezzo convesso (forme concave e aperte) */
  function makeShapes(geo, S) {
    var poly = function (pts) { return N.P.Polygon(pts.map(function (p) { return V(p[0] / S, p[1] / S); })); };
    if (geo.kind === 'circle') return [N.P.Circle(V(geo.cx / S, geo.cy / S), geo.r / S)];
    if (geo.kind === 'poly') return [poly(geo.pts)];
    if (geo.kind === 'multi') return geo.parts.map(poly);
    return [N.P.Box(geo.hw / S, geo.hh / S, V(geo.cx / S, geo.cy / S), 0)];
  }

  /* Collision Group / Collide With (5 gruppi, come in Newton). I muri della comp collidono con tutti. */
  N.WALL_BIT = 1 << 15;
  N.collisionMask = function (p) {
    var m = N.WALL_BIT, w = p.collideWith || [true, true, true, true, true];
    for (var i = 0; i < 5; i++) if (w[i]) m |= (1 << i);
    return m;
  };

  /* Frame (relativo all'inizio della simulazione) in cui un corpo Kinematic diventa dinamico.
     Preferenza 'lastKey': dopo l'ultimo keyframe · 'inPoint': all'in-point del livello. */
  N.kinematicSwitchFrame = function (scene, b) {
    var L = b.layer, fps = scene.comp.frameRate, t;
    if (N.prefs.kinematicSwitch === 'inPoint') t = L.inPoint || 0;
    else t = L.lastKeyTime === undefined ? -1 : L.lastKeyTime;
    if (t < 0) return 0;
    return Math.round(t * fps) - Math.round(scene.globals.startFrame);
  };

  /* Indici dei livelli la cui animazione va letta da After Effects (AEmatic e Kinematic prima del passaggio a dinamico). */
  N.drivenIndices = function (scene) {
    return scene.bodies.filter(function (b) {
      return b.props.type === 'aematic' || b.props.type === 'triggermatic' || (b.props.type === 'kinematic' && N.kinematicSwitchFrame(scene, b) > 0);
    }).map(function (b) { return b.layer.index; });
  };
  N.aematicIndices = N.drivenIndices;

  /* Indice del livello scelto in Gravity > Inherit From (null se nessuno) */
  N.inheritIndex = function (scene) {
    var v = scene.globals.gravityInherit;
    if (!v) return null;
    var all = scene.allLayers || [], m;
    if (v.indexOf('id:') === 0) { m = all.filter(function (l) { return String(l.layerId) === v.slice(3); })[0]; return m ? m.index : null; }
    if (v.indexOf('i:') === 0) return +v.slice(2) || null;
    return null;
  };

  /* ---------- Giunti ---------- */
  function createJoint(world, j, ctx, tfNow) {
    var info = N.jointInfo(j.type), p = j.props, S = ctx.S;
    if (p.active === false) return; // Active: il giunto è disattivato
    var toM = function (pt) { return V(pt[0] / S, pt[1] / S); };

    if (info.kind === 'multi') {
      // Blob: molle tra i corpi del gruppo (tutte le coppie se pochi, altrimenti i 4 più vicini)
      var bodies = j.bodies.map(function (id) { return { id: id, body: ctx.bodies[id] }; }).filter(function (x) { return x.body; });
      if (bodies.length < 3) return;
      var pairs = {};
      bodies.forEach(function (x) {
        var others = bodies.filter(function (y) { return y !== x; });
        if (bodies.length > 10) {
          var px = x.body.getPosition();
          others.sort(function (u, v) {
            return N.P.Vec2.distance(px, u.body.getPosition()) - N.P.Vec2.distance(px, v.body.getPosition());
          });
          others = others.slice(0, 4);
        }
        others.forEach(function (y) {
          var key = Math.min(x.id, y.id) + '-' + Math.max(x.id, y.id);
          if (pairs[key]) return;
          pairs[key] = true;
          world.createJoint(N.P.DistanceJoint({ frequencyHz: +p.frequency, dampingRatio: +p.damping, collideConnected: p.collide !== false },
            x.body, y.body, x.body.getPosition(), y.body.getPosition()));
        });
      });
      return;
    }

    var bA = ctx.bodies[j.a];
    var bB = j.b === null ? ctx.ground : ctx.bodies[j.b];
    if (!bA || !bB) return; // un corpo è Dead o mancante: giunto ignorato

    var startTf = function (id) { return N.startPose(N.bodyById(ctx.scene, id)); };
    // tfNow: pose attuali (quando un giunto si ricrea durante la simulazione per i keyframe); la lunghezza resta quella iniziale
    var anchors = N.jointAnchors(ctx.scene, j, tfNow || startTf).map(toM);
    var startAnchors = tfNow ? N.jointAnchors(ctx.scene, j, startTf).map(toM) : anchors;
    var collide = !!p.collide;

    switch (j.type) {
      case 'distance':
      case 'spring': {
        var len = (j.type === 'spring' && +p.desiredLength > 0) ? +p.desiredLength / S : N.P.Vec2.distance(startAnchors[0], startAnchors[1]) * (+p.lengthScale || 1);
        var hz = j.type === 'spring' ? +p.frequency : +p.elasticity;
        world.createJoint(N.P.DistanceJoint({ frequencyHz: Math.max(0, hz), dampingRatio: +p.damping, length: Math.max(0.01, len), collideConnected: collide },
          bA, bB, anchors[0], anchors[1]));
        break;
      }
      case 'pivot': {
        var useFriction = !p.enableMotor && +p.friction > 0;
        world.createJoint(N.P.RevoluteJoint({
          enableLimit: !!p.enableLimit, lowerAngle: +p.lowerAngle * DEG, upperAngle: +p.upperAngle * DEG,
          enableMotor: !!p.enableMotor || useFriction,
          motorSpeed: useFriction ? 0 : +p.motorSpeed * DEG,
          maxMotorTorque: useFriction ? +p.friction : +p.maxMotorTorque,
          collideConnected: collide
        }, bA, bB, anchors[0]));
        break;
      }
      case 'piston': {
        var ax = V(Math.cos(p.axisAngle * DEG), Math.sin(p.axisAngle * DEG));
        world.createJoint(N.P.PrismaticJoint({
          enableLimit: !!p.enableLimit, lowerTranslation: +p.lower / S, upperTranslation: +p.upper / S,
          enableMotor: !!p.enableMotor, motorSpeed: +p.motorSpeed / S, maxMotorForce: +p.maxMotorForce,
          collideConnected: collide
        }, bB, bA, anchors[0], ax));
        break;
      }
      case 'wheel': {
        var wx = V(Math.cos(p.axisAngle * DEG), Math.sin(p.axisAngle * DEG));
        // Box2D: il corpo A è il telaio, il corpo B è la ruota
        var chassis = j.b === null ? ctx.ground : bA, wheel = j.b === null ? bA : bB;
        world.createJoint(N.P.WheelJoint({
          frequencyHz: +p.frequency, dampingRatio: +p.damping,
          enableMotor: !!p.enableMotor, motorSpeed: +p.motorSpeed * DEG, maxMotorTorque: +p.maxMotorTorque,
          collideConnected: collide
        }, chassis, wheel, anchors[0], wx));
        break;
      }
      case 'weld': {
        world.createJoint(N.P.WeldJoint({ frequencyHz: Math.max(0, +p.flexibility), dampingRatio: +p.damping, collideConnected: collide },
          bA, bB, anchors[0]));
        break;
      }
    }
  }

  /* Crea il mondo fisico. samples = animazione dei livelli AEmatic e Kinematic (da After Effects). */
  N.buildWorld = function (scene, samples) {
    var g = scene.globals, S = g.pxPerMeter;
    applyTolerance(g);
    var world = N.P.World({ gravity: gravityVector(g) });
    var wallInfo = addWalls(world, scene.comp, g);

    var ctx = { scene: scene, S: S, bodies: {}, ground: world.createBody({ type: 'static' }) };
    var tracked = [], kinematics = [], aematics = [], dormantStatic = [], lifecycle = [];
    var fps = scene.comp.frameRate, f0 = Math.round(g.startFrame), inheritIdx = N.inheritIndex(scene);
    var infos = {}, magnets = [], receivers = [], portalEvents = [], polygons = 0, animated = [], animJoints = [], trigs = [];
    var waters = [], grenades = [], contactBodies = {}, frameNow = 0;

    scene.bodies.forEach(function (b) {
      var p = b.props, L = b.layer, s0 = N.startPose(b);
      if (p.type === 'dead') return;
      if (L.index === inheritIdx) return;   // il livello che dà la gravità non è un corpo

      var smp = samples && samples[String(L.index)];
      // l'animazione letta da After Effects più lo spostamento fatto in Meowton
      var pose = smp ? function (f) {
        var i = Math.max(0, Math.min(f, smp.x.length - 1));
        return { x: smp.x[i] + (p.moveX || 0), y: smp.y[i] + (p.moveY || 0), rot: smp.rot[i] + (p.moveRot || 0) };
      } : null;

      var switchFrame = p.type === 'kinematic' ? N.kinematicSwitchFrame(scene, b) : 0;
      var drivenKinematic = p.type === 'kinematic' && switchFrame > 0 && pose;
      var dormantAsStatic = p.type === 'dormant' && N.prefs.dormantMode === 'static';
      var isTrig = p.type === 'triggermatic';
      var type = (p.type === 'static' || dormantAsStatic) ? 'static' : ((drivenKinematic || isTrig) ? 'kinematic' : 'dynamic');
      // Triggermatic: parte dalla posa del primo keyframe della sua animazione in After Effects
      var trigA0 = 0, trigA1 = 0;
      if (isTrig && pose) {
        var nS = smp.x.length;
        trigA0 = Math.max(0, Math.min(nS - 1, L.firstKeyTime >= 0 ? Math.round(L.firstKeyTime * fps) - f0 : 0));
        trigA1 = Math.max(trigA0, Math.min(nS - 1, L.lastKeyTime >= 0 ? Math.round(L.lastKeyTime * fps) - f0 : nS - 1));
      }
      var start = (pose && (p.type === 'aematic' || drivenKinematic)) ? pose(0) : (isTrig && pose ? pose(trigA0) : s0);

      var body = world.createBody({
        type: type,
        position: V(start.x / S, start.y / S),
        angle: start.rot * DEG,
        linearDamping: +p.linearDamping || 0,
        angularDamping: +p.angularDamping || 0,
        gravityScale: (p.type === 'dormant' && !dormantAsStatic) ? 0 : +p.gravityScale,
        fixedRotation: !!p.fixedRotation
      });

      var fixDef = {
        density: Math.max(0.0001, +p.density),
        friction: Math.max(0, +p.friction),
        restitution: Math.max(0, +p.bounciness),
        isSensor: !!p.portal || !!p.waterEnable,   // Portal e Waterlike: gli altri corpi li attraversano
        filterCategoryBits: 1 << (Math.max(1, Math.min(5, Math.round(p.collisionGroup || 1))) - 1),
        filterMaskBits: N.collisionMask(p)
      };
      makeShapes(N.bodyGeometry(L, p), S).forEach(function (shape) {
        try { body.createFixture(shape, fixDef); polygons++; }
        catch (fe) { if (N.log) N.log('warn', 'forma', L.name + ': un pezzo della forma è troppo piccolo ed è stato ignorato'); }
      });
      if (!body.getFixtureList()) body.createFixture(N.P.Box(0.05, 0.05), fixDef);

      if (type === 'dynamic' && p.type !== 'aematic') {
        body.setLinearVelocity(V((+p.velX || 0) / S, (+p.velY || 0) / S));
        body.setAngularVelocity((+p.angVel || 0) * DEG);
      }

      body.setUserData({ id: b.id, props: p, dormant: p.type === 'dormant', dormantStatic: dormantAsStatic, gravityScale: +p.gravityScale });
      ctx.bodies[b.id] = body;
      infos[b.id] = { body: body, props: p, start: V(start.x / S, start.y / S), startRot: start.rot * DEG,
        vel: V((+p.velX || 0) / S, (+p.velY || 0) / S), angVel: (+p.angVel || 0) * DEG };
      magnets.push(infos[b.id]);
      if (p.waterEnable) waters.push(infos[b.id]);
      if (p.grenade && p.grenadeBlasts && p.grenadeBlasts.length) grenades.push(infos[b.id]);
      if (p.exportContacts) contactBodies[b.id] = [];
      if (type === 'dynamic') receivers.push(infos[b.id]);
      if (p.keys && Object.keys(p.keys).some(function (k) { return p.keys[k] && p.keys[k].items && p.keys[k].items.length; })) {
        animated.push({ id: b.id, body: body, base: p, info: infos[b.id], last: {} });
      }

      // Il corpo esiste solo mentre il livello è visibile: entra all'in-point ed esce all'out-point
      var inF = L.inPoint === undefined ? 0 : Math.round(L.inPoint * fps) - f0;
      var outF = L.outPoint === undefined ? Infinity : Math.round(L.outPoint * fps) - f0;
      if (inF > 0 || outF < Infinity) {
        lifecycle.push({ id: b.id, body: body, inF: inF, outF: outF });
        if (inF > 0 || outF <= 0) body.setActive(false);
      }
      if (type !== 'static' || dormantAsStatic) tracked.push({ id: b.id, layerIndex: L.index, body: body });

      if (drivenKinematic) kinematics.push({ body: body, pose: pose, switchFrame: switchFrame });
      if (isTrig) trigs.push({ id: b.id, body: body, pose: pose, a0: trigA0, a1: trigA1, loop: p.trigLoop || 'cycle',
        sensor: (p.trigSensor === undefined || p.trigSensor === 'self') ? b.id : p.trigSensor, playing: false, count: 0, queued: false });

      if (p.type === 'aematic' && pose) {
        // AEmatic: corpo dinamico legato al percorso di After Effects da una connessione elastica (Tension, Damping) sull'ancora
        var localAnchor = N.rotate([p.aemAnchorX || 0, p.aemAnchorY || 0], -s0.rot);
        var anchorAt = function (f) {
          var q = pose(f), w = N.rotate(localAnchor, q.rot);
          return V((q.x + w[0]) / S, (q.y + w[1]) / S);
        };
        var mj = world.createJoint(N.P.MouseJoint({
          maxForce: body.getMass() * 5000,
          frequencyHz: Math.max(0.1, +p.aemTension),
          dampingRatio: Math.max(0, +p.aemDamping)
        }, ctx.ground, body, anchorAt(0)));
        var rots = smp.rot, rotates = Math.max.apply(null, rots) - Math.min.apply(null, rots) > 0.01;
        aematics.push({ body: body, joint: mj, pose: pose, anchorAt: anchorAt, rotates: rotates,
          tension: Math.max(0.1, +p.aemTension), damping: Math.max(0, +p.aemDamping) });
      }
    });

    /* Crea un giunto e restituisce i giunti di Box2D creati (servono per ricrearlo se le sue proprietà sono animate) */
    function buildJoint(j, props, tfNow) {
      var created = [], orig = world.createJoint;
      world.createJoint = function (x) { var r = orig.call(world, x); created.push(r); return r; };
      try { createJoint(world, props === j.props ? j : Object.assign({}, j, { props: props }), ctx, tfNow); } finally { world.createJoint = orig; }
      return created;
    }
    scene.joints.forEach(function (j) {
      var made = buildJoint(j, j.props);
      var k = j.props.keys;
      if (k && Object.keys(k).some(function (x) { return k[x] && k[x].items && k[x].items.length; })) animJoints.push({ j: j, made: made, last: JSON.stringify(j.props) });
    });

    // Dormant: fermo (senza gravità o statico, secondo le preferenze) finché un altro corpo non lo tocca
    world.on('begin-contact', function (contact) {
      [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()].forEach(function (body) {
        var u = body.getUserData();
        if (!u || !u.dormant) return;
        u.dormant = false;
        if (u.dormantStatic) dormantStatic.push(body);  // il tipo si cambia dopo il passo (il mondo è bloccato durante il passo)
        else { body.setGravityScale(u.gravityScale); body.setAwake(true); }
      });
    });

    /* Teleportation: un corpo teletrasportabile che tocca un portale (inizio o fine del contatto, secondo il suo Trigger)
       viene spostato alla destinazione. Gli eventi si raccolgono durante il passo e si applicano dopo (mondo bloccato). */
    function portalContact(kind) {
      return function (contact) {
        var a = contact.getFixtureA().getBody(), b = contact.getFixtureB().getBody();
        var ua = a.getUserData(), ub = b.getUserData();
        if (!ua || !ub || !ua.props || !ub.props) return;
        if (ua.props.portal && !ub.props.portal) portalEvents.push({ kind: kind, portal: ua.id, body: ub.id });
        else if (ub.props.portal && !ua.props.portal) portalEvents.push({ kind: kind, portal: ub.id, body: ua.id });
      };
    }
    world.on('begin-contact', portalContact('begin'));
    // Export Contacts: il frame di ogni nuovo contatto (i sensori Portal e Waterlike non contano)
    world.on('begin-contact', function (contact) {
      var fa = contact.getFixtureA(), fb = contact.getFixtureB();
      if (fa.isSensor() || fb.isSensor()) return;
      [fa, fb].forEach(function (fx) {
        var u = fx.getBody().getUserData();
        if (u && contactBodies[u.id] && contactBodies[u.id][contactBodies[u.id].length - 1] !== frameNow) contactBodies[u.id].push(frameNow);
      });
    });
    // Triggermatic: un contatto sul corpo sensore fa partire l'animazione
    world.on('begin-contact', function (contact) {
      if (!trigs.length) return;
      var ua = contact.getFixtureA().getBody().getUserData(), ub = contact.getFixtureB().getBody().getUserData();
      var ida = ua ? ua.id : null, idb = ub ? ub.id : null;
      trigs.forEach(function (t) { if (t.sensor === ida || t.sensor === idb) t.queued = true; });
    });
    world.on('end-contact', portalContact('end'));

    /* Sposta il corpo alla sua destinazione. portalProps = impostazioni del portale (null per i muri «From Body»). */
    function teleportTo(body, portalProps) {
      var u = body.getUserData(), p = u.props, me = infos[u.id];
      var destId = portalProps && portalProps.portalDest !== undefined && portalProps.portalDest !== 'teleported' ? portalProps.portalDest : p.tpDest;
      var dest = destId === 'self' || destId === undefined ? null : infos[destId];
      if (dest && dest.body === body) dest = null;
      var pos = dest ? (p.tpDestPos === 'current' ? dest.body.getPosition().clone() : dest.start) : me.start;
      var pick = function (mode, own, ownCur, destInit, destCur) {
        if (mode === 'initial') return own;
        if (mode === 'destInitial') return dest ? destInit : own;
        if (mode === 'destCurrent') return dest ? destCur : ownCur;
        return ownCur;
      };
      var k = p.tpVelFactor === undefined ? 1 : +p.tpVelFactor;
      var lv = pick(p.tpLinVel, me.vel, body.getLinearVelocity().clone(), dest && dest.vel, dest && dest.body.getLinearVelocity().clone());
      var av = pick(p.tpAngVel, me.angVel, body.getAngularVelocity(), dest && dest.angVel, dest && dest.body.getAngularVelocity());
      if (portalProps && portalProps.portalInvertAng) av = -av;
      var rot = p.tpRotation === 'initial' ? me.startRot : body.getAngle();
      body.setTransform(V(pos.x, pos.y), rot);
      body.setLinearVelocity(V(lv.x * k, lv.y * k));
      body.setAngularVelocity(av * k);
      body.setAwake(true);
    }
    wallInfo.teleportTo = teleportTo;

    var cooldown = {};
    function processPortals(stepIndex, minGap) {
      while (portalEvents.length) {
        var ev = portalEvents.shift(), bi = infos[ev.body], pi = infos[ev.portal];
        if (!bi || !pi || bi.props.teleportable === false) continue;
        if ((bi.props.tpTrigger || 'begin') !== ev.kind) continue;
        if (cooldown[ev.body] !== undefined && stepIndex - cooldown[ev.body] < minGap) continue;
        cooldown[ev.body] = stepIndex;
        teleportTo(bi.body, pi.props);
      }
    }

    /* Magnetism: ogni magnete attira (Attraction) o respinge (Repulsion) i corpi che accettano il magnetismo
       entro Distance; la forza cala in modo lineare con la distanza (Intensity 100 ≈ un'accelerazione di 10 m/s² vicino al magnete). */
    function applyMagnets() {
      for (var m = 0; m < magnets.length; m++) {
        var M = magnets[m], mb = M.body;
        if (M.props.magnetType !== 'attraction' && M.props.magnetType !== 'repulsion') continue;
        if (!mb.isActive()) continue;
        var mp = mb.getWorldCenter(), D = Math.max(1, +M.props.magnetDistance) / S, I = +M.props.magnetIntensity || 0;
        var sign = M.props.magnetType === 'repulsion' ? -1 : 1;
        for (var r = 0; r < receivers.length; r++) {
          var Rb = receivers[r].body;
          if (Rb === mb || !Rb.isActive() || receivers[r].props.magnetAccept === false) continue;
          var rp = Rb.getWorldCenter(), dx = mp.x - rp.x, dy = mp.y - rp.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d >= D || d < 1e-4) continue;
          var f = sign * I * 0.1 * Rb.getMass() * (1 - d / D) / d;
          Rb.applyForceToCenter(V(dx * f, dy * f), true);
        }
      }
    }

    /* Waterlike: i corpi dentro l'acqua ricevono la spinta di galleggiamento (contraria alla gravità, proporzionale alla parte immersa
       e alla Density dell'acqua), la resistenza (Drag Factor, contraria al moto) e la portanza (Lift Factor, perpendicolare al moto).
       La parte immersa è stimata dall'intersezione dei riquadri delle forme. */
    function applyWater() {
      if (!waters.length) return;
      var grav = world.getGravity();
      waters.forEach(function (W) {
        var wb = W.body;
        if (!wb.isActive()) return;
        var wp = W.props, dens = Math.max(0, +wp.waterDensity), wbox = null;
        for (var wf = wb.getFixtureList(); wf; wf = wf.getNext()) {
          var a = wf.getAABB(0);
          wbox = wbox ? { lx: Math.min(wbox.lx, a.lowerBound.x), ly: Math.min(wbox.ly, a.lowerBound.y), ux: Math.max(wbox.ux, a.upperBound.x), uy: Math.max(wbox.uy, a.upperBound.y) }
            : { lx: a.lowerBound.x, ly: a.lowerBound.y, ux: a.upperBound.x, uy: a.upperBound.y };
        }
        if (!wbox) return;
        receivers.forEach(function (R) {
          var rb = R.body;
          if (rb === wb || !rb.isActive()) return;
          var sub = 0, cx = 0, cy = 0;
          for (var f = rb.getFixtureList(); f; f = f.getNext()) {
            var bb = f.getAABB(0);
            var ix = Math.min(bb.upperBound.x, wbox.ux) - Math.max(bb.lowerBound.x, wbox.lx), iy = Math.min(bb.upperBound.y, wbox.uy) - Math.max(bb.lowerBound.y, wbox.ly);
            if (ix <= 0 || iy <= 0) continue;
            var full = (bb.upperBound.x - bb.lowerBound.x) * (bb.upperBound.y - bb.lowerBound.y);
            var frac = ix * iy / Math.max(1e-9, full), area = frac * shapeArea(f);
            sub += area;
            cx += area * (Math.max(bb.lowerBound.x, wbox.lx) + ix / 2); cy += area * (Math.max(bb.lowerBound.y, wbox.ly) + iy / 2);
          }
          if (sub <= 0) return;
          var c = V(cx / sub, cy / sub);
          rb.applyForce(V(-grav.x * dens * sub * rb.getGravityScale(), -grav.y * dens * sub * rb.getGravityScale()), c, true);   // galleggiamento
          var v = rb.getLinearVelocityFromWorldPoint(c), wv = wb.getLinearVelocityFromWorldPoint(c);
          var rv = V(v.x - wv.x, v.y - wv.y), sp = Math.sqrt(rv.x * rv.x + rv.y * rv.y);
          if (sp > 1e-4) {
            var dk = Math.max(0, +wp.waterDrag) * dens * sub, lk = Math.max(0, +wp.waterLift) * dens * sub;
            rb.applyForce(V(-rv.x * dk * sp, -rv.y * dk * sp), c, true);          // resistenza
            rb.applyForce(V(-rv.y * lk * sp, rv.x * lk * sp), c, true);           // portanza
          }
          rb.applyTorque(-rb.getAngularVelocity() * Math.max(0, +wp.waterDrag) * dens * sub * 0.1, true);
        });
      });
    }
    function shapeArea(f) {
      var md = { mass: 0, center: V(0, 0), I: 0 };
      f.getShape().computeMass(md, 1);
      return md.mass;   // con densità 1 la massa è l'area
    }

    /* Grenade: a ogni scoppio (Grenade Settings) partono Number of Rays raggi dal centro del corpo fino a Blast Radius;
       ogni raggio spinge il primo corpo che incontra, più forte vicino al centro (Blast Intensity). */
    function applyGrenades(f) {
      var cf = Math.round(g.startFrame) + f;
      grenades.forEach(function (G) {
        if (!G.body.isActive()) return;
        G.props.grenadeBlasts.forEach(function (bl) {
          if (Math.round(bl.f) !== cf) return;
          var n = Math.max(4, Math.round(G.props.grenadeRays || 64)), c = G.body.getWorldCenter(), R = Math.max(1, +bl.radius) / S;
          for (var i = 0; i < n; i++) {
            var a = i / n * Math.PI * 2, end = V(c.x + Math.cos(a) * R, c.y + Math.sin(a) * R), hit = null;
            world.rayCast(c, end, function (fx, point, normal, fraction) {
              if (fx.getBody() === G.body || fx.isSensor()) return -1;
              hit = { fx: fx, point: point.clone(), fraction: fraction };
              return fraction;
            });
            if (!hit || hit.fx.getBody().getType() !== 'dynamic') continue;
            var imp = (+bl.intensity || 0) / n * (1 - hit.fraction) * 0.1;
            hit.fx.getBody().applyLinearImpulse(V(Math.cos(a) * imp, Math.sin(a) * imp), hit.point, true);
          }
        });
      });
    }

    /* Keyframe delle proprietà: al frame f (della simulazione) applica i valori animati ai corpi e ai giunti */
    var startF = Math.round(g.startFrame);
    function applyKeys(f) {
      var cf = startF + f;
      animated.forEach(function (a) {
        var lp = N.propsAt(a.base, cf), body = a.body, last = a.last, fx;
        a.info.props = lp;   // magnetismo e teleport leggono i valori del frame
        var u = body.getUserData(); if (u) u.props = lp;
        N.KEYABLE_BODY.forEach(function (k) {
          if (!a.base.keys[k]) return;
          var v = k === 'velMag' || k === 'velDir' ? lp.velX + ',' + lp.velY : lp[k];
          if (last[k] === v) return;
          var first = last[k] === undefined;
          last[k] = v;
          body.setAwake(true);   // un corpo fermo (addormentato) deve accorgersi del nuovo valore
          switch (k) {
            case 'density': for (fx = body.getFixtureList(); fx; fx = fx.getNext()) fx.setDensity(Math.max(0.0001, +v)); body.resetMassData(); break;
            case 'friction': for (fx = body.getFixtureList(); fx; fx = fx.getNext()) fx.setFriction(Math.max(0, +v)); break;
            case 'bounciness': for (fx = body.getFixtureList(); fx; fx = fx.getNext()) fx.setRestitution(Math.max(0, +v)); break;
            case 'gravityScale': if (u) u.gravityScale = +v; if (!(u && u.dormant)) body.setGravityScale(+v); break;
            case 'linearDamping': body.setLinearDamping(Math.max(0, +v)); break;
            case 'angularDamping': body.setAngularDamping(Math.max(0, +v)); break;
            case 'fixedRotation': body.setFixedRotation(!!v); break;
            case 'velMag': case 'velDir': if (!first) { body.setLinearVelocity(V(lp.velX / S, lp.velY / S)); body.setAwake(true); } break;
            case 'angVel': if (!first) { body.setAngularVelocity(+v * DEG); body.setAwake(true); } break;
            case 'aemTension': case 'aemDamping':
              aematics.forEach(function (ae) { if (ae.body === body) { ae.tension = Math.max(0.1, +lp.aemTension); ae.damping = Math.max(0, +lp.aemDamping); ae.joint.setFrequency(ae.tension); ae.joint.setDampingRatio(ae.damping); } });
              break;
          }
        });
      });
      animJoints.forEach(function (aj) {
        var lp = N.propsAt(aj.j.props, cf), sig = JSON.stringify(lp);
        if (sig === aj.last) return;
        aj.last = sig;
        aj.made.forEach(function (x) { world.destroyJoint(x); });
        aj.made = buildJoint(aj.j, lp, function (id) {
          var bb = ctx.bodies[id], pos = bb.getPosition();
          return { x: pos.x * S, y: pos.y * S, rot: bb.getAngle() / DEG };
        });
      });
    }

    return { world: world, tracked: tracked, kinematics: kinematics, aematics: aematics, dormantStatic: dormantStatic, lifecycle: lifecycle,
      wallInfo: wallInfo, applyMagnets: applyMagnets, processPortals: processPortals, polygons: polygons, applyKeys: applyKeys,
      driveTriggers: driveTriggers, applyWater: applyWater, applyGrenades: applyGrenades, contactBodies: contactBodies,
      setFrame: function (f) { frameNow = f; } };

    /* Triggermatic, Loop Type come in Newton:
       Cycle = parte l'animazione e alla fine torna alla posa iniziale · Pingpong = contatti dispari avanti, pari all'indietro
       Offset = l'animazione riparte dalla posa in cui si trova · Continue = si muove come negli ultimi due keyframe, senza fermarsi */
    function driveTriggers(f) {
      var fps = scene.comp.frameRate;
      trigs.forEach(function (t) {
        var body = t.body, pos = body.getPosition(), ang = body.getAngle();
        if (!t.pose) return;
        if (t.queued && !t.playing) {
          t.queued = false; t.playing = true; t.count++; t.start = f;
          var p0 = t.pose(t.a0);
          t.base = { x: pos.x * S - p0.x, y: pos.y * S - p0.y, rot: ang / DEG - p0.rot };
          t.from = { x: pos.x * S, y: pos.y * S, rot: ang / DEG };
          t.reverse = t.loop === 'pingpong' && t.count % 2 === 0;
        }
        t.queued = false;
        if (!t.playing) { body.setLinearVelocity(V(0, 0)); body.setAngularVelocity(0); return; }
        var tau = f + 1 - t.start, len = t.a1 - t.a0, target;
        if (t.loop === 'continue') {
          var q1 = t.pose(t.a1), q0 = t.pose(Math.max(t.a0, t.a1 - 1));
          target = { x: t.from.x + (q1.x - q0.x) * tau, y: t.from.y + (q1.y - q0.y) * tau, rot: t.from.rot + (q1.rot - q0.rot) * tau };
        } else if (tau <= len) {
          var q = t.pose(t.reverse ? t.a1 - tau : t.a0 + tau);
          target = t.loop === 'offset' ? { x: t.base.x + q.x, y: t.base.y + q.y, rot: t.base.rot + q.rot } : q;
        } else {
          t.playing = false;
          if (t.loop === 'cycle') { var q00 = t.pose(t.a0); body.setTransform(V(q00.x / S, q00.y / S), q00.rot * DEG); }
          body.setLinearVelocity(V(0, 0)); body.setAngularVelocity(0);
          return;
        }
        body.setLinearVelocity(V((target.x / S - pos.x) * fps, (target.y / S - pos.y) * fps));
        body.setAngularVelocity((target.rot * DEG - ang) * fps);
      });
    }
  };

  /*
   * Esegue la simulazione dal frame iniziale al finale.
   * Restituisce una Promise con la registrazione:
   * { fps, startFrame, frameCount, bodies: { id: { layerIndex, x:Float32Array, y, rot } }, driven: { id: sample } }
   */
  N.simulate = function (scene, samples, onProgress) {
    return N.engineReady.then(function () { return simulateNow(scene, samples, onProgress); });
  };
  function simulateNow(scene, samples, onProgress) {
    return new Promise(function (resolve, reject) {
      var g = scene.globals, S = g.pxPerMeter, fps = scene.comp.frameRate;
      var start = Math.round(g.startFrame), end = Math.round(g.endFrame);
      if (end <= start) return reject(new Error('Il frame finale deve essere dopo quello iniziale.'));

      var built;
      try { built = N.buildWorld(scene, samples); } catch (e) { return reject(e); }

      var frameCount = end - start + 1;
      var substeps = Math.max(1, Math.round(g.substeps));
      var timeDivider = Math.max(0.01, +g.timeDivider || 1);   // Time Divider: passo più piccolo = movimento più lento
      var dt = 1 / fps / timeDivider / substeps;
      var vIt = Math.max(1, Math.round(g.velIterations)), pIt = Math.max(1, Math.round(g.posIterations));

      var rec = { fps: fps, startFrame: start, frameCount: frameCount, bodies: {}, driven: {},
        polygons: built.polygons, contacts: new Int32Array(frameCount) };
      built.tracked.forEach(function (t) {
        rec.bodies[t.id] = {
          layerIndex: t.layerIndex, inF: 0, outF: Infinity,
          x: new Float32Array(frameCount), y: new Float32Array(frameCount), rot: new Float32Array(frameCount)
        };
      });
      rec.life = {};
      built.lifecycle.forEach(function (l) {
        rec.life[l.id] = { inF: l.inF, outF: l.outF };
        if (rec.bodies[l.id]) { rec.bodies[l.id].inF = l.inF; rec.bodies[l.id].outF = l.outF; }
      });

      /* Attiva i corpi che entrano (in-point) e disattiva quelli che escono (out-point) al frame f */
      function updateLifecycle(f) {
        for (var i = 0; i < built.lifecycle.length; i++) {
          var l = built.lifecycle[i], want = f >= l.inF && f < l.outF;
          if (l.body.isActive() !== want) { l.body.setActive(want); if (want) l.body.setAwake(true); }
        }
      }

      function capture(f) {
        var nc = 0;
        if (built.world.touchingCount) nc = built.world.touchingCount();
        else for (var c = built.world.getContactList(); c; c = c.getNext()) if (c.isTouching()) nc++;
        rec.contacts[f] = nc;   // pannello Info: Contacts
        for (var i = 0; i < built.tracked.length; i++) {
          var t = built.tracked[i], p = t.body.getPosition(), r = rec.bodies[t.id];
          r.x[f] = p.x * S; r.y[f] = p.y * S; r.rot[f] = t.body.getAngle() / DEG;
        }
      }

      /* Kinematic: segue esattamente l'animazione fino al frame di passaggio, poi diventa dinamico */
      function driveKinematics(f) {
        built.kinematics.forEach(function (k) {
          if (k.done) return;
          if (f >= k.switchFrame) { k.done = true; k.body.setType('dynamic'); k.body.setAwake(true); return; }
          var n = k.pose(f + 1), pos = k.body.getPosition();
          k.body.setLinearVelocity(V((n.x / S - pos.x) * fps, (n.y / S - pos.y) * fps));
          k.body.setAngularVelocity((n.rot * DEG - k.body.getAngle()) * fps);
        });
      }

      /* AEmatic: il bersaglio della connessione si muove lungo il percorso (interpolato tra i frame) */
      function driveAematics(f, sub) {
        built.aematics.forEach(function (a) {
          var t0 = a.anchorAt(f), t1 = a.anchorAt(f + 1), u = (sub + 1) / substeps;
          a.joint.setTarget(V(t0.x + (t1.x - t0.x) * u, t0.y + (t1.y - t0.y) * u));
          if (a.rotates) {
            // segue anche la rotazione animata con una molla angolare della stessa tensione
            var w = 2 * Math.PI * a.tension, I = a.body.getInertia();
            var target = (a.pose(f).rot + (a.pose(f + 1).rot - a.pose(f).rot) * u) * DEG;
            var wTarget = (a.pose(f + 1).rot - a.pose(f).rot) * DEG * fps;
            a.body.applyTorque(I * (w * w * (target - a.body.getAngle()) - 2 * a.damping * w * (a.body.getAngularVelocity() - wTarget)));
          }
        });
      }

      /* Gravity animata: Inherit From (posizione di un livello, [0,10] = 10 verso il basso) oppure la registrazione di Capture */
      var gInherit = samples && samples.gravity, gCapture = g.gravityCapture && g.gravityCapture.length ? g.gravityCapture : null;
      function applyGravity(f) {
        var v = null;
        if (gInherit) { var i = Math.min(f, gInherit.x.length - 1); v = [gInherit.x[i], gInherit.y[i]]; }
        else if (gCapture) v = gCapture[Math.min(f, gCapture.length - 1)];
        if (v) built.world.setGravity(V(+v[0] || 0, +v[1] || 0));
      }
      applyGravity(0);
      built.applyKeys(0);   // valori dei keyframe al primo frame
      capture(0);
      var f = 1;
      (function chunk() {
        try {
          var until = Date.now() + 30;
          while (f < frameCount && Date.now() < until) {
            updateLifecycle(f);
            applyGravity(f);
            built.applyKeys(f);
            built.setFrame(f);
            built.applyGrenades(f);
            driveKinematics(f - 1);
            built.driveTriggers(f - 1);
            for (var s = 0; s < substeps; s++) {
              driveAematics(f - 1, s);
              built.applyMagnets();
              built.applyWater();
              built.world.step(dt, vIt, pIt);
              built.processPortals(f * substeps + s, substeps);
              teleport(built.wallInfo, built.tracked);
              while (built.dormantStatic.length) { var d = built.dormantStatic.pop(); d.setType('dynamic'); d.setAwake(true); }
            }
            capture(f++);
          }
        } catch (e) { return reject(e); }
        if (onProgress) onProgress(f / frameCount);
        if (f < frameCount) setTimeout(chunk, 0); else { rec.contactFrames = built.contactBodies; resolve(rec); }
      })();
    });
  }

  /* Prepara i dati per il bake in After Effects (un keyframe ogni bakeStep frame, l'ultimo sempre). */
  N.bakePayload = function (scene, rec) {
    var round = function (v) { return Math.round(v * 1000) / 1000; };
    var step = Math.max(1, Math.round(scene.globals.bakeStep || 1));
    var never = [];
    var layers = Object.keys(rec.bodies).map(function (id) {
      var r = rec.bodies[id], times = [], pos = [], rot = [];
      // come Newton (vedi hello_you.aep del tutorial): i keyframe partono dall'in-point del livello
      // e finiscono al suo out-point; prima dell'in-point il livello resta nella posa iniziale
      var fa = Math.max(0, r.inF || 0), fb = Math.min(rec.frameCount - 1, (r.outF === undefined || r.outF === Infinity ? Infinity : r.outF - 1));
      if (fa > fb) { never.push(+id); return null; }
      for (var f = fa; f <= fb; f++) {
        if ((f - fa) % step !== 0 && f !== fb) continue;
        times.push((rec.startFrame + f) / rec.fps); // tempo esatto del frame, non arrotondato
        pos.push([round(r.x[f]), round(r.y[f])]);
        rot.push(round(r.rot[f]));
      }
      var cfr = rec.contactFrames && rec.contactFrames[id];
      var contacts = cfr && cfr.length ? cfr.map(function (cf) { return (rec.startFrame + cf) / rec.fps; }) : null;
      return { index: r.layerIndex, times: times, pos: pos, rot: rot, contacts: contacts };
    }).filter(Boolean);
    // corpi spostati nell'anteprima ma non simulati (Static, Dead): si aggiorna solo la posa, senza keyframe
    var still = scene.bodies.filter(function (b) {
      var p = b.props;
      return (!rec.bodies[b.id] || never.indexOf(b.id) >= 0) && !rec.driven[b.id] && (p.moveX || p.moveY || p.moveRot);
    }).map(function (b) { var s = N.startPose(b); return { index: b.layer.index, x: round(s.x), y: round(s.y), rot: round(s.rot) }; });
    return {
      still: still,
      compId: scene.comp.id,
      duplicate: !!scene.globals.duplicate,
      suffix: (N.prefs && N.prefs.suffix) || '_Sim_',   // Preferenze > Exported Composition Suffix Name
      motionBlur: !!scene.globals.motionBlur,
      time: rec.startFrame / rec.fps,
      layers: layers
    };
  };

})(window.Meowton = window.Meowton || {});
