// ===== 게임 진행 =====
(() => {
const { clamp, lerp, rng } = G, $ = id => document.getElementById(id), KEY = 'apexrun.v1';
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v == null ? d : v; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (_) {} } };

class Game {
  constructor() {
    const mobile = !!window.APEX_PHONE || matchMedia('(pointer:coarse)').matches; this.s = Object.assign({ mode: 'race', track: 0, time: 'sunset', weather: 'clear', laps: 3, diff: 'normal', tyre: 'M', assist: 1, gear: 'auto', quality: mobile ? 'low' : 'high', team: 0, steer: 'pad', sens: 'mid', aid: 'gas', bgm: 2, sfx: 2, song: 'auto' }, store.get('.set', {})); if (!G.SONGS[this.s.song]) this.s.song = 'auto'; if (!G.CONFIG.race.laps.includes(this.s.laps)) this.s.laps = 3; // 예전 설정값 정리 if (this.s.steer === 'tilt' && !G.Mobile.tiltAvail()) this.s.steer = 'pad'; G.Mobile.init();
    this.view = new G.Renderer($('c'), this.s.quality); this.snd = new G.Sound(); this.mus = new G.Music(this.snd); this.vols();
    for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { this.snd.start(); if (this.phase === 'menu') this.mus.play(this.mus.want || 'menu'); }, true); // 첫 터치 뒤에 소리 시작
    this.cars = []; this.models = []; this.order = []; this.camMode = store.get('.cam', 0); this.phase = 'menu'; this.t = 0; this.acc = 0; this.env = { wet: 0, rain: 0, wearK: .0042, fuelK: .03 }; this.cp = new THREE.Vector3(); this.shake = 0; this.yaw = 0;
    this.rec_ = new G.Records(() => { if (this.ui) { if (!this.ui.writing()) this.ui.book(); if (this.phase === 'menu' && this.me) this.ui.settings(this.s); } }); this.ui = new G.UI(this); this.inp = new G.Input(a => this.act(a)); this.inp.setup(this.s); let rz; addEventListener('resize', () => { this.view.resize(); clearTimeout(rz); rz = setTimeout(() => this.view.resize(), 350); }); $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); this.pause(true); this.lost = true; document.body.dataset.phase = 'lost'; }); document.addEventListener('visibilitychange', () => { if (this.snd.c) document.hidden ? this.snd.c.suspend() : this.snd.c.resume(); if (document.hidden && (this.phase === 'race' || this.phase === 'count')) this.pause(true); });
  }
  best() { return this.rec_.best(G.TRACKS[this.s.track].id, this.s.weather === 'rain'); }
  vols() { this.mus.setVol([0, .28, .62, 1][this.s.bgm]); this.snd.setFx([0, .25, .45, .8][this.s.sfx]); }
  raceSong() { return G.SONGS[this.s.song] ? this.s.song : G.TRACKS[this.s.track].theme === 'city' ? 'baile' : 'psyche'; }
  aidOn() { return this.inp.isTouch ? this.s.aid : 'none'; }
  traceKey(wet) { return '.trace.' + G.TRACKS[this.s.track].id + (wet ? '.wet' : ''); }
  load() { // 서킷 만들기
    this.clear(); if (this.W) this.W.dispose(); const d = G.TRACKS[this.s.track]; this.T = G.buildTrack(d); this.W = new G.World(this.view.r, this.T, d.theme, this.view.Q); this.fx = new G.FX(this.W, this.view.Q); this.ui.outline(this.T); this.key = this.s.track + this.s.quality;
  }
  clear() { for (const m of this.models) { this.W.scene.remove(m.group); m.dispose(); } this.models = []; this.cars = []; }
  weather0() { const w = this.s.weather, e = this.env; e.rain = w === 'rain' ? .85 : 0; e.wet = w === 'rain' ? .9 : 0; e.goal = e.rain; e.next = w === 'mixed' ? 25 + Math.random() * this.s.laps * 28 : 1e9; this.sky = null; this.applySky(); }
  applySky() { const k = this.s.time; if (this.sky && this.sky[0] === k && Math.abs(this.sky[1] - this.env.rain) < .09) return; this.sky = [k, this.env.rain]; this.W.setTime(k, this.env.rain); }
  grid(n) {
    this.clear(); const T = this.T, s0 = T.startIdx * T.ds, R = rng(Date.now() & 65535), rows = []; for (let t = 0; t < 6; t++) for (let k = 0; k < 2; k++) rows.push([t, k]); const mine = [this.s.team, 0], others = rows.filter(r => !(r[0] === mine[0] && r[1] === 0)).sort(() => R() - .5).slice(0, n - 1), slot = n > 1 ? Math.min(n - 1, { easy: 5, normal: 7, hard: 9 }[this.s.diff]) : 0; others.splice(slot, 0, mine);
    this.cars = others.map(([t, k], i) => { const me = t === mine[0] && k === 0, tm = G.TEAMS[t], dv = tm.drivers[k], wet = this.env.wet, ty = me ? this.s.tyre : wet > .7 ? 'W' : wet > .28 ? 'I' : R() < .4 ? 'S' : R() < .75 ? 'M' : 'H'; const c = new G.Car({ team: t, name: me ? '나' : dv[0], short: me ? '나' : dv[0], num: dv[1], tyre: G.newTyre(ty), fuel: 3 + G.CONFIG.car.fuelPerLap * this.s.laps, mode: me ? 'phys' : 'rail', me, pace: G.CONFIG.difficulty[this.s.diff] * (1 - i * .0022 + (R() - .5) * .016), nerve: R(), pitVar: R() * .9, react: .12 + R() * .3, best: 0, pen: 0, warn: 0 });
      c.place(T, s0 - 6 - i * 9, i % 2 ? -3 : 3); c.prog = -6 - i * 9; c.off = c.d - T.at(c.s).line; c.hold = 2 + i * .25; c.goal = c.off; if (me) { c.assist = !!this.s.assist; c.manual = this.s.gear === 'manual'; c.nextTyre = wet > .5 ? 'W' : 'H'; this.me = c; } return c; });
    this.models = this.cars.map(c => { const m = new G.CarModel(G.TEAMS[c.team], c.num, c.tyre.kind); this.W.scene.add(m.group); return m; }); this.order = [...this.cars]; this.total = this.s.laps;
  }
  menu() { this.phase = 'menu'; this.mus.intense(false); this.mus.duck(false); this.mus.play('menu'); this.inp.release(); G.Mobile.awake(false); this.s.weatherNow = null; this.weather0(); this.grid(1); this.W.setLights(0); this.ui.settings(this.s); this.ui.phase('menu'); this.snd.quiet(); }
  set(k, v) {
    if (this.busy) return; if (k === 'song') { this.s.song = v; store.set('.set', this.s); if (!this.s.bgm) { this.s.bgm = 2; this.vols(); } this.song = this.raceSong(); if (this.phase !== 'count' && this.was !== 'count') this.mus.play(this.song); this.ui.settings(this.s); return; } if (k === 'bgm' || k === 'sfx') { this.s[k] = v; store.set('.set', this.s); this.vols(); if (k === 'sfx') this.snd.blip(660, .12, .3); this.ui.settings(this.s); return; } if (k === 'steer' && v === 'tilt') G.Mobile.startTilt().then(ok => { if (!ok) { this.set('steer', 'pad'); this.ui.note('기울기 센서를 쓸 수 없어서 드래그 조향으로 바꿨어요'); } }); this.s[k] = v; this.inp.setup(this.s); if (k === 'weather' && v === 'rain' && 'SMH'.includes(this.s.tyre)) this.s.tyre = 'W'; if (k === 'weather' && v !== 'rain' && 'IW'.includes(this.s.tyre)) this.s.tyre = 'M'; store.set('.set', this.s); this.ui.settings(this.s);
    if (k === 'quality') this.view.scale = 1, this.view.setQuality(v); if (k === 'track' || k === 'quality') return this.busyRun(() => { this.load(); this.menu(); }); if (k === 'time' || k === 'weather') { this.weather0(); if (this.s.tyre !== this.me.tyre.kind) this.me.tyre = G.newTyre(this.s.tyre); } if (k === 'tyre') this.me.tyre = G.newTyre(v); if (k === 'team') { this.me.team = v; const d = G.TEAMS[v]; this.models[0].setTeam(d, d.drivers[0][1]); }
  }
  busyRun(f) { this.busy = true; document.body.classList.add('busy'); setTimeout(() => { try { f(); } finally { this.busy = false; document.body.classList.remove('busy'); } }, 60); }
  start() {
    if (this.busy) return; this.snd.start(); this.inp.release(); this.inp.setup(this.s); if (this.inp.isTouch) { G.Mobile.full(true); if (this.s.steer === 'tilt') G.Mobile.startTilt(); } G.Mobile.awake(true); this.saved = null; this.demoed = false; this.t0 = Date.now(); this.ui.noteReset(); this.lapWet = 0; this.song = this.raceSong(); this.mus.intense(false); this.mus.duck(false); if (this.s.mode === 'race') { this.mus.stop(.8); this.mus.want = this.song; if (this.s.bgm) this.mus.make(this.song); } else this.mus.play(this.song); const race = this.s.mode === 'race'; this.weather0(); this.env.wearK = this.s.laps >= 10 ? .0034 : .0042; this.env.fuelK = G.CONFIG.car.fuelPerLap / 62; this.grid(race ? G.CONFIG.race.cars : 1); this.time = 0; this.delta = null; this.invalid = false; this.trace = []; this.ref = store.get(this.traceKey(this.env.wet > .25), null); this.fin = 0; this.offT = 0; this.rec = false; this.lt = 0; this.go = 0; this.W.setLights(0); this.cp.set(0, 0, 0);
    const p = this.me; if (race) { this.phase = 'count'; this.cd = 0; this.hold = 5.6 + Math.random() * 1.2; } else { this.total = 1e9; const s = this.T.startIdx * this.T.ds - 260; p.place(this.T, s, 0); p.prog = -260; p.vx = 48; p.gear = 4; this.env.wearK *= .35; p.fuel = 6; this.phase = 'race'; this.ui.msg('출발선을 지나면 기록이 시작돼요', 3); } this.yaw = p.h; this.ui.phase(this.phase);
  }
  pause(v) { if (v && (this.phase === 'race' || this.phase === 'count')) { this.was = this.phase; this.phase = 'pause'; this.ui.phase('pause'); this.snd.quiet(); this.mus.duck(true); this.inp.release(); } else if (!v && this.phase === 'pause') { this.phase = this.was; this.was = null; this.ui.phase(this.phase); this.snd.start(); this.mus.duck(false); G.Mobile.awake(true); } }
  act(a) {
    if (a === 'bgm') { const v = this.s.bgm ? 0 : this.bg0 || 2; this.bg0 = this.s.bgm || this.bg0; this.set('bgm', v); this.ui.msg(v ? '배경음 켬' : '배경음 끔', 1); return; } if (a === 'mute') { this.ui.msg(this.snd.toggle() ? '소리 켬' : '소리 끔', 1); this.mus.sync(); return; } if (this.ui.open) { if (a === 'pause') this.ui.show(false); return; } if (a === 'pause') return this.pause(this.phase !== 'pause'); if (this.phase !== 'race' && this.phase !== 'count') return; const p = this.me;
    if (a === 'cam') { this.camMode = (this.camMode + 1) % 4; store.set('.cam', this.camMode); this.cp.set(0, 0, 0); } if (a === 'up' && p.manual) p.shift(1); if (a === 'down' && p.manual) p.shift(-1);
    if (a === 'pit' && this.phase === 'race' && this.s.mode === 'race' && !p.pitState && !p.finT) { p.pitArmed = !p.pitArmed; if (p.pitArmed) p.nextTyre = this.env.wet > .3 || this.env.rain > .3 ? G.bestTyre(Math.max(this.env.wet, this.env.rain), 9, 9) : p.tyre.kind === 'H' ? 'M' : 'H'; }
    if (a === 'reset' && this.phase === 'race' && p.mode === 'phys' && !p.pitState) { const s = p.s, g = p.prog; p.place(this.T, s, clamp(p.d, -4, 4)); p.prog = g; this.invalid = true; this.cp.set(0, 0, 0); this.yaw = p.h; }
  }
  pickTyre(k) { if (this.me.pitState !== 2.5 && this.me.pitState < 3) this.me.nextTyre = k; }
  lapOf(c) { return Math.floor(c.prog / this.T.len); }

  step(dt, inp) { // 고정 간격 물리 한 칸
    const T = this.T, e = this.env, p = this.me; this.time += dt;
    if (this.time > e.next) { e.goal = e.goal > .2 ? 0 : .55 + Math.random() * .45; e.next = this.time + 90 + Math.random() * 90; this.ui.msg(e.goal > 0 ? '비가 오기 시작해요. 젖은 노면용 타이어를 준비하세요' : '비가 그치고 있어요', 4); }
    e.rain += clamp(e.goal - e.rain, -dt * .05, dt * .05); e.wet = clamp(e.wet + dt * (e.rain > e.wet ? .02 * e.rain : -.0055 * (1 - e.rain)), 0, 1);
    for (const c of this.cars) {
      const old = this.lapOf(c), rail = c.mode !== 'phys' || c.pitState > 0 || c.finT;
      if (rail) { if (!c.finT || !c.me || this.time > c.react) { c.mult = c.finT ? .72 : 1; if (c.me || this.time > c.react) G.drive(c, dt, T, e, this.cars); } if (c.me && c.mode === 'rail' && !c.pitState && !c.finT) c.mode = 'phys'; }
      else {
        c.tow = 0; const sh = Math.sin(c.h), ch = Math.cos(c.h); for (const o of this.cars) if (o !== c) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * sh + dz * ch, l = dx * ch - dz * sh; if (f > 4 && f < 45 && Math.abs(l) < 1.8) c.tow = Math.max(c.tow, 1 - f / 45); }
        c.step(dt, T, inp, e); const s = c.s, P = T.pit;
        if (this.s.mode === 'race' && s > P.in0 && s < P.in0 + 45 && (c.pitArmed || c.d < -8.6) && c.vx > 3) { c.pitArmed = false; c.pitState = 1; c.entryD = c.d; c.mode = 'rail'; c.vx = Math.min(c.vx, 60); }
        const off = Math.abs(c.d) > T.half + 1.5; this.lapWet = Math.max(this.lapWet, e.wet); this.offT = off && c.speed > 12 ? this.offT + dt : 0; if (this.offT > .25 && this.offT - dt <= .25) { this.invalid = true; if (this.s.mode === 'race') { c.warn++; if (c.warn % 4 === 0) { c.pen += 5; this.ui.msg('트랙 이탈 누적: 5초 벌칙', 3, 'bad'); } else this.ui.msg(`트랙 이탈 경고 ${c.warn % 4}/3`, 1.6, 'bad'); } else this.ui.msg('트랙 이탈: 이번 바퀴는 무효예요', 2, 'bad'); }
        if (c.hit > 3) { this.shake = Math.min(1, c.hit * .07); this.snd.crash(c.hit); if (this.inp.isTouch) G.Mobile.buzz(Math.min(120, c.hit * 8)); }
      }
      if (this.lapOf(c) > old && this.lapOf(c) >= 0) this.line(c);
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const a = this.cars[i], b = this.cars[j]; if (a.pitState || b.pitState || Math.abs(a.x - b.x) > 6) continue; const k = G.collide(a, b); if (k > 1.5 && (a.me || b.me)) { this.shake = Math.min(1, k * .08); this.snd.crash(k * .7); } }
    if (p.lapT0 != null && !p.finT) { const b = Math.floor((((p.prog % T.len) + T.len) % T.len) / 25); if (this.trace[b] === undefined) this.trace[b] = +(this.time - p.lapT0).toFixed(3); this.delta = this.ref && this.ref[b] != null ? this.trace[b] - this.ref[b] : null; }
  }
  line(c) {
    const n = this.lapOf(c); if (c.lapT0 == null && this.s.mode === 'race' && n === 0) { c.lapT0 = 0; return; }
    if (n <= (c.done || 0) && c.lapT0 != null) return; if (c.lapT0 != null) { const t = this.time - c.lapT0; c.done = n; const ok = !c.me || !this.invalid && !this.demoed; if (ok && t > 20 && (!c.best || t < c.best)) c.best = t;
      if (c.me) { const id = G.TRACKS[this.s.track].id, wet = this.lapWet > .25, b = this.rec_.best(id, wet), rank = ok ? this.rec_.addLap({ track: id, t: +t.toFixed(3), wet, mode: this.s.mode, team: c.team, tyres: c.tyre.kind, aid: this.aidOn() }) : 0;
        if (rank && (!b || t < b)) { store.set(this.traceKey(wet), this.trace); this.rec = true; this.ui.msg('새 최고 기록 ' + G.fmt(t), 3, 'good'); } else this.ui.msg((ok ? '' : '무효 랩 ') + G.fmt(t) + (rank ? ` · 내 기록 ${rank}위` : ''), 2.4); } }
    c.lapT0 = this.time; if (c.me) { this.trace = []; this.invalid = false; this.ref = store.get(this.traceKey(this.env.wet > .25), null); this.lapWet = this.env.wet; if (this.s.mode === 'race' && n === this.total - 1) { this.ui.msg('마지막 바퀴!', 3); this.mus.intense(true); } }
    if (this.s.mode === 'race' && n >= this.total && !c.finT) { c.finT = this.time + c.pen; if (c.me) { c.off = c.d - this.T.at(c.s).line; c.mode = 'rail'; this.fin = 3.5; this.ui.msg('완주!', 3, 'good'); } }
  }
  saveRace() { // 순위가 확정될 때까지 같은 기록을 갱신
    if (this.demoed) return; const p = this.me, pos = this.order.indexOf(p) + 1; if (this.saved && this.saved.pos === pos) return; const s = this.s, d = { track: G.TRACKS[s.track].id, pos, cars: this.cars.length, laps: this.total, total: +p.finT.toFixed(3), best: p.best || 0, pits: p.pits, pen: p.pen, tyres: p.used.join(''), team: p.team, diff: s.diff, time: s.time, weather: s.weather, aid: this.aidOn() }; if (this.saved) this.rec_.put(this.saved = { ...this.saved, pos }); else this.saved = this.rec_.addRace(d);
  }
  raceNote(text) { // 이 경기 결과와, 이 경기에서 세운 내 최고 랩에 한마디를 붙인다
    if (!this.saved) return ''; const R = this.rec_, n = R.setNote(this.saved.id, text); if (!n) return ''; this.saved = n; const l = [...R.items.values()].filter(r => r.kind === 'lap' && r.mode === 'race' && r.at >= this.t0 && Math.abs(r.t - this.me.best) < .0015)[0]; if (l) R.setNote(l.id, text); return n.note || '';
  }
  sort() { this.order.sort((a, b) => a.finT && b.finT ? a.finT - b.finT : a.finT ? -1 : b.finT ? 1 : b.prog - a.prog); if (this.phase !== 'done' && this.s.mode === 'race') this.cars.forEach(c => { if (!c.me && !c.finT && !c.finT) G.aiStrategy(c, this.env, this.total - this.lapOf(c) - 1, this.total); }); }

  frame(dt) {
    this.t += dt; const run = this.phase === 'race' || this.phase === 'done' && this.s.mode === 'race', p = this.me;
    if (this.phase === 'count') { const b = this.cd; this.cd += dt; const n = Math.min(5, Math.floor(this.cd - .6) + 1); if (this.cd < this.hold && n > Math.max(0, Math.floor(b - .6) + 1) && n > 0) this.snd.blip(520, .16, .3); this.W.setLights(this.cd >= this.hold ? 0 : Math.max(0, n)); const i = this.inp.read(dt, this); p.throttle = i.throttle; p.rpm = lerp(p.rpm, 4200 + i.throttle * 6400, dt * 8); if (this.cd >= this.hold) { this.phase = 'race'; this.ui.phase('race'); this.snd.blip(1040, .5, .35); this.ui.msg('출발!', 1.4, 'good'); this.mus.play(this.song); for (const c of this.cars) c.lapT0 = 0; } }
    if (run) { this.acc = Math.min(this.acc + dt, .1); if (this.auto) this.demoed = true; const inp = this.auto ? G.autopilot(p, this.T, this.env, this.auto) : this.inp.read(dt, this); while (this.acc >= 1 / 120) { this.step(1 / 120, inp); this.acc -= 1 / 120; } this.sort(); if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) this.applySky(); if (this.fin > 0 && (this.fin -= dt) <= 0) { this.phase = 'done'; G.Mobile.awake(false); this.mus.intense(false); this.mus.play('menu', 1.6); this.saveRace(); this.ui.results(this.order, p, this.rec); this.resT = 0; } if (this.phase === 'done' && (this.resT += dt) > 1) { this.resT = 0; this.saveRace(); this.ui.results(this.order, p, this.rec); } }
  }
  camera(dt) {
    const c = this.view.cam, p = this.me, m = this.camMode, v = p.speed, V = (x, y, z) => new THREE.Vector3(x, y, z); let fov = 58, look; const at = (l, y, f, h = p.h) => V(p.x + Math.sin(h) * f + Math.cos(h) * l, p.y + y, p.z + Math.cos(h) * f - Math.sin(h) * l); c.clearViewOffset(); c.up.set(0, 1, 0);
    const W = innerWidth, H = innerHeight;
    if (this.phase === 'menu') { const a = p.h + .72 + Math.sin(this.t * .13) * .42, wide = W > 760; c.position.copy(at(Math.sin(a - p.h) * 6.4, 1.15 + Math.sin(this.t * .1) * .3, Math.cos(a - p.h) * 6.4)); look = at(0, .55, 0); fov = wide ? 40 : W < H ? 82 : 48; if (wide) c.setViewOffset(W, H, -Math.min(W * .19, 250), 0, W, H); else c.setViewOffset(W, H, 0, H * .27, W, H); }
    else if (this.phase === 'done' || p.finT) { const a = this.t * .22; c.position.copy(at(Math.sin(a) * 8, 2.2, Math.cos(a) * 8)); look = at(0, .6, 0); fov = 50; }
    else if (this.phase === 'count' && this.cd < 2.6) { const k = G.smooth(0, 2.6, this.cd); c.position.copy(at(lerp(3.6, 0, k), lerp(.8, 2.05, k), lerp(4.6, -6.4, k))); look = at(0, lerp(.6, .45, k), lerp(0, 5, k)); this.cp.copy(c.position); this.yaw = p.h; }
    else if (m < 2) { let dh = p.h + Math.atan2(p.vy, Math.max(p.vx, 6)) * .5 - this.yaw; dh -= Math.round(dh / 6.28318) * 6.28318; this.yaw += dh * (1 - Math.exp(-dt * 7.5)); const D = (m ? 8.6 : 6.1) + clamp(p.ax * .018, -.5, .3) + v * .004, h = m ? 2.9 : 2.0; c.position.copy(at(0, h, -D, this.yaw)); look = at(0, m ? .7 : .45, 5, this.yaw).lerp(at(0, m ? .7 : .45, 5), .5); fov = 54 + clamp(v / 88, 0, 1.1) * 20 + (p.ersOn ? 3 : 0); }
    else { c.position.copy(m === 2 ? at(0, 1.2, -.32) : at(0, .62, 2.3)); look = at(0, m === 2 ? .95 : .55, 12); fov = 66 + clamp(v / 88, 0, 1) * 12; }
    const sl = p.slope || 0; if (this.phase !== 'menu') { look.y += sl * 6; if (m < 2 && this.phase !== 'done') c.position.y -= sl * 5; } if (W < H && this.phase !== 'menu') fov *= 1.28; this.shake *= Math.exp(-dt * 5); const s = this.shake * .16 + (run(this) ? v * v * 1.1e-6 + (p.surf !== 'road' && !p.pitState ? .018 * clamp(v / 30, 0, 1) : 0) : 0); c.position.x += (Math.random() - .5) * s; c.position.y += (Math.random() - .5) * s; this.fov = lerp(this.fov || fov, fov, 1 - Math.exp(-dt * 6)); c.fov = this.phase === 'menu' ? fov : this.fov; c.updateProjectionMatrix(); c.lookAt(look);
  }
  render(dt) {
    const p = this.me, e = this.env; this.camera(dt); const cp = this.view.cam.position, far = this.view.Q.level ? 170 : 55; this.models.forEach((m, i) => { m.sync(this.cars[i], this.t, e.wet); const near = Math.hypot(this.cars[i].x - cp.x, this.cars[i].z - cp.z) < far; m.body.castShadow = near; m.wheels.forEach(w => w.m.castShadow = near); }); const run_ = run(this); if (run_) this.cars.forEach(c => this.fx.car(c, dt, e, this.view.cam.position, c.me)); const v = run_ ? p.speed : 0; this.fx.update(run_ || this.phase === 'menu' || this.phase === 'count' ? dt : 0, e, this.view.cam.position, { x: Math.sin(p.h) * v, z: Math.cos(p.h) * v }, this.view.r.domElement.height); this.W.update(this.t, e.wet, e.rain, p);
    const ch = Math.cos(p.h) * (p.loc.tz || 1) + Math.sin(p.h) * (p.loc.tx || 0), L = p.loc, up = new THREE.Vector3(-(L.tx || 0) * (p.slope || 0), 1, -(L.tz || 1) * (p.slope || 0)).normalize(); this.view.draw(this.W, new THREE.Vector3(p.x, p.y, p.z), up, { speed: run_ ? clamp((v - 28) / 60, 0, 1) : 0, lens: e.rain * (this.phase === 'menu' ? 0 : this.camMode === 1 ? .5 : .8), t: this.t });
    if (run_ || this.phase === 'count') { this.ui.hud(this.t); this.snd.update(p, this.cars, e); }
  }
  loop(now) { const dt = clamp((now - (this.lt || now)) / 1000, 0, .1); this.lt = now; if (!this.manual) { if (!this.busy && !this.lost && this.phase !== 'pause' && !this.ui.open) { this.frame(dt); this.render(dt); if (dt > 0 && !this.noAdapt) this.view.adapt(dt); } } requestAnimationFrame(t => this.loop(t)); }
}
const run = g => g.phase === 'race' || g.phase === 'done';
window.addEventListener('load', async () => {
  const fail = m => { $('load').innerHTML = `<p>${m}</p>`; }; try { if (document.fonts) await Promise.race([Promise.all([document.fonts.load('900 40px "Gothic A1"', '가나다'), document.fonts.load('italic 900 40px "Saira Condensed"', '123')]), new Promise(r => setTimeout(r, 2500))]); } catch (_) {}
  setTimeout(() => { try { const g = G.game = window.__game = new Game(); g.load(); g.menu(); document.body.classList.add('ready'); requestAnimationFrame(t => g.loop(t)); } catch (e) { console.error(e); fail(/WebGL/i.test(String(e)) ? '이 브라우저에서 3D 그래픽(WebGL)을 켤 수 없어요. 크롬이나 엣지 최신 버전에서 하드웨어 가속을 켜고 다시 열어 주세요.' : '게임을 불러오지 못했어요: ' + String(e.message || e).replace(/</g, '')); } }, 30);
});
})();
