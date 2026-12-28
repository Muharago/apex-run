// ===== 차량 물리 (자전거 모델 + 타이어 슬립) =====
// 방향: h가 커지면 좌회전. vx 전진, vy 왼쪽, r 요레이트(왼쪽 +)
(() => {
const { clamp, lerp } = G, C = G.CONFIG.car, g = 9.81, LEN = C.a + C.b;

G.newTyre = (kind, blanket = 85) => ({ kind, wear: [0, 0, 0, 0], temp: [blanket, blanket, blanket, blanket] }); // 앞왼, 앞오, 뒤왼, 뒤오

// 노면 상태에 따른 타이어 접지 배율
G.tyreGrip = (kind, wet) => {
  const t = G.TYRES[kind], slick = kind === 'S' || kind === 'M' || kind === 'H';
  if (slick) return lerp(t.grip, t.wet, Math.pow(clamp(wet, 0, 1), .75));
  return kind === 'I' ? lerp(t.grip, t.wet, clamp((wet - .35) / .65, 0, 1)) : lerp(t.grip, t.wet, clamp(wet, 0, 1));
};
const wearGrip = w => 1 - .09 * w - (w > .75 ? (w - .75) * .75 : 0);
const tempGrip = t => 1 - clamp(Math.abs(t - 95) - 14, 0, 60) * .0022;
G.engine = (v, ers) => (C.power + (ers ? C.ersPower : 0)) / Math.max(v, 14);

G.Car = class {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, z: 0, h: 0, vx: 0, vy: 0, r: 0, steer: 0, throttle: 0, brake: 0, gear: 1, rpm: 4000, ers: 1, ersOn: false,
      s: 0, d: 0, prog: 0, laps: 0, fuel: 10, damage: 0, ax: 0, ay: 0, slipF: 0, slipR: 0, spin: 0, lock: 0, surf: 'road', wheelRot: 0, tow: 0, loc: {},
      mode: 'phys', pitArmed: false, pitState: 0, pitT: 0, pits: 0, shiftT: 0, hit: 0, bump: 0, vd: 0, nextTyre: 'M', manual: false, assist: true, used: [] }, o);
    this.tyre = this.tyre || G.newTyre('M'); this.used = [this.tyre.kind];
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  place(T, s, d) {
    const p = T.pos(s, d); this.x = p.x; this.y = p.y; this.z = p.z; this.h = p.h; this.vx = this.vy = this.r = this.steer = this.vd = 0; this.gear = 1;
    this.s = ((s % T.len) + T.len) % T.len; this.d = d; T.locate(this.x, this.z, this.s, this.loc);
  }
  avgWear() { const w = this.tyre.wear; return (w[0] + w[1] + w[2] + w[3]) / 4; }
  gripNow(wet) { const w = this.tyre.wear, t = this.tyre.temp; return G.tyreGrip(this.tyre.kind, wet) * wearGrip(Math.max((w[0] + w[1]) / 2, (w[2] + w[3]) / 2)) * tempGrip((t[0] + t[1] + t[2] + t[3]) / 4); }

  gearbox(dt) {
    const top = C.gears, v = Math.max(0, this.vx); this.shiftT = Math.max(0, this.shiftT - dt);
    if (!this.manual && this.shiftT <= 0) {
      if (this.gear < 8 && v > top[this.gear] * .965) this.shift(1); else if (this.gear > 1 && v < top[this.gear - 1] * .80) this.shift(-1);
    }
    const target = this.vx < -0.5 ? 6000 : 4200 + 8300 * clamp(v / top[this.gear], 0, 1.03) + this.spin * 1200;
    this.rpm = lerp(this.rpm, Math.max(target, v < 4 ? 4200 + this.throttle * 6200 : 0), 1 - Math.exp(-dt * 22));
  }
  shift(n) { const q = this.gear + n; if (q < 1 || q > 8 || (n < 0 && this.vx > C.gears[q] * 1.03)) return false; this.gear = q; this.shiftT = .09; return true; }

  // 한 스텝. inp: {steer(-1~1, 왼쪽 +), throttle, brake, ers}
  step(dt, T, inp, env) {
    const m = C.mass + this.fuel, wet = env.wet;
    this.throttle += clamp(inp.throttle - this.throttle, -dt * 9, dt * 6); this.brake += clamp(inp.brake - this.brake, -dt * 12, dt * 8);
    this.gearbox(dt);
    const L = T.locate(this.x, this.z, this.s, this.loc), ad = Math.abs(L.d), H = T.half;
    this.surf = ad < H ? 'road' : ad < H + G.CONFIG.track.kerb ? 'kerb' : 'off';
    const grass = T.def.theme === 'forest';
    const sg = this.surf === 'road' ? 1 : this.surf === 'kerb' ? .96 - wet * .12 : grass ? .5 - wet * .15 : .82 - wet * .1;
    const v = this.speed, v2 = v * v, dmg = this.damage;
    const df = C.downforce * v2 * (1 - this.tow * .06), dfF = df * .45 * (1 - dmg * .45), dfR = df * .55;
    const lt = clamp(m * this.ax * C.cg / LEN, -4500, 4500);
    const FzF = Math.max(300, m * g * C.b / LEN + dfF - lt), FzR = Math.max(300, m * g * C.a / LEN + dfR + lt);
    const w = this.tyre.wear, tp = this.tyre.temp, base = C.grip * G.tyreGrip(this.tyre.kind, wet) * sg;
    const muF = base * wearGrip((w[0] + w[1]) / 2) * tempGrip((tp[0] + tp[1]) / 2), muR = base * 1.05 * wearGrip((w[2] + w[3]) / 2) * tempGrip((tp[2] + tp[3]) / 2);

    // 조향: 속도에 맞는 최대 각도 안에서 움직인다. 보조가 켜지면 뒤가 흐를 때 카운터를 살짝 도와준다
    const den = Math.max(Math.abs(this.vx), 4), aR = Math.atan2(this.vy - C.b * this.r, den), ayMax = muF * (g + C.downforce * v2 / m);
    const lim = Math.min(C.maxSteer, LEN * ayMax / Math.max(v2, 30) + .125);
    let want = clamp(inp.steer, -1, 1) * lim;
    if (this.assist) want += clamp(aR * 1.0, -.25, .25) * (Math.abs(aR) > .06 ? 1 : 0);
    want = clamp(want, -C.maxSteer, C.maxSteer);
    this.steer += clamp(want - this.steer, -dt * 2.6, dt * 2.6);
    const de = this.steer, aF = Math.atan2(this.vy + C.a * this.r, den) - de;

    // 구동·제동
    this.ersOn = !!inp.ers && this.ers > .01 && this.throttle > .5 && this.vx > 15;
    this.ers = clamp(this.ers + dt * (this.ersOn ? -C.ersDrain : this.brake > .1 && this.vx > 15 ? C.ersCharge * this.brake : .004), 0, 1);
    let drive = 0;
    if (this.vx > -1) {
      const ratio = this.vx / C.gears[this.gear], pf = ratio > 1.03 ? 0 : clamp(.42 + ratio * .72, 0, 1); // 회전수가 낮으면 힘이 약함
      drive = this.throttle * G.engine(this.vx, this.ersOn) * pf * (this.shiftT > 0 ? .25 : 1);
    }
    let bF = 0, bR = 0;
    if (this.brake > 0) {
      if (this.vx > .6) { const B = this.brake * C.brake; bF = B * .58; bR = B * .42; }
      else if (this.throttle < .05 && this.vx > -7) drive = -5500 * this.brake; // 멈춘 뒤 브레이크 = 후진
    }
    if (this.vx < -.3 && this.throttle > .1) drive = 9000;
    const limF = muF * FzF, limR = muR * FzR, sh = (a, B, D) => -Math.sin(1.48 * Math.atan(B * a)) * D;
    let FyF = sh(aF, 14, limF), FyR = sh(aR, 15, limR), FxF = -bF, FxR = drive - bR;
    this.spin = 0; this.lock = 0;
    const cut = (fx, fy, lm, use) => { // 마찰원
      if (this.assist) { const room = Math.sqrt(Math.max(lm * lm - fy * fy * .85, lm * lm * .06)) * .97; return [clamp(fx, -room, room), fy, 0]; }
      const u = Math.abs(fx) / lm; if (u > 1) return [Math.sign(fx) * lm * .9, fy * .62, Math.min(u - 1, 1)];
      return [fx, fy * Math.sqrt(1 - u * u * .6), 0];
    };
    let o = cut(FxF, FyF, limF); FxF = o[0]; FyF = o[1]; this.lock = o[2];
    o = cut(FxR, FyR, limR); FxR = o[0]; FyR = o[1]; if (drive > 0) this.spin = o[2]; else this.lock = Math.max(this.lock, o[2]);

    let res = C.drag * v2 * (1 - this.tow * .28) + 130 + (this.throttle < .05 ? 900 + v * 18 : 0) + (this.surf === 'off' ? (grass ? 1500 + v * 60 : 300) : 0);
    const cs = Math.cos(de), sn = Math.sin(de), sgn = Math.sign(this.vx);
    const cosT = Math.sin(this.h) * L.tx + Math.cos(this.h) * L.tz;
    let ax = (FxR + FxF * cs - FyF * sn - (Math.abs(this.vx) > .3 ? res * sgn : 0)) / m - g * L.slope * cosT;
    let ay = (FyF * cs + FyR + FxF * sn) / m, rr = (C.a * (FyF * cs + FxF * sn) - C.b * FyR) / C.inertia;
    if (this.assist && v > 8) rr -= (this.r - clamp(this.vx * Math.tan(de) / LEN, -ayMax / v, ayMax / v)) * 2.2; // 자세 제어
    this.vx += (ax + this.r * this.vy) * dt; this.vy += (ay - this.r * this.vx) * dt; this.r += rr * dt;
    const low = clamp(1 - (Math.abs(this.vx) - 2) / 4, 0, 1); // 저속은 기하학적 조향으로 섞기
    if (low > 0) { const kr = this.vx * Math.tan(de) / LEN; this.r = lerp(this.r, kr, low * .5); this.vy = lerp(this.vy, kr * C.b, low * .5); }
    if (Math.abs(this.vx) < .25 && this.throttle < .03 && this.brake > 0 && drive === 0) this.vx = 0;
    if (Math.abs(this.vx) < .1 && drive === 0) this.vx = 0;
    this.ax = lerp(this.ax, ax, dt * 9); this.ay = lerp(this.ay, ay, dt * 9);
    this.slipF = aF; this.slipR = aR;
    this.h += this.r * dt;
    const sh_ = Math.sin(this.h), ch = Math.cos(this.h);
    this.x += (sh_ * this.vx + ch * this.vy) * dt; this.z += (ch * this.vx - sh_ * this.vy) * dt;
    this.wheelRot += this.vx * dt / .36;
    this.wearStep(dt, env, FyF / limF, FyR / limR, v);
    this.track(T); this.wall(T);
  }
  // 타이어 온도와 마모
  wearStep(dt, env, uF, uR, v) {
    const k = G.TYRES[this.tyre.kind], slick = 'SMH'.includes(this.tyre.kind), dry = slick ? 1 : 1 + clamp(1 - env.wet / (this.tyre.kind === 'I' ? .3 : .6), 0, 1) * 3;
    const left = clamp(-this.ay / 60, -.35, .35), work = [Math.abs(uF) + Math.abs(this.slipF) * 2, Math.abs(uF) + Math.abs(this.slipF) * 2, Math.abs(uR) + Math.abs(this.slipR) * 2 + this.throttle * .15, Math.abs(uR) + Math.abs(this.slipR) * 2 + this.throttle * .15];
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 - left : 1 + left, e = work[i] * side * clamp(v / 40, 0, 1.4) + (i < 2 ? this.lock : this.spin) * 1.6;
      const amb = 62 - env.wet * (slick ? 26 : 6), heat = (amb + e * 58 + (dry - 1) * 9);
      this.tyre.temp[i] += (heat - this.tyre.temp[i]) * dt * .11;
      this.tyre.wear[i] = Math.min(1, this.tyre.wear[i] + dt * e * k.wear * env.wearK * dry * (slick ? 1 - env.wet * .5 : 1));
    }
    this.fuel = Math.max(1, this.fuel - env.fuelK * dt * this.throttle);
  }
  track(T) { // 트랙상의 위치와 진행 거리 갱신
    const p = this.s, L = T.locate(this.x, this.z, this.s, this.loc); let ds = L.s - p; if (ds > T.len / 2) ds -= T.len; if (ds < -T.len / 2) ds += T.len;
    this.prog += ds; this.s = L.s; this.d = L.d; this.y = L.y; this.slope = L.slope;
  }
  wall(T) {
    const L = this.loc, rel = Math.sin(this.h) * L.tz - Math.cos(this.h) * L.tx; // 벽 쪽으로 향한 정도(왼쪽 +)
    const ext = .95 + Math.abs(rel) * 2.2, over = L.d > 0 ? L.d + ext - L.wl : -L.d + ext - L.wr; this.hit = 0;
    if (over <= 0) return;
    const sd = Math.sign(L.d), nx = L.tz * sd, nz = -L.tx * sd; // 바깥쪽 법선
    this.x -= nx * over; this.z -= nz * over;
    const sh = Math.sin(this.h), ch = Math.cos(this.h); let wx = sh * this.vx + ch * this.vy, wz = ch * this.vx - sh * this.vy;
    const vn = wx * nx + wz * nz;
    if (vn > 0) {
      wx -= nx * vn * 1.25; wz -= nz * vn * 1.25; const f = 1 - Math.min(.5, vn * .012); wx *= f; wz *= f;
      this.vx = sh * wx + ch * wz; this.vy = ch * wx - sh * wz; this.r = this.r * .4 - sd * Math.min(vn * .05, .8) * Math.sign(this.vx || 1);
      this.hit = vn; if (vn > 7) this.damage = Math.min(1, this.damage + (vn - 7) * .025);
    }
  }
};

// 차끼리 부딪힘: 앞뒤 원 두 개씩으로 근사
G.collide = (A, B) => {
  const dx = B.x - A.x, dz = B.z - A.z; if (dx * dx + dz * dz > 36) return 0;
  let imp = 0;
  for (const i of [1.5, -1.5]) for (const j of [1.5, -1.5]) {
    const ax = A.x + Math.sin(A.h) * i, az = A.z + Math.cos(A.h) * i, bx = B.x + Math.sin(B.h) * j, bz = B.z + Math.cos(B.h) * j;
    let nx = bx - ax, nz = bz - az; const q = Math.hypot(nx, nz) || .01, ov = 1.9 - q; if (ov <= 0) continue; nx /= q; nz /= q;
    const vel = c => { const s = Math.sin(c.h), k = Math.cos(c.h); return [s * c.vx + k * c.vy, k * c.vx - s * c.vy]; }, va = vel(A), vb = vel(B);
    const rv = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * nz, J = rv < 0 ? -rv * .6 : 0; imp = Math.max(imp, -rv);
    const push = (c, sg, arm) => {
      const s = Math.sin(c.h), k = Math.cos(c.h), px = nx * sg, pz = nz * sg;
      if (c.mode === 'phys') { c.x += px * ov * .5; c.z += pz * ov * .5; c.vx += (s * px + k * pz) * J; c.vy += (k * px - s * pz) * J; c.r += (k * px - s * pz) * J * arm * .12; }
      else { const lat = px * c.loc.tz - pz * c.loc.tx, lon = px * c.loc.tx + pz * c.loc.tz; c.off = (c.off || 0) + lat * ov * .5; c.d += lat * ov * .5; c.vx = Math.max(0, c.vx + lon * J); }
    };
    push(A, -1, i); push(B, 1, j);
  }
  if (imp > 9) for (const c of [A, B]) if (c.mode === 'phys') c.damage = Math.min(1, c.damage + (imp - 9) * .015);
  return imp;
};
})();
