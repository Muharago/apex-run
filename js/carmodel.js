// ===== 포뮬러카 3D 모델 ===== 모든 부품을 코드로 만듭니다. 앞 = +z, 왼쪽 = +x
(() => {
const lerp = G.lerp, V = (x, y, z) => new THREE.Vector3(x, y, z);
const SW = { main: .1, sub: .3, trim: .5, carbon: .7, metal: .9 }; // 텍스처 맨 아래 단색 칸

function make(pos, uv, idx) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const paint = (g, sw) => { g = g.clone(); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, SW[sw], .05); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
// 옆에서 본 모습 그대로 도색 텍스처를 입힌다
function project(g) {
  const p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal;
  let side = 0; for (let i = 0; i < p.count; i++) side += p.getX(i);
  for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) + 3) / 6, h = Math.min(p.getY(i) / 1.15, .995); side > 0 ? u.setXY(i, 1 - t, .5625 + h * .4375) : u.setXY(i, t, .125 + h * .4375); if (Math.abs(p.getX(i)) < 1e-4) n.setX(i, 0); }
  return g;
}
// 단면을 앞뒤로 이어 붙인 몸체의 반쪽. sec: [z, 폭, 아래y, 위y, 윗부분 좁아짐, 중심x]
function loft(sec, side, seg = 14, full = false) {
  const pos = [], uv = [], idx = [], S = []; // 단면 사이를 부드럽게 보간
  for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < 4; k++) {
    const a = sec[Math.max(0, i - 1)], b = sec[i], c = sec[i + 1], d = sec[Math.min(sec.length - 1, i + 2)], t = k / 4;
    S.push(b.map((_, j) => { const m1 = (c[j] - a[j]) * .4, m2 = (d[j] - b[j]) * .4, t2 = t * t, t3 = t2 * t; return j === 0 ? lerp(b[0], c[0], t) : (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[j] + (t3 - t2) * m2; }));
  }
  S.push(sec[sec.length - 1]);
  const A = full ? Math.PI * 2 : Math.PI;
  for (const [z, w, yb, yt, tp, cx = 0] of S) for (let j = 0; j <= seg; j++) {
    const a = -Math.PI / 2 + A * j / seg, c = Math.cos(a), s = Math.sin(a), e = .62, h = (Math.sign(s) * Math.pow(Math.abs(s), e) + 1) / 2;
    pos.push((cx + Math.sign(c) * Math.pow(Math.abs(c), e) * w * lerp(1, tp, h)) * side, lerp(yb, yt, h), z); uv.push(0, 0);
  }
  const R = seg + 1;
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; side > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  return make(pos, uv, idx);
}
const box = (x, y, z, w, h, d, sw, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); return paint(g, sw); };
const rod = (a, b, r, sw, flat = 1) => { const l = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, l, 6); g.scale(1, 1, flat); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return paint(g, sw); };
const tube = (pts, r, sw) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, r, 8), sw);
// 날개판: 좌우로 휘고 단면은 에어포일
function wing(half, f, sw, seg = 20) {
  const pos = [], uv = [], idx = [], prof = [[0, 0], [.12, .06], [.35, .085], [.7, .05], [1, .005], [.7, -.012], [.35, -.02], [.12, -.03], [0, 0]], n = prof.length;
  for (let i = 0; i <= seg; i++) { const q = i / seg * 2 - 1, o = f(Math.abs(q)); for (const [c, t] of prof) { const z = -c * o.c, y = t * o.c * 1.1, s = Math.sin(o.a), k = Math.cos(o.a); pos.push(q * half, o.y + y * k - z * s, o.z + z * k + y * s); uv.push(0, 0); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
  return paint(make(pos, uv, idx), sw);
}
function plate(pts, x, th, sw) { // 옆판: [z,y] 외곽선
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x + th / 2, 0, 0); return paint(g, sw);
}

let bodyGeo;
function body() {
  if (bodyGeo) return bodyGeo; const P = [];
  const tub = [[2.86, .05, .27, .33, .8], [2.62, .10, .25, .40, .8], [2.2, .155, .22, .48, .8], [1.7, .21, .18, .56, .78], [1.15, .275, .13, .635, .78], [.7, .33, .1, .665, .84], [.25, .36, .08, .66, .86], [-.15, .36, .08, .70, .74], [-.5, .34, .08, .74, .55], [-1.0, .27, .1, .70, .5], [-1.6, .17, .14, .56, .6], [-2.15, .09, .2, .42, .8]];
  const spine = [[-.3, .15, .6, .99, .8], [-.42, .17, .55, 1.07, .72], [-.75, .16, .5, 1.03, .45], [-1.2, .12, .45, .91, .3], [-1.7, .07, .4, .73, .3], [-2.1, .035, .35, .55, .5]];
  const pod = [[.62, .24, .27, .57, .92, .62], [.5, .28, .24, .61, .9, .62], [.1, .30, .16, .62, .84, .60], [-.4, .29, .12, .57, .74, .55], [-.95, .24, .1, .47, .64, .46], [-1.45, .16, .1, .36, .6, .34], [-1.85, .08, .12, .28, .6, .24]];
  for (const s of [1, -1]) {
    P.push(project(loft(tub, s)), project(loft(spine, s)), project(loft(pod, s, 22, true)));
    P.push(paint(new THREE.SphereGeometry(1, 20, 10).scale(.205, .128, .03).translate(.62 * s, .425, .618), 'carbon'));                                     // 공기 흡입구
    P.push(plate([[.95, .1], [.95, .3], [.55, .34], [-.1, .16], [-1.2, .12], [-1.2, .07], [.95, .05]], .8 * s, .015, 'sub')); // 바닥 옆날개
    P.push(tube([V(0, .92, .56), V(.2 * s, .925, .42), V(.285 * s, .9, .1), V(.27 * s, .84, -.25), V(.2 * s, .76, -.5)], .032, 'sub')); // 머리 보호대
    P.push(tube([V(.31 * s, .665, .72), V(.335 * s, .7, .3), V(.31 * s, .73, -.05), V(.2 * s, .77, -.3)], .035, 'carbon'));
    P.push(rod(V(.33 * s, .62, .85), V(.6 * s, .72, .8), .012, 'carbon'), box(.67 * s, .74, .8, .19, .085, .05, 'main'), box(.67 * s, .74, .772, .165, .062, .004, 'metal')); // 거울
    // 서스펜션
    for (const [bz, by, hz] of [[2.05, .5, 1.88], [1.55, .52, 1.82], [2.05, .25, 1.9], [1.5, .22, 1.8]]) P.push(rod(V(.18 * s, by, bz), V(.68 * s, by > .4 ? .46 : .25, hz), .016, 'carbon', 2.2));
    P.push(rod(V(.2 * s, .5, 1.75), V(.68 * s, .24, 1.85), .013, 'carbon'));
    for (const [bz, by, hz] of [[-1.15, .45, -1.5], [-1.8, .44, -1.6], [-1.1, .22, -1.5], [-1.85, .25, -1.6]]) P.push(rod(V(.14 * s, by, bz), V(.62 * s, by > .4 ? .46 : .24, hz), .017, 'carbon', 2.2));
    // 앞날개 끝판, 뒷날개 끝판
    P.push(plate([[2.98, .07], [2.93, .2], [2.6, .32], [2.3, .33], [2.28, .07]], .93 * s, .016, 'main'), box(.955 * s, .08, 2.6, .07, .012, .62, 'carbon'));
    P.push(plate([[-2.0, .93], [-2.52, .94], [-2.56, .6], [-2.42, .33], [-2.2, .3], [-2.06, .55]], .5 * s, .016, 'main'));
    P.push(box(.3 * s, .17, -2.12, .02, .2, .55, 'carbon'), box(.55 * s, .15, -2.05, .02, .16, .45, 'carbon'));
    // 휠 덮개 핀
    P.push(tube([V(.62 * s, .72, 2.1), V(.68 * s, .78, 1.85), V(.64 * s, .73, 1.55)], .014, 'carbon'));
  }
  // 앞날개 4장
  for (const [i, sw] of [[0, 'carbon'], [1, 'main'], [2, 'main'], [3, 'sub']]) P.push(wing(.93, q => ({ y: .095 + i * .038 * (.35 + q * .75) + (q < .2 ? .035 * (1 - q / .2) : 0), z: 2.93 - i * .135 - q * q * .1, c: (i ? .135 : .2) * (1 - q * .1), a: .1 + i * .17 * (.4 + q * .7) }), sw));
  P.push(wing(.49, q => ({ y: .77 - (1 - q * q) * .02, z: -2.05, c: .33, a: .2 }), 'sub'), wing(.49, q => ({ y: .875, z: -2.33, c: .17, a: .62 }), 'main'), wing(.44, () => ({ y: .37, z: -2.1, c: .22, a: .35 }), 'carbon'));
  P.push(box(0, .55, -2.12, .03, .5, .1, 'carbon', .1), box(0, .06, -.25, 1.5, .03, 2.5, 'carbon'), box(0, .075, 1.35, .5, .03, .9, 'carbon'), box(0, .12, -1.95, 1.0, .03, .7, 'carbon', .22));
  for (let i = -3; i <= 3; i++) P.push(box(i * .13, .11, -2.08, .012, .07, .36, 'carbon'));
  P.push(rod(V(0, .66, .74), V(0, .925, .55), .022, 'sub', 1.8));
  const hole = new THREE.SphereGeometry(.27, 20, 10); hole.scale(.95, .16, 1.75); hole.translate(0, .665, .28); P.push(paint(hole, 'carbon'));
  P.push(box(0, 1.0, -.285, .19, .12, .02, 'carbon'), box(0, 1.105, -.42, .17, .035, .09, 'trim'), box(0, .72, .52, .24, .13, .03, 'carbon', -.4)); // 흡기구, 카메라, 운전대
  const hel = new THREE.SphereGeometry(.142, 24, 18); hel.scale(1, 1.05, 1.14); hel.translate(0, .81, .07); P.push(paint(hel, 'trim'));
  const vis = new THREE.SphereGeometry(.146, 20, 6, Math.PI * .15, Math.PI * .7, 1.2, .55); vis.scale(1, 1.05, 1.14); vis.translate(0, .81, .07); P.push(paint(vis, 'carbon'));
  P.push(paint(new THREE.TorusGeometry(.135, .012, 6, 24).rotateX(1.3).translate(0, .88, .06), 'main'));
  bodyGeo = THREE.mergeGeometries(P); return bodyGeo;
}

function livery(t, num) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  ['main', 'sub', 'trim'].forEach((k, i) => { x.fillStyle = t[k]; x.fillRect(i * 205, 896, 206, 128); }); x.fillStyle = '#14161a'; x.fillRect(615, 896, 205, 128); x.fillStyle = '#9aa3ab'; x.fillRect(820, 896, 204, 128);
  for (const side of [0, 1]) { // 0: 왼쪽(앞이 왼편), 1: 오른쪽
    x.save(); x.translate(0, side * 448); x.beginPath(); x.rect(0, 0, 1024, 448); x.clip(); x.fillStyle = t.main; x.fillRect(0, 0, 1024, 448);
    if (side) { x.translate(1024, 0); x.scale(-1, 1); } // 아래는 앞이 왼편인 기준으로 그림
    const poly = (f, ...p) => { x.fillStyle = f; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.fill(); };
    poly(t.sub, [0, 448], [0, 345], [300, 322], [420, 368], [640, 330], [760, 150], [1024, 60], [1024, 448]);
    poly(t.trim, [0, 338], [300, 314], [420, 360], [636, 322], [752, 142], [770, 142], [648, 334], [420, 374], [300, 327], [0, 351]);
    poly(t.sub, [560, 0], [640, 0], [590, 130], [540, 130]);
    x.setTransform(1, 0, 0, 1, 0, side * 448); x.textAlign = 'center'; const X = u => side ? 1024 - u : u;
    x.fillStyle = t.on; x.font = 'italic 900 78px "Saira Condensed",Arial,sans-serif'; x.fillText(num, X(208), 298);
    x.font = 'italic 900 100px "Saira Condensed",Arial,sans-serif'; x.fillText(num, X(645), 120 + 40);
    x.fillStyle = t.trim; x.font = '900 40px "Gothic A1",sans-serif'; x.fillText(side ? '구름커피' : '고래 타이어', X(545), 408); x.restore(); x.setTransform(1, 0, 0, 1, 0, 0);
  }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

const wheels = {};
function wheel(kind, rear) {
  const key = kind + rear; if (wheels[key]) return wheels[key];
  const w = rear ? .19 : .15, R = .36, P = [], col = (g, c) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); P.push(g); };
  const pts = [[.235, -w], [.3, -w], [.345, -w * .92], [R, -w * .7], [R, w * .7], [.345, w * .92], [.3, w], [.235, w]].map(p => new THREE.Vector2(p[0], p[1]));
  const rot = g => { g.rotateZ(Math.PI / 2); return g; };
  col(rot(new THREE.LatheGeometry(pts, 40)), '#17181a');
  for (const s of [1, -1]) {
    const ring = (a, b, x, c, arc = Math.PI * 2, st = 0) => { const g = new THREE.RingGeometry(a, b, 36, 1, st, arc); g.rotateY(s * Math.PI / 2); g.translate(s * x, 0, 0); col(g, c); };
    ring(.285, .318, w + .002, G.TYRES[kind].color, 2.5, .3); ring(.285, .318, w + .002, G.TYRES[kind].color, 2.5, .3 + Math.PI);
    ring(.05, .24, w - .02, '#24272c'); ring(.215, .238, w - .015, '#8c949c'); ring(0, .05, w + .005, '#c9ced3');
    for (let i = 0; i < 9; i++) { const g = new THREE.BoxGeometry(.012, .17, .022); g.translate(s * (w - .012), .135, 0); g.rotateX(i / 9 * Math.PI * 2); col(g, '#5c646c'); }
  }
  if (kind === 'I' || kind === 'W') for (let i = 0; i < 26; i++) for (const s of [1, -1]) { const g = new THREE.BoxGeometry(w * .62, .012, .03); g.rotateY(s * .5); g.translate(s * w * .36, R - .001, 0); g.rotateX((i + (s > 0 ? .5 : 0)) / 26 * Math.PI * 2); col(g, '#050506'); }
  return wheels[key] = THREE.mergeGeometries(P);
}

let shared;
G.CarModel = class {
  constructor(team, num, tyre) {
    shared = shared || {
      tyre: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .1 }),
      light: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, .3, .25) }), off: new THREE.MeshStandardMaterial({ color: '#400b0b' }),
      blob: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(12, 12, 40, 104); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .75, polygonOffset: true, polygonOffsetFactor: -2 }); })(),
    };
    this.group = new THREE.Group(); this.chassis = new THREE.Group(); this.group.add(this.chassis);
    this.mat = new THREE.MeshPhysicalMaterial({ roughness: .38, metalness: .12, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.15 });
    this.body = new THREE.Mesh(body(), this.mat); this.body.castShadow = true; this.body.receiveShadow = true; this.chassis.add(this.body);
    this.rain = new THREE.Mesh(new THREE.BoxGeometry(.09, .16, .03), shared.off); this.rain.position.set(0, .3, -2.42); this.chassis.add(this.rain);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 6.2).rotateX(-Math.PI / 2), shared.blob); this.blob.position.y = .03; this.blob.renderOrder = 1; this.group.add(this.blob);
    this.wheels = [[.79, 1.85, 0], [-.79, 1.85, 0], [.75, -1.55, 1], [-.75, -1.55, 1]].map(([x, z, rear]) => { const p = new THREE.Group(), m = new THREE.Mesh(wheel(tyre, rear), shared.tyre); m.castShadow = true; p.position.set(x, .36, z); p.add(m); this.group.add(p); p.rear = rear; p.m = m; return p; });
    this.setTeam(team, num); this.kind = tyre;
  }
  setTeam(team, num) { if (this.mat.map) this.mat.map.dispose(); this.mat.map = livery(team, num); this.mat.needsUpdate = true; }
  setTyre(kind) { if (kind === this.kind) return; this.kind = kind; for (const w of this.wheels) w.m.geometry = wheel(kind, w.rear); }
  sync(c, t, wet) {
    const g = this.group; this.setTyre(c.tyre.kind); g.position.set(c.x, c.y + .035, c.z); const L = c.loc, cs = L.tx === undefined ? 1 : Math.sin(c.h) * L.tx + Math.cos(c.h) * L.tz, sn = L.tx === undefined ? 0 : Math.cos(c.h) * L.tx - Math.sin(c.h) * L.tz;
    g.rotation.order = 'YXZ'; g.rotation.set(-Math.atan((c.slope || 0) * cs), c.h, Math.atan((c.slope || 0) * sn));
    const rough = c.surf === 'road' ? .0025 : c.surf === 'kerb' ? .012 : .02, sp = Math.min(1, c.speed / 40), j = Math.sin(t * 61) * Math.sin(t * 37 + c.x) * rough * sp;
    this.chassis.position.y = j - Math.min(.022, c.speed * c.speed * 3e-6); this.chassis.rotation.x = G.clamp(-c.ax * .0007, -.02, .025); this.chassis.rotation.z = G.clamp(c.ay * .0006, -.025, .025);
    this.wheels.forEach((w, i) => { w.rotation.y = i < 2 ? c.steer : 0; w.m.rotation.x = c.wheelRot; });
    this.rain.material = (wet > .25 || c.pitState > 0 || c.brake > .3) && (t * 7 % 1 < .6) ? shared.light : shared.off;
  }
  dispose() { this.mat.map.dispose(); this.mat.dispose(); }
};
})();
