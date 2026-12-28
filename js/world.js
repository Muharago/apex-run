// ===== 서킷 3D 배경, 하늘, 조명 =====
(() => {
const { clamp, lerp, smooth, rng } = G, C3 = c => new THREE.Color(c), V = (x, y, z) => new THREE.Vector3(x, y, z);
G.ADS = ['구름커피', '둥실 에너지', '별빛 통신', '고래 타이어', '노을 보험', '톡톡 소다'];

// 시간대별 하늘과 조명
G.TIMES = {
  day:    { sun: [-.45, .78, .42], top: '#2f6fc0', hor: '#b9d6ea', low: '#8fa6b4', sunC: '#fff3dc', sunI: 3.4, hemi: .55, env: .75, exp: .82, fog: .00085, night: 0, glow: 0 },
  sunset: { sun: [-.42, .15, .9], top: '#33447f', hor: '#ffb27a', low: '#8b6a75', sunC: '#ffa45e', sunI: 3.6, hemi: .8, env: 1.0, exp: .95, fog: .0012, night: .35, glow: 1 },
  night:  { sun: [.35, .8, .3], top: '#0a1230', hor: '#3a4a78', low: '#1b2233', sunC: '#e6eeff', sunI: 3.0, hemi: 1.3, env: 1.5, exp: 1.22, fog: .0012, night: 1, glow: 0 },
};

function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tex(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function noiseTile(n, oct, seed) { // 이어 붙는 노이즈 0~1
  const a = new Float32Array(n * n); let amp = 1, tot = 0;
  for (const f of oct) { const r = rng(seed + f), g = Array.from({ length: f * f }, r); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0, p = smooth(0, 1, u - i), q = smooth(0, 1, v - j), G_ = (a, b) => g[(b % f) * f + a % f]; a[y * n + x] += amp * lerp(lerp(G_(i, j), G_(i + 1, j), p), lerp(G_(i, j + 1), G_(i + 1, j + 1), p), q); } tot += amp; amp *= .72; }
  return a.map(v => v / tot);
}
function noiseMaps(n, oct, seed, bump) {
  const h = noiseTile(n, oct, seed), C = canvas(n, n, x => { const d = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = clamp((h[i] - .5) * 1.5 + .82, 0, 1) * 255; d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); });
  const N = canvas(n, n, x => { const d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = h[j * n + (i + 1) % n] - h[j * n + i], b = h[((j + 1) % n) * n + i] - h[j * n + i]; d.data.set([128 - a * bump * 127, 128 + b * bump * 127, 255, 255], (j * n + i) * 4); } x.putImageData(d, 0, 0); });
  return { map: tex(C), normalMap: tex(N, false) };
}

const SKY_V = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }';
const SKY_F = `varying vec3 vD; uniform vec3 sun,top,hor,low,sunC; uniform float cover,night,glow,t,disk;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), sd=max(dot(d,sun),0.);
  vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.55)); c+=sunC*pow(sd,6.)*.22*glow*(1.-smoothstep(0.,.6,y)); c+=vec3(1.,.38,.28)*pow(sd,2.)*.16*glow*(1.-smoothstep(0.,.35,y));
  vec2 q=d.xz/(d.y+.13)*1.15+vec2(t*.004,t*.002); float f=fbm(q),e=fbm(q+sun.xz*.16);
  float k=smoothstep(.72-cover*.52,.98-cover*.36,f+.12*fbm(q*4.))*smoothstep(.015,.2,d.y);
  vec3 lit=mix(hor*.95+.1,sunC*1.12,clamp(.45+(f-e)*3.2,0.,1.)); lit=mix(lit,mix(top,hor,.45)*.75,smoothstep(.35,1.,cover)); lit*=mix(1.,.16,night*step(.9,night)); lit+=sunC*pow(sd,5.)*glow*.8;
  float star=0.; if(night>.9){ vec2 s=vec2(atan(d.z,d.x)*90.,d.y*150.); vec2 g=floor(s); float r=h(g); star=step(.987,r)*smoothstep(.45,.0,length(fract(s)-.5))*smoothstep(.05,.3,d.y)*(r-.98)*90.; }
  c+=star*(1.-k)*(1.-smoothstep(.5,.9,cover)); c+=sunC*disk*(smoothstep(.99965,.9999,sd)*18.+pow(sd,900.)*2.2)*(1.-night*step(.9,night))*(1.-smoothstep(.5,.9,cover)); c=mix(c,lit,k*.92); c=mix(c,low,smoothstep(0.,-.12,d.y));
  gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

G.World = class {
  constructor(renderer, T, theme, Q) {
    this.r = renderer; this.T = T; this.Q = Q; this.scene = new THREE.Scene(); this.noMirror = []; this.anim = []; this.lampMats = []; this.city = theme === 'city';
    this.u = { uWet: { value: 0 }, uNight: { value: 0 }, uMirror: { value: null }, uMat: { value: new THREE.Matrix4() }, uMirOn: { value: 0 }, uT: { value: 0 }, uRain: { value: 0 } };
    this.asphalt = noiseMaps(256, [128, 64, 16], 3, 1.5); this.rough = noiseMaps(256, [64, 32, 8], 9, 2.4);
    this.sky(); this.light(); this.road(); this.terrain(); this.walls(); this.pit(); this.stands(); this.gantry(); this.lamps(); this.city ? this.buildCity() : this.buildForest(); this.arches();
  }
  add(geo, mat, o = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; this.scene.add(m); if (o.ground) this.noMirror.push(m); return m; }
  sky() {
    this.su = {}; for (const k of ['top', 'hor', 'low', 'sunC']) this.su[k] = { value: C3('#fff') }; Object.assign(this.su, { sun: { value: V(0, 1, 0) }, cover: { value: .3 }, night: { value: 0 }, glow: { value: 0 }, t: { value: 0 }, disk: { value: 1 } });
    const m = new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: this.su, side: THREE.BackSide, depthWrite: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.scene.add(this.dome);
    this.scene.fog = new THREE.FogExp2('#fff', .001); this.pm = new THREE.PMREMGenerator(this.r); this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.dome.geometry, m));
  }
  light() {
    const s = this.sun = new THREE.DirectionalLight('#fff', 3); s.castShadow = this.Q.shadow > 0; s.shadow.mapSize.setScalar(this.Q.shadow || 512); const r = 46; Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 420 }); s.shadow.bias = -.0004; s.shadow.normalBias = .05;
    this.scene.add(s, s.target); this.hemi = new THREE.HemisphereLight('#fff', '#556', .5); this.scene.add(this.hemi);
  }
  setTime(time, rain) { // 시간대와 비의 양(0~1)을 하늘·조명에 반영
    const D = G.TIMES[time], g = rain * .85, grey = C3(D.night > .9 ? '#141a29' : time === 'sunset' ? '#7d7684' : '#8d99a3'), mix = (a, k) => C3(a).lerp(grey, g * k), S = this.su;
    S.top.value.copy(mix(D.top, .8)); S.hor.value.copy(mix(D.hor, .8)); S.low.value.copy(mix(D.low, .8)); S.sunC.value.copy(mix(D.sunC, .5)); S.sun.value.set(...D.sun).normalize(); S.cover.value = lerp(time === 'sunset' ? .42 : .34, 1, rain); S.night.value = D.night; S.glow.value = D.glow * (1 - rain * .8);
    this.scene.fog.color.copy(S.hor.value).multiplyScalar(D.night > .9 ? .75 : .95); this.scene.fog.density = D.fog * (1 + rain * 2.2);
    this.sun.color.copy(S.sunC.value); this.sun.intensity = D.sunI * (D.night > .9 ? 1 - rain * .25 : 1 - rain * .72); this.sunDir = S.sun.value.clone(); if (time === 'sunset') this.sunDir.setY(.24).normalize();
    this.hemi.color.copy(S.hor.value); this.hemi.groundColor.copy(S.low.value).multiplyScalar(.5); this.hemi.intensity = D.hemi * (1 + rain * .8); this.u.uNight.value = D.night; this.exposure = D.exp;
    const lamp = D.night > .9 ? 1 : D.night > .1 || rain > .5 ? .5 : 0; for (const m of this.lampMats) m.f(lamp, D.night);
    S.disk.value = 0; const rt = this.pm.fromScene(this.envScene, 0, .1, 10); S.disk.value = 1; if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.scene.environment = rt.texture; this.scene.environmentIntensity = D.env;
  }
  // d1~d2 사이의 띠 모양 바닥
  ribbon(i0, i1, cols, closed) { // cols: [f(i)=>[d, dy]] 여러 열
    const T = this.T, n = i1 - i0 + (closed ? 1 : 1), pos = [], D = [], S = [], Ln = [], idx = [], uv = [], m = cols.length;
    for (let a = 0; a < n; a++) { const i = T.wrap(i0 + a); for (const f of cols) { const [d, dy] = f(i); const x = T.x[i] + T.tz[i] * d, z = T.z[i] - T.tx[i] * d; pos.push(x, T.y[i] + dy, z); D.push(d); S.push((i0 + a) * T.ds); Ln.push(T.line[i]); uv.push(x / 7, z / 7); } }
    for (let a = 0; a < n - 1; a++) for (let j = 0; j < m - 1; j++) { const p = a * m + j, q = p + 1, r = p + m, s = r + 1; idx.push(p, r, q, q, r, s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aL', new THREE.Float32BufferAttribute(Ln, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 바닥 공통 셰이더: 차선·고무 자국·젖음·물웅덩이·거울 반사·야간 조명 웅덩이
  surface(kind, color) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: .92, map: this.asphalt.map, normalMap: this.asphalt.normalMap }); m.normalScale.setScalar(kind === 'grass' ? .7 : .2); m.side = THREE.DoubleSide;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD,aS,aL; varying float vD,vS,vL; varying vec3 vW; varying vec4 vM; uniform mat4 uMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=aD; vS=aS; vL=aL; vW=position; vM=uMat*vec4(position,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        varying float vD,vS,vL; varying vec3 vW; varying vec4 vM; uniform sampler2D uMirror; uniform float uWet,uNight,uMirOn,uT,uRain; float pud=0.,wk=0.;
        float nn(vec2 p){ return texture2D(map,p).g; }
        float n3(vec2 p){ return texture2D(map,p,3.5).g; }
        float ln(float d,float c,float w){ float a=fwidth(d); return smoothstep(w+a,w-a,abs(d-c)); }`)
      .replace('#include <map_fragment>', `
        float big=nn(vW.xz*.0045)*.6+nn(vW.xz*.021)*.4; vec3 tx=mix(vec3(.82),texture2D(map,vMapUv).rgb,${kind === 'grass' ? '1.' : '.3'})*(.8+.3*nn(vW.zx*.031)); diffuseColor.rgb*=tx;
        pud=smoothstep(.80,.93,big+uWet*.17-.05)*uWet; float ad=abs(vD);
        ${kind === 'road' ? `float rub=exp(-pow((vD-vL)/1.5,2.)); diffuseColor.rgb*=1.-.42*rub*(1.-uWet*.6); diffuseColor.rgb*=1.-.1*step(.985,fract(vS/61.));
        float seam=ln(vD,0.,.025)*.25; diffuseColor.rgb*=1.-seam; float w=ln(ad,6.72,.09); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86),w*.95);` : ''}
        ${kind === 'kerb' ? `float st=step(.5,fract(vS/3.4)); vec3 A=${this.city ? 'vec3(.02,.34,.44),B=vec3(.9,.88,.82)' : 'vec3(.72,.09,.04),B=vec3(.88,.86,.8)'}; diffuseColor.rgb=mix(A,B,st)*(.7+.45*tx);` : ''}
        ${kind === 'pit' ? `float w2=ln(ad,2.95,.07); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86),w2);` : ''}
        ${kind === 'runoff' && this.city ? `float zz=step(.5,fract((vS+ad*1.0)/9.)); float band=smoothstep(8.2,8.4,ad)*(1.-smoothstep(12.2,12.4,ad)); if(vD>0.||ad<11.) diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.03,.13,.19),vec3(.05,.27,.33),zz)*(.6+.6*tx),band);` : ''}
        wk=uWet*${kind === 'grass' ? '.45' : '1.'}; diffuseColor.rgb*=1.-.5*wk;
        float pool=.62+.75*exp(-pow((fract(vS/52.+.25*sign(vD))-.5)*3.2,2.))*exp(-ad*.03); diffuseColor.rgb*=mix(1.,pool,smoothstep(.8,1.,uNight));`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(roughness-.12*(1.-tx.g),.30,wk*.85); roughnessFactor=mix(roughnessFactor,.05,pud);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=normalize(mix(normal,nonPerturbedNormal,wk*.6+pud*.38));`)
      .replace('#include <opaque_fragment>', `
        #if ${kind === 'grass' ? 0 : 1}
        if(uMirOn>.5&&wk>.02){ vec2 rp=(n3(vW.xz*.06+uT*.03*uRain)-.8)*vec2(.06,.12)*(1.-.75*pud); vec2 p=vM.xy/vM.w+rp; vec3 R=vec3(0.); float sp=mix(.045,.006,pud);
          for(int i=0;i<5;i++){ float o=float(i)-2.; R+=min(texture2D(uMirror,p+vec2(o*sp*.12,o*sp)).rgb,vec3(6.)); } R*=.2;
          float fr=.13+.87*pow(1.-clamp(dot(normalize(vViewPosition),nonPerturbedNormal),0.,1.),4.); outgoingLight=mix(outgoingLight,R,clamp(fr*mix(.9,1.1,pud)*wk,0.,.92)); }
        #endif
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => kind + this.city; return m;
  }
  road() {
    const T = this.T, H = T.half, K = G.CONFIG.track.kerb, n = T.n, at = (d, dy = 0) => () => [d, dy];
    this.add(this.ribbon(0, n, [at(-H), at(-3.5), at(0), at(3.5), at(H)]), this.surface('road', '#676a70'), { ground: 1 });
    // 연석: 레이싱 라인이 닿는 코너에만
    const need = side => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) if (Math.abs(T.k[i]) > .006) for (let k = -7; k <= 7; k++) a[T.wrap(i + k)] = 1; return a; }, mk = this.surface('kerb', '#fff');
    for (const s of [1, -1]) { const a = need(s); let st = -1; for (let i = 0; i <= n; i++) { if (i < n && a[i]) { if (st < 0) st = i; } else if (st >= 0) { const hh = j => Math.min(1, Math.min(Math.abs(j - st), Math.abs(i - 1 - j)) / 4), c = [j => [s * (H - .05), .012], j => [s * (H + K * .45), .015 + .055 * hh(j)], j => [s * (H + K), .015 + .02 * hh(j)]]; this.add(this.ribbon(st, i - 1, s > 0 ? c : c.reverse()), mk, { ground: 1 }); st = -1; } } }
    // 바깥 벽(피트 구간은 넓게)
    const p = T.pit; T.outer = Float32Array.from(T.wr, (w, i) => { const s = i * T.ds, k = smooth(p.in0 - 40, p.in1 - 15, s) * (1 - smooth(p.out0 + 15, p.out1 + 45, s)); return w + (30 - w) * k; }); T.pitK = i => { const s = i * T.ds; return s > p.in0 - 20 && s < p.out1 + 20; };
    const mr = this.surface('runoff', this.city ? '#47494e' : '#50525a'), mg = this.surface('grass', '#5d7a34'), base = this.city ? mr : mg;
    this.add(this.ribbon(0, n, [at(H, -.005), at(H + 2, -.01), i => [T.wl[i], -.02]]), base, { ground: 1 }); this.add(this.ribbon(0, n, [i => [-T.outer[i], -.02], at(-H - 2, -.01), at(-H, -.005)]), base, { ground: 1 });
    this.add(this.ribbon(0, n, [i => [T.wl[i] - .1, -.03], i => [T.wl[i] + 8, -.4], i => [T.wl[i] + 22, -4]]), mg, { ground: 1 }); this.add(this.ribbon(0, n, [i => [-T.outer[i] - 22, -4], i => [-T.outer[i] - 8, -.4], i => [-T.outer[i] + .1, -.03]]), mg, { ground: 1 });
    if (this.city) mg.color.set('#6c7078');
    else { // 코너 바깥 자갈
      const gv = this.surface('grass', '#b09a74'); let st = -1, sg = 0; for (let i = 0; i <= n; i++) { const k = i < n ? T.k[i] : 0, on = Math.abs(k) > .009; if (on && st < 0) { st = i; sg = Math.sign(k); } if (!on && st >= 0) { const a = st + 2, b = i + 14, e = j => Math.min(1, ((j - a + T.n) % T.n) / 8, ((b - j + T.n) % T.n) / 8), s = -sg, c = [j => [s * (H + 3.2), .004], j => [s * lerp(H + 3.3, (s > 0 ? T.wl[j] : T.wr[j]) - 1.4, e(j)), .012]]; if (!T.pitK(st)) this.add(this.ribbon(a, b, s > 0 ? c : c.reverse()), gv, { ground: 1 }); st = -1; } }
    }
    // 피트 레인 노면
    const a = Math.round((p.in0 - 4) / T.ds), b = Math.round((p.out1 + 4) / T.ds), mp = this.surface('pit', '#5d6066'), g = this.ribbon(a, b, [-3.1, 0, 3.1].map(o => i => [T.pitOff(i * T.ds) + o, Math.abs(T.pitOff(i * T.ds)) < 10.2 + o ? -.004 : .012])), q = g.attributes.aD; for (let i = 0; i < q.count; i++) q.setX(i, [-3.1, 0, 3.1][i % 3]); this.add(g, mp, { ground: 1 });
    if (!this.city) { const c = Math.round(p.in0 / T.ds), d = Math.round(p.out1 / T.ds); this.add(this.ribbon(c, d, [i => [-T.outer[i] + .1, .003], i => [Math.min(-H, -T.outer[i] * .2 - 4), .003]]), mr, { ground: 1 }); }
    // 출발선과 그리드 칸
    const dec = [], s0 = T.startIdx * T.ds, quad = (s, d, w, l) => { const c = T.pos(s, d), e = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).rotateY(c.h).translate(c.x, c.y + .02, c.z); dec.push(e); };
    for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) if ((i + r) % 2) quad(s0 + .4 + r * .75, -6.6 + i * .775, .775, .75);
    for (let i = 0; i < 12; i++) { const s = s0 - 6 - i * 9 + 3, d = i % 2 ? -3 : 3; quad(s, d, 2.7, .16); quad(s - .7, d - 1.3, .14, 1.4); quad(s - .7, d + 1.3, .14, 1.4); }
    this.add(THREE.mergeGeometries(dec), new THREE.MeshStandardMaterial({ color: '#e8e8e4', roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 }), { ground: 1 });
  }
  terrain() {
    const T = this.T, R = rng(5), nt = noiseTile(128, [4, 8, 16], 21), ns = (x, z) => { const u = ((x / 1100 % 1) + 1) % 1 * 128, v = ((z / 1100 % 1) + 1) % 1 * 128, i = u | 0, j = v | 0, g = (a, b) => nt[(b % 128) * 128 + a % 128]; return lerp(lerp(g(i, j), g(i + 1, j), u - i), lerp(g(i, j + 1), g(i + 1, j + 1), u - i), v - j); };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); } this.box = { x0, x1, z0, z1 };
    this.near = (x, z) => { let b = 1e18, k = 0; for (let i = 0; i < T.n; i += 3) { const dx = x - T.x[i], dz = z - T.z[i], q = dx * dx + dz * dz; if (q < b) { b = q; k = i; } } const d = (x - T.x[k]) * T.tz[k] - (z - T.z[k]) * T.tx[k]; return { dist: Math.sqrt(b), i: k, over: Math.sqrt(b) - (d > 0 ? T.wl[k] : T.outer[k]) }; };
    this.groundY = (x, z, q) => { q = q || this.near(x, z); const f = smooth(16, this.city ? 60 : 190, q.over); let y; if (this.city) y = x < -95 ? -9 * smooth(-95, -112, x) : 0; else y = T.y[q.i] + (ns(x, z) - .36) * 150 * smooth(0, 1, f) + 90 * smooth(250, 900, q.over) * ns(z * 1.7, x * 1.7); return lerp(T.y[q.i] - 4.6 * smooth(8, 18, q.over) - 1.2 * (1 - smooth(-10, 10, q.over)) - .4, y, f); };
    const M = this.city ? 420 : 1100, N = this.Q.level ? 150 : 100, pos = [], col = [], idx = [], uv = [], a = C3('#5f7f38'), b = C3('#8f9a4e'), rk = C3('#7d7568'), c = new THREE.Color();
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = lerp(x0 - M, x1 + M, i / N), z = lerp(z0 - M, z1 + M, j / N), q = this.near(x, z), y = this.groundY(x, z, q); pos.push(x, y, z); uv.push(x / 14, z / 14); if (this.city) c.set('#73767c').multiplyScalar(.8 + ns(x * 3, z * 3) * .4); else { c.copy(a).lerp(b, clamp(ns(x * 2.3, z * 2.3) * 2 - .6, 0, 1)); c.lerp(rk, smooth(70, 130, y) * .7); } col.push(c.r, c.g, c.b); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i; idx.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.add(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: this.rough.map, normalMap: this.rough.normalMap }), { ground: 1 });
  }
  adTex() {
    const P = [['#0f5c8c', '#fff'], ['#f4c21a', '#22200f'], ['#5a2f9c', '#fff'], ['#f3f3ee', '#123b5c'], ['#e8502f', '#fff'], ['#1a8a63', '#fff']];
    return tex(canvas(2048, 128, (x) => P.forEach((p, i) => { x.fillStyle = p[0]; x.fillRect(i * 341.33, 0, 342, 128); x.fillStyle = p[1]; x.font = '900 74px "Gothic A1","Noto Sans KR",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(G.ADS[i], i * 341.33 + 171, 68, 310); })));
  }
  walls() {
    const T = this.T, n = T.n, ads = this.adsT = this.adTex(), pos = [], uv = [], nor = [], idx = [], fp = [], fu = [], fi = [], p = T.pit;
    const strip = (i0, i1, dF, side) => { for (let i = i0; i < i1; i++) { const a = T.wrap(i), b = T.wrap(i + 1), da = dF(a), db = dF(b), P = (k, d) => [T.x[k] + T.tz[k] * d, T.y[k], T.z[k] - T.tx[k] * d], A = P(a, da), B = P(b, db), A2 = P(a, da + side * .35), B2 = P(b, db + side * .35);
        const q = (v, u, N) => { const o = pos.length / 3; for (const r of v) pos.push(...r); for (const r of u) uv.push(...r); for (let k = 0; k < 4; k++) nor.push(...N); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }, up = (r, h) => [r[0], r[1] + h, r[2]], s0 = i * T.ds / 84 * side, s1 = (i + 1) * T.ds / 84 * side, N = [-T.tz[a] * side, 0, T.tx[a] * side], h = 1.05;
        q([up(A, -.3), up(B, -.3), up(A, h), up(B, h)], [[s0, 0], [s1, 0], [s0, 1], [s1, 1]], N); q([up(A2, -.6), up(B2, -.6), up(A2, h), up(B2, h)], [[.5, .02], [.5, .02], [.5, .02], [.5, .02]], N.map(v => -v)); q([up(A, h), up(B, h), up(A2, h), up(B2, h)], [[.5, .02], [.5, .02], [.5, .02], [.5, .02]], [0, 1, 0]);
        const o = fp.length / 3, f0 = i * T.ds / 3, f1 = (i + 1) * T.ds / 3; for (const [r, e, w, u] of [[A2, 0, h, f0], [B2, 0, h, f1], [A2, 1, 3.6, f0], [B2, 1, 3.6, f1]]) { fp.push(r[0], r[1] + w, r[2]); fu.push(u, e); } fi.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } };
    const I = s => Math.round(s / T.ds);
    strip(0, n, i => T.wl[i], 1); strip(I(p.out0 - 30), n + I(p.in1 + 60), i => -T.outer[i], -1); strip(I(p.in1), I(p.out0), () => -11.5, -1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.add(g, new THREE.MeshStandardMaterial({ map: ads, roughness: .55, side: THREE.DoubleSide, emissiveMap: ads, emissive: '#fff', emissiveIntensity: .06 }));
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); f.setIndex(fi); f.computeVertexNormals();
    const ft = tex(canvas(256, 256, x => { x.clearRect(0, 0, 256, 256); x.strokeStyle = 'rgba(150,158,166,.75)'; x.lineWidth = 2.4; for (let i = -8; i <= 16; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 256, 256); x.moveTo(i * 32, 256); x.lineTo(i * 32 + 256, 0); x.stroke(); } x.fillStyle = '#a9b0b6'; x.fillRect(0, 0, 9, 256); x.fillRect(0, 0, 256, 6); }));
    this.add(f, new THREE.MeshStandardMaterial({ map: ft, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .6 }), { recv: false });
    // 제동 거리 표지판
    const bt = tex(canvas(384, 128, x => ['150', '100', '50'].forEach((t, i) => { x.fillStyle = '#f6f6f2'; x.fillRect(i * 128, 0, 128, 128); x.fillStyle = '#15171b'; x.font = '900 72px "Saira Condensed",Arial'; x.textAlign = 'center'; x.fillText(t, i * 128 + 64, 90); }))), bs = [];
    for (let i = 0; i < n; i++) if (Math.abs(T.k[i]) > .012 && Math.abs(T.k[T.wrap(i - 1)]) <= .012 && T.prof[4][T.wrap(i - 60)] > 50) [150, 100, 50].forEach((m, j) => { const s = i * T.ds - m, k = T.wrap(Math.round(s / T.ds)), sd = T.k[i] > 0 ? -1 : 1, d = sd * ((sd > 0 ? T.wl[k] : T.wr[k]) - .5), q = T.pos(s, d), e = new THREE.PlaneGeometry(1.3, 1.3), u = e.attributes.uv; for (let v = 0; v < 4; v++) u.setX(v, (u.getX(v) + j) / 3); e.rotateY(q.h + Math.PI).translate(q.x, q.y + 2, q.z); bs.push(e); });
    if (bs.length) this.add(THREE.mergeGeometries(bs), new THREE.MeshStandardMaterial({ map: bt, side: THREE.DoubleSide, roughness: .5, emissive: '#fff', emissiveMap: bt, emissiveIntensity: .15 }));
  }
  // 트랙 옆에 놓는 상자
  bx(L, s, d, y, w, h, l, ry = 0) { const p = this.T.pos(s, d); L.push(new THREE.BoxGeometry(w, h, l).rotateY(p.h + ry).translate(p.x, p.y + y, p.z)); }
  glow(color, k = 4, base = .15) { const m = new THREE.MeshBasicMaterial({ color }), c = C3(color); this.lampMats.push({ f: a => m.color.copy(c).multiplyScalar(base + k * a) }); return m; }
  pit() {
    const T = this.T, s0 = T.startIdx * T.ds, W = [], Gl = [], In = [], Dk = [], c0 = T.boxS(0) - 12, c1 = T.boxS(5) + 16, mid = (c0 + c1) / 2, len = c1 - c0;
    this.bx(W, mid, -38, 3.6, 13, .5, len); this.bx(W, mid, -37, 7.4, 16, .45, len + 4); this.bx(W, mid, -44.4, 3.6, .5, 7.4, len); this.bx(Gl, mid, -32.2, 5.5, .15, 3.4, len - 1); this.bx(W, mid, -40, 9.4, 7, 3.6, len * .55); this.bx(Gl, mid, -36.4, 9.4, .1, 2.4, len * .53); this.bx(W, mid, -37, 11.4, 15, .3, len * .6);
    for (let t = 0; t <= 6; t++) this.bx(W, c0 + len * t / 6, -38, 1.8, 13, 3.6, .8);
    for (let t = 0; t < 6; t++) {
      const s = T.boxS(t), c = G.TEAMS[t]; this.bx(In, c0 + len * (t + .5) / 6, -38, 3.3, 9, .06, len / 6 - 3); this.bx(Dk, c0 + len * (t + .5) / 6, -43.9, 1.8, .2, 3.6, len / 6 - 1);
      const sign = tex(canvas(1024, 64, x => { x.fillStyle = c.main; x.fillRect(0, 0, 1024, 64); x.fillStyle = c.on; x.font = '900 46px "Gothic A1","Noto Sans KR"'; x.textAlign = 'center'; x.fillText(c.name, 512, 48); }), true, false), P = T.pos(c0 + len * (t + .5) / 6, -31.4);
      const sm = this.add(new THREE.PlaneGeometry(len / 6 - 1.5, 1.1).rotateY(P.h + Math.PI / 2).translate(P.x, P.y + 3.75, P.z), new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#fff', emissiveIntensity: .35, roughness: .5, side: THREE.DoubleSide }));
      const L = [], bxp = T.pos(s, -G.CONFIG.pit.lane - 2.6); for (const [w, l, ox, oz] of [[2.6, .14, 0, 3.2], [2.6, .14, 0, -3], [.14, 6.2, 1.3, .1], [.14, 6.2, -1.3, .1]]) L.push(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(ox, 0, oz).rotateY(bxp.h).translate(bxp.x, bxp.y + .03, bxp.z)); this.add(THREE.mergeGeometries(L), new THREE.MeshStandardMaterial({ color: c.main, roughness: .6 }), { ground: 1 });
    }
    this.add(THREE.mergeGeometries(W), new THREE.MeshStandardMaterial({ color: '#e4e6e6', roughness: .5 }), { cast: 1 }); this.add(THREE.mergeGeometries(Dk), new THREE.MeshStandardMaterial({ color: '#5a626c', roughness: .8 }));
    this.add(THREE.mergeGeometries(Gl), new THREE.MeshStandardMaterial({ color: '#17303c', roughness: .08, metalness: .6, emissive: '#ffcf8a', emissiveIntensity: .12 })); this.add(THREE.mergeGeometries(In), this.glow('#fff4e0', 2.4, .9));
    const crew = [], r = rng(8); for (let t = 0; t < 6; t++) for (let k = 0; k < 8; k++) { const q = T.pos(T.boxS(t) + (k - 3.5) * 1.5, -24.4 - r() * 2), g = new THREE.CapsuleGeometry(.22, 1, 3, 8).translate(q.x, q.y + .75, q.z), h = new THREE.SphereGeometry(.17, 8, 6).translate(q.x, q.y + 1.6, q.z); for (const [e, c] of [[g, G.TEAMS[t].sub], [h, G.TEAMS[t].main]]) { const kk = C3(c), n = e.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) kk.toArray(a, i * 3); e.setAttribute('color', new THREE.BufferAttribute(a, 3)); crew.push(e); } }
    this.add(THREE.mergeGeometries(crew), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }), { cast: 1 });
  }
  stands() {
    const T = this.T, s0 = T.startIdx * T.ds, L = [[s0 - 150, 1, 120], [s0 - 15, 1, 120], [s0 + 120, 1, 120]]; let last = -400; // 긴 관중석 + 코너마다 하나
    for (let i = 0; i < T.n; i++) if (Math.abs(T.lk[i]) > .011 && i * T.ds - last > 420 && i * T.ds > s0 + 330 && i * T.ds < T.len - 60) { L.push([i * T.ds + 12, T.k[i] > 0 ? -1 : 1, 44]); last = i * T.ds; }
    const con = [], roof = [], str = [], cp = [], cu = [], ci = []; this.standsAt = [];
    for (const [s, sd, len] of L) {
      const w = (sd > 0 ? T.at(s).wl : T.outer[T.wrap(Math.round(s / T.ds))]), c = T.pos(s, sd * (w + 3)), R = 15, yaw = c.h + (sd > 0 ? 0 : Math.PI), m = new THREE.Matrix4().makeRotationY(yaw).setPosition(c.x, c.y, c.z); let bad = false; // 로컬 +x = 트랙 바깥
      for (const [a, b] of [[14, 0], [14, len / 2], [14, -len / 2], [1, len / 2], [1, -len / 2]]) { const v = V(a, 0, b).applyMatrix4(m), q = this.near(v.x, v.z); if (q.over < .8) bad = true; } if (bad) continue; this.standsAt.push([c.x, c.z, len / 2 + 22]);
      for (let r = 0; r < R; r++) { con.push(new THREE.BoxGeometry(.9, 1.5 + r * .5 + 3, len).translate(r * .85, (1.5 + r * .5 - 3) / 2, 0).applyMatrix4(m)); const o = cp.length / 3, y = 1.5 + r * .5, x = r * .85 + .1, sh = (r * .37 + s * .01) % 1; for (const [z, h] of [[-len / 2, 0], [len / 2, 0], [-len / 2, 1.25], [len / 2, 1.25]]) { const v = V(x, y + h, z).applyMatrix4(m); cp.push(v.x, v.y, v.z); cu.push((z / 24) + sh, h ? 1 : 0); } ci.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
      roof.push(new THREE.BoxGeometry(14, .3, len + 2).rotateZ(.08).translate(7, 13.2, 0).applyMatrix4(m), new THREE.BoxGeometry(.4, 14, len).translate(13.4, 5.5, 0).applyMatrix4(m)); for (let z = -len / 2; z <= len / 2; z += 20) roof.push(new THREE.BoxGeometry(.3, 14, .3).translate(12.4, 6.2, z).applyMatrix4(m)); str.push(new THREE.BoxGeometry(.12, .3, len + 2).translate(0, 12.7, 0).applyMatrix4(m));
    }
    this.add(THREE.mergeGeometries(con), new THREE.MeshStandardMaterial({ color: '#8d949b', roughness: .9 })); this.add(THREE.mergeGeometries(roof), new THREE.MeshStandardMaterial({ color: '#f0f1ee', roughness: .45 }), { cast: 1 }); this.add(THREE.mergeGeometries(str), this.glow(this.city ? '#6fe3ff' : '#ffd9a0', 3.5, .5));
    const R = rng(12), ct = tex(canvas(2048, 128, x => { x.clearRect(0, 0, 2048, 128); const P = ['#e8e4dc', '#d8433a', '#2f6fc8', '#f0c63c', '#2b2f38', '#4aa06a', '#ef8a3c', '#8a5cc0', '#c8ccd2', '#f7f7f4'], K = ['#f0c9a4', '#d9a67c', '#e8bd96', '#8d5f42', '#c99870'];
      for (let i = 0; i < 48; i++) { const u = i * 42.6 + 10 + R() * 8, h = 34 + R() * 18, up = R() < .25, w = 30; x.fillStyle = P[R() * P.length | 0]; x.beginPath(); x.roundRect(u, 128 - h - 22, w, h + 30, 9); x.fill(); if (up) { x.fillRect(u - 3, 128 - h - 52, 8, 44); x.fillRect(u + w - 4, 128 - h - 52, 8, 44); } x.fillStyle = K[R() * K.length | 0]; x.beginPath(); x.arc(u + w / 2, 128 - h - 33, 11, 0, 7); x.fill(); x.fillStyle = R() < .4 ? P[R() * P.length | 0] : '#241d1a'; x.beginPath(); x.arc(u + w / 2, 128 - h - 36, 11.5, Math.PI, 0); x.fill(); } }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); g.setIndex(ci); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ map: ct, alphaTest: .5, side: THREE.DoubleSide, roughness: 1, emissive: '#fff', emissiveMap: ct, emissiveIntensity: 0 }); this.lampMats.push({ f: a => m.emissiveIntensity = a * .28 }); this.add(g, m, { recv: false });
  }
  gantry() {
    const T = this.T, s = T.startIdx * T.ds + 14, S = []; for (const d of [-10.6, 13]) this.bx(S, s, d, 4, .5, 8, .5); this.bx(S, s, 1.2, 7.6, 24, .35, .35); this.bx(S, s, 1.2, 9, 24, .35, .35); this.bx(S, s + .4, 0, 6.6, 7.4, 1.35, .3);
    for (let i = 0; i < 16; i++) { const p = T.pos(s, -10 + i * 1.5); S.push(new THREE.BoxGeometry(.12, 2, .12).rotateZ(i % 2 ? .75 : -.75).rotateY(p.h).translate(p.x, p.y + 8.3, p.z)); }
    this.add(THREE.mergeGeometries(S), new THREE.MeshStandardMaterial({ color: '#20242b', roughness: .5, metalness: .4 }), { cast: 1 });
    const t = tex(canvas(1024, 96, x => { x.fillStyle = '#f5f4ee'; x.fillRect(0, 0, 1024, 96); x.fillStyle = '#d8402e'; x.fillRect(0, 0, 20, 96); x.fillRect(1004, 0, 20, 96); x.fillStyle = '#16181d'; x.font = '900 60px "Gothic A1","Noto Sans KR"'; x.textAlign = 'center'; x.fillText(T.def.name, 512, 69); }), true, false), p = T.pos(s - .3, 1.2);
    this.add(new THREE.PlaneGeometry(17, 1.6).rotateY(p.h + Math.PI).translate(p.x, p.y + 8.3, p.z), new THREE.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .3 }));
    this.redOff = new THREE.MeshStandardMaterial({ color: '#2a0a0a', roughness: .3 }); this.redOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(12, .35, .2) });
    this.lights5 = [0, 1, 2, 3, 4].map(i => { const q = T.pos(s + .2, 2.8 - i * 1.4); return [0, 1].map(k => { const m = new THREE.Mesh(new THREE.SphereGeometry(.24, 16, 10), this.redOff); m.position.set(q.x, q.y + 6.3 + k * .6, q.z); this.scene.add(m); return m; }); });
  }
  setLights(n) { this.lights5.forEach((p, i) => p.forEach(m => m.material = i < n ? this.redOn : this.redOff)); }
  lamps() {
    const T = this.T, P = [], H = [], step = 52, cnt = Math.floor(T.len / step);
    for (let i = 0; i < cnt; i++) { const s = (i + .5) * step, sd = i % 2 ? 1 : -1, a = T.at(s), k = T.wrap(Math.round(s / T.ds)), d = sd * ((sd > 0 ? a.wl : T.outer[k]) + 1.6); if (T.pitK(k) && sd < 0) continue; const q = T.pos(s, d), up = 15; P.push(new THREE.CylinderGeometry(.11, .2, up + 1, 6).translate(q.x, q.y + up / 2 - .5, q.z)); this.bx(P, s, d - sd * 1.6, up, 3.4, .16, .16); this.bx(H, s, d - sd * 2.9, up - .12, 1.5, .14, .9); }
    this.add(THREE.mergeGeometries(P), new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: .5, metalness: .5 })); this.add(THREE.mergeGeometries(H), this.glow('#eaf2ff', 9, .7), { recv: false });
  }
  arches() { // 직선 위 LED 아치
    const T = this.T, s0 = T.startIdx * T.ds, pick = [s0 + 210]; for (let i = 0, l = s0 + 400; i < T.n; i++) { const s = i * T.ds; if (s > l && Math.abs(T.k[i]) < .001 && Math.abs(T.k[T.wrap(i + 14)]) < .001 && Math.abs(T.k[T.wrap(i - 14)]) < .001) { pick.push(s); l = s + 800; } }
    const m = this.glow('#ff8a5c', 3.2, .8), body = [], led = [], sg = []; pick.forEach((s, j) => { const a = T.at(s), l = a.wl + 1.2, r = -T.outer[T.wrap(Math.round(s / T.ds))] - 1.2, w = l - r, c = (l + r) / 2; for (const d of [l, r]) this.bx(body, s, d, 4.6, 1, 9.4, 2.4); this.bx(body, s, c, 9.8, w + 1, 1.9, 2.4); this.bx(led, s - 1.25, c, 8.75, w, .14, .08); this.bx(led, s - 1.25, c, 10.85, w, .14, .08); for (const d of [l - .6, r + .6]) this.bx(led, s - 1.25, d, 4.4, .12, 8.6, .08); const p = T.pos(s - 1.24, c), e = new THREE.PlaneGeometry(Math.min(w, 22), 1.4).rotateY(p.h + Math.PI).translate(p.x, p.y + 9.8, p.z), u = e.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, u.getX(k) * .5 + (j % 2) * .5); sg.push(e); });
    this.add(THREE.mergeGeometries(body), new THREE.MeshStandardMaterial({ color: '#1f3f55', roughness: .35, metalness: .3 }), { cast: 1 }); this.add(THREE.mergeGeometries(led), m, { recv: false }); this.add(THREE.mergeGeometries(sg), new THREE.MeshStandardMaterial({ map: this.adsT, emissive: '#fff', emissiveMap: this.adsT, emissiveIntensity: .5 }));
  }
  free(x, z, r) { if (x < -26 && x > -60 && z > -420 && z < 420) return false; const q = this.near(x, z); if (q.over < r) return false; for (const [a, b, c] of this.standsAt) if (Math.hypot(x - a, z - b) < c + r * .4) return false; return q; }
  forest(count, spread) {
    const R = rng(77), sec = {}, N = this.near, B = this.box, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, T = this.T;
    const tint = (g, lo, hi, y0, y1, r) => { if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, a = new Float32Array(p.count * 3), A = C3(lo), Z = C3(hi), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { k.copy(A).lerp(Z, clamp((p.getY(i) - y0) / (y1 - y0), 0, 1)).multiplyScalar(.85 + .3 * Math.abs(Math.sin(p.getX(i) * 7 + p.getZ(i) * 5 + p.getY(i) * 3))); k.toArray(a, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    const jit = (g, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + s * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y * 2.1); p.setXYZ(i, x * n, y + s * .4 * Math.sin(x * 6 + z * 7), z * n); } g.computeVertexNormals(); return g; };
    const pine = [tint(new THREE.CylinderGeometry(.16, .28, 3, 6).translate(0, 1.2, 0), '#4a3524', '#5b4330', 0, 3)]; for (let i = 0; i < 5; i++) pine.push(tint(jit(new THREE.ConeGeometry(2.3 - i * .4, 2.9, 11, 3, true).translate(0, 3 + i * 1.65, 0), .16), '#1d3a22', '#4e7a3c', 1.5, 11));
    const oak = [tint(new THREE.CylinderGeometry(.2, .34, 3.4, 6).translate(0, 1.5, 0), '#4d3a2a', '#66503a', 0, 3)]; for (const [x, y, z, r] of [[0, 5.4, 0, 2.5], [1.5, 4.6, .5, 1.7], [-1.3, 4.5, .9, 1.8], [.2, 4.7, -1.5, 1.7], [.3, 6.8, .3, 1.6]]) oak.push(tint(jit(new THREE.IcosahedronGeometry(r, this.Q.level ? 2 : 1), .13).translate(x, y, z), '#33531f', '#86a344', 2.8, 8));
    const geo = [THREE.mergeGeometries(pine), THREE.mergeGeometries(oak)]; if (this.city) { const palm = [tint(new THREE.CylinderGeometry(.14, .24, 8, 7).translate(0, 4, 0), '#6b5842', '#8d7658', 0, 8)]; for (let i = 0; i < 11; i++) { const g = new THREE.PlaneGeometry(.75, 3.6, 2, 6).rotateX(-Math.PI / 2).translate(0, 0, 1.8), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k); p.setX(k, p.getX(k) * (1 - z / 3.9)); p.setY(k, .28 * z - .2 * z * z - Math.abs(p.getX(k)) * .4); } g.rotateY(i / 11 * 6.283).translate(0, 8, 0); g.computeVertexNormals(); palm.push(tint(g, '#2d5a2e', '#7fa348', 6, 8.6)); } geo.push(THREE.mergeGeometries(palm)); }
    const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide }), M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), put = (x, z, k, s) => { const y = this.groundY(x, z) - .2, key = k + '|' + Math.floor((Math.atan2(z - cz, x - cx) + Math.PI) / Math.PI * 7) + '|' + (Math.hypot(x - cx, z - cz) / 330 | 0); (sec[key] = sec[key] || []).push([x, y, z, s, R() * 6.28]); };
    for (let i = 0, k = 0; i < count * 6 && k < count; i++) { const j = R() * T.n | 0, sd = R() < .5 ? 1 : -1, off = (sd > 0 ? T.wl[j] : T.outer[j]) + 5 + Math.pow(R(), 1.8) * spread, x = T.x[j] + T.tz[j] * off * sd, z = T.z[j] - T.tx[j] * off * sd; if (!this.free(x, z, 4.4) || (this.city && x < -30)) continue; put(x, z, this.city ? 1 : R() < .68 ? 0 : 1, .75 + R() * .85); k++; }
    if (this.city) for (let z = -420; z < 440; z += 17) put(-66 - R() * 4, z, 2, .9 + R() * .4);
    for (const key in sec) { const L = sec[key], im = new THREE.InstancedMesh(geo[+key[0]], mt, L.length); L.forEach((e, i) => { M.compose(V(e[0], e[1], e[2]), Qn.setFromAxisAngle(V(0, 1, 0), e[4]), V(e[3], e[3], e[3])); im.setMatrixAt(i, M); im.setColorAt(i, new THREE.Color().setHSL(.22 + R() * .08, .1, .78 + R() * .2)); }); im.castShadow = this.Q.level > 0; im.receiveShadow = true; im.computeBoundingSphere(); this.scene.add(im); }
  }
  buildForest() { this.forest(this.Q.level ? 2300 : 1000, 230); }
  buildCity() {
    const R = rng(31), T = this.T, B = this.box, W = 512, cells = 16, seed = rng(4), kinds = []; // 창문 텍스처: 낮 색과 밤 불빛을 따로
    const day = canvas(W, W, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, W); for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const v = 60 + seed() * 50; x.fillStyle = `rgb(${v * .75},${v},${v * 1.15})`; x.fillRect(i * 32 + 4, j * 32 + 6, 24, 20); } }), lit = canvas(W, W, x => { x.fillStyle = '#000'; x.fillRect(0, 0, W, W); for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) if (seed() < .42) { x.fillStyle = ['#ffd49a', '#ffe9c4', '#cfe4ff', '#ffb870'][seed() * 4 | 0]; x.globalAlpha = .35 + seed() * .65; x.fillRect(i * 32 + 4, j * 32 + 6, 24, 20); x.globalAlpha = 1; } });
    const mt = new THREE.MeshStandardMaterial({ map: tex(day), emissiveMap: tex(lit), emissive: '#fff', emissiveIntensity: 0, vertexColors: true, roughness: .35, metalness: .15 }); this.lampMats.push({ f: (a, n) => mt.emissiveIntensity = n > .9 ? 1.5 : n > .1 ? .8 : .0 });
    const parts = [], roofs = [], tops = [], done = [], pal = ['#e9e4da', '#c9d3da', '#d9c3ad', '#a9b9c6', '#f1efe9', '#8fa3b3', '#c7b7c4'];
    const tower = (x, z, w, d, h, yaw) => { const lv = h > 60 ? 2 : 1; let y = -5; for (let l = 0; l < lv; l++) { const ww = w * (1 - l * .3), dd = d * (1 - l * .3), hh = l ? h * .38 : lv > 1 ? h * .68 : h, g = new THREE.BoxGeometry(ww, hh, dd), u = g.attributes.uv, n = g.attributes.normal, c = C3(pal[R() * pal.length | 0]), col = new Float32Array(72), ou = R() * 16 | 0; for (let i = 0; i < 24; i++) { const top = Math.abs(n.getY(i)) > .5, wd = Math.abs(n.getX(i)) > .5 ? dd : ww; top ? u.setXY(i, .001, .001) : u.setXY(i, (u.getX(i) * Math.round(wd / 3.4) + ou) / 16, (u.getY(i) * Math.round(hh / 3.6) + ou) / 16); c.toArray(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.translate(0, y + hh / 2, 0).rotateY(yaw).translate(x, 0, z); parts.push(g); y += hh; } roofs.push(new THREE.BoxGeometry(w * .3, 3, d * .3).translate(x, y + 1.5, z)); if (h > 75) { roofs.push(new THREE.CylinderGeometry(.15, .4, 16, 5).translate(x, y + 9, z)); tops.push(new THREE.SphereGeometry(.9, 8, 6).translate(x, y + 17, z)); } done.push([x, z, Math.max(w, d) * .75]); };
    for (let i = 0; i < 2600 && done.length < (this.Q.level ? 300 : 190); i++) { const x = lerp(-60, B.x1 + 330, R()), z = lerp(B.z0 - 300, B.z1 + 330, R()), w = 14 + R() * 20, d = 14 + R() * 20, r = Math.max(w, d) * .75, q = this.free(x, z, r + 5); if (!q || x < -30 && Math.abs(z) < 520 || done.some(e => Math.hypot(e[0] - x, e[1] - z) < e[2] + r + 3)) continue; const h = 12 + R() * 26 + smooth(30, 170, q.over) * R() * 105; tower(x, z, w, d, h, (R() * 4 | 0) * .4); }
    const bg = THREE.mergeGeometries(parts); this.add(bg, mt, { cast: this.Q.level > 0 }); this.add(THREE.mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: '#77808a', roughness: .8 })); if (tops.length) this.add(THREE.mergeGeometries(tops), this.glow('#ff3b30', 7, .5), { recv: false });
    // 바다
    const nm = noiseMaps(256, [8, 16, 32], 40, 5).normalMap; nm.repeat.set(170, 170); const sea = new THREE.MeshStandardMaterial({ color: '#0f4a5e', roughness: .16, metalness: .2, normalMap: nm }); sea.normalScale.setScalar(.5); const sm = this.add(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2).translate(0, -6.2, 0), sea, { ground: 1 }); this.anim.push(t => nm.offset.set(t * .012, t * .02));
    // 대관람차
    const wh = new THREE.Group(), rim = [], led = [], sp = [], Rw = 42; for (const z of [-2, 2]) { rim.push(new THREE.TorusGeometry(Rw, .45, 6, 72).translate(0, 0, z)); led.push(new THREE.TorusGeometry(Rw - 1.2, .22, 5, 72).translate(0, 0, z * 1.2)); } for (let i = 0; i < 18; i++) sp.push(new THREE.CylinderGeometry(.12, .12, Rw, 4).translate(0, Rw / 2, 0).rotateZ(i / 18 * 6.283)); wh.add(new THREE.Mesh(THREE.mergeGeometries(rim.concat(sp)), new THREE.MeshStandardMaterial({ color: '#e9edf0', roughness: .4 })), new THREE.Mesh(THREE.mergeGeometries(led), this.glow('#4fd8ff', 5, .3)));
    const cab = []; for (let i = 0; i < 18; i++) cab.push(new THREE.SphereGeometry(1.7, 10, 8).translate(Math.sin(i / 18 * 6.283) * Rw, Math.cos(i / 18 * 6.283) * Rw, 0)); wh.add(new THREE.Mesh(THREE.mergeGeometries(cab), this.glow('#ffb45c', 1.6, .7))); wh.position.set(-78, 46, 640); wh.rotation.y = .25; this.scene.add(wh); this.anim.push(t => { wh.children.forEach(c => c.rotation.z = t * .03); });
    const leg = []; for (const s of [-1, 1]) for (const z of [-5, 5]) leg.push(new THREE.CylinderGeometry(.7, 1, 52, 6).rotateZ(s * .35).translate(-78 + s * 9, 21, 640 + z)); this.add(THREE.mergeGeometries(leg), new THREE.MeshStandardMaterial({ color: '#dfe4e8' }));
    // 바다 건너 산
    const mp = [], mi = [], mn = 90; for (let i = 0; i <= mn; i++) { const a = Math.PI * .45 + i / mn * Math.PI * 1.1, h = 60 + 90 * Math.abs(Math.sin(i * .31) * Math.sin(i * .13 + 1)) + 22 * Math.sin(i * 1.3), r = 2100; mp.push(Math.sin(-a) * r, -10, Math.cos(a) * r, Math.sin(-a) * r * 1.1, h, Math.cos(a) * r * 1.1); if (i < mn) mi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); } const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setIndex(mi); mg.computeVertexNormals(); this.add(mg, new THREE.MeshStandardMaterial({ color: '#43566a', side: THREE.DoubleSide, roughness: 1 }));
    this.forest(this.Q.level ? 420 : 200, 60);
  }
  update(t, wet, rain, focus) {
    this.u.uT.value = t; this.u.uWet.value = wet; this.u.uRain.value = rain; this.su.t.value = t; for (const f of this.anim) f(t);
    const q = 92 / (this.Q.shadow || 512), x = Math.round(focus.x / q) * q, z = Math.round(focus.z / q) * q; this.sun.target.position.set(x, focus.y, z); this.sun.position.copy(this.sunDir).multiplyScalar(200).add(this.sun.target.position);
  }
  dispose() { this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.userData.keep) o.geometry.dispose(); const m = o.material; if (m && !o.userData.keep) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } }); if (this.envRT) this.envRT.dispose(); this.pm.dispose(); this.sun.dispose(); }
};
})();
