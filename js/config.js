// ===== 게임 설정값 모음 =====  숫자를 바꿔 가며 밸런스를 조절하세요.
window.G = window.G || {};

G.CONFIG = {
  car: {
    mass: 800,            // kg (연료 제외)
    fuelPerLap: 2.2,      // 바퀴당 연료 kg (가벼워질수록 빨라짐)
    power: 735000,        // W, 약 1000마력
    ersPower: 120000,     // ERS 추가 출력 W
    ersDrain: 0.085,      // 초당 배터리 소모 (0~1)
    ersCharge: 0.06,      // 제동 중 초당 충전
    drag: 1.06,           // 공기저항 (작을수록 최고속 상승)
    downforce: 2.7,       // 다운포스 (클수록 고속 코너가 빨라짐)
    grip: 1.62,           // 기본 타이어 마찰
    brake: 42000,         // 최대 제동력 N
    a: 1.85, b: 1.55,     // 무게중심에서 앞/뒤 차축까지 거리 m
    inertia: 1050, cg: 0.28,
    maxSteer: 0.42,       // rad
    // 1~8단이 회전 한계에 닿는 속도 (m/s)
    gears: [0, 27, 38, 49, 59, 68, 76, 84, 93],
  },
  track: { half: 7, kerb: 1.3 },
  pit: { limit: 22, lane: 17, service: 2.3 },       // m/s, m, 초
  race: { cars: 12, laps: [1, 3], wearScale: 1 },
  difficulty: { easy: 0.80, normal: 0.88, hard: 0.96 },
};

// 타이어: grip 접지력, wear 마모 속도, wet 젖은 노면 성능, color 옆면 띠 색
G.TYRES = {
  S: { name: '소프트',   grip: 1.035, wear: 1.55, wet: 0.56, color: '#f0433a' },
  M: { name: '미디엄',   grip: 1.0,   wear: 1.0,  wet: 0.55, color: '#ffd23d' },
  H: { name: '하드',     grip: 0.97,  wear: 0.62, wet: 0.52, color: '#f4f4f0' },
  I: { name: '인터미디어트', grip: 0.93, wear: 1.1, wet: 0.80, color: '#3fc46a' },
  W: { name: '웨트',     grip: 0.86,  wear: 1.0,  wet: 0.84, color: '#3f8cff' },
};

G.TEAMS = [
  { name: '산호 GP',       main: '#ff5a4e', sub: '#14234d', trim: '#ffe9d6', on: '#1a0b0a', drivers: [['윤가람', 7], ['L. 마레스', 21]] },
  { name: '파도 레이싱',   main: '#1277e8', sub: '#f3f8ff', trim: '#ffb02e', on: '#ffffff', drivers: [['서도하', 12], ['T. 벡스트란', 34]] },
  { name: '번개 모터스',   main: '#ffd21f', sub: '#263041', trim: '#ffffff', on: '#1c1a08', drivers: [['한이든', 5], ['R. 카사벨', 52]] },
  { name: '은하 스피드',   main: '#6b3fd4', sub: '#f0c869', trim: '#efe8ff', on: '#ffffff', drivers: [['민세아', 18], ['K. 오르텐', 40]] },
  { name: '솔잎 팩토리',   main: '#b6dc3c', sub: '#123d33', trim: '#ffffff', on: '#10231a', drivers: [['백하늘', 9], ['J. 핀카르', 66]] },
  { name: '두루미 레이싱', main: '#f2f1ec', sub: '#c6203a', trim: '#1d1f26', on: '#1d1f26', drivers: [['강로운', 3], ['E. 뷔름', 28]] },
];

G.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
G.lerp = (a, b, t) => a + (b - a) * t;
G.smooth = (a, b, x) => { x = G.clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
G.rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
G.fmt = t => { if (!isFinite(t) || t <= 0) return '--:--.---'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };
