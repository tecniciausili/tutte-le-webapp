/* Avatar 3D — testa completa modellata proceduralmente (Three.js r160).
   Unità: semi-larghezza della testa = 1. Y in alto, Z verso chi guarda. */
(function (global) {
  'use strict';
  const T = global.THREE;
  const V3 = T.Vector3;

  // ---------- utilità ----------
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function rng(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const DEG = Math.PI / 180;

  // ---------- forma del cranio ----------
  const EQ = -0.15;   // quota (Y) della sezione più larga
  const TOP = 1.55;   // altezza della calotta sopra EQ
  const BOT = 1.5;    // altezza del viso sotto EQ
  const ZF = 0.98;    // profondità anteriore
  const ZB_MAX = 1.22; // profondità posteriore (occipite)

  const ysFromY = (Y) => (Y - EQ > 0 ? (Y - EQ) / TOP : (Y - EQ) / BOT);
  const YfromYs = (ys) => EQ + ys * (ys > 0 ? TOP : BOT);
  function rOf(ys) {
    const n = 2.75 - 0.22 * smoothstep(0.2, -0.4, ys);
    return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ys), n)), 1 / n);
  }
  // la parte bassa posteriore rientra verso il collo: è questo che dà la nuca tonda
  const zBack = (ys) => ZB_MAX - 0.74 * smoothstep(-0.02, -0.88, ys) - 0.06 * smoothstep(0.55, 1, ys);
  const shear = (ys) => 0.1 * smoothstep(-0.2, -1, ys);

  // rilievi del viso (gaussiane lungo Z)
  const FEATURES = [
    // x, Y, sx, sy, ampiezza, simmetrico
    [0, -0.46, 0.215, 0.185, 0.27, false, 3.2], // naso
    [0.17, -0.55, 0.08, 0.07, 0.06, true],  // pinne nasali
    [0, -0.12, 0.13, 0.3, 0.07, false],    // dorso del naso
    [0.43, 0.0, 0.3, 0.27, -0.075, true],  // orbite
    [0.47, 0.55, 0.42, 0.13, 0.045, true], // arcata sopraccigliare
    [0.6, -0.62, 0.3, 0.28, 0.05, true],   // guance
    [0, -1.36, 0.3, 0.17, 0.05, false],    // mento
    [0, -1.0, 0.42, 0.13, 0.025, false],   // labbra
  ];
  function faceDisp(x, Y) {
    let d = 0;
    for (const f of FEATURES) {
      const dy = (Y - f[1]) / f[3], pw = (f[6] || 2) / 2;
      if (f[5]) {
        const a = (x - f[0]) / f[2], b = (x + f[0]) / f[2];
        d += f[4] * (Math.exp(-0.5 * (a * a + dy * dy)) + Math.exp(-0.5 * (b * b + dy * dy)));
      } else {
        const a = (x - f[0]) / f[2];
        d += f[4] * Math.exp(-0.5 * Math.pow(a * a + dy * dy, pw));
      }
    }
    return d;
  }
  // punto sulla superficie della testa; az = 0 davanti, +90° = lato destro (x+)
  function headPoint(ys, az, inflate, withFace) {
    inflate = inflate || 0;
    const r = rOf(ys), sx = Math.sin(az), cz = Math.cos(az);
    const k = 1 + inflate;
    const p = new V3(r * sx * k, EQ + (YfromYs(ys) - EQ) * (1 + inflate * 0.75), r * cz * (cz >= 0 ? ZF : zBack(ys)) * k + shear(ys));
    if (withFace && cz > 0) p.z += faceDisp(p.x, p.y) * smoothstep(0, 0.35, cz);
    return p;
  }
  function faceZ(x, Y) {
    const ys = ysFromY(Y), r = rOf(ys);
    const s = clamp(x / r, -0.999, 0.999), cz = Math.sqrt(1 - s * s);
    return r * cz * ZF + shear(ys) + faceDisp(x, Y) * smoothstep(0, 0.35, cz);
  }

  // ---------- attaccatura dei capelli ----------
  const HAIRLINE = [[0, 1.08], [25, 1.08], [45, 1.04], [59, 0.92], [67, 0.55], [72, 0.08], [77, -0.2], [83, -0.2],
    [90, 0.12], [104, 0.2], [118, -0.05], [135, -0.58], [155, -0.86], [180, -0.94]];
  function hairlineY(az) {
    let a = Math.abs(((az / DEG + 540) % 360) - 180);
    const K = HAIRLINE;
    let i = 0;
    while (i < K.length - 2 && a > K[i + 1][0]) i++;
    const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(K.length - 1, i + 2)];
    const t = (a - p1[0]) / (p2[0] - p1[0]);
    const m1 = i === 0 ? 0 : (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]);
    const m2 = i + 2 > K.length - 1 ? 0 : (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  }
  // punto della calotta dei capelli: t = 0 al vertice, 1 sull'attaccatura
  function capPoint(az, t, extra) {
    const ysH = ysFromY(hairlineY(az));
    const ys = Math.cos(t * Math.acos(clamp(ysH, -1, 1)));
    const back = smoothstep(0.2, -0.6, Math.cos(az));
    const infl = (0.05 + 0.03 * back * smoothstep(0.95, 0.5, t) + 0.05 * smoothstep(0.7, 0.1, t)) * (1 - 0.8 * smoothstep(0.86, 1, t)) + (extra || 0);
    return headPoint(ys, az, infl, false);
  }

  // ---------- texture procedurali ----------
  function hairTextures() {
    const S = 512, R = rng(7);
    const c = document.createElement('canvas'); c.width = c.height = S;
    const b = document.createElement('canvas'); b.width = b.height = S;
    const g = c.getContext('2d'), h = b.getContext('2d');
    g.fillStyle = '#b3854c'; g.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    for (let i = 0; i < 520; i++) {
      const x = R() * S, w = 1.5 + R() * 7, light = R() > 0.48, al = 0.18 + R() * 0.4;
      const wob = (R() - 0.5) * 26, wob2 = (R() - 0.5) * 26;
      for (const off of [-S, 0, S]) {
        for (const [ctx, col] of [[g, light ? `rgba(226,186,122,${al})` : `rgba(118,82,40,${al})`],
          [h, light ? `rgba(255,255,255,${al})` : `rgba(0,0,0,${al})`]]) {
          ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
          ctx.moveTo(x + off, -4);
          ctx.bezierCurveTo(x + off + wob, S * 0.33, x + off + wob2, S * 0.66, x + off, S + 4);
          ctx.stroke();
        }
      }
    }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
    const bump = new T.CanvasTexture(b);
    for (const t of [map, bump]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; }
    return { map, bump };
  }
  function irisTexture() {
    const c = document.createElement('canvas'); c.width = 8; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); // alto = centro della pupilla
    gr.addColorStop(0, '#050707'); gr.addColorStop(0.56, '#050707');
    gr.addColorStop(0.6, '#3d6452'); gr.addColorStop(0.8, '#2a4639');
    gr.addColorStop(0.92, '#1a2b24'); gr.addColorStop(0.95, '#0c1412'); gr.addColorStop(1, '#0c1412');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }

  // ---------- tubo affusolato a sezione ellittica ----------
  // out: accumulatore {pos, nor, uv, col, idx}
  function addTube(out, curve, rings, segs, radiusFn, flat, upFn, color, uOff, uScale, rootShade) {
    const base = out.pos.length / 3;
    const p = new V3(), tg = new V3(), B = new V3(), N = new V3(), up = new V3();
    for (let i = 0; i <= rings; i++) {
      const s = i / rings;
      curve.getPointAt(s, p); curve.getTangentAt(s, tg);
      up.copy(upFn(p, s));
      B.crossVectors(tg, up);
      if (B.lengthSq() < 1e-6) B.set(1, 0, 0);
      B.normalize(); N.crossVectors(B, tg).normalize();
      const r = radiusFn(s), sh = lerp(rootShade == null ? 1 : rootShade, 1, smoothstep(0, 0.45, s));
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        out.pos.push(p.x + B.x * ca * r + N.x * sa * r * flat, p.y + B.y * ca * r + N.y * sa * r * flat, p.z + B.z * ca * r + N.z * sa * r * flat);
        const nx = B.x * ca * flat + N.x * sa, ny = B.y * ca * flat + N.y * sa, nz = B.z * ca * flat + N.z * sa;
        const nl = Math.hypot(nx, ny, nz) || 1;
        out.nor.push(nx / nl, ny / nl, nz / nl);
        out.uv.push((uOff || 0) + (j / segs) * (uScale || 1), s);
        out.col.push(color.r * sh, color.g * sh, color.b * sh);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = base + i * (segs + 1) + j, b = a + segs + 1;
      out.idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const newAcc = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] });
  function accGeometry(acc) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(acc.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(acc.nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(acc.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(acc.col, 3));
    g.setIndex(acc.idx);
    return g;
  }

  // griglia parametrica -> geometria con normali ricucite sulla giunzione
  function gridGeometry(NU, NV, fn, colorFn, uvFn) {
    const n = (NU + 1) * (NV + 1);
    const pos = new Float32Array(n * 3), col = colorFn ? new Float32Array(n * 3) : null, uv = new Float32Array(n * 2);
    const idx = [];
    let k = 0;
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++, k++) {
      const p = fn(j / NU, i / NV);
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
      if (col) { const c = colorFn(p, j / NU, i / NV); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
      const q = uvFn ? uvFn(j / NU, i / NV) : [j / NU, i / NV];
      uv[k * 2] = q[0]; uv[k * 2 + 1] = q[1];
    }
    for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
      const a = i * (NU + 1) + j, b = a + NU + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    for (let i = 0; i <= NV; i++) { // ricuce la giunzione j=0 / j=NU
      const a = i * (NU + 1), b = a + NU;
      const x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  }

  // lentiggini: texture bianca con puntini, mappata sulla griglia della testa
  function freckleTexture() {
    const W = 2048, H = 1024, R = rng(99);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    const gauss = () => (R() + R() + R() + R() - 2) / 0.58;
    function dot(x, Y, rad, al) {
      const ys = ysFromY(Y), r = rOf(ys);
      if (Math.abs(x / r) > 0.95) return;
      const u = 0.5 + Math.asin(x / r) / (2 * Math.PI), v = Math.acos(ys) / Math.PI;
      g.fillStyle = `rgba(222,120,92,${al})`;
      g.beginPath(); g.ellipse(u * W, (1 - v) * H, rad * 326, rad * 218, 0, 0, Math.PI * 2); g.fill();
    }
    for (const sgn of [1, -1]) for (let i = 0; i < 95; i++)
      dot(sgn * (0.52 + gauss() * 0.17), -0.5 + gauss() * 0.13, 0.004 + R() * 0.005, 0.22 + R() * 0.3);
    for (let i = 0; i < 26; i++) dot(gauss() * 0.13, -0.3 + gauss() * 0.1, 0.004 + R() * 0.004, 0.18 + R() * 0.22);
    for (let i = 0; i < 40; i++) dot((R() - 0.5) * 1.3, 0.75 + R() * 0.3, 0.004 + R() * 0.004, 0.12 + R() * 0.15);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  // ---------- costruzione ----------
  function buildAvatar() {
    const root = new T.Group();
    const C = (hex) => new T.Color(hex);
    const skinBase = C('#f7d3b7'), skinPink = C('#f3a591'), nosePink = C('#f4a596');

    const skinParams = { roughness: 0.5, metalness: 0, sheen: 0.4, sheenColor: C('#ff9d80'), sheenRoughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.55 };
    const skinVC = new T.MeshPhysicalMaterial(Object.assign({ color: 0xffffff, vertexColors: true, map: freckleTexture() }, skinParams));
    const skin = new T.MeshPhysicalMaterial(Object.assign({ color: skinBase }, skinParams));
    const earMat = new T.MeshPhysicalMaterial(Object.assign({ color: C('#f6b09c') }, skinParams));
    const earIn = new T.MeshPhysicalMaterial(Object.assign({ color: C('#ea826e') }, skinParams));
    const lidMat = new T.MeshPhysicalMaterial(Object.assign({ color: C('#f2b8a0') }, skinParams));

    // --- testa ---
    const tmpC = new T.Color();
    const head = new T.Mesh(gridGeometry(260, 220,
      (u, v) => headPoint(Math.cos(Math.PI * v), Math.PI + u * Math.PI * 2, 0, true),
      (p) => {
        tmpC.copy(skinBase);
        if (p.z > 0) {
          const g2 = (x0, y0, s) => Math.exp(-0.5 * (((p.x - x0) / s) ** 2 + ((p.y - y0) / s) ** 2));
          const blush = 0.36 * (g2(0.6, -0.5, 0.25) + g2(-0.6, -0.5, 0.25));
          const nose = 0.8 * Math.exp(-0.5 * ((p.x / 0.2) ** 2 + ((p.y + 0.48) / 0.16) ** 2));
          const lids = 0.3 * (g2(0.43, 0, 0.27) + g2(-0.43, 0, 0.27));
          tmpC.lerp(skinPink, clamp(blush + lids, 0, 1)).lerp(nosePink, clamp(nose, 0, 1));
          // narici
          const ns = Math.exp(-0.5 * ((((Math.abs(p.x) - 0.08) / 0.032) ** 2) + ((p.y + 0.645) / 0.022) ** 2));
          tmpC.multiplyScalar(1 - 0.3 * ns);
        }
        tmpC.multiplyScalar(1 - 0.1 * smoothstep(-1.35, -1.62, p.y));
        return tmpC;
      }), skinVC);
    root.add(head);

    // --- collo ---
    const neckPts = [[0.38, -1.0], [0.345, -1.3], [0.315, -1.65], [0.3, -2.2], [0.3, -3.75], [0.27, -3.82], [0.0, -3.83]]
      .map(([r, y]) => new T.Vector2(r, y));
    const neck = new T.Mesh(new T.LatheGeometry(new T.SplineCurve(neckPts).getPoints(48), 64), skin);
    neck.position.z = -0.03;
    root.add(neck);

    // --- orecchie ---
    for (const sgn of [1, -1]) {
      const ear = new T.Group();
      const outer = new T.Mesh(new T.SphereGeometry(1, 40, 28), earMat);
      outer.scale.set(0.3, 0.47, 0.085); outer.position.set(0.25, 0, 0);
      const rim = new T.Mesh(new T.TorusGeometry(0.33, 0.082, 20, 64), earMat);
      rim.scale.set(0.7, 1.17, 0.95); rim.position.set(0.25, 0, 0.03);
      const inner = new T.Mesh(new T.SphereGeometry(1, 32, 20), earIn);
      inner.scale.set(0.18, 0.32, 0.05); inner.position.set(0.24, -0.02, 0.05);
      const fold = new T.Mesh(new T.TorusGeometry(0.17, 0.04, 12, 40, Math.PI * 1.1), earMat);
      fold.scale.set(0.75, 1.15, 0.8); fold.position.set(0.22, 0.0, 0.075); fold.rotation.z = -0.55 * Math.PI;
      ear.add(outer, rim, inner, fold);
      ear.position.set(0.9 * sgn, -0.39, -0.04);
      ear.rotation.y = 0.3;        // il padiglione sporge e piega all'indietro
      if (sgn < 0) { ear.scale.x = -1; ear.rotation.y = -0.3; }
      root.add(ear);
    }

    // --- occhi ---
    const ER = 0.265, irisTex = irisTexture();
    const eyeWhite = new T.MeshPhysicalMaterial({ color: C('#f8f5ef'), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    const irisMat = new T.MeshPhysicalMaterial({ map: irisTex, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 });
    const glint = new T.MeshBasicMaterial({ color: 0xffffff });
    for (const sgn of [1, -1]) {
      const eye = new T.Group();
      eye.add(new T.Mesh(new T.SphereGeometry(ER, 48, 32), eyeWhite));
      const iris = new T.Mesh(new T.SphereGeometry(ER * 1.006, 48, 10, 0, Math.PI * 2, 0, 0.6), irisMat);
      iris.rotation.x = Math.PI / 2;
      // sguardo: l'iride ruota dentro l'occhio (aggiunto per la Livella ESP32,
      // 5/12/2026: con gli occhi fissi, a testa bassa sembrava guardare in alto)
      const sguardo = new T.Group(); sguardo.name = 'sguardo'; sguardo.add(iris); eye.add(sguardo);
      const g1 = new T.Mesh(new T.SphereGeometry(0.03, 12, 10), glint);
      g1.position.copy(new V3(0.2, 0.24, 1).normalize().multiplyScalar(ER * 1.0)); g1.scale.z = 0.4; g1.userData.noShadow = true; eye.add(g1);
      const g2 = new T.Mesh(new T.SphereGeometry(0.014, 10, 8), glint);
      g2.position.copy(new V3(-0.16, -0.14, 1).normalize().multiplyScalar(ER * 1.0)); g2.scale.z = 0.4; g2.userData.noShadow = true; eye.add(g2);
      // bordo palpebrale: fascia sferica con apertura circolare, più palpebra superiore
      const ring = new T.Mesh(new T.SphereGeometry(ER * 1.085, 48, 14, 0, Math.PI * 2, 53 * DEG, 62 * DEG), lidMat);
      ring.rotation.x = Math.PI / 2; eye.add(ring);
      const up = new T.Mesh(new T.SphereGeometry(ER * 1.09, 40, 14, 0, Math.PI * 2, 0, 50 * DEG), lidMat);
      up.rotation.x = (90 - 92) * DEG; up.name = 'palpebra'; eye.add(up);
      eye.position.set(0.435 * sgn, 0, 0.67);
      root.add(eye);
    }

    // --- sopracciglia e bocca ---
    const tex = hairTextures();
    const browCol = new T.Color(0.86, 0.84, 0.8);
    const browAcc = newAcc();
    for (const sgn of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, x = sgn * lerp(0.18, 0.74, t), Y = lerp(0.78, 0.55, t) + 0.075 * Math.sin(Math.PI * t);
        pts.push(new V3(x, Y, faceZ(x, Y) + 0.03));
      }
      addTube(browAcc, new T.CatmullRomCurve3(pts), 28, 12, (s) => 0.1 * Math.pow(Math.sin(Math.PI * (0.12 + 0.82 * s)), 0.55) * (1 - 0.3 * s), 0.5,
        () => new V3(0, 0.25, 1).normalize(), browCol, 0, 2.5, 1);
    }
    const browMat = new T.MeshStandardMaterial({ vertexColors: true, map: tex.map, bumpMap: tex.bump, bumpScale: 1.5, roughness: 0.75 });
    root.add(new T.Mesh(accGeometry(browAcc), browMat));

    const mouthAcc = newAcc(), mpts = [];
    for (let i = 0; i <= 10; i++) {
      const x = lerp(-0.44, 0.5, i / 10), Y = -1.0 + 0.022 * Math.cos((Math.PI * x) / 0.94);
      mpts.push(new V3(x, Y, faceZ(x, Y) - 0.006));
    }
    addTube(mouthAcc, new T.CatmullRomCurve3(mpts), 30, 8, (s) => 0.027 * Math.pow(Math.sin(Math.PI * s), 0.35) + 0.002, 0.6,
      () => new V3(0, 0, 1), C('#c8715f'), 0, 1, 1);
    root.add(new T.Mesh(accGeometry(mouthAcc), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));

    // --- occhiali ---
    const frameMat = new T.MeshStandardMaterial({ color: C('#34373a'), roughness: 0.5, metalness: 0.05 });
    const glassMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.045, depthWrite: false });
    function rrect(path, w, h, rt, rb, dy) {
      const x = -w / 2, y = -h / 2 + (dy || 0);
      path.moveTo(x + rb, y); path.lineTo(x + w - rb, y); path.quadraticCurveTo(x + w, y, x + w, y + rb);
      path.lineTo(x + w, y + h - rt); path.quadraticCurveTo(x + w, y + h, x + w - rt, y + h);
      path.lineTo(x + rt, y + h); path.quadraticCurveTo(x, y + h, x, y + h - rt);
      path.lineTo(x, y + rb); path.quadraticCurveTo(x, y, x + rb, y);
    }
    const LW = 0.98, LH = 0.88, FT = 0.078;
    const shp = new T.Shape(); rrect(shp, LW, LH, 0.14, 0.33);
    const hole = new T.Path(); rrect(hole, LW - 2 * FT, LH - 2 * FT - 0.03, 0.09, 0.26, -0.015); shp.holes.push(hole);
    const frameGeo = new T.ExtrudeGeometry(shp, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.02, bevelSegments: 4, curveSegments: 24 });
    frameGeo.translate(0, 0, -0.025);
    const lensShape = new T.Shape(); rrect(lensShape, LW - 2 * FT, LH - 2 * FT - 0.03, 0.09, 0.26, -0.015);
    const lensGeo = new T.ShapeGeometry(lensShape, 16);
    const glasses = new T.Group();
    const GX = 0.585, GZ = 1.04, GA = 0.1, GY = -0.01;
    for (const sgn of [1, -1]) {
      const lens = new T.Group();
      const lm = new T.Mesh(lensGeo, glassMat); lm.userData.noShadow = true; lm.renderOrder = 5;
      lens.add(new T.Mesh(frameGeo, frameMat), lm);
      lens.position.set(GX * sgn, GY, GZ); lens.rotation.y = GA * sgn;
      glasses.add(lens);
      // asta
      const cx = GX + (LW / 2 - 0.03) * Math.cos(GA), cz = GZ - (LW / 2 - 0.03) * Math.sin(GA);
      const arm = newAcc();
      addTube(arm, new T.CatmullRomCurve3([new V3(sgn * cx, 0.33, cz), new V3(sgn * (cx + 0.0), 0.32, 0.5), new V3(sgn * 1.1, 0.25, 0.0), new V3(sgn * 1.04, 0.16, -0.3), new V3(sgn * 1.0, -0.1, -0.44)]),
        40, 10, (s) => 0.052 - 0.014 * s, 0.5, () => new V3(sgn, 0, 0), new T.Color(1, 1, 1), 0, 1, 1);
      const ag = accGeometry(arm); ag.deleteAttribute('color');
      glasses.add(new T.Mesh(ag, frameMat));
    }
    const bridge = newAcc();
    const bx = GX - (LW / 2 - 0.05) * Math.cos(GA), bz = GZ + (LW / 2 - 0.05) * Math.sin(GA);
    addTube(bridge, new T.CatmullRomCurve3([new V3(-bx - 0.03, 0.27, bz), new V3(0, 0.3, bz + 0.012), new V3(bx + 0.03, 0.27, bz)]),
      16, 10, () => 0.058, 0.6, () => new V3(0, 0, 1), new T.Color(1, 1, 1), 0, 1, 1);
    const bg = accGeometry(bridge); bg.deleteAttribute('color');
    glasses.add(new T.Mesh(bg, frameMat));
    glasses.name = 'occhiali';
    root.add(glasses);

    // --- capelli: calotta ---
    const hairMat = new T.MeshStandardMaterial({ vertexColors: true, map: tex.map, bumpMap: tex.bump, bumpScale: 2.0, roughness: 0.6, metalness: 0 });
    const hairBase = C('#ffffff');
    const hair = new T.Group(); hair.name = 'capelli';
    hair.add(new T.Mesh(gridGeometry(220, 70,
      (u, v) => capPoint(Math.PI + u * Math.PI * 2, v, 0),
      (p, u, v) => tmpC.copy(hairBase).multiplyScalar(0.74 + 0.1 * v),
      (u, v) => [u * 9, v * 1.2]), hairMat));

    // --- capelli: ciocche ---
    const R = rng(20261205);
    const acc = newAcc();
    const center = new V3(0, 0.1, -0.1);
    const radialUp = (p) => new V3().subVectors(p, center).normalize();
    const lockR = (b) => (s) => b * Math.pow(Math.sin(Math.PI * (0.17 + 0.83 * s)), 0.8);
    const tint = () => { const k = 0.8 + R() * 0.26; return new T.Color(k, k * (0.97 + R() * 0.05), k * (0.92 + R() * 0.1)); };

    // ciuffo: ciocche che salgono dall'attaccatura e ricadono verso il vertice
    //            t0,   n, span,  alt,  lung, raggio
    const quiff = [[1.0, 13, 66, 0.4, 0.62, 0.2], [0.87, 12, 70, 0.46, 0.57, 0.2], [0.73, 10, 74, 0.46, 0.51, 0.19],
      [0.58, 8, 78, 0.42, 0.44, 0.18], [0.43, 7, 86, 0.37, 0.36, 0.175], [0.3, 6, 125, 0.3, 0.27, 0.17]];
    quiff.forEach(([t0, n, span, Hh, len, rad], ri) => {
      for (let c = 0; c < n; c++) {
        const azd = lerp(-span, span, (c + 0.5 + (R() - 0.5) * 0.45) / n);
        const side = Math.abs(azd) / span;
        const asym = 1 + 0.26 * Math.sin(azd * DEG);            // più alto da un lato, come nell'originale
        const Hl = Hh * asym * (1 - 0.25 * side * side) * (0.88 + R() * 0.24);
        const dAz = (18 + R() * 10) * (1 - 0.5 * side);
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const s = i / 8, t = Math.max(0.03, t0 - len * s);
          const azs = (azd + dAz * s) * DEG;
          const p = capPoint(azs, t, -0.025 - 0.1 * (1 - smoothstep(0, 0.14, s)));
          const h = Hl * Math.sin(Math.PI * Math.pow(s, 0.6));
          p.y += h * (1 - 0.35 * side); p.x += 0.2 * h + 0.5 * h * side * Math.sin(azs); p.z += 0.1 * h * (1 - s);
          pts.push(p);
        }
        addTube(acc, new T.CatmullRomCurve3(pts), 16, 10, lockR(rad * (0.9 + R() * 0.25)), 0.5, radialUp, tint(), R() * 4, 0.9, 0.66);
      }
    });

    // lati e nuca: ciocche corte che seguono il cranio, a scandole
    const shingleRows = [0.16, 0.27, 0.38, 0.49, 0.6, 0.71, 0.82, 0.92];
    shingleRows.forEach((t0, ri) => {
      const azMin = ri < 3 ? 100 : ri < 5 ? 78 : 54;
      const n = Math.round((180 - azMin) / (ri < 2 ? 15 : 9.5));
      for (const sgn of [1, -1]) for (let c = 0; c < n; c++) {
        const azd = lerp(azMin, 180, (c + 0.5 * (ri % 2) + (R() - 0.5) * 0.4) / n);
        if (azd > 180 || (sgn < 0 && azd > 178)) continue;
        const az0 = sgn * azd * DEG, dAz = sgn * (4 + R() * 7) * DEG * (azd < 120 ? 1.6 : 0.5);
        const low = ri >= 6 ? 0.45 : ri < 2 ? 1.7 : 1, span = 0.2 + R() * 0.07, lift = (0.035 + R() * 0.04) * low;
        const pts = [];
        for (let i = 0; i <= 5; i++) {
          const s = i / 5, t = Math.min(1.035, t0 + span * s);
          pts.push(capPoint(az0 + dAz * s, t, -0.015 + lift * Math.sin(Math.PI * Math.pow(s, 0.8)) + 0.02 * s * low));
        }
        addTube(acc, new T.CatmullRomCurve3(pts), 10, 8, lockR(0.125 + R() * 0.05), 0.42, radialUp, tint(), R() * 4, 0.8, 0.7);
      }
    });
    hair.add(new T.Mesh(accGeometry(acc), hairMat));
    root.add(hair);

    root.traverse((o) => { if (o.isMesh) { const ok = !o.userData.noShadow; o.castShadow = ok; o.receiveShadow = ok; } });
    return root;
  }

  // ---------- scena ----------
  function createApp(canvas, opts) {
    opts = opts || {};
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: !!opts.transparent, preserveDrawingBuffer: !!opts.preserve });
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setPixelRatio(opts.pixelRatio || Math.min(2, global.devicePixelRatio || 1));

    const scene = new T.Scene();
    if (opts.transparent) renderer.setClearColor(0x000000, 0); else scene.background = new T.Color(opts.background || '#0e1417');
    const camera = new T.PerspectiveCamera(27, 1, 0.1, 100);
    camera.position.set(0, 0.25, 9.7);
    camera.lookAt(0, 0.06, 0);

    scene.add(new T.HemisphereLight(0xfff6ee, 0x8a7873, 1.7));
    const key = new T.DirectionalLight(0xfff1e2, 1.25);
    key.position.set(-2.2, 3.4, 7.5);
    const key2 = new T.DirectionalLight(0xfff1e2, 0.75); key2.position.copy(key.position); scene.add(key2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera; sc.left = -3.2; sc.right = 3.2; sc.top = 3.6; sc.bottom = -4.4; sc.near = 1; sc.far = 20;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025;
    scene.add(key);
    const fill = new T.DirectionalLight(0xdfe9ff, 0.8); fill.position.set(5, 0.5, 4); scene.add(fill);
    const rim = new T.DirectionalLight(0xffffff, 1.5); rim.position.set(2.5, 3.5, -6); scene.add(rim);
    const rim2 = new T.DirectionalLight(0xbfd6ff, 0.7); rim2.position.set(-4, 1, -5); scene.add(rim2);

    const avatar = buildAvatar();
    const pivot = new T.Group(); pivot.add(avatar); scene.add(pivot);

    const api = {
      renderer, scene, camera, avatar, pivot,
      setPose(yawDeg, pitchDeg) { pivot.rotation.set((pitchDeg || 0) * DEG, yawDeg * DEG, 0, 'YXZ'); },
      resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
      render() { renderer.render(scene, camera); },
    };
    return api;
  }

  global.Avatar = { buildAvatar, createApp };
})(window);
