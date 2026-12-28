// ===== 서킷 데이터와 계산 =====  좌표 단위는 미터. d는 중심선에서 왼쪽이 +.
(() => {
const { clamp, smooth } = G;

// p: [x, z, 높이, 코너 반경] 꼭짓점. 새 서킷은 이 목록만 추가하면 만들어집니다.
// 첫 직선(0번→1번 꼭짓점)이 출발 직선이며 피트 레인 때문에 700m 이상이어야 합니다.
G.TRACKS = [
  { id: 'haneul', name: '해오름 베이 서킷', desc: '바다와 빌딩 숲 사이를 달리는 시가지 코스', theme: 'city', runoff: 8,
    p: [[0,-430,0,42],[0,430,0,30],[170,430,1,24],[170,245,3,32],[440,250,4,60],[490,440,3,36],[700,440,3,24],[705,190,5,75],[520,100,6,30],[560,-60,4,50],[790,-120,2,18],[420,-200,2,60],[330,-60,3,26],[205,-110,2,26],[250,-430,0,40]] },
  { id: 'solmaru', name: '솔마루 힐 서킷', desc: '숲과 능선을 오르내리는 고저차 큰 코스', theme: 'forest', runoff: 14,
    p: [[0,-480,0,70],[0,470,0,45],[230,560,6,42],[290,300,14,95],[190,105,18,32],[400,50,16,75],[470,330,22,120],[760,420,30,55],[800,150,25,30],[590,80,18,42],[640,-80,13,65],[860,-160,12,48],[780,-410,15,60],[520,-340,11,85],[380,-190,8,32],[250,-260,6,55],[200,-560,1,52]] },
];

// 꼭짓점을 반경 R의 원호로 둥글린 경로를 1m 간격으로 만든다
function fillet(P) {
  const N = P.length, out = [], C = [];
  for (let i = 0; i < N; i++) {
    const a = P[(i + N - 1) % N], b = P[i], c = P[(i + 1) % N];
    const l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const u = [(a[0] - b[0]) / l1, (a[1] - b[1]) / l1], v = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const half = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2;
    const t = Math.min(b[3] / Math.tan(half), l1 * .48, l2 * .48), R = t * Math.tan(half), q = R / Math.sin(half);
    const m = Math.hypot(u[0] + v[0], u[1] + v[1]), cx = b[0] + (u[0] + v[0]) / m * q, cz = b[1] + (u[1] + v[1]) / m * q;
    C.push({ s: [b[0] + u[0] * t, b[1] + u[1] * t], e: [b[0] + v[0] * t, b[1] + v[1] * t], cx, cz, R, y: b[2] });
  }
  for (let i = 0; i < N; i++) {
    const c = C[i], d = C[(i + 1) % N];
    const a0 = Math.atan2(c.s[1] - c.cz, c.s[0] - c.cx); let da = Math.atan2(c.e[1] - c.cz, c.e[0] - c.cx) - a0;
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const na = Math.max(2, Math.round(Math.abs(da) * c.R)); for (let k = 0; k < na; k++) { const w = a0 + da * k / na; out.push([c.cx + Math.cos(w) * c.R, c.cz + Math.sin(w) * c.R, c.y]); }
    const l = Math.hypot(d.s[0] - c.e[0], d.s[1] - c.e[1]), nl = Math.max(1, Math.round(l));
    for (let k = 0; k < nl; k++) { const f = k / nl; out.push([c.e[0] + (d.s[0] - c.e[0]) * f, c.e[1] + (d.s[1] - c.e[1]) * f, c.y + (d.y - c.y) * f]); }
  }
  // 시작점을 출발 직선 쪽으로 맞춘다
  const k0 = out.findIndex(q => Math.abs(q[0] - C[0].e[0]) < 1.5 && Math.abs(q[1] - C[0].e[1]) < 1.5);
  return out.slice(k0).concat(out.slice(0, k0));
}
function blur(a, r, times) {
  const n = a.length; let s = a;
  for (let t = 0; t < times; t++) { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let k = -r; k <= r; k++) v += s[(i + k + n) % n]; o[i] = v / (2 * r + 1); } s = o; }
  return s;
}

G.buildTrack = def => {
  const raw = fillet(def.p), M = raw.length, cum = [0];
  for (let i = 1; i <= M; i++) { const a = raw[i - 1], b = raw[i % M]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len0 = cum[M], n = Math.round(len0 / 3);
  let x = new Float32Array(n), z = new Float32Array(n), y = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = len0 * i / n; while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % M];
    x[i] = a[0] + (b[0] - a[0]) * f; z[i] = a[1] + (b[1] - a[1]) * f; y[i] = a[2] + (b[2] - a[2]) * f;
  }
  x = blur(x, 2, 2); z = blur(z, 2, 2); y = blur(y, 14, 3); // 원호 진입을 부드럽게
  const T = { def, n, x, y, z, half: G.CONFIG.track.half };
  const W = i => ((i % n) + n) % n; T.wrap = W;
  T.tx = new Float32Array(n); T.tz = new Float32Array(n); T.k = new Float32Array(n); T.slope = new Float32Array(n);
  let L = 0; for (let i = 0; i < n; i++) L += Math.hypot(x[W(i + 1)] - x[i], z[W(i + 1)] - z[i]);
  T.len = L; T.ds = L / n;
  for (let i = 0; i < n; i++) { const a = W(i - 1), b = W(i + 1), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz); T.tx[i] = dx / l; T.tz[i] = dz / l; T.slope[i] = (y[b] - y[a]) / l; }
  for (let i = 0; i < n; i++) { const a = W(i - 1), b = W(i + 1); T.k[i] = (T.tx[b] * T.tz[a] - T.tz[b] * T.tx[a]) / (2 * T.ds); }
  T.k = blur(T.k, 2, 2);

  // 벽 위치: 코너 안쪽은 반경보다 좁게
  T.wl = new Float32Array(n); T.wr = new Float32Array(n);
  const base = T.half + def.runoff;
  for (let i = 0; i < n; i++) {
    let mxL = 0, mxR = 0; for (let k = -6; k <= 6; k++) { const c = T.k[W(i + k)]; mxL = Math.max(mxL, c); mxR = Math.max(mxR, -c); }
    T.wl[i] = Math.min(base + (mxR > .008 ? 5 : 0), mxL > 0 ? .72 / mxL : 1e9); T.wr[i] = Math.min(base + (mxL > .008 ? 5 : 0), mxR > 0 ? .72 / mxR : 1e9);
  }
  T.wl = blur(T.wl, 6, 2); T.wr = blur(T.wr, 6, 2);

  // 피트 레인: 출발 직선 오른쪽. 출발선은 직선 가운데
  T.startIdx = Math.round(420 / T.ds);
  const S0 = T.startIdx * T.ds;
  T.pit = { in0: S0 - 300, in1: S0 - 220, out0: S0 + 170, out1: S0 + 255 };
  T.pitOff = s => { const p = T.pit; return -G.CONFIG.pit.lane * smooth(p.in0, p.in1, s) * (1 - smooth(p.out0, p.out1, s)); };
  T.boxS = team => S0 - 130 + team * 42;
  for (let i = 0; i < n; i++) { const s = i * T.ds; if (s > T.pit.in0 - 6 && s < T.pit.out1 + 6) T.wr[i] = 11.5; }
  T.inPitZone = s => s > T.pit.in0 && s < T.pit.out1;

  T.at = (s, out) => { // 위치 보간
    out = out || {}; let f = s / T.ds; f = ((f % n) + n) % n; const i = Math.floor(f) % n, j = W(i + 1), t = f - Math.floor(f);
    for (const c of ['x', 'y', 'z', 'k', 'slope', 'wl', 'wr']) out[c] = T[c][i] + (T[c][j] - T[c][i]) * t;
    let tx = T.tx[i] + (T.tx[j] - T.tx[i]) * t, tz = T.tz[i] + (T.tz[j] - T.tz[i]) * t; const l = Math.hypot(tx, tz);
    out.tx = tx / l; out.tz = tz / l; out.line = T.line ? T.line[i] + (T.line[j] - T.line[i]) * t : 0; return out;
  };
  T.pos = (s, d) => { const a = T.at(s); return { x: a.x + a.tz * d, y: a.y, z: a.z - a.tx * d, h: Math.atan2(a.tx, a.tz) }; };
  T.locate = (px, pz, hint, out) => { // 가장 가까운 지점. hint가 있으면 주변만 탐색
    out = out || {}; let best = 1e18, bi = 0;
    const R = hint == null ? n : 14, c = hint == null ? 0 : Math.round(hint / T.ds);
    for (let k = hint == null ? 0 : -R; k < R; k++) { const i = W(c + k), dx = px - x[i], dz = pz - z[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
    const dx = px - x[bi], dz = pz - z[bi], along = dx * T.tx[bi] + dz * T.tz[bi];
    let s = bi * T.ds + along; T.at(s, out);
    const ex = px - out.x, ez = pz - out.z; out.d = ex * out.tz - ez * out.tx; out.s = ((s % L) + L) % L; return out;
  };

  // 레이싱 라인: 곡률이 최소가 되도록 반복 완화
  const off = new Float32Array(n), lim = T.half - 1.5;
  for (const st of [16, 8, 4, 2, 1]) for (let it = 0; it < (st > 2 ? 160 : 60); it++) for (let i = 0; i < n; i++) {
    const g = k => { const j = W(i + k * st); return [x[j] + T.tz[j] * off[j], z[j] - T.tx[j] * off[j]]; };
    const a = g(-1), b = g(1), c = g(-2), e = g(2);
    const qx = (4 * (a[0] + b[0]) - c[0] - e[0]) / 6, qz = (4 * (a[1] + b[1]) - c[1] - e[1]) / 6;
    off[i] = clamp(off[i] + .7 * (((qx - x[i]) * T.tz[i] - (qz - z[i]) * T.tx[i]) - off[i]), -lim, lim);
  }
  T.line = blur(off, 2, 2);
  const lx = i => x[W(i)] + T.tz[W(i)] * T.line[W(i)], lz = i => z[W(i)] - T.tx[W(i)] * T.line[W(i)];
  T.lk = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ax = lx(i) - lx(i - 2), az = lz(i) - lz(i - 2), bx = lx(i + 2) - lx(i), bz = lz(i + 2) - lz(i);
    T.lk[i] = Math.asin(clamp((bx * az - bz * ax) / (Math.hypot(ax, az) * Math.hypot(bx, bz)), -1, 1)) / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2);
  }
  T.lk = blur(T.lk, 2, 1);

  // 그립별 목표 속도표
  const C = G.CONFIG.car, m = C.mass + 12, g = 9.81;
  T.levels = [.45, .55, .65, .75, .85, .95, 1.05];
  T.prof = T.levels.map(gr => {
    const mu = C.grip * gr * .95, v = new Float32Array(n);
    for (let i = 0; i < n; i++) { const q = Math.abs(T.lk[i]) - mu * C.downforce / m; v[i] = q > 1e-5 ? Math.min(92, Math.sqrt(mu * g / q)) : 92; }
    for (let r = 0; r < 2; r++) for (let i = n - 1; i >= 0; i--) {
      const u = v[W(i + 1)], tot = mu * (g + C.downforce * u * u / m), lat = u * u * Math.abs(T.lk[i]);
      const br = Math.sqrt(Math.max(tot * tot - lat * lat, 4)) * .8 + C.drag * u * u / m; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * br * T.ds));
    }
    return v;
  });
  T.targetV = (s, gr) => {
    const f = clamp((gr - .45) / .1, 0, 5.999), a = Math.floor(f), i = W(Math.round(s / T.ds));
    return T.prof[a][i] + (T.prof[a + 1][i] - T.prof[a][i]) * (f - a);
  };
  return T;
};
})();
