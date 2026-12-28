// ===== 화면 출력: 거울 반사, 블룸, 속도감, 렌즈 물방울 =====
(() => {
G.QUALITY = {
  low:  { level: 0, shadow: 1024, ratio: 1.3,   post: false, msaa: 0, mirror: 0,   far: 1800 },
  mid:  { level: 1, shadow: 2048, ratio: 1.25, post: true,  msaa: 2, mirror: 0,   far: 3200 },
  high: { level: 2, shadow: 4096, ratio: 1.75, post: true,  msaa: 4, mirror: .5,  far: 4200 },
};
const FINAL = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, rain: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, fade: { value: 1 }, flash: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float speed,rain,t,asp,fade;
  float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
  vec2 drop(vec2 uv,float n,float sp){ vec2 g=uv*vec2(asp*n,n); g.y+=t*sp*(.4+h(vec2(floor(g.x),3.))); vec2 i=floor(g),f=fract(g)-.5; float r=h(i); vec2 c=(vec2(h(i+7.),h(i+13.))-.5)*.55; float l=length((f-c)*vec2(1.,.75)); float life=fract(r*7.+t*.23); return (f-c)*smoothstep(.17*(1.-life*.5),.02,l)*step(.72,r)*(1.-life); }
  void main(){ vec2 uv=vUv,c=uv-vec2(.5,.47); if(rain>.02) uv-=(drop(vUv,9.,.05)*.5+drop(vUv+.37,17.,.12)*.35)*rain;
    float r=length(c*vec2(asp*.62,1.)), b=speed*smoothstep(.22,.85,r)*.055; vec3 s=vec3(0.); float j=h(gl_FragCoord.xy*.71+t);
    for(int i=0;i<8;i++) s+=texture2D(tDiffuse,uv-c*b*(float(i)+j)/8.).rgb; s*=.125;
    float ca=.0011*smoothstep(.3,.9,r); s.r=mix(s.r,texture2D(tDiffuse,uv+c*ca*2.).r,.5); s.b=mix(s.b,texture2D(tDiffuse,uv-c*ca*2.).b,.5);
    s*=1.-.34*smoothstep(.35,1.05,r); float l=dot(s,vec3(.21,.72,.07)); s=mix(vec3(l),s,1.09); gl_FragColor=vec4(s*fade,1.); }`,
};
G.Renderer = class {
  constructor(canvas, q) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !G.QUALITY[q].post, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    this.cam = new THREE.PerspectiveCamera(60, 1, .12, 4000); this.vcam = new THREE.PerspectiveCamera(); this.scale = 1; this.slow = 0; this.setQuality(q);
  }
  setQuality(q) {
    this.Q = G.QUALITY[q]; this.cam.far = this.Q.far * 1.6; if (this.comp) { this.comp.dispose(); this.comp = null; } if (this.mrt) { this.mrt.dispose(); this.mrt = null; }
    if (this.Q.post) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.Q.msaa }), c = this.comp = new THREE.EffectComposer(this.r, rt);
      this.rp = new THREE.RenderPass(new THREE.Scene(), this.cam); c.addPass(this.rp); this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .32, .55, 1.0); c.addPass(this.bloom); this.fin = new THREE.ShaderPass(FINAL); c.addPass(this.fin); c.addPass(new THREE.OutputPass());
    }
    if (this.Q.mirror) this.mrt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.resize();
  }
  resize() {
    const w = innerWidth || 1280, h = innerHeight || 720, pr = Math.min(devicePixelRatio || 1, this.Q.ratio) * this.scale; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.fin.uniforms.asp.value = w / h; } if (this.mrt) this.mrt.setSize(Math.max(2, w * pr * this.Q.mirror | 0), Math.max(2, h * pr * this.Q.mirror | 0));
  }
  adapt(dt) { // 느리면 해상도를 조금씩 낮춘다
    if (document.hidden) return; this.slow += dt > 1 / 42 ? 1 : dt < 1 / 56 ? -.6 : 0; this.slow = Math.max(-240, this.slow);
    if (this.slow > 70 && this.scale > .56) { this.scale -= .11; this.slow = 0; this.resize(); } else if (this.slow <= -240 && this.scale < 1) { this.scale = Math.min(1, this.scale + .08); this.slow = 0; this.resize(); }
  }
  mirror(W, focus, up) {
    const U = W.u; if (!this.mrt || U.uWet.value < .05) { U.uMirOn.value = 0; return; }
    const c = this.cam, v = this.vcam; c.updateMatrixWorld(); const cp = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), R = new THREE.Matrix4().extractRotation(c.matrixWorld), ref = p => p.sub(up.clone().multiplyScalar(2 * p.clone().sub(focus).dot(up)));
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(R).add(cp), upv = new THREE.Vector3(0, 1, 0).applyMatrix4(R); v.position.copy(ref(cp.clone())); v.up.copy(upv.reflect(up)); v.lookAt(ref(look)); v.near = c.near; v.far = c.far; v.updateMatrixWorld(); v.projectionMatrix.copy(c.projectionMatrix); v.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    U.uMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const vis = W.noMirror.map(m => m.visible); W.noMirror.forEach(m => m.visible = false); const s = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; U.uMirOn.value = 0; U.uMirror.value = null;
    this.r.setRenderTarget(this.mrt); this.r.clear(); this.r.render(W.scene, v); this.r.setRenderTarget(null); this.r.shadowMap.autoUpdate = s; W.noMirror.forEach((m, i) => m.visible = vis[i]); U.uMirror.value = this.mrt.texture; U.uMirOn.value = 1;
  }
  draw(W, focus, up, fx) {
    this.r.toneMappingExposure = W.exposure; this.mirror(W, focus, up);
    if (this.comp) { this.rp.scene = W.scene; const u = this.fin.uniforms; u.speed.value = fx.speed; u.rain.value = fx.lens; u.t.value = fx.t % 1000; this.comp.render(); } else this.r.render(W.scene, this.cam);
  }
};
})();
