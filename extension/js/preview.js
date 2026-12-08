/* Meowton — anteprima su canvas (con pan e zoom) */
(function (N) {
  'use strict';
  (N.MODULES = N.MODULES || {})['preview.js'] = '0.6.2';   // controllato dalla Diagnostica

  var DEG = Math.PI / 180;
  N.PREVIEW_INSET = 44; // larghezza della barra degli strumenti (px)
  N.VELOCITY_SCALE = 2; // strumento Velocity: 1 px trascinato nella comp = 2 px/s

  function arrow(ctx, x0, y0, x1, y1, color, dpr) {
    var a = Math.atan2(y1 - y0, x1 - x0), h = 8 * dpr;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2 * dpr; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a - 0.4) * h, y1 - Math.sin(a - 0.4) * h);
    ctx.lineTo(x1 - Math.cos(a + 0.4) * h, y1 - Math.sin(a + 0.4) * h);
    ctx.closePath(); ctx.fill();
  }

  function Preview(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = { k: 1, ox: 0, oy: 0 };  // ultima trasformazione usata (in pixel CSS)
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
  }

  Preview.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dpr = dpr;
  };

  Preview.prototype.resetView = function () { this.zoom = 1; this.panX = 0; this.panY = 0; };
  Preview.prototype.pan = function (dx, dy) { this.panX += dx; this.panY += dy; };

  /* Zoom centrato sul punto (x, y) in pixel CSS del canvas */
  Preview.prototype.zoomAt = function (x, y, factor) {
    var z = Math.min(20, Math.max(0.1, this.zoom * factor)), f = z / this.zoom, v = this.view;
    // il punto della comp sotto il cursore resta fermo
    var cx = (x - v.ox) / v.k, cy = (y - v.oy) / v.k;
    this.zoom = z;
    var k = v.k * f;
    var r = this.canvas.getBoundingClientRect(), aw = Math.max(10, r.width - N.PREVIEW_INSET);
    var baseOx = N.PREVIEW_INSET + (aw - this.compW * k) / 2, baseOy = (r.height - this.compH * k) / 2;
    this.panX = x - cx * k - baseOx;
    this.panY = y - cy * k - baseOy;
  };

  /* Zoom centrato sul centro dell'anteprima (slider e pulsanti) */
  Preview.prototype.setZoom = function (z) {
    var r = this.canvas.getBoundingClientRect();
    this.zoomAt(r.width / 2, r.height / 2, z / this.zoom);
  };

  /* Posizione e rotazione di un corpo al frame indicato. */
  Preview.prototype.transformAt = function (body, rec, frame) {
    if (rec) {
      var r = rec.bodies[body.id];
      if (r && frame < rec.frameCount) return { x: r.x[frame], y: r.y[frame], rot: r.rot[frame] };
      var d = rec.driven[body.id];
      if (d) { var i = Math.min(frame, d.x.length - 1); return { x: d.x[i], y: d.y[i], rot: d.rot[i] }; }
    }
    return N.startPose(body);
  };

  function shapePath(ctx, geo, k) {
    ctx.beginPath();
    if (geo.kind === 'circle') {
      ctx.arc(geo.cx * k, geo.cy * k, geo.r * k, 0, Math.PI * 2);
      ctx.moveTo(geo.cx * k, geo.cy * k);
      ctx.lineTo((geo.cx + geo.r) * k, geo.cy * k); // raggio: rende visibile la rotazione
    } else if (geo.kind === 'poly') {
      geo.pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0] * k, p[1] * k); else ctx.moveTo(p[0] * k, p[1] * k); });
      ctx.closePath();
    } else if (geo.kind === 'multi') {
      // contorno vero del livello (le forme aperte come linee)
      geo.outline.forEach(function (o) {
        o.pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0] * k, p[1] * k); else ctx.moveTo(p[0] * k, p[1] * k); });
        if (o.closed) ctx.closePath();
      });
    } else {
      ctx.rect((geo.cx - geo.hw) * k, (geo.cy - geo.hh) * k, geo.hw * 2 * k, geo.hh * 2 * k);
    }
  }

  /* opts: { jsel: Set dei giunti selezionati, tool: 'select'|'hand'|'anchor'|'gravity'|'velocity', gravityDrag: [x0,y0,x1,y1] } */
  Preview.prototype.draw = function (scene, rec, frame, selected, opts) {
    opts = opts || {};
    var jsel = opts.jsel || new Set();
    // View Options di Newton: Shapes, Mesh, Bounding Box, Local Axes, Joints, Comp Bounds
    var view = Object.assign({ shapes: true, mesh: false, bbox: false, axes: false, joints: true, bounds: true }, opts.view || {});
    var ctx = this.ctx, cw = this.canvas.width, ch = this.canvas.height, dpr = this.dpr || 1, self = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b1b1b';
    ctx.fillRect(0, 0, cw, ch);
    if (!scene) return;

    var W = scene.comp.width, H = scene.comp.height;
    this.compW = W; this.compH = H;
    // a sinistra c'è la barra degli strumenti: l'inquadratura parte dopo
    var inset = N.PREVIEW_INSET * dpr, aw = Math.max(10, cw - inset);
    var k = Math.min(aw / W, ch / H) * 0.9 * this.zoom;
    var ox = inset + (aw - W * k) / 2 + this.panX * dpr, oy = (ch - H * k) / 2 + this.panY * dpr;
    this.view = { k: k / dpr, ox: ox / dpr, oy: oy / dpr };

    ctx.fillStyle = opts.bg || '#2a2a2a';   // colore di sfondo (come Newton: quello della comp)
    ctx.fillRect(ox, oy, W * k, H * k);

    // Muri
    var g = scene.globals, wl = 6 * dpr, pr = N.prefs;
    ctx.strokeStyle = pr.compBoundsColor; ctx.lineWidth = 1 * dpr;
    if (view.bounds) ctx.strokeRect(ox, oy, W * k, H * k);
    ctx.fillStyle = pr.compBoundsColor;
    var wsAll = g.wallSettings || N.defaultWallSettings();
    var wallRect = { bottom: [ox, oy + H * k, W * k, wl], top: [ox, oy - wl, W * k, wl], left: [ox - wl, oy, wl, H * k], right: [ox + W * k, oy, wl, H * k] };
    N.WALL_SIDES.forEach(function (side) {
      if (!g.walls[side]) return;
      var r = wallRect[side], c = wsAll[side];
      ctx.save();
      if (c.teleport) { ctx.fillStyle = '#3ec7e8'; ctx.globalAlpha = 0.8; }      // portale (Looping World)
      else if (c.oneSided) ctx.globalAlpha = 0.5;                              // muro a senso unico
      ctx.fillRect(r[0], r[1], r[2], r[3]);
      ctx.restore();
    });

    // Corpi: dal livello più in basso a quello più in alto, come in After Effects
    for (var i = scene.bodies.length - 1; i >= 0; i--) {
      var b = scene.bodies[i], info = N.typeInfo(b.props.type), t = this.transformAt(b, rec, frame);
      if (b.props.hidden) continue;   // Hidden: non si vede ma partecipa alla simulazione
      // Come in Newton: un corpo il cui livello non è ancora entrato (in-point) resta fermo e semitrasparente
      // nella sua posa iniziale; dopo l'out-point del livello non si vede più.
      var life = rec && rec.life ? rec.life[b.id] : null, waiting = false;
      if (!life && b.layer.inPoint !== undefined) {
        var fps0 = scene.comp.frameRate, f00 = Math.round(scene.globals.startFrame);
        life = { inF: Math.round(b.layer.inPoint * fps0) - f00, outF: b.layer.outPoint === undefined ? Infinity : Math.round(b.layer.outPoint * fps0) - f00 };
      }
      if (life && frame >= life.outF) continue;
      if (life && frame < life.inF) waiting = true;
      var geo = N.bodyGeometry(b.layer, b.props), isSel = selected.has(b.id);
      var edge = b.props.type === 'static' ? pr.staticColor : info.color;
      ctx.save();
      ctx.translate(ox + t.x * k, oy + t.y * k);
      ctx.rotate(t.rot * DEG);
      if (view.mesh) {   // rappresentazione interna: i pezzi convessi usati dal motore
        ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.8 * dpr;
        (geo.kind === 'multi' ? geo.parts : geo.kind === 'poly' ? [geo.pts] : []).forEach(function (pp) {
          ctx.beginPath(); pp.forEach(function (q, n) { if (n) ctx.lineTo(q[0] * k, q[1] * k); else ctx.moveTo(q[0] * k, q[1] * k); }); ctx.closePath(); ctx.stroke();
        });
        if (geo.kind === 'box') ctx.strokeRect((geo.cx - geo.hw) * k, (geo.cy - geo.hh) * k, geo.hw * 2 * k, geo.hh * 2 * k);
        if (geo.kind === 'circle') { ctx.beginPath(); ctx.arc(geo.cx * k, geo.cy * k, geo.r * k, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }
      if (view.axes) {   // assi locali: X rosso, Y verde
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeStyle = '#ff3b3b'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30 * dpr, 0); ctx.stroke();
        ctx.strokeStyle = '#3bff5a'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30 * dpr); ctx.stroke();
      }
      if (!view.shapes) { ctx.restore(); continue; }
      shapePath(ctx, geo, k);
      ctx.globalAlpha = waiting ? 0.18 : (b.props.type === 'dead' ? 0.15 : 0.45);
      ctx.fillStyle = waiting ? '#ffffff' : N.bodyColor(b);   // parametro Color del corpo
      ctx.fill();
      ctx.globalAlpha = waiting && !isSel ? 0 : 1;
      ctx.setLineDash(b.props.type === 'dead' ? [4 * dpr, 4 * dpr] : []);
      ctx.lineWidth = (isSel ? pr.selWidth : 1.2) * dpr;
      ctx.strokeStyle = isSel ? pr.selColor : edge;
      ctx.stroke();
      ctx.fillStyle = isSel ? pr.selColor : edge;
      if (!waiting) ctx.fillRect(-2 * dpr, -2 * dpr, 4 * dpr, 4 * dpr);
      ctx.globalAlpha = 1;
      ctx.restore();
      if (view.bbox) {   // riquadro allineato agli assi
        var wv = N.worldVertices(b, t), bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        wv.forEach(function (q) { bx0 = Math.min(bx0, q[0]); by0 = Math.min(by0, q[1]); bx1 = Math.max(bx1, q[0]); by1 = Math.max(by1, q[1]); });
        ctx.save(); ctx.strokeStyle = '#ffd54a'; ctx.globalAlpha = 0.7; ctx.lineWidth = 1 * dpr;
        ctx.strokeRect(ox + bx0 * k, oy + by0 * k, (bx1 - bx0) * k, (by1 - by0) * k); ctx.restore();
      }

      // Grenade selezionato: i raggi dell'esplosione (primo scoppio)
      if (b.props.grenade && isSel && b.props.grenadeBlasts && b.props.grenadeBlasts.length) {
        var gr = b.props.grenadeBlasts[0].radius * k, nr = Math.max(4, b.props.grenadeRays || 64);
        ctx.save(); ctx.strokeStyle = '#ff8a3d'; ctx.globalAlpha = 0.35; ctx.lineWidth = 1 * dpr; ctx.beginPath();
        for (var ri = 0; ri < nr; ri++) { var ra = ri / nr * Math.PI * 2; ctx.moveTo(ox + t.x * k, oy + t.y * k); ctx.lineTo(ox + t.x * k + Math.cos(ra) * gr, oy + t.y * k + Math.sin(ra) * gr); }
        ctx.stroke(); ctx.restore();
      }

      // AEmatic selezionato: ancora della connessione al percorso di After Effects
      if (b.props.type === 'aematic' && isSel) {
        var an = N.aematicAnchor(b, t), ax = ox + an[0] * k, ay = oy + an[1] * k;
        ctx.strokeStyle = info.color; ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath(); ctx.arc(ax, ay, 5 * dpr, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax - 8 * dpr, ay); ctx.lineTo(ax + 8 * dpr, ay); ctx.moveTo(ax, ay - 8 * dpr); ctx.lineTo(ax, ay + 8 * dpr); ctx.stroke();
      }
    }

    // Giunti
    var tf = function (id) { return self.transformAt(N.bodyById(scene, id), rec, frame); };
    var P = function (pt) { return [ox + pt[0] * k, oy + pt[1] * k]; };
    ctx.setLineDash([]);
    (view.joints ? scene.joints : []).forEach(function (j) {
      var info = N.jointInfo(j.type), sel = jsel.has(j.id);
      ctx.strokeStyle = sel ? pr.selJointColor : (pr.jointColors[j.type] || info.color);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = (sel ? pr.jointWidth + 1 : pr.jointWidth) * dpr;

      if (info.kind === 'multi') {
        var pts = j.bodies.map(function (id) { var t = tf(id); return [t.x, t.y]; });
        var c = pts.reduce(function (a, p) { return [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length]; }, [0, 0]);
        pts.sort(function (p, q) { return Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]); });
        ctx.beginPath();
        pts.forEach(function (p, n) { var s = P(p); if (n) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
        ctx.closePath();
        ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]);
        return;
      }

      var a = N.jointAnchors(scene, j, tf).map(P);
      if (info.kind === 'two') {
        ctx.beginPath();
        if (j.type === 'spring') {
          // molla a zig-zag
          var dx = a[1][0] - a[0][0], dy = a[1][1] - a[0][1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, n = 12;
          ctx.moveTo(a[0][0], a[0][1]);
          for (var s = 1; s < n; s++) {
            var side = (s % 2 ? 1 : -1) * 5 * dpr;
            ctx.lineTo(a[0][0] + dx * s / n + nx * side, a[0][1] + dy * s / n + ny * side);
          }
          ctx.lineTo(a[1][0], a[1][1]);
        } else {
          ctx.moveTo(a[0][0], a[0][1]); ctx.lineTo(a[1][0], a[1][1]);
        }
        ctx.stroke();
        a.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 3.5 * dpr, 0, Math.PI * 2); ctx.fill(); });
        return;
      }

      // Giunti a punto singolo
      var p0 = a[0], r = 6 * dpr;
      ctx.beginPath(); ctx.arc(p0[0], p0[1], r, 0, Math.PI * 2); ctx.stroke();
      if (j.type === 'weld') {
        ctx.beginPath(); ctx.moveTo(p0[0] - r, p0[1] - r); ctx.lineTo(p0[0] + r, p0[1] + r);
        ctx.moveTo(p0[0] + r, p0[1] - r); ctx.lineTo(p0[0] - r, p0[1] + r); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(p0[0], p0[1], 2 * dpr, 0, Math.PI * 2); ctx.fill();
      }
      if (j.type === 'piston' || j.type === 'wheel') {
        var aa = j.props.axisAngle * DEG, L = 28 * dpr;
        ctx.setLineDash([4 * dpr, 3 * dpr]);
        ctx.beginPath();
        ctx.moveTo(p0[0] - Math.cos(aa) * L, p0[1] - Math.sin(aa) * L);
        ctx.lineTo(p0[0] + Math.cos(aa) * L, p0[1] + Math.sin(aa) * L);
        ctx.stroke(); ctx.setLineDash([]);
      }
      if (j.b !== null && j.type !== 'wheel') {
        // linea sottile verso il secondo corpo
        var tb = tf(j.b), q = P([tb.x, tb.y]);
        ctx.globalAlpha = 0.4; ctx.lineWidth = 1 * dpr;
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });

    // Strumento Anchor (Y): maniglie dei giunti selezionati (quadrati = aggancio, cerchi = asse)
    if (opts.tool === 'anchor') {
      this.jointHandles(scene, rec, frame, jsel).concat(this.aematicHandles(scene, rec, frame, selected)).forEach(function (h) {
        var s = 5 * dpr, x = h.x * dpr, y = h.y * dpr;
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.5 * dpr;
        if (h.index === 'axis') {
          ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillRect(x - s, y - s, s * 2, s * 2); ctx.strokeRect(x - s, y - s, s * 2, s * 2);
        }
      });
    }

    // Strumento Velocity (P): frecce della velocità iniziale dei corpi selezionati
    if (opts.tool === 'velocity' && !rec) {
      scene.bodies.forEach(function (b) {
        if (!selected.has(b.id) || (!b.props.velX && !b.props.velY)) return;
        var s0 = N.startPose(b), a = P([s0.x, s0.y]);
        var e = P([s0.x + b.props.velX / N.VELOCITY_SCALE, s0.y + b.props.velY / N.VELOCITY_SCALE]);
        arrow(ctx, a[0], a[1], e[0], e[1], '#ffb547', dpr);
      });
    }

    // Strumento Gravity (G): freccia in corso di trascinamento
    if (opts.gravityDrag) {
      var gd = opts.gravityDrag;
      arrow(ctx, gd[0] * dpr, gd[1] * dpr, gd[2] * dpr, gd[3] * dpr, '#9ad1ff', dpr);
    }

    // Indicatore della gravità
    var ga = g.gravityAngle * DEG, cx = cw - 28 * dpr, cy = 28 * dpr, len = 16 * dpr;
    var gx = Math.cos(ga), gy = Math.sin(ga);
    ctx.strokeStyle = '#9ad1ff'; ctx.fillStyle = '#9ad1ff'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(cx - gx * len, cy - gy * len); ctx.lineTo(cx + gx * len, cy + gy * len); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + gx * len, cy + gy * len, 3 * dpr, 0, Math.PI * 2); ctx.fill();

  };

  /* Converte un punto del canvas (pixel CSS) in coordinate della comp. */
  Preview.prototype.toComp = function (px, py) {
    var v = this.view;
    return [(px - v.ox) / v.k, (py - v.oy) / v.k];
  };

  /* Maniglie dei giunti in jsel, in pixel CSS del canvas: punti di aggancio e (Piston, Wheel) asse. */
  N.AXIS_HANDLE = 50; // distanza della maniglia dell'asse dal punto di aggancio, in pixel dello schermo
  Preview.prototype.jointHandles = function (scene, rec, frame, jsel) {
    var self = this, v = this.view, out = [];
    if (!scene) return out;
    var tf = function (id) { return self.transformAt(N.bodyById(scene, id), rec, frame); };
    scene.joints.forEach(function (j) {
      if (jsel && !jsel.has(j.id)) return;
      if (N.jointInfo(j.type).kind === 'multi') return;
      N.jointAnchors(scene, j, tf).forEach(function (p, i) {
        var x = v.ox + p[0] * v.k, y = v.oy + p[1] * v.k;
        out.push({ jointId: j.id, index: i, x: x, y: y });
        if (j.type === 'piston' || j.type === 'wheel') {
          var a = j.props.axisAngle * DEG;
          out.push({ jointId: j.id, index: 'axis', x: x + Math.cos(a) * N.AXIS_HANDLE, y: y + Math.sin(a) * N.AXIS_HANDLE, ox: x, oy: y });
        }
      });
    });
    return out;
  };

  /* Maniglie delle ancore AEmatic dei corpi selezionati, in pixel CSS. */
  Preview.prototype.aematicHandles = function (scene, rec, frame, selected) {
    var self = this, v = this.view, out = [];
    if (!scene) return out;
    scene.bodies.forEach(function (b) {
      if (b.props.type !== 'aematic' || !selected.has(b.id)) return;
      var a = N.aematicAnchor(b, self.transformAt(b, rec, frame));
      out.push({ bodyId: b.id, index: 'aem', x: v.ox + a[0] * v.k, y: v.oy + a[1] * v.k });
    });
    return out;
  };

  /* Maniglia (dei giunti selezionati o delle ancore AEmatic dei corpi selezionati) sotto il punto in pixel CSS, o null. */
  Preview.prototype.hitJointHandle = function (scene, rec, frame, px, py, jsel, selected) {
    var best = null, bestD = 9;
    this.jointHandles(scene, rec, frame, jsel).concat(selected ? this.aematicHandles(scene, rec, frame, selected) : []).forEach(function (h) {
      var d = Math.hypot(h.x - px, h.y - py);
      if (d < bestD) { bestD = d; best = h; }
    });
    return best;
  };

  /* Giunto più vicino al punto (linee e punti di aggancio), entro 6 px, o null. */
  Preview.prototype.hitJoint = function (scene, rec, frame, px, py) {
    var self = this, v = this.view, best = null, bestD = 6;
    var tf = function (id) { return self.transformAt(N.bodyById(scene, id), rec, frame); };
    function segD(p, a, b) {
      var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      var t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
    }
    scene.joints.forEach(function (j) {
      if (N.jointInfo(j.type).kind === 'multi') return;
      var a = N.jointAnchors(scene, j, tf).map(function (p) { return [v.ox + p[0] * v.k, v.oy + p[1] * v.k]; });
      var d = a.length === 2 ? segD([px, py], a[0], a[1]) : Math.hypot(px - a[0][0], py - a[0][1]) - 4;
      if (d < bestD) { bestD = d; best = j.id; }
    });
    return best;
  };

  /* Restituisce l'id del corpo sotto il punto (coordinate CSS del canvas), o null. */
  Preview.prototype.hitTest = function (scene, rec, frame, px, py) {
    if (!scene) return null;
    var v = this.view;
    var x = (px - v.ox) / v.k, y = (py - v.oy) / v.k; // coordinate della comp
    for (var i = 0; i < scene.bodies.length; i++) {
      var b = scene.bodies[i];
      if (b.props.hidden) continue;
      var t = this.transformAt(b, rec, frame), geo = N.bodyGeometry(b.layer, b.props);
      var a = -t.rot * DEG, dx = x - t.x, dy = y - t.y;
      var lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (geo.kind === 'circle') {
        if (Math.hypot(lx - geo.cx, ly - geo.cy) <= geo.r) return b.id;
      } else if (geo.kind === 'poly' || geo.kind === 'multi') {
        var polys = geo.kind === 'poly' ? [geo.pts] : geo.parts;
        for (var q = 0; q < polys.length; q++) {
          var inside = false, p = polys[q];
          for (var m = 0, n = p.length - 1; m < p.length; n = m++) {
            if ((p[m][1] > ly) !== (p[n][1] > ly) && lx < (p[n][0] - p[m][0]) * (ly - p[m][1]) / (p[n][1] - p[m][1]) + p[m][0]) inside = !inside;
          }
          if (inside) return b.id;
        }
      } else if (Math.abs(lx - geo.cx) <= geo.hw && Math.abs(ly - geo.cy) <= geo.hh) {
        return b.id;
      }
    }
    return null;
  };

  N.Preview = Preview;
})(window.Meowton = window.Meowton || {});
