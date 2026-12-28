// ===== 기록 저장 =====
// 브라우저(localStorage)에 항상 저장하고, Claude 안에서 열었을 때는 내 계정의 비공개 저장소에도 함께 저장합니다.
(() => {
const KEY = 'apexrun.v1.book', MAXR = 200, TOP = 10, TR = () => G.TRACKS.map(t => t.id);
const num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d, id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pick = (v, L, d) => L.includes(v) ? v : d;
// 불러온 자료는 형식을 다시 검사해서 이상한 값이 섞이지 않게 한다
function clean(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[\w-]{4,40}$/.test(r.id) || !TR().includes(r.track)) return null;
  const o = { id: r.id, kind: r.kind === 'race' ? 'race' : 'lap', track: r.track, at: num(r.at), add: num(r.add), team: G.clamp(num(r.team) | 0, 0, 5), tyres: String(r.tyres || '').replace(/[^SMHIW]/g, '').slice(0, 12), aid: pick(r.aid, ['full', 'gas', 'none'], 'none'), wet: r.wet ? 1 : 0 }; const note = G.noteText(r.note); if (note) o.note = note;
  if (o.kind === 'lap') { o.t = num(r.t); o.mode = pick(r.mode, ['race', 'trial'], 'trial'); return o.t > 20 && o.t < 3600 ? o : null; }
  return Object.assign(o, { pos: G.clamp(num(r.pos, 1) | 0, 1, 12), cars: G.clamp(num(r.cars, 12) | 0, 1, 12), laps: num(r.laps, 3) | 0, total: num(r.total), best: num(r.best), pits: num(r.pits) | 0, pen: num(r.pen) | 0, diff: pick(r.diff, ['easy', 'normal', 'hard'], 'normal'), time: pick(r.time, ['day', 'sunset', 'night'], 'day'), weather: pick(r.weather, ['clear', 'rain', 'mixed'], 'clear') });
}
G.Records = class {
  constructor(onChange) {
    this.on = onChange; this.items = new Map(); this.cleared = 0; this.ok = true; this.cloud = 'off'; this.q = Promise.resolve();
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) { this.cleared = num(d.cleared); for (const r of d.items || []) { const c = clean(r); if (c) this.items.set(c.id, c); } } else for (const t of TR()) { const b = JSON.parse(localStorage.getItem('apexrun.v1.best.' + t)); if (b > 20) { const r = { id: 'old-' + t, kind: 'lap', track: t, t: b, at: 0, wet: 0, mode: 'trial', team: 0, tyres: '', aid: 'none' }; this.items.set(r.id, r); } } } catch (_) {}
    this.save(); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (_) {} this.connect();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, cleared: this.cleared, items: [...this.items.values()] })); this.ok = true; } catch (_) { this.ok = false; } }
  laps(track, wet) { return [...this.items.values()].filter(r => r.kind === 'lap' && r.track === track && r.wet === (wet ? 1 : 0)).sort((a, b) => a.t - b.t); }
  races() { return [...this.items.values()].filter(r => r.kind === 'race').sort((a, b) => b.at - a.at); }
  best(track, wet) { const l = this.laps(track, wet)[0]; return l ? l.t : null; }
  own(track, wet) { return this.laps(track, wet).filter(r => !r.add && r.at); } // 백업 코드로 불러온 기록은 온라인 등록 대상이 아님
  weekBest(track, wet) { const w = G.week(Date.now()); return this.own(track, wet).find(r => G.week(r.at) === w) || null; }
  put(r) { this.items.set(r.id, r); this.trim(); this.save(); this.push(r); this.on(); }
  // 이번 주 최고 랩은 10위 밖이어도 랭킹 등록용으로 남긴다
  trim() { const gone = []; for (const t of TR()) for (const w of [0, 1]) { const k = this.weekBest(t, w); gone.push(...this.laps(t, w).slice(TOP).filter(r => r !== k)); } gone.push(...this.races().slice(MAXR)); for (const r of gone) { this.items.delete(r.id); this.drop(r.id); } }
  addLap(r) { const c = clean({ id: id(), kind: 'lap', at: Date.now(), ...r }); if (!c) return 0; const rank = this.laps(c.track, c.wet).filter(x => x.t <= c.t).length + 1; const wb = this.weekBest(c.track, c.wet); if (rank <= TOP || !wb || c.t < wb.t) this.put(c); return rank <= TOP ? rank : 0; }
  addRace(r) { const c = clean({ id: id(), kind: 'race', at: Date.now(), ...r }); if (c) this.put(c); return c; }
  setNote(id, text) { const r = this.items.get(id); if (!r) return null; const n = { ...r }, t = G.noteText(text); if (t) n.note = t; else delete n.note; this.put(n); return n; }
  clear() { this.cleared = Date.now(); const ids = [...this.items.keys()]; this.items.clear(); try { for (const t of TR()) for (const w of ['', '.wet']) localStorage.removeItem('apexrun.v1.trace.' + t + w); } catch (_) {} this.save(); this.meta(); ids.forEach(i => this.drop(i)); this.on(); }
  // 백업 코드: 다른 기기로 옮길 때 사용
  code() { return 'APEX1.' + btoa(JSON.stringify([...this.items.values()]).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))); }
  load(text) { let L; try { const s = String(text).replace(/\s/g, ''); if (!s.startsWith('APEX1.')) return -1; L = JSON.parse(atob(s.slice(6))); if (!Array.isArray(L)) return -1; } catch (_) { return -1; } let n = 0; for (const r of L.slice(0, 1000)) { const c = clean(r); if (c && !this.items.has(c.id)) { c.add = Math.max(Date.now(), this.cleared + 1); // 지운 뒤 불러온 기록이 다시 지워지지 않게 표시
      this.items.set(c.id, c); n++; } } this.trim(); this.save(); for (const r of this.items.values()) this.push(r); this.on(); return n; }

  // --- 계정 저장소 (있을 때만) ---
  async connect() {
    if (!window.claude || !window.claude.use) return; this.cloud = 'wait';
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), uid = user && await user.id(); if (!db || !uid) { this.cloud = 'off'; this.on(); return; }
      const col = db.collection('data/users/' + uid), read = () => col.limit(400).get(); let s; try { s = await read(); } catch (_) { await new Promise(r => setTimeout(r, 1200 + Math.random() * 900)); s = await read(); }
      const far = new Map(); let mc = 0; for (const d of s.docs) { const v = d.data(); if (d.id === 'meta') mc = num(v.cleared); else { const c = clean(v); if (c) far.set(c.id, c); } }
      this.col = col; this.known = new Map([...far].map(([k, v]) => [k, JSON.stringify(v)])); const oldLocal = this.cleared; this.cleared = Math.max(this.cleared, mc);
      for (const [k, c] of far) if (!this.items.has(k)) this.items.set(k, c);
      for (const r of [...this.items.values()]) if (Math.max(r.at, r.add) <= this.cleared && this.cleared) { this.items.delete(r.id); if (far.has(r.id)) this.drop(r.id); }
      if (oldLocal > mc) this.meta(); this.cloud = 'on'; this.trim(); this.save(); for (const r of this.items.values()) this.push(r); this.on();
    } catch (_) { this.cloud = 'fail'; this.on(); }
  }
  job(f) { if (!this.col) return; this.q = this.q.then(f).then(() => { if (this.cloud !== 'on') { this.cloud = 'on'; this.on(); } }).catch(() => { this.cloud = 'fail'; this.on(); }); }
  push(r) { if (!this.col) return; const s = JSON.stringify(r); if (this.known.get(r.id) === s) return; this.job(async () => { const o = JSON.parse(s); await this.col.doc(r.id).set(o); this.known.set(r.id, s); }); }
  drop(k) { this.job(async () => { if (this.known.has(k)) { await this.col.doc(k).delete(); this.known.delete(k); } }); }
  meta() { const c = this.cleared; this.job(() => this.col.doc('meta').set({ cleared: c })); }
};
})();
