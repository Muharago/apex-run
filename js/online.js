// ===== 온라인 랭킹 (Firebase Firestore) =====
// 저장 위치: apex_boards/{서킷_노면}/all/{사용자}  와  apex_boards/{서킷_노면}/weeks/{주 번호}/entries/{사용자}
// 한마디: 줄바꿈·보이지 않는 문자·링크를 걷어 내고 40자까지
G.noteText = s => Array.from(String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\S*:\/\/\S*/g, '').replace(/\s+/g, ' ').trim()).slice(0, 40).join('');
(() => {
const WEEK = 604800000, OFF = 291600000, TOP = 30;
G.week = ms => Math.floor((ms + OFF) / WEEK); // 한국 시간 월요일 0시에 바뀌는 주 번호
const limit = (p, ms = 12000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'timeout' }), ms))]);
const O = G.Online = {
  lib: 'lib/firebase-13.js', cache: new Map(),
  // off: Claude 안(외부 접속 차단), setup: 설정 전, on: 사용 가능
  state() { const c = G.FIREBASE; return window.claude || window.APEX_PHONE ? 'off' : c && c.apiKey && c.projectId && c.appId ? 'on' : 'setup'; },
  boot() {
    if (this.p) return this.p;
    this.p = (async () => {
      if (!window.FB) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = this.lib; s.onload = ok; s.onerror = () => no({ code: 'lib' }); document.head.append(s); });
      const app = FB.initializeApp(G.FIREBASE); this.db = FB.getFirestore(app); this.auth = FB.initializeAuth(app, { persistence: [FB.indexedDBLocalPersistence, FB.browserLocalPersistence, FB.inMemoryPersistence] });
      await this.auth.authStateReady();
    })().catch(e => { this.p = null; throw e; }); return this.p;
  },
  async login() { await this.boot(); if (!this.auth.currentUser) await limit(FB.signInAnonymously(this.auth)); return this.auth.currentUser.uid; },
  uid() { return this.auth && this.auth.currentUser ? this.auth.currentUser.uid : null; },
  path(board, period) { return period === 'week' ? ['apex_boards', board, 'weeks', String(G.week(Date.now())), 'entries'] : ['apex_boards', board, 'all']; },
  col(board, period) { return FB.collection(this.db, ...this.path(board, period)); },
  read(id, d) { const n = v => typeof v === 'number' && isFinite(v) ? v : 0; return { id, nick: String(d.nick || '').slice(0, 12), t: n(d.t) / 1000, team: G.clamp(n(d.team) | 0, 0, 5), tyre: G.TYRES[d.tyre] ? d.tyre : 'M', aid: d.aid, msg: G.noteText(d.msg) }; },
  async top(board, period, fresh) { // 1분 동안은 다시 읽지 않아 무료 한도를 아낀다
    const k = this.path(board, period).join('/'), c = this.cache.get(k); if (!fresh && c && Date.now() - c.at < 60000) return c;
    await this.boot(); const s = await limit(FB.getDocs(FB.query(this.col(board, period), FB.orderBy('t'), FB.limit(TOP)))), L = s.docs.map(d => this.read(d.id, d.data())), u = this.uid(); let mine = L.find(x => x.id === u) || null;
    if (u && !mine && L.length >= TOP) { const d = await limit(FB.getDoc(FB.doc(this.col(board, period), u))); if (d.exists()) mine = this.read(u, d.data()); }
    const r = { at: Date.now(), list: L, mine }; this.cache.set(k, r); return r;
  },
  async put(board, period, nick, lap, msg = '') { // 더 빠르거나 닉네임·한마디가 바뀐 때만 저장
    const u = await this.login(), ref = FB.doc(this.col(board, period), u), old = await limit(FB.getDoc(ref)), o = old.exists() ? old.data() : null, t = Math.round(lap.t * 1000), better = !o || t < o.t; if (!better && o.nick === nick && (o.msg || '') === msg) return 'same';
    const v = better ? { t, team: lap.team, tyre: lap.tyres.slice(-1) || 'M', aid: lap.aid } : { t: o.t, team: o.team, tyre: o.tyre, aid: o.aid }; await limit(FB.setDoc(ref, { nick, msg, ...v, at: FB.serverTimestamp() })); this.cache.clear(); return better ? 'new' : 'nick';
  },
  async submit(board, nick, all, week, msg) { const r = {}; if (all) r.all = await this.put(board, 'all', nick, all, msg); if (week) r.week = await this.put(board, 'week', nick, week, msg); return r; },
  async remove(board) { const u = await this.login(); for (const p of ['all', 'week']) await limit(FB.deleteDoc(FB.doc(this.col(board, p), u))); this.cache.clear(); },
  nick(s) { return String(s).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, '').replace(/\s+/g, ' ').trim(); },
  why(e) {
    const c = String(e && e.code || e && e.message || e);
    if (/permission-denied/.test(c)) return '서버가 요청을 거부했어요. firestore.rules를 콘솔의 규칙 탭에 게시했는지 확인하세요';
    if (/operation-not-allowed|admin-restricted|configuration-not-found/.test(c)) return '익명 로그인이 꺼져 있어요. Firebase 콘솔의 Authentication에서 익명을 켜 주세요';
    if (/api-key|invalid-app|invalid-argument/.test(c)) return 'firebase-config.js의 값이 올바르지 않아요. 콘솔의 값과 비교해 주세요';
    if (/not-found/.test(c)) return 'Firestore 데이터베이스를 찾지 못했어요. 콘솔에서 만들었는지 확인하세요';
    if (/resource-exhausted|too-many/.test(c)) return '오늘 쓸 수 있는 양을 넘었어요. 잠시 뒤나 내일 다시 시도해 주세요';
    if (/lib/.test(c)) return '랭킹 파일을 불러오지 못했어요. lib 폴더가 함께 올라갔는지 확인하세요';
    return '랭킹 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요';
  },
};
})();
