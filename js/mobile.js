// ===== 휴대폰 기능: 전체 화면, 화면 꺼짐 방지, 기울기 센서, 진동 =====
G.Mobile = {
  fsOK: !window.APEX_PHONE && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), lock: null, tilt: null, tiltOn: false,
  init() {
    for (const e of ['gesturestart', 'gesturechange']) document.addEventListener(e, x => x.preventDefault(), { passive: false }); // 두 손가락 확대 막기
    document.addEventListener('touchmove', e => { if (!e.target.closest('#opts,.sheet')) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault()); document.querySelectorAll('.fs').forEach(b => { b.hidden = !this.fsOK; b.addEventListener('click', () => this.full()); });
    if (!window.claude && !window.APEX_PHONE) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; if (location.protocol !== 'file:') document.head.append(l); }
  },
  async full(on) {
    if (!this.fsOK) return; const d = document, cur = d.fullscreenElement || d.webkitFullscreenElement; try { if (cur && on !== true) { await (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; } if (!cur) { const e = d.documentElement; await (e.requestFullscreen || e.webkitRequestFullscreen).call(e, { navigationUI: 'hide' }); } } catch (_) {}
    try { await screen.orientation.lock('landscape'); } catch (_) {} // 지원하는 기기(주로 안드로이드)만 가로 고정
  },
  async awake(on) { try { if (on && !this.lock && navigator.wakeLock) { this.lock = await navigator.wakeLock.request('screen'); this.lock.addEventListener('release', () => { this.lock = null; }); } else if (!on && this.lock) { await this.lock.release(); } } catch (_) {} },
  buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} },
  tiltAvail: () => !window.claude && !window.APEX_PHONE && 'DeviceOrientationEvent' in window && window.isSecureContext && matchMedia('(pointer:coarse)').matches,
  async startTilt() { // 사용자가 누른 직후에 호출해야 iOS에서 권한 창이 뜬다
    if (this.tiltOn && this.tilt !== null) return true;
    try { const D = window.DeviceOrientationEvent; if (D.requestPermission && await D.requestPermission() !== 'granted') return false; } catch (_) { return false; }
    if (!this.tiltOn) { this.tiltOn = true; addEventListener('deviceorientation', e => { if (e.beta == null) return; const r = Math.PI / 180, a = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0), an = ((a % 360) + 360) % 360, b = e.beta * r, g = e.gamma * r, x = Math.cos(b) * Math.sin(g), y = Math.sin(b); this.tilt = an === 90 ? y : an === 270 ? -y : an === 180 ? -x : x; }); }
    for (let i = 0; i < 12 && this.tilt === null; i++) await new Promise(r => setTimeout(r, 100)); return this.tilt !== null;
  },
};
