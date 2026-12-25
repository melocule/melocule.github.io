// Paint engine. A stroke is stamped into its own buffer, shown live through the same maths that later
// presses it into the layer, so what you see while drawing is exactly what stays.
import { gl, caps, texture, target, program, drawFull, FULL_VS, into, vao, buffer } from './gl.js?v=275c82af';
import { clamp, mix, rng, TAU } from './m.js?v=275c82af';
import { MAP, S, SHEET } from './shape.js?v=275c82af';

/* ---- layers ---- */
export const PPI = { petal: 2048 / MAP.h, card: 320, top: 300 };
export const SPEC = {
  petalF: { w: 1200, h: 2048, ppi: PPI.petal }, petalB: { w: 1200, h: 2048, ppi: PPI.petal },
  cardIn: { w: 2240, h: 1120, ppi: PPI.card }, cardOut: { w: 2240, h: 1120, ppi: PPI.card },
  topF: { w: 2550, h: 3300, ppi: PPI.top }, topB: { w: 2550, h: 3300, ppi: PPI.top },
  topIn: { w: 2100, h: 1050, ppi: PPI.top }, topOut: { w: 2100, h: 1050, ppi: PPI.top },
};
export const layers = {};
export let blank = null, paper = null;
let onChange = () => { };
export const setOnChange = f => onChange = f;
export function layer(id, make = false) { // an untouched layer costs nothing: everyone reads the same clear pixel
  let l = layers[id]; if (l || !make) return l || blank;
  const s = SPEC[id]; l = layers[id] = target(s.w, s.h, 'rgba8', { mips: true, aniso: true }); l.id = id; l.empty = true; l.ver = 0; l.genMips(); return l;
}
export const isEmpty = id => !layers[id] || layers[id].empty;
export function changed(id) { const l = layers[id]; if (l) { l.ver++; l.genMips(); } onChange(id); }

/* ---- textures the brushes use ---- */
function noiseTile(n, period, rand) { // smooth periodic noise, 0..1
  const g = new Float32Array(period * period).map(() => rand()), o = new Float32Array(n * n), f = t => t * t * t * (t * (t * 6 - 15) + 10), k = period / n;
  for (let y = 0; y < n; y++) { const fy = y * k, iy = Math.floor(fy), ty = f(fy - iy), r0 = (iy % period) * period, r1 = ((iy + 1) % period) * period; for (let x = 0; x < n; x++) { const fx = x * k, ix = Math.floor(fx), tx = f(fx - ix), a = ix % period, b = (ix + 1) % period; o[y * n + x] = mix(mix(g[r0 + a], g[r0 + b], tx), mix(g[r1 + a], g[r1 + b], tx), ty); } }
  return o;
}
function spread(a) { let lo = 1e9, hi = -1e9; const s = Float32Array.from(a).sort(); lo = s[Math.floor(s.length * .01)]; hi = s[Math.floor(s.length * .99)]; return a.map(v => clamp((v - lo) / (hi - lo))); }
function makePaper() { // r: cold-press bumps, g: fine tooth, b: slow clouds, a: speckle
  const n = 512, r = rng(7), N = p => noiseTile(n, p, r), sum = l => { const o = new Float32Array(n * n); for (const [w, a] of l) for (let i = 0; i < o.length; i++) o[i] += w * a[i]; return o; };
  const bump = spread(sum([[.5, N(64)], [.35, N(128)], [.2, N(32)], [.18, N(256)]])), tooth = spread(sum([[.5, N(256)], [.35, N(128)], [.25, N(512)]])), cloud = spread(sum([[.5, N(8)], [.3, N(16)], [.18, N(32)], [.08, N(64)]])), px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { px[i * 4] = bump[i] * 255; px[i * 4 + 1] = tooth[i] * 255; px[i * 4 + 2] = cloud[i] * 255; px[i * 4 + 3] = r() * 255; }
  return texture(n, n, { mips: true, wrap: 'repeat', data: px });
}
export const tips = {};
export function addTip(id, size, alpha) { tips[id]?.free?.(); const t = tips[id] = texture(size, size, { fmt: 'r8', mips: true, data: alpha }); t.alpha = alpha; t.size = size; return t; }
function drawTip(id, n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; draw(g, n); const d = g.getImageData(0, 0, n, n).data, a = new Uint8Array(n * n); for (let i = 0; i < a.length; i++) a[(n - 1 - Math.floor(i / n)) * n + i % n] = d[i * 4 + 3]; addTip(id, n, a); }
function makeTips() {
  const dot = (g, x, y, r, a) => { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  drawTip('bristle', 256, (g, n) => { const r = rng(3); g.save(); g.translate(n / 2, n / 2); g.scale(.55, 1); dot(g, 0, 0, n * .43, .62); g.restore(); for (let i = 0; i < 260; i++) { const a = r() * TAU, q = Math.sqrt(r()) * .47; dot(g, n / 2 + Math.cos(a) * q * n * .6, n / 2 + Math.sin(a) * q * n, 1.5 + r() * 6.5, .2 + r() * .8); } });
  drawTip('dry', 256, (g, n) => { const r = rng(11); for (let i = 0; i < 95; i++) { const x = (r() - .5) * .3, y = (r() - .5) * .94; dot(g, n / 2 + x * n, n / 2 + y * n, 1.2 + r() * 4.6, .3 + r() * .7); } });
  drawTip('chalk', 256, (g, n) => { const r = rng(5); for (let i = 0; i < 1500; i++) { const a = r() * TAU, q = Math.pow(r(), .62) * .47; dot(g, n / 2 + Math.cos(a) * q * n, n / 2 + Math.sin(a) * q * n, 1 + r() * 7 * (1 - q), .12 + r() * .5); } });
  drawTip('spray', 256, (g, n) => { const r = rng(9); for (let i = 0; i < 520; i++) { const a = r() * TAU, q = Math.pow(r(), .8) * .48; dot(g, n / 2 + Math.cos(a) * q * n, n / 2 + Math.sin(a) * q * n, .6 + r() * r() * 2.6, .35 + r() * .65); } });
  drawTip('splat', 256, (g, n) => { const r = rng(21); dot(g, n * .5, n * .5, n * .16, 1); for (let i = 0; i < 42; i++) { const a = r() * TAU, q = .14 + r() * .33; dot(g, n / 2 + Math.cos(a) * q * n, n / 2 + Math.sin(a) * q * n, 2 + r() * r() * 17 * (1 - q), 1); } });
  drawTip('petal', 256, (g, n) => { g.translate(n / 2, n / 2); g.beginPath(); g.moveTo(-n * .44, 0); g.bezierCurveTo(-n * .1, -n * .34, n * .42, -n * .34, n * .44, 0); g.bezierCurveTo(n * .42, n * .34, -n * .1, n * .34, -n * .44, 0); g.fill(); });
}

/* ---- the one description of how a stroke lands on paper (shared by every shader that shows or keeps it) ---- */
export const STROKE_GLSL = `
uniform sampler2D uS;uniform sampler2D uPaper;uniform vec4 uInk;uniform vec4 uFx;uniform vec4 uFx2;
vec2 inkCover(vec2 s,vec2 doc){
  float a=s.r,t=s.r>.0008?clamp(s.g/s.r,0.,1.):.5;
  if(uFx.y>0.){
    float lo=texture(uPaper,doc*uFx.w*.21).b,hi=texture(uPaper,doc*uFx.w).r;
    float f=a+(lo-.5)*.5+(hi-.5)*.1,th=mix(.5,.34,uFx2.x);
    float body=smoothstep(th-.045,th+.045,f)*smoothstep(.0,.14,a);
    float edge=1.-smoothstep(th+.01,th+.3,f);
    a=body*mix(.5,1.,edge*uFx.y)*mix(.72,1.12,lo)*(1.-uFx.z*.6*(1.-hi))*mix(.34,1.05,t);
    return vec2(clamp(a,0.,1.),.5);
  }
  if(uFx.z>0.){float hi=texture(uPaper,doc*uFx.w).r;a*=1.-uFx.z*(1.-hi);}
  return vec2(a,t);
}
vec4 applyStroke(vec4 L,vec2 s,vec2 doc){
  if(uFx.x<.5||s.r<=.0004)return L;
  vec2 c=inkCover(s,doc);float a=c.x*uInk.a;
  if(uFx.x>2.5)return L*(1.-a);
  vec3 ink=clamp(uInk.rgb+(c.y-.5)*uFx2.y,0.,1.);
  if(uFx.x>1.5){vec3 b=L.a>.002?L.rgb/L.a:vec3(1.);return vec4(a*(1.-L.a)*ink+a*L.a*b*ink+(1.-a)*L.rgb,a+L.a*(1.-a));}
  return vec4(ink*a+L.rgb*(1.-a),a+L.a*(1.-a));
}`;

/* ---- stamping ---- */
const MAXD = 4096, inst = new Float32Array(MAXD * 8);
let pDab, pKeep, pSmear, pFit, dabVAO, instBuf, bufs = {}, temp = null, lift = null;
export function initPaint() {
  blank = texture(1, 1, { data: new Uint8Array(4) }); paper = makePaper(); makeTips();
  pDab = program(`in vec2 aQ;in vec4 aA;in vec4 aB;uniform vec2 uRes;out vec2 vP;out vec4 vB;out float vR;out vec2 vDoc;uniform float uPPI;
    void main(){float r=max(aA.z,.35);vec2 q=aQ*(1.+1.5/r);vP=q;vR=r;vB=aB;vec2 l=vec2(q.x*r,q.y*r*aB.z);float c=cos(aA.w),s=sin(aA.w);vec2 w=aA.xy+vec2(l.x*c-l.y*s,l.x*s+l.y*c);vDoc=w/uPPI;gl_Position=vec4(w/uRes*2.-1.,0.,1.);}`,
    `in vec2 vP;in vec4 vB;in float vR;in vec2 vDoc;out vec4 o;uniform int uTip;uniform sampler2D uTipTex;uniform sampler2D uPaper;uniform float uHard;uniform vec3 uTooth;uniform float uMaxed;
    void main(){float a;float aa=1.3/vR;
      if(uTip==0){float d=length(vP),w=max(1.-uHard,aa);a=clamp((1.-d)/w,0.,1.);if(uHard<.98)a=a*a*(3.-2.*a);}
      else if(uTip==1){vec2 q=vP*.5+.5;a=texture(uTipTex,q).r*step(abs(vP.x),1.)*step(abs(vP.y),1.);}
      else{vec2 d=abs(vP)-vec2(.86);float e=length(max(d,0.))+min(max(d.x,d.y),0.)-.14,w=max((1.-uHard)*.5,aa);a=clamp(.5-e/w,0.,1.);}
      if(a<=0.)discard;
      float al=vB.x;
      if(uTooth.x>0.){vec4 n=texture(uPaper,vDoc*uTooth.y);float h=mix(n.r,n.g,uTooth.z),c=a*al,k=smoothstep(1.-c-.3,1.-c+.22,h+c*.18)*min(1.,c*1.5+.12);a=mix(c,k,uTooth.x);al=1.;}
      else a*=al;
      o=vec4(a,a*vB.y,0.,a);}`, ['aQ', 'aA', 'aB']);
  pKeep = program(FULL_VS, `out vec4 o;uniform sampler2D uL;uniform float uPPI;${STROKE_GLSL}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);o=applyStroke(texelFetch(uL,p,0),texelFetch(uS,p,0).rg,gl_FragCoord.xy/uPPI);}`);
  pSmear = program(`in vec2 aQ;uniform vec4 uBox;uniform vec2 uRes;out vec2 vP;void main(){vP=aQ;vec2 w=uBox.xy+(aQ*.5+.5)*uBox.zw;gl_Position=vec4(w/uRes*2.-1.,0.,1.);}`,
    `in vec2 vP;out vec4 o;uniform sampler2D uFrom;uniform sampler2D uHere;uniform vec4 uBox;uniform float uAmt;uniform float uHard;
    void main(){ivec2 p=ivec2(gl_FragCoord.xy-uBox.xy);float d=length(vP),a=clamp((1.-d)/max(1.-uHard,.05),0.,1.);a=a*a*(3.-2.*a)*uAmt;o=mix(texelFetch(uHere,p,0),texelFetch(uFrom,p,0),a);}`, ['aQ']);
  pFit = program(FULL_VS, `in vec2 vUv;out vec4 o;uniform sampler2D uT;void main(){o=texture(uT,vUv);}`);
  const q = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); instBuf = buffer(inst.byteLength, true);
  dabVAO = vao([[q, 2], [instBuf, 4, 32, 0, 1], [instBuf, 4, 32, 16, 1]]);
}
export function strokeBuffer(w, h) { const k = w + 'x' + h; if (!bufs[k]) { bufs[k] = target(w, h, caps.half ? 'rg16f' : 'rg8', { mips: true }); bufs[k].key = k; } return bufs[k]; }
export function freeBuffers(keep = []) { for (const k in bufs) if (!keep.includes(k)) { bufs[k].free(); delete bufs[k]; } }
function copyOf(l, x, y, w, h) { // current pixels of a layer region, for shaders that need to read what they write
  if (!temp || temp.w < l.w || temp.h < l.h) { const W = Math.max(l.w, temp?.w || 0), H = Math.max(l.h, temp?.h || 0); temp?.free(); temp = texture(W, H, { filter: 'nearest' }); }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, l.fbo); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, temp.tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x, y, x, y, w, h); return temp;
}
export const layerCopy = copyOf;

/* what the shaders need to know about the stroke in progress */
export const NOFX = { uInk: [0, 0, 0, 0], uFx: [0, 0, 0, 0], uFx2: [0, 0, 0, 0] };
export class Stroke {
  // surface: {w,h,ppi}; brush: see brushes.js; size in inches
  constructor({ w, h, ppi, brush, color = [0, 0, 0], size, opacity = 1, erase = false, mirror = false, seed = 1, simulated = false }) {
    Object.assign(this, { w, h, ppi, b: brush, color, size, opacity, erase, mirror, simulated });
    this.buf = strokeBuffer(w, h); this.r = rng(seed); this.n = 0; this.raw = []; this.f = null; this.p1 = this.p2 = null; this.acc = 0; this.box = [1e9, 1e9, -1e9, -1e9]; this.dirty = false; this.dabs = 0; this.bloom = 0; this.len = 0; this.dir = 0; this.lastT = 0; this.sp = .5;
    into(this.buf); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  get fx() { const b = this.b; return { uInk: [...this.color, this.opacity * (b.opacity ?? 1)], uFx: [this.erase ? 3 : b.blend == 'multiply' ? 2 : 1, b.wet || 0, b.gran || 0, b.paper || .55], uFx2: [this.bloom, b.toneAmt || 0, 0, 0] }; }
  add(s) { // {x,y,p,tilt,az,t} in buffer pixels
    if (this.simulated) { // mouse or finger: let speed stand in for pressure
      const q = this.raw[this.raw.length - 1]; if (q) { const v = Math.hypot(s.x - q.x, s.y - q.y) / this.ppi / Math.max(4, s.t - q.t) * 1000, aim = clamp(.82 - v * .045, .3, .82); this.sp += (aim - this.sp) * .18; } else this.sp = .3;
      s = { ...s, p: this.sp * clamp(.35 + this.len / (this.ppi * .16)) };
    }
    this.raw.push(s); if (this.raw.length > 3) this.raw.shift();
    if (!this.f) { this.f = { ...s }; this.p1 = { ...s }; this.p2 = { ...s }; this.stamp(s.x, s.y, s.p, s.tilt, s.az, 0, true); this.lastT = s.t; return; }
    const st = clamp(this.b.stream ?? .3, 0, .97), dt = clamp((s.t - this.lastT) / 8, .25, 4), k = 1 - Math.pow(st * .92, dt); this.lastT = s.t;
    const f = this.f; f.x += (s.x - f.x) * k; f.y += (s.y - f.y) * k; f.p += (s.p - f.p) * Math.max(k, .45); f.tilt += (s.tilt - f.tilt) * .3; f.az = s.az;
    this.curveTo({ ...f });
  }
  curveTo(p) {
    const a = this.p2, b = this.p1; if (Math.hypot(p.x - b.x, p.y - b.y) < .25) { b.p = p.p; return; }
    // quadratic from the midpoint a-b to the midpoint b-p, bending at b
    const s = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2, tilt: (a.tilt + b.tilt) / 2 }, e = { x: (b.x + p.x) / 2, y: (b.y + p.y) / 2, p: (b.p + p.p) / 2, tilt: (b.tilt + p.tilt) / 2 };
    this.walk(s, b, e, p.az); this.p2 = b; this.p1 = p;
  }
  walk(s, c, e, az) {
    const L = Math.hypot(c.x - s.x, c.y - s.y) + Math.hypot(e.x - c.x, e.y - c.y); if (L < .01) return;
    const n = Math.max(2, Math.ceil(L / Math.max(.6, Math.min(this.step(s.p, s.tilt) * .5, 6)))); let x = s.x, y = s.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, nx = u * u * s.x + 2 * u * t * c.x + t * t * e.x, ny = u * u * s.y + 2 * u * t * c.y + t * t * e.y, d = Math.hypot(nx - x, ny - y), p = mix(s.p, e.p, t), tilt = mix(s.tilt, e.tilt, t), step = this.step(p, tilt);
      this.acc += d; this.len += d; const ang = d > 1e-4 ? Math.atan2(ny - y, nx - x) : this.dir; this.dir = ang;
      while (this.acc >= step) { this.acc -= step; const k = d > 0 ? clamp(this.acc / d) : 0; this.stamp(nx - (nx - x) * k, ny - (ny - y) * k, p, tilt, az, ang); }
      x = nx; y = ny;
    }
  }
  diam(p, tilt = 0) { const b = this.b, m = b.minSize ?? .15, k = mix(1, m + (1 - m) * Math.pow(p, b.pCurve || 1), b.pSize ?? 0) * (1 + (b.tiltSize || 0) * tilt); return Math.max(.7, this.size * this.ppi * k); }
  step(p, tilt) { return Math.max(.45, (this.b.spacing ?? .08) * this.diam(p, tilt) * Math.max(.25, this.b.round ?? 1)); }
  stamp(x, y, p, tilt, az, ang, first) {
    const b = this.b, r = this.r;
    for (let q = 0, N = b.count || 1; q < N; q++) {
      const D = this.diam(first ? Math.max(p, .05) : p, tilt); let d = D * (b.dot || 1), al = mix(1, clamp(p * 1.15), b.pFlow ?? 0) * (1 - (b.tiltFade || 0) * tilt) * (b.flow ?? 1), sx = x, sy = y, a = (b.angle || 0) * Math.PI / 180, tone = .5;
      if (b.follow) a += ang; else if (b.azimuth && tilt > .12) a += az;
      if (b.scatter) { const w = r() * TAU, z = Math.sqrt(r()) * b.scatter * D; sx += Math.cos(w) * z; sy += Math.sin(w) * z; }
      if (b.jSize) d *= 1 - r() * b.jSize; if (b.jAngle) a += (r() - .5) * TAU * b.jAngle; if (b.jFlow) al *= 1 - r() * b.jFlow;
      if (b.wet) tone = clamp(p * 1.1 + .1); else if (b.toneAmt) tone = r();
      if (b.accum == 'over' && !b.raw) al = 1 - Math.pow(1 - Math.min(al, .995), Math.min(1, (b.spacing ?? .08) * 2.4)); // same density whatever the spacing
      this.push(sx, sy, d / 2, a, al, tone, b.round ?? 1); if (this.mirror) this.push(this.w - sx, sy, d / 2, Math.PI - a, al, tone, b.round ?? 1);
    }
  }
  push(x, y, r, a, al, tone, round) {
    if (this.n >= MAXD) this.flush(); const o = this.n++ * 8, m = r + 2, B = this.box;
    inst[o] = x; inst[o + 1] = y; inst[o + 2] = r; inst[o + 3] = a; inst[o + 4] = al; inst[o + 5] = tone; inst[o + 6] = round; inst[o + 7] = 0;
    B[0] = Math.min(B[0], x - m); B[1] = Math.min(B[1], y - m); B[2] = Math.max(B[2], x + m); B[3] = Math.max(B[3], y + m); this.dabs++;
  }
  finish() { const l = this.raw[this.raw.length - 1]; if (this.f && l) { const f = this.f, n = (this.b.stream ?? .3) > .02 ? 3 : 1; for (let i = 1; i <= n; i++) this.curveTo({ x: mix(f.x, l.x, i / n), y: mix(f.y, l.y, i / n), p: this.simulated ? f.p * (1 - i / n * .55) : mix(f.p, l.p, i / n), tilt: f.tilt, az: f.az }); const a = this.p2, b = this.p1; this.walk({ ...a, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { ...b }, { ...b }, b.az); } this.flush(); }
  flush(mips = false) {
    if (!this.n) return false; const b = this.b, t = tips[b.tip];
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.subarray(0, this.n * 8));
    into(this.buf); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND);
    if (b.accum == 'over') { gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else { gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); }
    pDab.use({ uRes: [this.w, this.h], uPPI: this.ppi, uTip: b.tip == 'flat' ? 2 : t ? 1 : 0, uTipTex: t || blank, uPaper: paper, uHard: b.hard ?? .9, uTooth: [b.tooth || 0, b.toothScale || .9, b.toothFine ?? .5] });
    gl.bindVertexArray(dabVAO); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    this.n = 0; this.dirty = true; if (mips) this.buf.genMips(); return true;
  }
  rect(w = this.w, h = this.h) { const B = this.box, x = clamp(Math.floor(B[0]), 0, w), y = clamp(Math.floor(B[1]), 0, h); return [x, y, clamp(Math.ceil(B[2]), 0, w) - x, clamp(Math.ceil(B[3]), 0, h) - y]; }
}
export function keep(stroke, id) { // press the stroke into its layer
  const [x, y, w, h] = stroke.rect(); if (w <= 0 || h <= 0 || (stroke.erase && isEmpty(id))) return null;
  const l = layer(id, true), u = undo.save(id, x, y, w, h), t = copyOf(l, x, y, w, h);
  into(l); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  pKeep.use({ uL: t, uS: stroke.buf, uPaper: paper, uPPI: stroke.ppi, ...stroke.fx }); drawFull(); gl.disable(gl.SCISSOR_TEST);
  if (!stroke.erase) l.empty = false; changed(id); return u;
}
/* smudge drags what is already on the layer, stamp by stamp */
export class Smudge {
  constructor({ id, brush, size, opacity }) { this.id = id; this.l = layer(id, true); this.spec = SPEC[id]; this.w = this.spec.w; this.h = this.spec.h; this.ppi = this.spec.ppi; this.size = size; this.str = opacity; this.b = brush; this.last = null; this.saved = null; this.q = []; }
  add(s) { this.q.push(s); }
  flush() {
    if (!this.q.length || isEmpty(this.id)) { this.q = []; return false; }
    let hit = false; for (const s of this.q) { if (!this.last) { this.last = { x: s.x, y: s.y }; continue; } const d = Math.min(510, Math.max(4, Math.round(this.size * this.ppi * mix(.45, 1.1, s.p)))), dx = s.x - this.last.x, dy = s.y - this.last.y, L = Math.hypot(dx, dy), st = Math.max(1.5, d * .09), n = Math.floor(L / st); for (let i = 1; i <= n; i++) { const a = { x: this.last.x, y: this.last.y }; this.last = { x: a.x + dx / L * st, y: a.y + dy / L * st }; this.dab(a, this.last, d, clamp(.35 + s.p * .75) * this.str); hit = true; } }
    this.q = []; if (hit) { this.l.genMips(); } return hit;
  }
  dab(a, b, d, k) {
    if (!lift) lift = [texture(512, 512, { filter: 'nearest' }), texture(512, 512, { filter: 'nearest' })];
    const X = clamp(Math.round(b.x - d / 2), 0, this.w - d), Y = clamp(Math.round(b.y - d / 2), 0, this.h - d), x0 = clamp(X + Math.round(a.x - b.x), 0, this.w - d), y0 = clamp(Y + Math.round(a.y - b.y), 0, this.h - d);
    this.saved = undo.save(this.id, X, Y, d, d, this.saved);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.l.fbo); gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, lift[0].tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x0, y0, d, d); gl.bindTexture(gl.TEXTURE_2D, lift[1].tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, X, Y, d, d);
    into(this.l); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); pSmear.use({ uBox: [X, Y, d, d], uRes: [this.w, this.h], uFrom: lift[0], uHere: lift[1], uAmt: Math.min(.98, k), uHard: .25 });
    gl.bindVertexArray(dabVAO); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.bindVertexArray(null);
  }
  finish() { this.flush(); if (this.saved) changed(this.id); return this.saved; }
}

/* ---- undo: only the squares a stroke touched are kept. Recent ones stay on the graphics chip; older ones are
   squeezed into ordinary memory, so there are plenty of steps without crowding a tablet ---- */
const TS = 256, PER = 32, MAXCHUNK = 8, TB = TS * TS * 4, ROOM = 1.6e8;
function squeezeRun(d) { // runs of the same pixel become one pixel and a count
  const n = d.length, o = new Uint32Array(n + 2 + (n >> 1)); let p = 0, i = 0; while (i < n) { let j = i + 1; const v = d[i]; while (j < n && d[j] == v) j++; if (j - i > 3) { o[p++] = 0x80000000 + (j - i); o[p++] = v; i = j; } else { const s = p++; let k = i; while (k < n && !(k + 3 < n && d[k] == d[k + 1] && d[k] == d[k + 2] && d[k] == d[k + 3])) o[p++] = d[k++]; o[s] = k - i; i = k; } } return o.slice(0, p);
}
function unsqueeze(o) { const d = new Uint32Array(TS * TS); let p = 0, i = 0; while (p < o.length) { const h = o[p++]; if (h >= 0x80000000) { const n = h - 0x80000000; d.fill(o[p++], i, i + n); i += n; } else { d.set(o.subarray(p, p + h), i); p += h; i += h; } } return new Uint8Array(d.buffer); }
export const undo = {
  chunks: [], free: [], fbo: null, bytes: 0,
  async spill(e) { // move a step's squares off the graphics chip, without making it wait
    const list = [...e.tiles].filter(([, s]) => Array.isArray(s)); if (!list.length) return; const b = gl.createBuffer(), recs = []; this.fbo ||= gl.createFramebuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, list.length * TB, gl.STREAM_READ); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    list.forEach(([k, s], i) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.chunks[s[0]], 0, s[1]); gl.readPixels(0, 0, TS, TS, gl.RGBA, gl.UNSIGNED_BYTE, i * TB); const r = { b, at: i * TB, data: null }; recs.push([k, r]); e.tiles.set(k, r); this.free.push(s); }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 12)); if (gl.clientWaitSync(f, 0, 0) != gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(f);
    for (const [k, r] of recs) { if (e.tiles.get(k) == r && !r.data) { this.settle(r); await new Promise(q => setTimeout(q)); } r.b = null; } gl.deleteBuffer(b);
  },
  spillNow(e) { this.fbo ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); const d = new Uint8Array(TB); for (const [k, s] of e.tiles) if (Array.isArray(s)) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.chunks[s[0]], 0, s[1]); gl.readPixels(0, 0, TS, TS, gl.RGBA, gl.UNSIGNED_BYTE, d); const data = squeezeRun(new Uint32Array(d.buffer)); this.bytes += data.byteLength; e.tiles.set(k, { b: null, at: 0, data }); this.free.push(s); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); },
  settle(r) { if (r.data) return; const d = new Uint8Array(TB); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, r.at, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); r.data = squeezeRun(new Uint32Array(d.buffer)); this.bytes += r.data.byteLength; },
  let(s) { if (Array.isArray(s)) this.free.push(s); else if (s.data) this.bytes -= s.data.byteLength; },
  put(l, tx, ty, s) { if (Array.isArray(s)) return this.move(l, tx, ty, s, true); this.settle(s); const x = tx * TS, y = ty * TS, w = Math.min(TS, l.w - x), h = Math.min(TS, l.h - y); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, l.tex); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, TS); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, unsqueeze(s.data)); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); },
  tidy(steps) { // called when the pen is up: keep the chip roomy, and memory within bounds
    let have = this.free.length + (MAXCHUNK - this.chunks.length) * PER; for (const e of steps) { if (have > 130) break; const n = [...e.tiles.values()].filter(Array.isArray).length; if (n) { have += n; this.spill(e); } } return this.bytes > ROOM; // true: time to forget the oldest step
  },
  alloc() {
    if (this.free.length) return this.free.pop();
    if (this.chunks.length < MAXCHUNK) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, TS, TS, PER); const c = this.chunks.push(t) - 1; for (let i = PER - 1; i >= 0; i--) this.free.push([c, i]); return this.free.pop(); }
    const far = this.far(); if (far) { this.spillNow(far); return this.free.pop(); } return this.starve() ? this.alloc() : null; // give up the oldest step
  },
  starve: () => false, far: () => null,
  save(id, x, y, w, h, into_ = null) { // remember every tile under this rectangle
    const l = layers[id], e = into_ || { id, was: l.empty, tiles: new Map() }; this.fbo ||= gl.createFramebuffer();
    for (let ty = Math.floor(y / TS); ty <= Math.floor((y + h - 1) / TS); ty++) for (let tx = Math.floor(x / TS); tx <= Math.floor((x + w - 1) / TS); tx++) {
      const k = ty * 64 + tx; if (e.tiles.has(k) || tx < 0 || ty < 0 || tx * TS >= l.w || ty * TS >= l.h) continue; const s = this.alloc(); if (!s) continue; this.move(l, tx, ty, s, false); e.tiles.set(k, s);
    }
    return e;
  },
  move(l, tx, ty, [c, i], back) {
    const x = tx * TS, y = ty * TS, w = Math.min(TS, l.w - x), h = Math.min(TS, l.h - y); gl.disable(gl.SCISSOR_TEST);
    if (back) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo); gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.chunks[c], 0, i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, l.fbo); gl.blitFramebuffer(0, 0, w, h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    else { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, l.fbo); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.chunks[c]); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, x, y, w, h); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  },
  swap(e) { // put the old tiles back and hold the new ones instead
    const l = layer(e.id, true); for (const [k, s] of e.tiles) { const t = this.alloc(); if (!t) continue; const tx = k % 64, ty = Math.floor(k / 64); this.move(l, tx, ty, t, false); this.put(l, tx, ty, s); this.let(s); e.tiles.set(k, t); }
    const w = l.empty; l.empty = e.was; e.was = w; changed(e.id);
  },
  drop(e) { for (const s of e.tiles.values()) this.let(s); e.tiles.clear(); },
  cancel(e) { const l = layers[e.id]; for (const [k, s] of e.tiles) this.put(l, k % 64, Math.floor(k / 64), s); l.empty = e.was; this.drop(e); l.genMips(); },
};
export function wipe(id) { // clear a whole layer, undoable
  if (isEmpty(id)) return null; const l = layers[id], u = undo.save(id, 0, 0, l.w, l.h); into(l); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); l.empty = true; changed(id); return u;
}
export function readLayer(id, x = 0, y = 0, w, h) { const l = layers[id]; if (!l) return null; w ??= l.w; h ??= l.h; const o = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return o; }
export async function readSoon(id) { // the same, but without making the screen wait for it
  const l = layers[id]; if (!l || l.empty) return null; const n = l.w * l.h * 4, b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ); gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo); gl.readPixels(0, 0, l.w, l.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 300; i++) { await new Promise(r => setTimeout(r, 8)); const q = gl.clientWaitSync(s, 0, 0); if (q != gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(s);
  const o = new Uint8Array(n); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, o); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); return o;
}
export function readMip(id, level) { // a small copy, for thumbnails
  const l = layers[id]; if (!l || l.empty) return null; const w = Math.max(1, l.w >> level), h = Math.max(1, l.h >> level), f = readMip.f ||= gl.createFramebuffer(), px = new Uint8Array(w * h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, l.tex, level); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { w, h, px };
}
export function writeLayer(id, data, empty = false, w, h) { // paint kept at another size is fitted to today's
  const l = layer(id, true); if (w && (w != l.w || h != l.h)) { const t = texture(w, h, { mips: true, data }); into(l); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); pFit.use({ uT: t }); drawFull(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); t.free(); } else l.upload(data); l.empty = empty; changed(id); }
export function dropLayer(id) { if (layers[id]) { layers[id].free(); delete layers[id]; onChange(id); } }

/* ---- flood fill with a chosen colour, stopping at painted edges ---- */
export function flood(id, x, y, rgb) {
  const l = layer(id, true), { w, h } = l, d = readLayer(id); x = clamp(Math.floor(x), 0, w - 1); y = clamp(Math.floor(y), 0, h - 1);
  const o = (y * w + x) * 4, r0 = d[o], g0 = d[o + 1], b0 = d[o + 2], a0 = d[o + 3], T = 46, near = i => { const p = i * 4; return Math.abs(d[p] - r0) + Math.abs(d[p + 1] - g0) + Math.abs(d[p + 2] - b0) + Math.abs(d[p + 3] - a0) < T * 2; };
  const seen = new Uint8Array(w * h), st = [y * w + x]; let bx0 = x, bx1 = x, by0 = y, by1 = y;
  while (st.length) { let i = st.pop(); if (seen[i]) continue; const yy = Math.floor(i / w), s = yy * w; let a = i, b = i; while (a > s && !seen[a - 1] && near(a - 1)) a--; while (b < s + w - 1 && !seen[b + 1] && near(b + 1)) b++; let up = false, dn = false; for (let q = a; q <= b; q++) { seen[q] = 1; if (yy > 0) { const n = q - w, ok = !seen[n] && near(n); if (ok && !up) st.push(n); up = ok; } if (yy < h - 1) { const n = q + w, ok = !seen[n] && near(n); if (ok && !dn) st.push(n); dn = ok; } } bx0 = Math.min(bx0, a - s); bx1 = Math.max(bx1, b - s); by0 = Math.min(by0, yy); by1 = Math.max(by1, yy); }
  // reach two pixels under soft line edges so no pale halo is left
  for (let pass = 0; pass < 2; pass++) { const add = []; for (let yy = Math.max(1, by0 - 2); yy < Math.min(h - 1, by1 + 3); yy++) for (let xx = Math.max(1, bx0 - 2); xx < Math.min(w - 1, bx1 + 3); xx++) { const i = yy * w + xx; if (!seen[i] && (seen[i - 1] || seen[i + 1] || seen[i - w] || seen[i + w])) add.push(i); } for (const i of add) seen[i] = 2; }
  const X = Math.max(0, bx0 - 2), Y = Math.max(0, by0 - 2), W = Math.min(w, bx1 + 3) - X, H = Math.min(h, by1 + 3) - Y, u = undo.save(id, X, Y, W, H), [R, G, B] = rgb.map(v => Math.round(v * 255));
  for (let i = 0; i < seen.length; i++) if (seen[i]) { const p = i * 4; if (seen[i] == 1) { d[p] = R; d[p + 1] = G; d[p + 2] = B; d[p + 3] = 255; } else { const k = 1 - d[p + 3] / 255; d[p] += R * k; d[p + 1] += G * k; d[p + 2] += B * k; d[p + 3] = 255; } }
  l.upload(d); l.empty = false; changed(id); return u;
}

/* ---- little pictures of a brush, drawn by the brush itself ---- */
let prevT = null;
export function preview(brush, w, h, { size, pts = null, color = [1, 1, 1], ppi = 150 } = {}) {
  if (!prevT || prevT.w != w || prevT.h != h) { prevT?.free(); prevT = target(w, h); }
  const s = new Stroke({ w, h, ppi, brush, color, size: size ?? .3, opacity: 1, seed: 4 }), n = 60;
  if (pts) pts.forEach(p => s.add(p)); else for (let i = 0; i <= n; i++) { const t = i / n; s.add({ x: w * (.1 + .8 * t), y: h * (.5 + .24 * Math.sin(t * TAU)), p: Math.pow(Math.sin(Math.PI * clamp(t * .96 + .02)), .75) * .95, tilt: 0, az: 0, t: i * 9 }); }
  s.finish(); s.bloom = 1; into(prevT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE);
  pKeep.use({ uL: blank, uS: s.buf, uPaper: paper, uPPI: ppi, ...s.fx, uFx: [1, ...s.fx.uFx.slice(1)] }); drawFull();
  const px = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const o = new ImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 4, a = px[i + 3]; if (a) { o.data[j] = px[i] * 255 / a; o.data[j + 1] = px[i + 1] * 255 / a; o.data[j + 2] = px[i + 2] * 255 / a; o.data[j + 3] = a; } }
  return o;
}
