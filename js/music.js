// ===== 배경음 =====
// audio 폴더의 오리지널 곡을 이음새 없이 반복 재생합니다. 곡을 바꾸려면 mp3를 같은 이름으로 덮어쓰고
// 아래 len(반복 길이, 초)과 from(반복 시작 위치, 초)을 새 곡에 맞추세요.
(() => {
const beat = (bpm, bars) => bars * 240 / bpm;
G.SONGS = {
  menu:  { name: '메뉴',         from: .1, len: beat(84, 16) },
  baile:  { name: '바일레 펑크',   from: .1, len: beat(130, 48) },
  psyche: { name: '사이키 디스코', from: .1, len: beat(122, 48) },
  ebm:    { name: 'EBM',           from: .1, len: beat(128, 48) },
};
G.Music = class {
  constructor(snd) { this.s = snd; this.vol = .5; this.cache = {}; this.cur = null; this.want = null; this.low = false; }
  make(k) { // 불러와서 재생할 준비. 메뉴 곡과 지금 필요한 곡만 메모리에 둔다
    for (const x of Object.keys(this.cache)) if (x !== 'menu' && x !== k && x !== this.want) delete this.cache[x]; const c = this.s.c;
    return this.cache[k] = this.cache[k] || (async () => { const q = await fetch(`audio/${k}.mp3`); if (!q.ok) throw Error(q.status); const a = await q.arrayBuffer(); return new Promise((ok, no) => { const p = c.decodeAudioData(a, ok, no); if (p && p.catch) p.catch(no); }); })().catch(e => { console.warn('배경음', k, e); delete this.cache[k]; return null; });
  }
  level() { return this.vol * (this.low ? .3 : 1); }
  init() { const c = this.s.c; if (!c || this.out) return !!c; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.out = c.createGain(); this.out.gain.value = this.level(); this.lp.connect(this.out).connect(this.s.m); return true; }
  async play(k, fade = .5) {
    this.want = k; if (!this.init() || !this.vol || !k) { if (!k) this.stop(fade); return; } if (this.cur && this.cur.k === k) return; this.stop(fade);
    if (location.protocol === 'file:') { const el = new Audio(`audio/${k}.mp3`); el.loop = true; el.volume = this.on() ? Math.min(1, this.level() * .8) : 0; this.cur = { k, el }; el.play().catch(() => {}); return; } // 더블클릭 실행: 브라우저가 fetch를 막으므로 단순 재생
    const b = await this.make(k); if (!b || this.want !== k || !this.vol || this.cur && this.cur.k === k) return;
    const c = this.s.c, t = c.currentTime + .03, S = G.SONGS[k], g = c.createGain(), src = c.createBufferSource(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (k === 'menu' ? 1 : .02)); src.buffer = b; src.loop = true; src.loopStart = S.from; src.loopEnd = S.from + S.len; src.connect(g).connect(this.lp); src.start(t, S.from); this.cur = { k, g, src };
  }
  on() { return this.s.on; }
  stop(fade = .5) { const u = this.cur; if (!u) return; this.cur = null; if (u.el) { u.el.pause(); return; } const t = this.s.c.currentTime; u.g.gain.cancelScheduledValues(t); u.g.gain.setTargetAtTime(0, t, fade / 4); u.src.stop(t + fade + .3); }
  intense(v) { const u = this.cur; if (!u) return; if (u.el) u.el.playbackRate = v ? 1.045 : 1; else u.src.playbackRate.setTargetAtTime(v ? 1.045 : 1, this.s.c.currentTime, .4); } // 마지막 바퀴는 살짝 빠르게
  sync() { if (this.out) this.out.gain.setTargetAtTime(this.level(), this.s.c.currentTime, .12); if (this.cur && this.cur.el) this.cur.el.volume = this.on() ? Math.min(1, this.level() * .8) : 0; }
  duck(v) { this.low = v; this.sync(); if (this.lp) this.lp.frequency.setTargetAtTime(v ? 900 : 20000, this.s.c.currentTime, .15); }
  setVol(v) { this.vol = v; this.sync(); if (!v) this.stop(.2); else if (this.want && !this.cur) this.play(this.want); }
};
})();
