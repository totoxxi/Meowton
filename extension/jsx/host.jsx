/*
 * Meowton — host script (ExtendScript, gira dentro After Effects)
 * Legge i livelli della composizione attiva e scrive i keyframe della simulazione.
 * ExtendScript è ES3: niente forEach, niente let/const, niente JSON garantito.
 */

var Meowton = Meowton || {};
Meowton.VERSION = "0.7.1";   // deve coincidere con la versione del pannello (Diagnostica)

/* ---------- JSON minimale (ES3) ---------- */
Meowton.toJSON = function (v) {
    var t = typeof v, i, out, k;
    if (v === null || v === undefined) { return "null"; }
    if (t === "number") { return isFinite(v) ? String(v) : "null"; }
    if (t === "boolean") { return v ? "true" : "false"; }
    if (t === "string") {
        return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
            .replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
    }
    if (v instanceof Array) {
        out = [];
        for (i = 0; i < v.length; i++) { out.push(Meowton.toJSON(v[i])); }
        return "[" + out.join(",") + "]";
    }
    out = [];
    for (k in v) {
        if (v.hasOwnProperty(k)) { out.push(Meowton.toJSON(k) + ":" + Meowton.toJSON(v[k])); }
    }
    return "{" + out.join(",") + "}";
};

Meowton.ok = function (data) { return Meowton.toJSON({ ok: true, data: data }); };
Meowton.fail = function (msg) { return Meowton.toJSON({ ok: false, error: String(msg) }); };

/* Diagnostica: versione di host.jsx e ambiente di After Effects */
Meowton.ping = function () {
    var comp = app.project ? app.project.activeItem : null;
    return Meowton.ok({
        version: Meowton.VERSION,
        ae: app.version,
        build: app.buildNumber,
        os: $.os,
        locale: $.locale,
        project: app.project && app.project.file ? app.project.file.name : "(non salvato)",
        activeComp: comp && comp instanceof CompItem ? comp.name + " (" + comp.numLayers + " livelli)" : "(nessuna comp attiva)"
    });
};

Meowton.findCompById = function (id) {
    var i, it;
    for (i = 1; i <= app.project.numItems; i++) {
        it = app.project.item(i);
        if (it instanceof CompItem && it.id === id) { return it; }
    }
    return null;
};

Meowton.layerKind = function (layer) {
    if (layer instanceof CameraLayer) { return "camera"; }
    if (layer instanceof LightLayer) { return "light"; }
    if (layer instanceof TextLayer) { return "text"; }
    if (layer instanceof ShapeLayer) { return "shape"; }
    if (layer.nullLayer) { return "null"; }
    if (layer.adjustmentLayer) { return "adjustment"; }
    if (layer.source instanceof CompItem) { return "precomp"; }
    if (layer.source && layer.source.mainSource instanceof SolidSource) { return "solid"; }
    return "footage";
};

/* ---------- Contorno reale del livello (tracciati, forme, maschere) ---------- */
Meowton.MAX_CONTOUR_POINTS = 4000;

Meowton.bezierPoints = function (out, xf, p0, p1, p2, p3) {
    var k, t, u, x, y;
    for (k = 1; k <= 3; k++) {
        t = k / 4; u = 1 - t;
        x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
        y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
        out.push(xf([x, y]));
    }
};

Meowton.shapePoints = function (shape, out, xf) {
    var v = shape.vertices, ti = shape.inTangents, to = shape.outTangents, n = v.length, i, j;
    for (i = 0; i < n && out.length < Meowton.MAX_CONTOUR_POINTS; i++) {
        out.push(xf([v[i][0], v[i][1]]));
        j = (i + 1) % n;
        if (j === 0 && !shape.closed) { break; }
        if (to[i][0] !== 0 || to[i][1] !== 0 || ti[j][0] !== 0 || ti[j][1] !== 0) {
            Meowton.bezierPoints(out, xf, v[i], [v[i][0] + to[i][0], v[i][1] + to[i][1]],
                [v[j][0] + ti[j][0], v[j][1] + ti[j][1]], v[j]);
        }
    }
};

Meowton.ellipsePoints = function (out, xf, cx, cy, rx, ry) {
    var k, a;
    for (k = 0; k < 16; k++) {
        a = k / 16 * Math.PI * 2;
        out.push(xf([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]));
    }
};

/* Trasformazione di un gruppo di forme, composta con quella del gruppo padre */
Meowton.groupTransform = function (tg, parentXf, t) {
    var a = tg.property("ADBE Vector Anchor").valueAtTime(t, false);
    var p = tg.property("ADBE Vector Position").valueAtTime(t, false);
    var s = tg.property("ADBE Vector Scale").valueAtTime(t, false);
    var r = tg.property("ADBE Vector Rotation").valueAtTime(t, false) * Math.PI / 180;
    var c = Math.cos(r), sn = Math.sin(r);
    return function (pt) {
        var x = (pt[0] - a[0]) * s[0] / 100, y = (pt[1] - a[1]) * s[1] / 100;
        return parentXf([x * c - y * sn + p[0], x * sn + y * c + p[1]]);
    };
};

Meowton.collectVectors = function (group, xf, out, t) {
    var i, p, mn, v;
    for (i = 1; i <= group.numProperties && out.length < Meowton.MAX_CONTOUR_POINTS; i++) {
        p = group.property(i);
        if (p.enabled === false) { continue; }
        mn = p.matchName;
        if (mn === "ADBE Vector Group") {
            Meowton.collectVectors(p.property("ADBE Vectors Group"),
                Meowton.groupTransform(p.property("ADBE Vector Transform Group"), xf, t), out, t);
        } else if (mn === "ADBE Vector Shape - Group") {
            Meowton.shapePoints(p.property("ADBE Vector Shape").valueAtTime(t, false), out, xf);
        } else if (mn === "ADBE Vector Shape - Rect") {
            var rs = p.property("ADBE Vector Rect Size").valueAtTime(t, false);
            var rp = p.property("ADBE Vector Rect Position").valueAtTime(t, false);
            var rr = Math.min(p.property("ADBE Vector Rect Roundness").valueAtTime(t, false), rs[0] / 2, rs[1] / 2);
            if (rr > 0.5) {
                // angoli arrotondati (es. forme a pillola): 5 punti per ogni arco
                var corners = [[rs[0] / 2 - rr, -rs[1] / 2 + rr, -90], [rs[0] / 2 - rr, rs[1] / 2 - rr, 0],
                    [-rs[0] / 2 + rr, rs[1] / 2 - rr, 90], [-rs[0] / 2 + rr, -rs[1] / 2 + rr, 180]], ci, ck, ang;
                for (ci = 0; ci < 4; ci++) {
                    for (ck = 0; ck <= 4; ck++) {
                        ang = (corners[ci][2] + ck * 22.5) * Math.PI / 180;
                        out.push(xf([rp[0] + corners[ci][0] + Math.cos(ang) * rr, rp[1] + corners[ci][1] + Math.sin(ang) * rr]));
                    }
                }
            } else {
                out.push(xf([rp[0] - rs[0] / 2, rp[1] - rs[1] / 2]), xf([rp[0] + rs[0] / 2, rp[1] - rs[1] / 2]),
                    xf([rp[0] + rs[0] / 2, rp[1] + rs[1] / 2]), xf([rp[0] - rs[0] / 2, rp[1] + rs[1] / 2]));
            }
        } else if (mn === "ADBE Vector Shape - Ellipse") {
            v = p.property("ADBE Vector Ellipse Size").valueAtTime(t, false);
            var ep = p.property("ADBE Vector Ellipse Position").valueAtTime(t, false);
            Meowton.ellipsePoints(out, xf, ep[0], ep[1], v[0] / 2, v[1] / 2);
        } else if (mn === "ADBE Vector Shape - Star") {
            v = p.property("ADBE Vector Star Outer Radius").valueAtTime(t, false);
            var sp = p.property("ADBE Vector Star Position").valueAtTime(t, false);
            Meowton.ellipsePoints(out, xf, sp[0], sp[1], v, v);
        }
    }
};

/* Restituisce i punti del contorno nello spazio del livello, oppure null. */
Meowton.layerContour = function (layer, kind, t) {
    var out = [], ident = function (pt) { return pt; }, i, m;
    var masks = layer.property("ADBE Mask Parade");
    if (masks && masks.numProperties > 0) {
        for (i = 1; i <= masks.numProperties; i++) {
            m = masks.property(i);
            if (m.maskMode !== MaskMode.NONE && m.maskMode !== MaskMode.SUBTRACT) {
                Meowton.shapePoints(m.property("ADBE Mask Shape").valueAtTime(t, false), out, ident);
            }
        }
    }
    if (!out.length && kind === "shape") {
        Meowton.collectVectors(layer.property("ADBE Root Vectors Group"), ident, out, t);
    }
    if (out.length < 3) { return null; }
    for (i = 0; i < out.length; i++) {
        out[i] = [Math.round(out[i][0] * 100) / 100, Math.round(out[i][1] * 100) / 100];
    }
    return out;
};


/* ---------- Tracciati del livello (per Mesh Precision, forme concave, forme aperte, Separating Shapes) ----------
   Ogni tracciato: { v: vertici, i: tangenti in, o: tangenti out, closed, stroke (spessore del tratto), hole (maschera Subtract) }
   nello spazio del livello. Le curve si dividono in segmenti nel pannello, secondo Mesh Precision. */
Meowton.KAPPA = 0.5522847498;
Meowton.xfPath = function (v, ti, to, closed, xf, stroke) {
    var out = { v: [], i: [], o: [], closed: !!closed, stroke: stroke || 0 }, k, p, a, b;
    for (k = 0; k < v.length; k++) {
        p = xf(v[k]);
        a = xf([v[k][0] + ti[k][0], v[k][1] + ti[k][1]]);
        b = xf([v[k][0] + to[k][0], v[k][1] + to[k][1]]);
        out.v.push([p[0], p[1]]); out.i.push([a[0] - p[0], a[1] - p[1]]); out.o.push([b[0] - p[0], b[1] - p[1]]);
    }
    return out;
};
Meowton.zeroTangents = function (n) { var t = [], k; for (k = 0; k < n; k++) { t.push([0, 0]); } return t; };
Meowton.groupStroke = function (group) {
    var i, p;
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        if (p.matchName === "ADBE Vector Graphic - Stroke" && p.enabled !== false) {
            try { return p.property("ADBE Vector Stroke Width").value; } catch (e) { return 0; }
        }
    }
    return 0;
};
Meowton.collectPaths = function (group, xf, out, t) {
    var i, p, mn, k, sw = Meowton.groupStroke(group);
    for (i = 1; i <= group.numProperties && out.length < 200; i++) {
        p = group.property(i);
        if (p.enabled === false) { continue; }
        mn = p.matchName;
        if (mn === "ADBE Vector Group") {
            Meowton.collectPaths(p.property("ADBE Vectors Group"),
                Meowton.groupTransform(p.property("ADBE Vector Transform Group"), xf, t), out, t);
        } else if (mn === "ADBE Vector Shape - Group") {
            var sh = p.property("ADBE Vector Shape").valueAtTime(t, false);
            out.push(Meowton.xfPath(sh.vertices, sh.inTangents, sh.outTangents, sh.closed, xf, sw));
        } else if (mn === "ADBE Vector Shape - Rect") {
            var rs = p.property("ADBE Vector Rect Size").valueAtTime(t, false);
            var rp = p.property("ADBE Vector Rect Position").valueAtTime(t, false);
            var rr = Math.min(p.property("ADBE Vector Rect Roundness").valueAtTime(t, false), rs[0] / 2, rs[1] / 2);
            var x0 = rp[0] - rs[0] / 2, x1 = rp[0] + rs[0] / 2, y0 = rp[1] - rs[1] / 2, y1 = rp[1] + rs[1] / 2, c = rr * Meowton.KAPPA;
            if (rr > 0.5) {
                out.push(Meowton.xfPath(
                    [[x0 + rr, y0], [x1 - rr, y0], [x1, y0 + rr], [x1, y1 - rr], [x1 - rr, y1], [x0 + rr, y1], [x0, y1 - rr], [x0, y0 + rr]],
                    [[-c, 0], [0, 0], [0, -c], [0, 0], [c, 0], [0, 0], [0, c], [0, 0]],
                    [[0, 0], [c, 0], [0, 0], [0, c], [0, 0], [-c, 0], [0, 0], [0, -c]], true, xf, sw));
            } else {
                out.push(Meowton.xfPath([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Meowton.zeroTangents(4), Meowton.zeroTangents(4), true, xf, sw));
            }
        } else if (mn === "ADBE Vector Shape - Ellipse") {
            var es = p.property("ADBE Vector Ellipse Size").valueAtTime(t, false);
            var ep = p.property("ADBE Vector Ellipse Position").valueAtTime(t, false);
            var rx = es[0] / 2, ry = es[1] / 2, cx = rx * Meowton.KAPPA, cy = ry * Meowton.KAPPA;
            out.push(Meowton.xfPath(
                [[ep[0], ep[1] - ry], [ep[0] + rx, ep[1]], [ep[0], ep[1] + ry], [ep[0] - rx, ep[1]]],
                [[-cx, 0], [0, -cy], [cx, 0], [0, cy]], [[cx, 0], [0, cy], [-cx, 0], [0, -cy]], true, xf, sw));
        } else if (mn === "ADBE Vector Shape - Star") {
            var type = p.property("ADBE Vector Star Type").valueAtTime(t, false);  // 1 = stella, 2 = poligono
            var np = Math.max(3, Math.round(p.property("ADBE Vector Star Points").valueAtTime(t, false)));
            var spos = p.property("ADBE Vector Star Position").valueAtTime(t, false);
            var srot = p.property("ADBE Vector Star Rotation").valueAtTime(t, false) * Math.PI / 180;
            var ro = p.property("ADBE Vector Star Outer Radius").valueAtTime(t, false), ri = ro;
            try { if (type === 1) { ri = p.property("ADBE Vector Star Inner Radius").valueAtTime(t, false); } } catch (e2) { }
            var pts = [], steps = type === 1 ? np * 2 : np, a, rad;
            for (k = 0; k < steps; k++) {
                a = srot - Math.PI / 2 + k * Math.PI * 2 / steps;
                rad = (type === 1 && k % 2) ? ri : ro;
                pts.push([spos[0] + Math.cos(a) * rad, spos[1] + Math.sin(a) * rad]);
            }
            out.push(Meowton.xfPath(pts, Meowton.zeroTangents(steps), Meowton.zeroTangents(steps), true, xf, sw));
        }
    }
};
Meowton.layerPaths = function (layer, kind, t) {
    var out = [], ident = function (pt) { return pt; }, i, m, sh;
    var masks = layer.property("ADBE Mask Parade");
    if (masks && masks.numProperties > 0) {
        for (i = 1; i <= masks.numProperties; i++) {
            m = masks.property(i);
            if (m.maskMode === MaskMode.NONE) { continue; }
            sh = m.property("ADBE Mask Shape").valueAtTime(t, false);
            var path = Meowton.xfPath(sh.vertices, sh.inTangents, sh.outTangents, sh.closed, ident, 0);
            path.hole = m.maskMode === MaskMode.SUBTRACT;
            out.push(path);
        }
    }
    if (!out.length && kind === "shape") { Meowton.collectPaths(layer.property("ADBE Root Vectors Group"), ident, out, t); }
    if (!out.length && kind === "text") { out = Meowton.textPaths(layer, t); }
    for (i = 0; i < out.length; i++) {
        var P = out[i], k;
        for (k = 0; k < P.v.length; k++) {
            P.v[k] = [Math.round(P.v[k][0] * 100) / 100, Math.round(P.v[k][1] * 100) / 100];
            P.i[k] = [Math.round(P.i[k][0] * 100) / 100, Math.round(P.i[k][1] * 100) / 100];
            P.o[k] = [Math.round(P.o[k][0] * 100) / 100, Math.round(P.o[k][1] * 100) / 100];
        }
    }
    return out.length ? out : null;
};
/* Testo: come Newton si usa il contorno dei caratteri. After Effects lo dà solo con «Crea forme da testo»:
   si crea un livello forma temporaneo, si leggono i tracciati e lo si elimina. */
Meowton.textPaths = function (layer, t) {
    var comp = layer.containingComp, out = [], sel = comp.selectedLayers, i, tmp = null;
    try {
        for (i = 0; i < sel.length; i++) { sel[i].selected = false; }
        layer.selected = true;
        var before = comp.numLayers;
        // il nome del menu cambia con la lingua di After Effects: se non si trova, si usa l'ID del comando (3781)
        var cmd = app.findMenuCommandId("Create Shapes from Text");
        app.beginUndoGroup("Meowton: contorno del testo");
        app.executeCommand(cmd ? cmd : 3781);
        if (comp.numLayers > before) {
            for (i = 1; i <= comp.numLayers; i++) {
                if (comp.layer(i) instanceof ShapeLayer && comp.layer(i).selected) { tmp = comp.layer(i); break; }
            }
        }
        if (tmp) {
            // il livello forma creato ha la stessa trasformazione del testo: i tracciati sono già nello spazio del livello di testo
            var a1 = tmp.property("ADBE Transform Group").property("ADBE Anchor Point").valueAtTime(t, false);
            var a0 = layer.property("ADBE Transform Group").property("ADBE Anchor Point").valueAtTime(t, false);
            var p1 = tmp.property("ADBE Transform Group").property("ADBE Position").valueAtTime(t, false);
            var p0 = layer.property("ADBE Transform Group").property("ADBE Position").valueAtTime(t, false);
            var dx = (p1[0] - a1[0]) - (p0[0] - a0[0]), dy = (p1[1] - a1[1]) - (p0[1] - a0[1]);
            Meowton.collectPaths(tmp.property("ADBE Root Vectors Group"), function (pt) { return [pt[0] + dx, pt[1] + dy]; }, out, t);
            tmp.remove();
        }
        app.endUndoGroup();
    } catch (e) { out = []; if (tmp) { try { tmp.remove(); } catch (e3) { } } try { app.endUndoGroup(); } catch (e5) { } }
    try { layer.selected = false; for (i = 0; i < sel.length; i++) { sel[i].selected = true; } } catch (e4) { }
    return out;
};

/* Separating Shapes: ogni maschera o gruppo di forme diventa un livello di After Effects separato */
Meowton.shapeCount = function (layer) {
    var masks = layer.property("ADBE Mask Parade"), n = 0, i;
    if (masks && masks.numProperties > 1) {
        for (i = 1; i <= masks.numProperties; i++) { if (masks.property(i).maskMode !== MaskMode.NONE) { n++; } }
        return n;
    }
    if (layer instanceof ShapeLayer) {
        var root = layer.property("ADBE Root Vectors Group");
        for (i = 1; i <= root.numProperties; i++) { if (root.property(i).matchName === "ADBE Vector Group" && root.property(i).enabled) { n++; } }
    }
    return n;
};
Meowton.separateShapes = function (encoded) {
    var req;
    try { req = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili."); }
    var comp = Meowton.findCompById(req.compId);
    if (!comp) { return Meowton.fail("Composizione non trovata."); }
    app.beginUndoGroup("Meowton: Separating Shapes");
    try {
        var done = 0, i, k, j, layer, n, useMasks, copy, coll, idx = req.indices.slice().sort(function (a, b) { return b - a; });
        for (i = 0; i < idx.length; i++) {
            layer = comp.layer(idx[i]);
            if (!layer) { continue; }
            var masks = layer.property("ADBE Mask Parade");
            useMasks = masks && masks.numProperties > 1;
            var items = [];
            if (useMasks) { for (k = 1; k <= masks.numProperties; k++) { if (masks.property(k).maskMode !== MaskMode.NONE) { items.push(k); } } }
            else {
                var root = layer.property("ADBE Root Vectors Group");
                for (k = 1; k <= root.numProperties; k++) { if (root.property(k).matchName === "ADBE Vector Group" && root.property(k).enabled) { items.push(k); } }
            }
            n = items.length;
            if (n < 2) { continue; }
            var baseName = layer.name;
            for (k = n - 1; k >= 0; k--) {
                copy = k === 0 ? layer : layer.duplicate();
                coll = useMasks ? copy.property("ADBE Mask Parade") : copy.property("ADBE Root Vectors Group");
                for (j = coll.numProperties; j >= 1; j--) {
                    if (j !== items[k] && (useMasks || coll.property(j).matchName === "ADBE Vector Group")) { coll.property(j).remove(); }
                }
                copy.name = baseName + " " + (k + 1);
            }
            done++;
        }
        app.endUndoGroup();
        return Meowton.ok({ separated: done });
    } catch (e2) {
        app.endUndoGroup();
        return Meowton.fail("Errore Separating Shapes: " + e2.toString() + " (riga " + e2.line + ")");
    }
};


/* ---------- Samples Browser: crea la comp di un esempio con livelli forma ---------- */
Meowton.addShapeLayer = function (comp, L) {
    var layer = comp.layers.addShape();
    layer.name = L.name;
    var grp = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var vec = grp.property("ADBE Vectors Group"), shp;
    if (L.shape === "ellipse") {
        shp = vec.addProperty("ADBE Vector Shape - Ellipse");
        shp.property("ADBE Vector Ellipse Size").setValue([L.w, L.h]);
    } else {
        shp = vec.addProperty("ADBE Vector Shape - Rect");
        shp.property("ADBE Vector Rect Size").setValue([L.w, L.h]);
        if (L.round) { shp.property("ADBE Vector Rect Roundness").setValue(L.round); }
    }
    var fill = vec.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue([L.color[0], L.color[1], L.color[2], 1]);
    var tr = layer.property("ADBE Transform Group");
    tr.property("ADBE Anchor Point").setValue([0, 0]);
    tr.property("ADBE Position").setValue([L.pos[0], L.pos[1]]);
    tr.property("ADBE Rotate Z").setValue(L.rot || 0);
    if (L.anim && L.anim.length > 1) {
        var k, tp = [], vp = [], vr = [];
        for (k = 0; k < L.anim.length; k++) { tp.push(L.anim[k].t); vp.push([L.anim[k].x, L.anim[k].y]); vr.push(L.anim[k].rot || 0); }
        tr.property("ADBE Position").setValuesAtTimes(tp, vp);
        tr.property("ADBE Rotate Z").setValuesAtTimes(tp, vr);
    }
    if (L.inPoint) { layer.startTime = L.inPoint; }
    return layer;
};
Meowton.createSampleComp = function (encoded) {
    var def;
    try { def = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili."); }
    app.beginUndoGroup("Meowton: Samples Browser");
    try {
        var c = def.comp, prev = app.project.activeItem;
        var comp = app.project.items.addComp(c.name, c.width, c.height, 1, c.duration, c.fps);
        comp.bgColor = c.bg;
        var i;
        for (i = def.layers.length - 1; i >= 0; i--) { Meowton.addShapeLayer(comp, def.layers[i]); }   // il primo dell'elenco resta il livello 1
        comp.openInViewer();
        app.endUndoGroup();
        return Meowton.ok({ compId: comp.id, previousCompId: prev instanceof CompItem ? prev.id : null });
    } catch (e2) {
        app.endUndoGroup();
        return Meowton.fail("Errore Samples Browser: " + e2.toString() + " (riga " + e2.line + ")");
    }
};
/* Reload Initial Scene: riapre la comp che era aperta prima dell'esempio */
Meowton.openComp = function (compId) {
    var comp = Meowton.findCompById(compId);
    if (!comp) { return Meowton.fail("La comp iniziale non è più nel progetto."); }
    comp.openInViewer();
    return Meowton.ok(true);
};

/* ---------- Auto-Save / Auto-Load, come Newton: file di impostazioni e identificativo nel commento della comp ---------- */
Meowton.autoSaveFolder = function (location, custom) {
    if (location === "custom" && custom) { return new Folder(custom); }
    if (location === "meowton") { return new Folder(Folder.myDocuments.fsName + "/Meowton Settings"); }   // fuori dalla cartella del plugin
    return app.project.file ? app.project.file.parent : null;   // Next to Project
};
Meowton.settingsId = function (comp) {
    var m = /MeowtonSettings_[^\r\n]*/.exec(comp.comment || "");
    return m ? m[0] : null;
};
Meowton.autoSaveSettings = function (encoded) {
    var req;
    try { req = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili."); }
    try {
        var comp = Meowton.findCompById(req.compId);
        if (!comp) { return Meowton.fail("Composizione non trovata."); }
        var folder = Meowton.autoSaveFolder(req.location, req.custom);
        if (!folder) { return Meowton.ok({ skipped: "progetto non salvato" }); }
        if (!folder.exists) { folder.create(); }
        var id = Meowton.settingsId(comp);
        if (!id) {
            var proj = app.project.file ? app.project.file.name.replace(/\.aepx?$/i, "") : "progetto";
            id = ("MeowtonSettings_" + proj + "_" + comp.name + "_" + comp.id).replace(/[\\\/:*?"<>|\r\n]/g, "_");
            comp.comment = (comp.comment ? comp.comment + "\n" : "") + id;
        }
        var f = new File(folder.fsName + "/" + id + ".xml");
        f.encoding = "UTF-8";
        if (!f.open("w")) { return Meowton.fail("Impossibile scrivere " + f.fsName); }
        f.write(req.xml);
        f.close();
        return Meowton.ok({ path: f.fsName });
    } catch (e2) {
        return Meowton.fail("Errore Auto-Save: " + e2.toString());
    }
};
Meowton.autoLoadSettings = function (encoded) {
    var req;
    try { req = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili."); }
    try {
        var comp = Meowton.findCompById(req.compId);
        if (!comp) { return Meowton.ok(null); }
        var id = Meowton.settingsId(comp);
        if (!id) { return Meowton.ok(null); }
        var folder = Meowton.autoSaveFolder(req.location, req.custom);
        if (!folder) { return Meowton.ok(null); }
        var f = new File(folder.fsName + "/" + id + ".xml");
        if (!f.exists) { return Meowton.ok(null); }
        f.encoding = "UTF-8"; f.open("r"); var txt = f.read(); f.close();
        return Meowton.ok({ text: encodeURIComponent(txt), path: f.fsName });
    } catch (e2) {
        return Meowton.fail("Errore Auto-Load: " + e2.toString());
    }
};
Meowton.chooseFolder = function () {
    var f = Folder.selectDialog("Meowton: cartella per il salvataggio automatico");
    return Meowton.ok(f ? f.fsName : null);
};

/* ---------- Lettura della scena ---------- */
Meowton.getScene = function () {
    try {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem)) { return Meowton.fail("Apri una composizione e cliccaci sopra prima di caricarla."); }

        var useSelection = comp.selectedLayers.length > 0;
        var list = useSelection ? comp.selectedLayers : [];
        var i, layer;
        if (!useSelection) {
            for (i = 1; i <= comp.numLayers; i++) { list.push(comp.layer(i)); }
        }

        var t = comp.time, layers = [], skipped = 0;
        for (i = 0; i < list.length; i++) {
            layer = list[i];
            var kind = Meowton.layerKind(layer);
            if (kind === "camera" || kind === "light" || kind === "adjustment") { continue; }
            // Come Newton: si ignorano livelli guida, livelli 3D, livelli solo audio e livelli con il video spento
            if (layer.guideLayer || layer.threeDLayer || !layer.hasVideo || !layer.enabled) { skipped++; continue; }

            var tr = layer.property("ADBE Transform Group");
            var posProp = tr.property("ADBE Position");
            var separated = posProp.dimensionsSeparated;
            var pos = separated
                ? [tr.property("ADBE Position_0").valueAtTime(t, false), tr.property("ADBE Position_1").valueAtTime(t, false)]
                : posProp.valueAtTime(t, false);
            var anchor = tr.property("ADBE Anchor Point").valueAtTime(t, false);
            var scale = tr.property("ADBE Scale").valueAtTime(t, false);
            // "ADBE Rotate Z" è la Rotazione dei livelli 2D e la Rotazione Z dei livelli 3D
            var rot = tr.property("ADBE Rotate Z").valueAtTime(t, false);
            var rect = layer.sourceRectAtTime(t, false);
            var contour = null, paths = null;
            try { contour = Meowton.layerContour(layer, kind, t); } catch (ce) { contour = null; }
            try { paths = Meowton.layerPaths(layer, kind, t); } catch (pe) { paths = null; }

            layers.push({
                index: layer.index,
                name: layer.name,
                kind: kind,
                label: layer.label,
                position: [pos[0], pos[1]],
                anchor: [anchor[0], anchor[1]],
                scale: [scale[0] / 100, scale[1] / 100],
                rotation: rot,
                rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                contour: contour,
                paths: paths,
                shapeCount: Meowton.shapeCount(layer),
                animated: Meowton.isAnimated(tr),
                lastKeyTime: Meowton.lastKeyTime(tr),
                firstKeyTime: Meowton.firstKeyTime(tr),
                layerId: (layer.id !== undefined ? layer.id : null),
                hasParent: layer.parent !== null,
                threeD: layer.threeDLayer,
                inPoint: layer.inPoint,
                outPoint: layer.outPoint
            });
        }

        return Meowton.ok({
            comp: {
                id: comp.id,
                name: comp.name,
                width: comp.width,
                height: comp.height,
                frameRate: comp.frameRate,
                duration: comp.duration,
                workStart: comp.workAreaStart,
                workDuration: comp.workAreaDuration,
                time: t,
                bgColor: comp.bgColor
            },
            fromSelection: useSelection,
            allLayers: Meowton.allLayers(comp),
            skipped: skipped,
            layers: layers
        });
    } catch (e) {
        return Meowton.fail("Errore lettura comp: " + e.toString() + " (riga " + e.line + ")");
    }
};

/* Vero se posizione o rotazione hanno keyframe o espressioni */
Meowton.isAnimated = function (tr) {
    var names = ["ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Rotate Z"], i, p;
    for (i = 0; i < names.length; i++) {
        p = tr.property(names[i]);
        if (p && (p.numKeys > 0 || (p.expressionEnabled && p.expression !== ""))) { return true; }
    }
    return false;
};

/* Tempo dell'ultimo keyframe di posizione o rotazione (-1 se non ce ne sono) */
/* Export Contacts: effetto Controllo cursore «Contacts» con un keyframe (Hold) per ogni contatto; il valore conta i contatti */
Meowton.writeContacts = function (layer, times) {
    var fx = layer.property("ADBE Effect Parade"), sl = null, k, vals = [];
    for (k = 1; k <= fx.numProperties; k++) { if (fx.property(k).name === "Contacts") { sl = fx.property(k); break; } }
    if (!sl) { sl = fx.addProperty("ADBE Slider Control"); sl.name = "Contacts"; }
    var sp = sl.property("ADBE Slider Control-0001");
    Meowton.clearKeys(sp);
    for (k = 0; k < times.length; k++) { vals.push(k + 1); }
    sp.setValuesAtTimes(times, vals);
    for (k = 1; k <= sp.numKeys; k++) { sp.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD); }
};

Meowton.firstKeyTime = function (tr) {
    var names = ["ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Rotate Z"], i, p, t = -1;
    for (i = 0; i < names.length; i++) {
        p = tr.property(names[i]);
        if (p && p.numKeys > 0) { t = t < 0 ? p.keyTime(1) : Math.min(t, p.keyTime(1)); }
    }
    return t;
};
Meowton.lastKeyTime = function (tr) {
    var names = ["ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Rotate Z"], i, p, t = -1;
    for (i = 0; i < names.length; i++) {
        p = tr.property(names[i]);
        if (p && p.numKeys > 0) { t = Math.max(t, p.keyTime(p.numKeys)); }
    }
    return t;
};

/* ---------- File di impostazioni (Load / Save Settings) ---------- */
/* Filtro dei file: stringa su Windows, funzione su macOS */
Meowton.xmlFilter = function (withNwt) {
    if ($.os.indexOf("Windows") >= 0) { return withNwt ? "Impostazioni:*.xml;*.nwt" : "XML:*.xml"; }
    return function (f) { return (f instanceof Folder) || (withNwt ? /\.(xml|nwt)$/i : /\.xml$/i).test(f.name); };
};
Meowton.saveTextFile = function (encodedText, defaultName) {
    try {
        var f = new File(Folder.myDocuments.fsName + "/" + defaultName).saveDlg("Meowton: salva impostazioni", Meowton.xmlFilter());
        if (!f) { return Meowton.ok(null); }
        if (!/\.xml$/i.test(f.name)) { f = new File(f.fsName + ".xml"); }
        f.encoding = "UTF-8";
        if (!f.open("w")) { return Meowton.fail("Impossibile scrivere il file."); }
        f.write(decodeURIComponent(encodedText));
        f.close();
        return Meowton.ok(f.fsName);
    } catch (e) {
        return Meowton.fail("Errore salvataggio: " + e.toString());
    }
};

/* Diagnostica: salva il report di debug come file di testo */
Meowton.saveReport = function (encodedText, defaultName) {
    try {
        var f = new File(Folder.myDocuments.fsName + "/" + defaultName).saveDlg("Meowton: salva report di diagnostica");
        if (!f) { return Meowton.ok(null); }
        if (!/\.txt$/i.test(f.name)) { f = new File(f.fsName + ".txt"); }
        f.encoding = "UTF-8";
        if (!f.open("w")) { return Meowton.fail("Impossibile scrivere il file."); }
        f.write(decodeURIComponent(encodedText));
        f.close();
        return Meowton.ok(f.fsName);
    } catch (e) {
        return Meowton.fail("Errore salvataggio: " + e.toString());
    }
};

Meowton.loadTextFile = function () {
    try {
        var f = File.openDialog("Meowton: carica impostazioni (Meowton .xml o Newton .nwt)", Meowton.xmlFilter(true));
        if (!f) { return Meowton.ok(null); }
        if (/\.nwt$/i.test(f.name)) {
            // file di Newton: binario compresso, passato al pannello byte per byte
            f.encoding = "BINARY";
            if (!f.open("r")) { return Meowton.fail("Impossibile leggere il file."); }
            var bin = f.read(); f.close();
            var hex = [], k, h;
            for (k = 0; k < bin.length; k++) { h = bin.charCodeAt(k).toString(16); hex.push(h.length < 2 ? "0" + h : h); }
            return Meowton.ok({ path: f.fsName, nwt: hex.join("") });
        }
        f.encoding = "UTF-8";
        if (!f.open("r")) { return Meowton.fail("Impossibile leggere il file."); }
        var txt = f.read();
        f.close();
        return Meowton.ok({ path: f.fsName, text: encodeURIComponent(txt) });
    } catch (e) {
        return Meowton.fail("Errore caricamento: " + e.toString());
    }
};

/* ---------- Campionamento dell'animazione (corpi AEmatic e Kinematic) ---------- */
/* Tutti i livelli della comp (per Inherit From della gravità) */
Meowton.allLayers = function (comp) {
    var out = [], i, l;
    for (i = 1; i <= comp.numLayers; i++) {
        l = comp.layer(i);
        out.push({ index: i, name: l.name, layerId: (l.id !== undefined ? l.id : null), isNull: !!l.nullLayer });
    }
    return out;
};

/* Gravity > Capture, Apply: crea un null «Gravity» con la gravità registrata come keyframe di posizione
   (come in Newton la posizione [0,10] è la gravità predefinita: 10 verso il basso) */
Meowton.createGravityNull = function (encoded) {
    var req;
    try { req = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili."); }
    var comp = Meowton.findCompById(req.compId);
    if (!comp) { return Meowton.fail("Composizione non trovata."); }
    app.beginUndoGroup("Meowton: Gravity Apply");
    try {
        var nl = comp.layers.addNull(comp.duration);
        nl.name = req.name || "Gravity";
        nl.guideLayer = true;   // come guida non entra nel render e Meowton/Newton lo ignorano come corpo
        var pos = nl.property("ADBE Transform Group").property("ADBE Position"), times = [], vals = [], k;
        for (k = 0; k < req.values.length; k++) { times.push((req.startFrame + k) / comp.frameRate); vals.push([req.values[k][0], req.values[k][1]]); }
        if (times.length) { pos.setValuesAtTimes(times, vals); }
        app.endUndoGroup();
        return Meowton.ok({ index: nl.index, layerId: (nl.id !== undefined ? nl.id : null), name: nl.name });
    } catch (e2) {
        app.endUndoGroup();
        return Meowton.fail("Errore Gravity Apply: " + e2.toString());
    }
};

Meowton.sampleLayers = function (encoded) {
    try {
        var req = eval("(" + decodeURIComponent(encoded) + ")");
        var comp = Meowton.findCompById(req.compId);
        if (!comp) { return Meowton.fail("Composizione non trovata."); }
        var res = {}, i, f, layer, tr, posProp, sep, px, py, rotProp, t, p, entry;
        for (i = 0; i < req.indices.length; i++) {
            layer = comp.layer(req.indices[i]);
            tr = layer.property("ADBE Transform Group");
            posProp = tr.property("ADBE Position");
            sep = posProp.dimensionsSeparated;
            px = tr.property("ADBE Position_0"); py = tr.property("ADBE Position_1");
            rotProp = tr.property("ADBE Rotate Z");
            entry = { x: [], y: [], rot: [] };
            for (f = req.startFrame; f <= req.endFrame; f++) {
                t = f / comp.frameRate;
                if (sep) { entry.x.push(px.valueAtTime(t, false)); entry.y.push(py.valueAtTime(t, false)); }
                else { p = posProp.valueAtTime(t, false); entry.x.push(p[0]); entry.y.push(p[1]); }
                entry.rot.push(rotProp.valueAtTime(t, false));
            }
            res[String(req.indices[i])] = entry;
        }
        return Meowton.ok(res);
    } catch (e) {
        return Meowton.fail("Errore lettura animazione: " + e.toString() + " (riga " + e.line + ")");
    }
};

/* ---------- Randomizer: frame di ingresso casuali ----------
   Sposta ogni livello nel tempo in modo che il suo in-point cada sul frame indicato (la durata resta uguale). */
Meowton.setInPoints = function (encoded) {
    var req;
    try { req = eval("(" + decodeURIComponent(encoded) + ")"); } catch (e) { return Meowton.fail("Dati non leggibili: " + e.toString()); }
    var comp = Meowton.findCompById(req.compId);
    if (!comp) { return Meowton.fail("Composizione non trovata."); }
    app.beginUndoGroup("Meowton: frame di ingresso casuali");
    try {
        var res = [], i, it, layer, t;
        for (i = 0; i < req.items.length; i++) {
            it = req.items[i];
            layer = comp.layer(it.index);
            if (!layer) { continue; }
            t = it.frame / comp.frameRate;
            layer.startTime = layer.startTime + (t - layer.inPoint);
            res.push({ index: it.index, inPoint: layer.inPoint, outPoint: layer.outPoint });
        }
        app.endUndoGroup();
        return Meowton.ok(res);
    } catch (e2) {
        app.endUndoGroup();
        return Meowton.fail("Errore: " + e2.toString() + " (riga " + e2.line + ")");
    }
};

/* ---------- Scrittura dei keyframe ---------- */
Meowton.clearKeys = function (prop) {
    var k;
    for (k = prop.numKeys; k >= 1; k--) { prop.removeKey(k); }
};

Meowton.bake = function (encoded) {
    var data;
    try {
        data = eval("(" + decodeURIComponent(encoded) + ")");
    } catch (e) {
        return Meowton.fail("Dati di simulazione non leggibili: " + e.toString());
    }

    var src = Meowton.findCompById(data.compId);
    if (!src) { return Meowton.fail("La composizione originale non è più nel progetto."); }

    app.beginUndoGroup("Meowton: bake simulazione");
    try {
        var comp = src;
        if (data.duplicate) {
            comp = src.duplicate();
            var sfx = data.suffix || "_Sim_", base = src.name + sfx, nm = base, k = 1, used = {}, it;
            if (sfx.charAt(sfx.length - 1) === "_") {
                // come Newton: «Comp 1_Sim_01», poi «Comp 1_Sim_02»… (primo numero libero)
                for (it = 1; it <= app.project.numItems; it++) { used[app.project.item(it).name] = true; }
                do { nm = base + (k < 10 ? "0" : "") + k; k++; } while (used[nm]);
            }
            comp.name = nm;
        }

        var i, j, entry, layer, tr, rotProp, n, times, posVals, xs, ys;
        for (i = 0; i < data.layers.length; i++) {
            entry = data.layers[i];
            layer = comp.layer(entry.index);
            if (!layer) { continue; }
            tr = layer.property("ADBE Transform Group");
            times = entry.times;
            n = times.length;

            var posProp = tr.property("ADBE Position");
            if (posProp.dimensionsSeparated) {
                var px = tr.property("ADBE Position_0"), py = tr.property("ADBE Position_1");
                Meowton.clearKeys(px); Meowton.clearKeys(py);
                xs = []; ys = [];
                for (j = 0; j < n; j++) { xs.push(entry.pos[j][0]); ys.push(entry.pos[j][1]); }
                px.setValuesAtTimes(times, xs);
                py.setValuesAtTimes(times, ys);
            } else {
                Meowton.clearKeys(posProp);
                posVals = [];
                var z = layer.threeDLayer ? posProp.value[2] : null;
                for (j = 0; j < n; j++) {
                    posVals.push(z === null ? [entry.pos[j][0], entry.pos[j][1]] : [entry.pos[j][0], entry.pos[j][1], z]);
                }
                posProp.setValuesAtTimes(times, posVals);
            }

            rotProp = tr.property("ADBE Rotate Z");
            Meowton.clearKeys(rotProp);
            rotProp.setValuesAtTimes(times, entry.rot);
            if (data.motionBlur) { layer.motionBlur = true; }
            if (entry.contacts && entry.contacts.length) { Meowton.writeContacts(layer, entry.contacts); }
        }

        /* Corpi spostati in Meowton ma non simulati: si aggiorna solo la posa */
        var still = data.still || [], sp, setV;
        setV = function (prop, v) { if (prop.numKeys > 0) { prop.setValueAtTime(data.time, v); } else { prop.setValue(v); } };
        for (i = 0; i < still.length; i++) {
            layer = comp.layer(still[i].index);
            if (!layer) { continue; }
            tr = layer.property("ADBE Transform Group");
            sp = tr.property("ADBE Position");
            if (sp.dimensionsSeparated) {
                setV(tr.property("ADBE Position_0"), still[i].x);
                setV(tr.property("ADBE Position_1"), still[i].y);
            } else {
                setV(sp, layer.threeDLayer ? [still[i].x, still[i].y, sp.value[2]] : [still[i].x, still[i].y]);
            }
            setV(tr.property("ADBE Rotate Z"), still[i].rot);
        }

        if (data.motionBlur) { comp.motionBlur = true; }
        if (data.duplicate) { comp.openInViewer(); }
        app.endUndoGroup();
        return Meowton.ok({ compName: comp.name, layers: data.layers.length + still.length });
    } catch (e2) {
        app.endUndoGroup();
        return Meowton.fail("Errore durante il bake: " + e2.toString() + " (riga " + e2.line + ")");
    }
};
