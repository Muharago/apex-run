// ===== AI 드라이버 =====
// drive(): 레이싱 라인을 따라 달리는 상대 차 (피트 구간의 내 차도 이 방식으로 움직임)
// autopilot(): 진짜 물리로 운전하는 자동 운전 (테스트·완주 후 주행용)
(() => {
const { clamp, lerp } = G, C = G.CONFIG.car, P = G.CONFIG.pit, A = {};

G.drive = (c, dt, T, env, cars) => {
  T.at(c.s, A); const v = c.vx, inPit = c.pitState > 0;
  const grip = c.gripNow(env.wet) * (c.pace || .95), p = T.pit;
  let tv = 1e9; for (const la of [2, v * .12 + 4]) tv = Math.min(tv, T.targetV(c.s + la, grip));
  tv *= c.mult || 1;

  // 피트 진입 판단
  if (c.pitArmed && !inPit && c.s > p.in0 && c.s < p.in0 + 40) { c.pitState = 1; c.pitArmed = false; c.entryD = c.d; }
  if (c.pitArmed && !inPit) { let q = p.in0 - c.s; if (q < 0) q += T.len; if (q < 260) tv = Math.min(tv, Math.sqrt(P.limit * P.limit + 2 * 24 * q) + 4); }

  let td = A.line + (c.off || 0);
  if (inPit) {
    const box = T.boxS(c.team);
    tv = c.pitState < 3 ? P.limit : 90;
    if (c.pitState === 1) {
      const q = box - c.s; tv = Math.min(tv, q > .15 ? Math.sqrt(2 * 9 * q) + .25 : 0);
      if (q < .4 || q < 0) { c.vx = 0; c.pitState = 2; c.pitT = P.service + (c.damage > .15 ? 3 : 0) + (c.pitVar || 0); c.pitTotal = c.pitT; }
    }
    if (c.pitState === 2) {
      c.vx = 0; c.pitT -= dt;
      const busy = cars.some(o => o !== c && o.pitState === 1 && o.s < c.s && c.s - o.s < 16); // 뒤에서 오는 차가 지나간 뒤 출발
      if (c.pitT <= 0 && !busy) { c.tyre = G.newTyre(c.nextTyre); c.used.push(c.nextTyre); c.damage = 0; c.pits++; c.pitState = 2.5; }
      return pose(c, T, 0);
    }
    if (c.pitState === 2.5 && c.s > p.out0) c.pitState = 3;
    if (c.s >= p.out1 || c.s < p.in0 - 5) { c.pitState = 0; c.off = c.d - A.line; }
    let po = T.pitOff(c.s); const near = Math.abs(c.s - box); if (near < 16) po -= 2.6 * G.smooth(16, 5, near); // 박스로 들어가기
    const w = clamp((c.s - p.in0) / 80, 0, 1); td = po + (1 - w) * (c.entryD || 0);
    if (c.s > p.out0) td += (A.line) * clamp((c.s - p.out0) / 85, 0, 1);
  } else {
    // 앞차 대응: 간격이 좁아지면 옆으로 피하고, 못 피하면 속도를 맞춘다
    let want = 0, aheadGap = 1e9; c.tow = 0;
    for (const o of cars) {
      if (o === c || o.pitState > 0) continue; let q = o.s - c.s; if (q > T.len / 2) q -= T.len; if (q < -T.len / 2) q += T.len;
      const dd = o.d - c.d;
      if (q > 3 && q < 45 && Math.abs(dd) < 2) c.tow = Math.max(c.tow, 1 - q / 45);
      if (q > 0 && q < 8 + Math.max(0, v - o.vx) * 1.5 + v * .22 && q < aheadGap) {
        aheadGap = q; const room = T.half - 1.4;
        if (Math.abs(dd) < 2.6) { const L = o.d + 2.9, R = o.d - 2.9, goL = L <= room && (R < -room || Math.abs(L - A.line) < Math.abs(R - A.line)); want = (goL ? L : R) - A.line; if (L > room && R < -room) want = 0; c.hold = .8; }
        if (Math.abs(dd) < 1.95 && q < 6 + v * .13) tv = Math.min(tv, o.vx + (q - 6.5) * .8);
      } else if (Math.abs(q) < 5.6 && Math.abs(dd) < 2.7) { want = o.d + (dd > 0 ? -2.8 : 2.8) - A.line; c.hold = .5; if (q > 0 && Math.abs(dd) < 1.9) tv = Math.min(tv, o.vx - 1); }
    }
    c.hold = Math.max(0, (c.hold || 0) - dt);
    c.goal = aheadGap < 1e9 || want ? want : c.hold > 0 ? c.goal || 0 : 0;
    const sp = (c.hold > 0 ? 3.6 : 1.7) * clamp(v / 20, 0, 1) * dt; c.off = (c.off || 0) + clamp(c.goal - (c.off || 0), -sp, sp);
    td = clamp(A.line + c.off, -T.half + 1.1, T.half - 1.1); tv *= 1 - Math.min(.05, Math.abs(td - A.line) * Math.abs(A.k) * 1.2);
  }
  // 가감속
  const m = C.mass + c.fuel, mu = C.grip * c.gripNow(env.wet), Fz = m * 9.81 + C.downforce * v * v;
  const drag = (C.drag * v * v * (1 - c.tow * .28) + 130) / m, lat = v * v * Math.abs(A.k), tot = mu * Fz / m, room = Math.sqrt(Math.max(tot * tot - lat * lat, tot * tot * .1));
  c.ersOn = c.tow > .3 && c.ers > .2 && v > 50 && !inPit; c.ers = clamp(c.ers + dt * (c.ersOn ? -C.ersDrain : .012), 0, 1);
  let a;
  if (v < tv) { a = Math.min(G.engine(v, c.ersOn) * .96 / m, room * .56) - drag - 9.81 * A.slope; if (v + a * dt > tv) a = (tv - v) / dt; c.throttle = 1; c.brake = 0; }
  else { a = -Math.min(room * .92 + drag, (v - tv) / dt); c.throttle = 0; c.brake = clamp(-a / 30, 0, 1); }
  c.vx = Math.max(0, v + a * dt); c.ax = lerp(c.ax, a, dt * 9); c.ay = v * v * A.k;
  const mv = (inPit ? 9 : 5.5) * clamp(v / 15, 0, 1) * dt, d0 = c.d; c.d += clamp(td - c.d, -mv, mv);
  const ds = c.vx * dt / Math.max(.4, 1 - c.d * A.k); c.s += ds; c.prog += ds; if (c.s >= T.len) c.s -= T.len;
  c.vd = lerp(c.vd, (c.d - d0) / dt, Math.min(1, dt * 8));
  c.wearStep(dt, env, clamp(lat / tot, 0, 1), clamp(lat / tot, 0, 1), c.vx); c.gearbox(dt); c.wheelRot += c.vx * dt / .36;
  c.steer = lerp(c.steer, clamp(A.k * 3.6 + c.vd * .02, -.4, .4), dt * 8); c.slipF = c.slipR = 0; c.spin = c.lock = 0;
  c.surf = Math.abs(c.d) > T.half && !inPit ? 'kerb' : 'road';
  pose(c, T, Math.atan2(c.vd, Math.max(c.vx, 6)));
};
function pose(c, T, yaw) {
  const L = T.at(c.s, c.loc); L.s = c.s; L.d = c.d; c.x = L.x + L.tz * c.d; c.z = L.z - L.tx * c.d; c.y = L.y; c.slope = L.slope;
  const nh = Math.atan2(L.tx, L.tz) + yaw; let dh = nh - c.h; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI; c.h += dh; c.vy = 0; c.r = L.k * c.vx;
}

G.autopilot = (c, T, env, k = .93) => {
  const v = Math.max(c.vx, 0), la = 7 + v * .22, q = T.at(c.s + la), px = q.x + q.tz * q.line, pz = q.z - q.tx * q.line;
  let a = Math.atan2(px - c.x, pz - c.z) - c.h; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const want = Math.atan(2 * 3.4 * Math.sin(a) / Math.hypot(px - c.x, pz - c.z)), mu = C.grip * c.gripNow(env.wet);
  const lim = Math.min(C.maxSteer, 3.4 * mu * (9.81 + C.downforce * v * v / 805) / Math.max(v * v, 30) + .125);
  const st = clamp((want * 1.35 + (want * v / 3.4 - c.r) * .05) / lim, -1, 1), tv = T.targetV(c.s + v * .1 + 3, c.gripNow(env.wet) * k);
  return { steer: st, throttle: v < tv ? clamp((tv - v) * .5, .15, 1) : 0, brake: v > tv + .4 ? clamp((v - tv) * .28, 0, 1) : 0, ers: false };
};

// AI 타이어 전략
G.bestTyre = (wet, left, laps) => wet > .7 ? 'W' : wet > .28 ? 'I' : left <= Math.max(2, laps * .4) ? 'S' : 'M';
G.aiStrategy = (c, env, lapsLeft, total) => {
  if (c.pitState || c.pitArmed || lapsLeft < 1) return;
  const slick = 'SMH'.includes(c.tyre.kind), w = env.wet, wrong = (slick && w > .38 + c.nerve * .12) || (!slick && w < .16) || (c.tyre.kind === 'I' && w > .85) ;
  const mx = Math.max(...c.tyre.wear);
  if (wrong || mx > .7 + c.nerve * .12) { c.pitArmed = true; c.nextTyre = G.bestTyre(env.rain > .05 ? Math.max(w, env.rain * .9) : w, lapsLeft, total); if (c.nextTyre === c.tyre.kind && mx < .5) c.pitArmed = false; }
};
})();
