// Everything seen in 3D: camera, light, flowers, card, table, the loose petal sheet, and pressing 3D strokes onto paper.
import { gl, caps, texture, target, depthTarget, program, drawFull, FULL_VS, into, vao, buffer } from './gl.js?v=9fc56524';
import { V, M, Q, DEG, clamp, mix } from './m.js?v=9fc56524';
import { R, S, SHEET, MAP, FL, NF, VN, VP, TIP_D, TIP_R, PLACE, mesh, card, Q8 } from './shape.js?v=9fc56524';
import { sheetTexture, PAPER_GLSL } from './paper.js?v=9fc56524';
import { layers, layer, blank, paper, isEmpty, STROKE_GLSL, NOFX, SPEC, undo, layerCopy, changed } from './paint.js?v=9fc56524';

export const cam = { t: [0, 0, 0], h: 8, fov: 26 * DEG, yaw: 0, pitch: .6, roll: 0, ox: 0, oy: 0 };
export const look = { bg0: [.862, .823, .925], bg1: [.69, .635, .81], shade: .34, sun: V.norm([-.36, -.26, 1]), ext: 5.6 };
export const G = { q: Q.id(), p: [0, 0, 0] };                      // the whole card can be turned over
export let W = 1, H = 1, view = null;                              // drawing buffer size, last main view

let P = {}, fl = {}, cd = {}, solids = {}, shadow, shVer = -1, lut, depthT = null, fbo = null, white;
export let tpl = null; export const setTemplate = t => tpl = t;

const LIGHT = `
uniform vec3 uSun;uniform mat4 uSM;uniform sampler2DShadow uSh;uniform float uShOn;
float sunlit(vec3 w,vec3 n){if(uShOn<.5)return 1.;vec4 q=uSM*vec4(w+n*.028,1.);vec3 c=q.xyz*.5+.5;if(any(lessThan(c.xy,vec2(.002)))||any(greaterThan(c.xy,vec2(.998))))return 1.;
  float s=0.,a=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)*6.283;mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a))*.0052;
  const vec2 k[9]=vec2[9](vec2(0.),vec2(.9,.1),vec2(-.7,.6),vec2(.2,-.95),vec2(-.5,-.5),vec2(.5,.75),vec2(.45,-.35),vec2(-.95,-.1),vec2(-.1,.45));
  for(int i=0;i<9;i++)s+=texture(uSh,vec3(c.xy+m*k[i],c.z-.0012));return s/9.;}
vec3 lit(vec3 c,vec3 n,vec3 w,float thin){float d=dot(n,uSun),s=sunlit(w,n*sign(d)),k=.735+.035*n.z+.25*max(d,0.)*s+thin*max(-d,0.)*s;return c*mix(vec3(.965,.95,1.035),vec3(1.012,1.,.985),clamp((k-.68)*3.2,0.,1.))*min(k,1.03);}`;

export function initWorld() {
  const vs = `in vec3 aPos;in vec3 aNor;in vec2 aUV;in vec2 aLoc;in vec2 aTag;uniform mat4 uVP,uM;invariant gl_Position;out vec3 vW,vN;out vec2 vUV,vL;flat out vec2 vT;
    void main(){vec4 w=uM*vec4(aPos,1.);vW=w.xyz;vN=mat3(uM)*aNor;vUV=aUV;vL=aLoc;vT=aTag;gl_Position=uVP*w;}`;
  const ART = `in vec2 vUV,vL;flat in vec2 vT;uniform sampler2D uMapF,uMapB,uLut,uTopF,uTopB;uniform vec4 uMap;uniform float uMapOn,uTopOn;
    vec3 petalArt(vec4 K,bool f){float v=mix(.5,K.r+.5*(1.-K.a),uMapOn);return texture(uLut,vec2((v*255.+.5)/256.,(vT.x*2.+(f?.5:1.5))/14.)).rgb;}
    vec4 topArt(bool f){vec2 u=f?vUV:vec2(1.-vUV.x,vUV.y);return f?texture(uTopF,u):texture(uTopB,u);}
    vec2 mapUV(bool f){return ((f?vL:vec2(-vL.x,vL.y))-uMap.xy)/uMap.zw;}`;
  P.flower = program(vs, `in vec3 vW,vN;out vec4 o;${ART}
    uniform sampler2D uTplF,uTplB;uniform float uTplOn,uAlpha,uFlat,uLivePPI,uLit;uniform int uLive;uniform vec4 uLine;uniform float uSel[7];uniform float uDim;
    ${STROKE_GLSL}${LIGHT}${PAPER_GLSL}
    void main(){bool f=gl_FrontFacing;vec2 mu=mapUV(f),u=f?vUV:vec2(1.-vUV.x,vUV.y);
      vec4 K=f?texture(uMapF,mu):texture(uMapB,mu);
      if(uLive==(f?1:2))K=applyStroke(K,texture(uS,mu).rg,mu*uMap.zw);
      vec3 c=petalArt(K,f);vec4 T=topArt(f);
      if(uLive==3)T=applyStroke(T,texelFetch(uS,ivec2(gl_FragCoord.xy),0).rg,gl_FragCoord.xy/uLivePPI);
      T*=uTopOn;c=T.rgb+c*(1.-T.a);
      if(uTplOn>0.){vec4 t=f?texture(uTplF,u):texture(uTplB,u);c=mix(c,t.rgb+c*(1.-t.a),uTplOn);}
      vec2 p=vL/${R.toFixed(3)}/(vT.y>5.5?.97:1.)-vec2(0.,${TIP_D.toFixed(6)});float q=length(p),d=p.y>-.38268*q?${TIP_R.toFixed(6)}-q:length(vec2(abs(p.x),p.y)-${TIP_R.toFixed(6)}*vec2(.92388,-.38268)),w=uLine.w,s=uSel[int(vT.x)],e=max(fwidth(d),1e-5); // how far from the cut edge, or from the notch where two petals part. Measured outside any branch: graphics chips leave it undefined inside one
      c=mix(c,uLine.rgb,(1.-smoothstep(w-e,w+e,d))*step(.0001,w));if(s>0.)c=mix(c,vec3(1.),s*(1.-smoothstep(.03,.045,d)));
      if(uFlat>.5){o=vec4(c,1.);return;}
      vec3 n=normalize(vN)*(f?1.:-1.),z=lit(onPaper(c,n,vW,vUV*vec2(${SHEET.w.toFixed(1)},${SHEET.h.toFixed(1)}),uSun),n,vW,.16)*mix(f?.8:.9,1.,smoothstep(.0,.5,length(vL)/${R.toFixed(3)}));c=mix(c,z,uLit);c*=mix(1.,.74,uDim*(1.-s));
      o=vec4(c*uAlpha,uAlpha);}`, ['aPos', 'aNor', 'aUV', 'aLoc', 'aTag']);
  P.card = program(`in vec3 aPos;in vec3 aNor;in vec2 aUV;in float aSide;uniform mat4 uVP,uM;out vec3 vW,vN;out vec2 vUV;flat out float vS;void main(){vec4 w=uM*vec4(aPos,1.);vW=w.xyz;vN=mat3(uM)*aNor;vUV=aUV;vS=aSide;gl_Position=uVP*w;}`,
    `in vec3 vW,vN;in vec2 vUV;flat in float vS;out vec4 o;uniform sampler2D uIn,uOut,uTopIn,uTopOut,uTplC;uniform vec3 uPapIn,uPapOut;uniform float uTopOn,uAlpha,uFlat,uLivePPI,uArtOn,uTplOn;uniform int uLive;
    ${STROKE_GLSL}${LIGHT}${PAPER_GLSL}
    void main(){bool f=gl_FrontFacing;vec3 n=normalize(vN)*(f?1.:-1.);vec3 c=vec3(.985,.98,.965);vec2 doc=vUV*vec2(7.,3.5);
      if(f){bool a=vS<.5;c=a?uPapIn:uPapOut;vec4 K=a?texture(uIn,vUV):texture(uOut,vUV);if(uLive==(a?4:5))K=applyStroke(K,texture(uS,vUV).rg,doc);K*=uArtOn;c=K.rgb+c*(1.-K.a);
        vec4 T=a?texture(uTopIn,vUV):texture(uTopOut,vUV);if(uLive==3)T=applyStroke(T,texelFetch(uS,ivec2(gl_FragCoord.xy),0).rg,gl_FragCoord.xy/uLivePPI);T*=uTopOn;c=T.rgb+c*(1.-T.a);
        if(uTplOn>0.&&a){vec4 t=texture(uTplC,vUV);c=mix(c,t.rgb+c*(1.-t.a),uTplOn);}}
      if(uFlat>.5){o=vec4(c,1.);return;}
      float e=abs(vUV.x-.5)*7.;c=onPaper(c,n,vW,doc,uSun)*(1.-.075*exp(-e*e*90.));
      o=vec4(lit(c,n,vW,.0)*uAlpha,uAlpha);}`, ['aPos', 'aNor', 'aUV', 'aSide']);
  P.depth = program(`in vec3 aPos;uniform mat4 uVP,uM;invariant gl_Position;void main(){vec4 w=uM*vec4(aPos,1.);gl_Position=uVP*w;}`, `out vec4 o;void main(){o=vec4(1.);}`, ['aPos']);
  P.table = program(`in vec2 aQ;uniform mat4 uVP;uniform vec3 uC;out vec3 vW;out vec2 vN2;void main(){vW=vec3(aQ*60.+uC.xy,0.);vec4 p=uVP*vec4(vW,1.);gl_Position=p;}`,
    `in vec3 vW;out vec4 o;uniform vec3 uB0,uB1;uniform float uShade;uniform vec2 uRes;uniform sampler2D uPaper;${LIGHT}
    void main(){vec2 p=gl_FragCoord.xy/uRes-.5;p.x*=uRes.x/uRes.y;float r=length(p-vec2(-.08,.1));vec3 c=mix(uB0,uB1,smoothstep(.1,1.15,r));c+=(texture(uPaper,vW.xy*.35).g-.5)*.008;
      float s=1.-sunlit(vW,vec3(0.));c=mix(c,c*vec3(.62,.55,.76),s*uShade*1.9);o=vec4(c,1.);}`, ['aQ']);
  P.wall = program(FULL_VS, `out vec4 o;uniform vec3 uB0,uB1;uniform vec2 uRes;void main(){vec2 p=gl_FragCoord.xy/uRes-.5;p.x*=uRes.x/uRes.y;o=vec4(mix(uB0,uB1,smoothstep(.1,1.15,length(p-vec2(-.08,.1)))),1.);}`); // the same light behind the table, so it has no edge
  P.bake = program(`in vec3 aPos;in vec3 aNor;in vec2 aUV;in vec2 aTag;uniform mat4 uM;uniform float uFlip;uniform vec2 uOff;uniform float uHit[7];out vec3 vW,vN;flat out float vOn;void main(){vOn=mod(floor(uHit[int(aTag.x)]/exp2(aTag.y)),2.);vec4 w=uM*vec4(aPos,1.);vW=w.xyz;vN=mat3(uM)*aNor;vec2 u=uFlip>.5?vec2(1.-aUV.x,aUV.y):aUV;gl_Position=vec4(u*2.-1.+uOff,0.,1.);}`,
    `in vec3 vW,vN;flat in float vOn;out vec4 o;uniform mat4 uVP;uniform vec3 uEye;uniform sampler2D uL,uDepth;uniform float uSide,uLivePPI,uBias;uniform vec2 uRes;${STROKE_GLSL}
    void main(){vec4 L=texelFetch(uL,ivec2(gl_FragCoord.xy),0);o=L;if(vOn<.5)return;vec4 q=uVP*vec4(vW,1.);vec3 c=q.xyz/q.w*.5+.5;if(q.w<=0.||any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.))))return;
      vec3 e=normalize(uEye-vW);float f=dot(normalize(vN),e)*uSide;if(f<.04)return;
      vec4 b=uVP*vec4(vW+e*uBias,1.);float z=b.z/b.w*.5+.5,vis=0.;ivec2 ip=ivec2(c.xy*uRes);for(int i=0;i<5;i++){ivec2 k=ip+ivec2(i==1?1:i==2?-1:0,i==3?1:i==4?-1:0);vis+=step(z,texelFetch(uDepth,clamp(k,ivec2(0),ivec2(uRes)-1),0).r);}
      if(vis<.5)return;vec2 s=texture(uS,c.xy).rg*min(1.,vis*.4)*smoothstep(.03,.1,f);o=applyStroke(L,s,c.xy*uRes/uLivePPI);}`, ['aPos', 'aNor', 'aUV', 'aLoc', 'aTag']);
  P.who = program(`in vec3 aPos;in vec2 aTag;uniform mat4 uVP,uM;uniform float uCard;flat out float vI;void main(){vI=uCard>-.5?200.+uCard:aTag.x*7.+aTag.y;gl_Position=uVP*uM*vec4(aPos,1.);}`, `flat in float vI;out vec4 o;void main(){o=vec4((vI+1.)/255.,gl_FrontFacing?1.:0.,0.,1.);}`, ['aPos', 'aNor', 'aUV', 'aLoc', 'aTag']);
  P.ink = program(FULL_VS, `out vec4 o;uniform sampler2D uS;uniform vec4 uAt;void main(){vec2 p=uAt.xy+gl_FragCoord.xy*uAt.z;float m=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)m=max(m,textureLod(uS,(p+vec2(x,y)*uAt.z*.5)/vec2(textureSize(uS,0)),uAt.w).r);o=vec4(step(.002,m),0.,0.,1.);}`);
  P.sheet = program(`in vec2 aQ;uniform vec4 uBase;uniform vec4 uAx;uniform vec2 uRes;uniform vec4 uMap;out vec2 vP;out vec2 vM;void main(){vec2 q=aQ*.5+.5,l=uMap.xy+q*uMap.zw;vec2 g=(aQ)*uBase.zw;vP=l+g;vM=(vP-uMap.xy);vec2 w=uBase.xy+uAx.xy*vP.x+uAx.zw*vP.y;gl_Position=vec4(w/uRes*2.-1.,0.,1.);gl_Position.y*=-1.;}`,
    `in vec2 vP,vM;out vec4 o;uniform sampler2D uK;uniform vec4 uMap;uniform int uLive;uniform vec3 uPap,uInkC,uChalk;uniform float uFade,uMirror,uPxl;uniform vec4 uEdge;${STROKE_GLSL}${PAPER_GLSL}
    float sd(vec2 p){p/=${R.toFixed(3)};vec2 q=vec2(abs(p.x),p.y),c=q-vec2(0.,${TIP_D.toFixed(6)});float r=length(c);if(c.y>-.3827*r)return (r-${TIP_R.toFixed(6)})*${R.toFixed(3)};float d=dot(q,vec2(.92388,-.38268));return (q.y<0.?length(q):d)*${R.toFixed(3)};}
    void main(){float d=sd(vP),a=1.-smoothstep(-uPxl,uPxl,d),sh=.30*(1.-smoothstep(-.02,.17,sd(vP+vec2(-.012,.045))))+.16*(1.-smoothstep(-.01,.045,sd(vP+vec2(-.004,.012))));
      vec2 u=vM/uMap.zw;vec4 K=texture(uK,u);if(uLive==1)K=applyStroke(K,texture(uS,u).rg,vM);float v=K.r+.5*(1.-K.a);
      vec4 g=texture(uPaper,vM*.8);vec3 c=v<.5?mix(uInkC,uPap,v*2.):mix(uPap,uChalk,v*2.-1.);c=printedOn(c,vM);c+=(g.r-.5)*.016+(g.g-.5)*.022;
      c=mix(c,uEdge.rgb,uEdge.w*(1.-smoothstep(uPxl*2.,uPxl*4.,-d)));
      c=mix(c,vec3(1.),.35*(1.-smoothstep(0.,uPxl*2.5,-d))*(1.-uEdge.w));if(uMirror>.5)c=mix(c,vec3(.55,.35,.75),.35*(1.-smoothstep(uPxl*.6,uPxl*1.6,abs(vP.x)))*step(.5,fract(vP.y*9.)));
      float A=max(a,sh*(1.-a));o=vec4(mix(vec3(.2,.13,.32)*sh,c,a),A)*uFade;}`, ['aQ']);
  P.page = program(`in vec2 aUV;in vec2 aLoc;in vec2 aTag;uniform vec2 uCen[7];uniform vec3 uGrow;uniform float uBack;out vec2 vUV,vL;flat out vec2 vT;
    void main(){vUV=aUV;vL=aLoc;vT=aTag;const vec2 k=vec2(${SHEET.w.toFixed(1)},${SHEET.h.toFixed(1)});vec2 c=uCen[int(aTag.x)],d=(aUV-c)*k*uGrow.x;d=vec2(d.x*uGrow.y-d.y*uGrow.z,d.x*uGrow.z+d.y*uGrow.y);vec2 p=c+d/k;if(uBack>.5)p.x=1.-p.x;gl_Position=vec4(p*2.-1.,0.,1.);}`,
    `out vec4 o;uniform float uBack,uGrainOn;${ART}${PAPER_GLSL}void main(){bool f=uBack<.5;vec2 mu=mapUV(f);vec4 K=f?texture(uMapF,mu):texture(uMapB,mu),T=topArt(f);T*=uTopOn;vec3 c=T.rgb+petalArt(K,f)*(1.-T.a);o=vec4(mix(c,printedOn(c,vUV*vec2(${SHEET.w.toFixed(1)},${SHEET.h.toFixed(1)})),uGrainOn),1.);}`, ['aUV', 'aLoc', 'aTag']);
  P.spread = program(`in vec2 aQ;out vec2 vP;void main(){vP=aQ*3.5;gl_Position=vec4(aQ,0.,1.);}`, `in vec2 vP;out vec4 o;uniform sampler2D uIn,uOut,uTopIn,uTopOut;uniform vec3 uPapIn,uPapOut;uniform float uTopOn,uArtOn,uGrainOn;${PAPER_GLSL}
    void main(){bool a=vP.y<0.;vec2 u=a?vec2(vP.x/7.+.5,vP.y/3.5+1.):vec2(.5-vP.x/7.,1.-vP.y/3.5);vec3 c=a?uPapIn:uPapOut;vec4 K=(a?texture(uIn,u):texture(uOut,u))*uArtOn;c=K.rgb+c*(1.-K.a);vec4 T=(a?texture(uTopIn,u):texture(uTopOut,u))*uTopOn;vec3 d=T.rgb+c*(1.-T.a);o=vec4(mix(d,printedOn(d,u*vec2(7.,3.5)),uGrainOn),1.);}`, ['aQ']);
  P.prop = program(`in vec3 aPos;in vec3 aNor;uniform mat4 uVP,uM;out vec3 vW,vN;void main(){vec4 w=uM*vec4(aPos,1.);vW=w.xyz;vN=mat3(uM)*aNor;gl_Position=uVP*w;}`,
    `in vec3 vW,vN;out vec4 o;uniform vec4 uC;uniform vec3 uEye;uniform float uGloss;${LIGHT}void main(){vec3 n=normalize(vN);if(uGloss<.5&&!gl_FrontFacing)n=-n;vec3 c=lit(uC.rgb,n,vW,.1);if(uGloss>.5){vec3 h=normalize(uSun+normalize(uEye-vW));float s=pow(max(dot(n,h),0.),60.);c=mix(c,vec3(1.),s*.9);c+=vec3(.05,.08,.1)*pow(1.-abs(dot(n,normalize(uEye-vW))),2.);}o=vec4(c*uC.a,uC.a);}`, ['aPos', 'aNor']);
  P.blit = program(FULL_VS, `in vec2 vUv;out vec4 o;uniform sampler2D uT;void main(){o=texture(uT,vUv);}`);

  const B = x => buffer(x), idx = buffer(mesh.idx, false, gl.ELEMENT_ARRAY_BUFFER);
  const bu = B(mesh.uv), bl = B(mesh.loc), bt = B(mesh.tag); fl.pos = buffer(mesh.pos, true); fl.nor = buffer(mesh.nor, true); fl.vao = vao([[fl.pos, 3], [fl.nor, 3], [bu, 2], [bl, 2], [bt, 2]], idx); fl.ver = -1; fl.page = vao([[bu, 2], [bl, 2], [bt, 2]], idx);
  { // simple solids used while showing how to fold: a sheet of paper, a drop of glue, a thin rod
    const sph = [], si = [], a = 20, b = 12; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const p = Math.PI * j / b, t = 2 * Math.PI * i / a, v = [Math.sin(p) * Math.cos(t), Math.sin(p) * Math.sin(t), Math.cos(p)]; sph.push(...v, ...v); if (i < a && j < b) { const q = j * (a + 1) + i; si.push(q, q + a + 1, q + 1, q + 1, q + a + 1, q + a + 2); } }
    const box = [], bi = []; for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) { const s = box.length / 6; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box.push(...n.map((x, i) => (x + p * u[i] + q * v[i]) / 2), ...n); bi.push(s, s + 1, s + 2, s, s + 2, s + 3); }
    const mk = (d, ix) => { const b = B(new Float32Array(d)); return { vao: vao([[b, 3, 24, 0], [b, 3, 24, 12]], buffer(new Uint16Array(ix), false, gl.ELEMENT_ARRAY_BUFFER)), n: ix.length }; }; solids.ball = mk(sph, si); solids.box = mk(box, bi);
  }
  const ci = new Uint16Array(24); for (let q = 0; q < 4; q++) ci.set([0, 1, 2, 0, 2, 3].map(v => v + q * 4), q * 6);
  cd.pos = buffer(card.pos, true); cd.nor = buffer(card.nor, true); cd.vao = vao([[cd.pos, 3], [cd.nor, 3], [B(card.uv), 2], [B(new Float32Array(16).map((_, i) => i < 8 ? 0 : 1)), 1]], buffer(ci, false, gl.ELEMENT_ARRAY_BUFFER)); cd.ver = -1;
  P.quad = vao([[B(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2]]);
  shadow = depthTarget(2048, 2048, true); lut = texture(256, 14, {}); white = texture(1, 1, { data: new Uint8Array([255, 255, 255, 255]) }); fbo = gl.createFramebuffer();
}
export function resize(w, h) { W = w; H = h; }
export const setMain = v => { view = v; };
export const setLut = (row, px) => lut.upload(px, 0, row, 256, 1);

/* ---- camera ---- */
export function makeView(c = cam, w = W, h = H) {
  const asp = w / h, cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  const rz = v => [v[0] * cy - v[1] * sy, v[0] * sy + v[1] * cy, v[2]], back = rz([0, -sp, cp]), up0 = rz([0, cp, sp]), rt0 = rz([1, 0, 0]);
  const right = V.add(V.mul(rt0, cr), V.mul(up0, sr)), up = V.add(V.mul(up0, cr), V.mul(rt0, -sr)), dist = c.h / 2 / Math.tan(c.fov / 2), eye = V.mad(c.t, back, dist);
  const pr = M.persp(c.fov, asp, Math.max(.2, dist - 14), dist + 30, c.ox, c.oy), VP_ = M.mul(pr, M.view(eye, right, up, back));
  return { VP: VP_, inv: M.inv(VP_), eye, right, up, back, dist, w, h, ppi: h / c.h, cam: { ...c } };
}
export const project = (v, p) => { const q = M.pt(v.VP, p); return [(q[0] * .5 + .5) * v.w, (q[1] * .5 + .5) * v.h, q[2]]; }; // y up, buffer pixels
export function ray(v, x, y) { const n = [x / v.w * 2 - 1, y / v.h * 2 - 1], a = M.pt(v.inv, [n[0], n[1], -1]), b = M.pt(v.inv, [n[0], n[1], 1]); return { o: a.slice(0, 3), d: V.norm(V.sub(b, a)) }; }
export const groupM = () => M.trs(G.p, G.q);

function sync() {
  if (fl.ver != mesh.ver) { gl.bindBuffer(gl.ARRAY_BUFFER, fl.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.pos); gl.bindBuffer(gl.ARRAY_BUFFER, fl.nor); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.nor); fl.ver = mesh.ver; }
  if (cd.ver != card.ver) { gl.bindBuffer(gl.ARRAY_BUFFER, cd.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, card.pos); gl.bindBuffer(gl.ARRAY_BUFFER, cd.nor); gl.bufferSubData(gl.ARRAY_BUFFER, 0, card.nor); cd.ver = card.ver; }
}
export const props = [];                                            // {kind:'ball'|'box', m: mat4, c:[r,g,b,a], gloss, shadow}
function drawProps(v) { if (!props.length) return; P.prop.use({ uVP: v.VP, uEye: v.eye, ...lightU() }); for (const p of props) { const s = solids[p.kind], a = p.c[3] ?? 1; if (a < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } P.prop.use({ uM: p.m, uC: [p.c[0], p.c[1], p.c[2], a], uGloss: p.gloss ? 1 : 0 }); gl.bindVertexArray(s.vao); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND); } }
function drawFlowers() { gl.bindVertexArray(fl.vao); for (let n = 0; n < NF; n++) { if (!mesh.on[n]) continue; let m = n; while (m + 1 < NF && mesh.on[m + 1]) m++; gl.drawElements(gl.TRIANGLES, mesh.IN * (m - n + 1), gl.UNSIGNED_INT, mesh.IN * n * 4); n = m; } }
function drawCard(from = 0, n = 4) { gl.bindVertexArray(cd.vao); gl.drawElements(gl.TRIANGLES, 6 * n, gl.UNSIGNED_SHORT, from * 12); }

/* ---- shadow ---- */
let sm = M.id(), shKey = '';
function drawShadow(o) {
  const g = groupM(), pr = props.filter(p => p.shadow), key = [mesh.ver, card.ver, o.flowers > .6, o.card > .5, look.ext, ...G.q, ...G.p, ...(o.focus || [0, 0, 0]), ...pr.flatMap(p => [...p.m])].join(); if (key == shKey) return; shKey = key;
  const s = look.sun, r = V.norm(V.cross([0, 1, 0], s)), u = V.cross(s, r), c = o.focus || [0, 0, 0], e = look.ext, eye = V.mad(c, s, 20); sm = M.mul(M.ortho(-e, e, -e, e, 6, 40), M.view(eye, r, u, s));
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo); gl.viewport(0, 0, shadow.w, shadow.h); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
  P.depth.use({ uVP: sm, uM: g }); if (o.flowers > .6) drawFlowers(); if (o.card > .5 && card.on) drawCard();
  for (const p of pr) { P.depth.use({ uM: p.m }); gl.bindVertexArray(solids[p.kind].vao); gl.drawElements(gl.TRIANGLES, solids[p.kind].n, gl.UNSIGNED_SHORT, 0); }
}
const lightU = () => ({ uSun: look.sun, uSM: sm, uSh: shadow, uShOn: 1 });

/* ---- one picture ----
 o: {flowers, card, table, ghost: see-through flowers, live:{mode, stroke}, line:[r,g,b,w], sel:[7], dim, top, map, tpl, flat} */
export function drawScene(v, o, vpX = 0, vpY = 0, targetFbo = null) {
  sync(); drawShadow(o); const g = groupM(), live = o.live, st = live?.stroke, fx = st ? { ...st.fx, uS: st.buf } : { ...NOFX, uS: blank };
  gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo); gl.viewport(vpX, vpY, v.w, v.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(vpX, vpY, v.w, v.h); gl.clearColor(...(o.clear ? [0, 0, 0, 0] : [...look.bg1, 1])); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  if (o.table !== 0) { gl.depthMask(false); gl.disable(gl.DEPTH_TEST); P.wall.use({ uB0: o.bg0 || look.bg0, uB1: o.bg1 || look.bg1, uRes: [v.w, v.h] }); drawFull(); P.table.use({ uVP: v.VP, uC: v.cam.t, uB0: o.bg0 || look.bg0, uB1: o.bg1 || look.bg1, uShade: look.shade * (o.shade ?? 1), uRes: [v.w, v.h], uPaper: paper, ...lightU() }); gl.bindVertexArray(P.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); }
  if (o.card > .01 && card.on) {
    if (o.card < .99) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    P.card.use({ uVP: v.VP, uM: g, uIn: layer('cardIn'), uOut: layer('cardOut'), uTopIn: layer('topIn'), uTopOut: layer('topOut'), uTplC: tpl?.card || blank, uTplOn: o.tpl || 0, uPapIn: o.paperIn, uPapOut: o.paperOut, uTopOn: o.top ?? 1, uArtOn: o.art ?? 1, uAlpha: o.card, uFlat: o.flat ? 1 : 0, uLive: live?.mode || 0, uLivePPI: st?.ppi || 1, uPaper: paper, uGrain: sheetTexture(), ...fx, ...lightU() });
    drawCard(); gl.disable(gl.BLEND);
  }
  if (o.props) drawProps(v);
  if (o.flowers > .01) {
    if (o.flowers < .99) { P.depth.use({ uVP: v.VP, uM: g }); gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(.6, 2); drawFlowers(); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    P.flower.use({ uVP: v.VP, uM: g, uMapF: layer('petalF'), uMapB: layer('petalB'), uLut: lut, uTopF: layer('topF'), uTopB: layer('topB'), uTplF: tpl?.front || blank, uTplB: tpl?.back || blank, uTplOn: o.tpl || 0, uMap: [MAP.x0, MAP.y0, MAP.w, MAP.h], uMapOn: o.map ?? 1, uTopOn: o.top ?? 1, uAlpha: o.flowers, uLit: o.flowers < .6 ? .25 : 1, uFlat: o.flat ? 1 : 0, uLive: live?.mode || 0, uLivePPI: st?.ppi || 1, uLine: o.line, uSel: o.sel || new Float32Array(7), uDim: o.dim || 0, uPaper: paper, uGrain: sheetTexture(), ...fx, ...lightU() });
    drawFlowers(); gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null); gl.disable(gl.SCISSOR_TEST);
}
// The loose petal sheet, drawn flat on the screen. fr: {x,y, ax:[2], ay:[2]} = where the petal's root is and its axes, in buffer pixels per inch, y down.
export function drawSheet(fr, { id, live, fade = 1, mirror = false, paperC = [.855, .835, .81], edge = [0, 0, 0, 0] }) {
  const st = live?.stroke, fx = st ? { ...st.fx, uS: st.buf } : { ...NOFX, uS: blank }, px = 1 / Math.max(1, Math.hypot(...fr.ay));
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  P.sheet.use({ uBase: [fr.x, fr.y, .16, .16], uAx: [fr.ax[0], fr.ax[1], fr.ay[0], fr.ay[1]], uRes: [W, H], uMap: [MAP.x0, MAP.y0, MAP.w, MAP.h], uK: layer(id), uLive: live ? 1 : 0, uPap: paperC, uInkC: [.13, .105, .17], uChalk: [1, 1, 1], uFade: fade, uMirror: mirror ? 1 : 0, uPxl: px, uEdge: edge, uPaper: paper, uGrain: sheetTexture(), ...fx });
  gl.bindVertexArray(P.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
}

/* ---- what is under the pointer (buffer pixels, y up) ---- */
export function pick(v, x, y, { flowers = true, cards = true } = {}) {
  const r = ray(v, x, y), g = G, qi = Q.conj(g.q), o = Q.rot(qi, V.sub(r.o, g.p)), d = Q.rot(qi, r.d); let best = null, bt = 1e9;
  const tri = (p, a, b, c) => { const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2], hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) return null; const f = 1 / det, sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) return null; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (w < 0 || u + w > 1) return null; const t = f * (e2x * qx + e2y * qy + e2z * qz); return t > 1e-4 ? { t, u, w, front: det > 0 } : null; };
  if (flowers) for (let n = 0; n < NF; n++) if (mesh.on[n]) for (let i = 0; i < mesh.IN; i += 3) { const a = mesh.idx[i] + n * VN, b = mesh.idx[i + 1] + n * VN, c = mesh.idx[i + 2] + n * VN, h = tri(mesh.pos, a * 3, b * 3, c * 3); if (h && h.t < bt) { bt = h.t; const L = mesh.loc, U = mesh.uv, m = 1 - h.u - h.w; best = { kind: 'flower', n, name: FL[n], k: Math.floor((a % VN) / VP), side: h.front ? 0 : 1, loc: [0, 1].map(q => L[a * 2 + q] * m + L[b * 2 + q] * h.u + L[c * 2 + q] * h.w), uv: [0, 1].map(q => U[a * 2 + q] * m + U[b * 2 + q] * h.u + U[c * 2 + q] * h.w) }; } }
  if (cards && card.on) for (let q = 0; q < 4; q++) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) { const A = q * 4 + a, B = q * 4 + b, C = q * 4 + c, h = tri(card.pos, A * 3, B * 3, C * 3); if (h && h.t < bt) { bt = h.t; const m = 1 - h.u - h.w; best = { kind: 'card', side: q < 2 ? 0 : 1, half: q % 2, printed: h.front, uv: [0, 1].map(z => card.uv[A * 2 + z] * m + card.uv[B * 2 + z] * h.u + card.uv[C * 2 + z] * h.w) }; } }
  if (best) { best.t = bt; best.p = V.mad(r.o, r.d, bt); } return best;
}

/* ---- pressing a stroke drawn over the 3D view onto every sheet it touches ---- */
export function sceneDepth(v, o) { // what is visible from here, kept for the whole stroke
  if (!depthT || depthT.w != v.w || depthT.h != v.h) { depthT?.free(); depthT = depthTarget(v.w, v.h); }
  sync(); gl.bindFramebuffer(gl.FRAMEBUFFER, depthT.fbo); gl.viewport(0, 0, v.w, v.h); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
  P.depth.use({ uVP: v.VP, uM: groupM() }); if (o.flowers) drawFlowers(); if (o.card && card.on) drawCard(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
const petalBox = (() => { let o = null; return () => { if (o) return o; o = []; for (let n = 0; n < NF; n++) for (let k = 0; k < 7; k++) { const b = [9, 9, -9, -9]; for (let i = 0; i < VP; i++) { const j = (n * VN + k * VP + i) * 2, u = mesh.uv[j], w = mesh.uv[j + 1]; b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], w); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], w); } o.push(b); } return o; }; })();
let whoT = null; // a quarter-size picture of which sheet is where, checked against the ink
function touchedBy(v, stroke, o, [bx, by, bw, bh], m) {
  const q = Math.max(2, Math.ceil(Math.max(bw, bh) / 400)), w = Math.ceil(bw / q) + 2, h = Math.ceil(bh / q) + 2, x0 = bx - q, y0 = by - q; if (!whoT || whoT.w < w || whoT.h < h) { whoT?.free(); whoT = target(Math.max(w, 404), Math.max(h, 404), 'rgba8', { depth: true, filter: 'nearest' }); }
  const cx = (x0 + w * q / 2) / v.w * 2 - 1, cy = (y0 + h * q / 2) / v.h * 2 - 1, sx = v.w / (w * q), sy = v.h / (h * q), Z = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, -cx * sx, -cy * sy, 0, 1]); gl.bindFramebuffer(gl.FRAMEBUFFER, whoT.fbo); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  P.who.use({ uVP: M.mul(Z, v.VP), uM: m, uCard: -1 }); if (o.flowers) drawFlowers(); if (o.card && card.on) for (let c = 0; c < 4; c++) { P.who.use({ uCard: c }); drawCard(c, 1); } const a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
  gl.disable(gl.DEPTH_TEST); P.ink.use({ uS: stroke.buf, uAt: [x0, y0, q, Math.log2(q)] }); drawFull(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const s = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (b[(y * w + x) * 4]) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = (Y * w + X) * 4; if (a[k]) s.add((a[k] - 1) * 2 + (a[k + 1] > 127 ? 1 : 0)); } return s;
}
const CARD_ON = new Float32Array(7).fill(1); // paint wraps a little way behind a fold (uBias, inches), but only on petals the stroke touched (uHit)
export function bakeTop(v, stroke, o) {
  const box = stroke.rect(); if (box[2] <= 0 || box[3] <= 0) return []; const on = { topF: new Float32Array(7), topB: new Float32Array(7) }, hits = { topF: [], topB: [], topIn: [], topOut: [] }, m = groupM(), put = (id, u) => { const s = SPEC[id], x = clamp(Math.floor(u[0] * s.w) - 3, 0, s.w), y = clamp(Math.floor(u[1] * s.h) - 3, 0, s.h); hits[id].push([x, y, clamp(Math.ceil(u[2] * s.w) + 3, 0, s.w) - x, clamp(Math.ceil(u[3] * s.h) + 3, 0, s.h) - y]); };
  stroke.buf.genMips(); for (const q of touchedBy(v, stroke, o, box, m)) {
    const i = q >> 1, front = q & 1; if (i < 200) { const u = petalBox()[i]; on[front ? 'topF' : 'topB'][Math.floor(i / 7)] += 2 ** (i % 7); front ? put('topF', u) : put('topB', [1 - u[2], u[1], 1 - u[0], u[3]]); continue; } if (!front) continue;
    const c = i - 200, u = [9, 9, -9, -9]; for (let j = c * 4; j < c * 4 + 4; j++) for (const z of [0, 1]) { u[z] = Math.min(u[z], card.uv[j * 2 + z]); u[z + 2] = Math.max(u[z + 2], card.uv[j * 2 + z]); } put(c < 2 ? 'topIn' : 'topOut', u);
  }
  const done = [];
  for (const id in hits) {
    const l0 = hits[id]; if (!l0.length || (stroke.erase && isEmpty(id))) continue; const l = layer(id, true); let e = null, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (const [x, y, w, h] of l0) { e = undo.save(id, x, y, w, h, e); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
    const t = layerCopy(l, x0, y0, x1 - x0, y1 - y0); into(l); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    P.bake.use({ uM: m, uVP: v.VP, uEye: v.eye, uL: t, uDepth: depthT, uSide: id == 'topB' ? -1 : 1, uFlip: id == 'topB' ? 1 : 0, uRes: [v.w, v.h], uLivePPI: stroke.ppi, uBias: .08, uHit: on[id] || CARD_ON, uS: stroke.buf, uPaper: paper, ...stroke.fx });
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [0, 0]]) { P.bake.use({ uOff: [dx * 1.5 / l.w, dy * 1.5 / l.h] }); if (id == 'topF' || id == 'topB') drawFlowers(); else drawCard(id == 'topIn' ? 0 : 2, 2); } // paint runs a hair past every cut edge, so no pale rim is left
    gl.bindVertexArray(null); gl.disable(gl.SCISSOR_TEST); if (!stroke.erase) l.empty = false; changed(id); done.push(e);
  }
  return done;
}

/* ---- pictures for files: smooth-edged snapshot of any view ---- */
export function snapshot(w, h, c, o) {
  const s = caps.samples, f = gl.createFramebuffer(), rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(), out = target(w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
  drawScene(makeView(c, w, h), o, 0, 0, f); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out.fbo); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(rc); gl.deleteRenderbuffer(rd); out.free();
  if (o.clear) for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a && a < 255) { px[i] = px[i] * 255 / a; px[i + 1] = px[i + 1] * 255 / a; px[i + 2] = px[i + 2] * 255 / a; } }
  return toCanvas(px, w, h);
}
export function toCanvas(px, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0); return c; }

/* ---- flat pages for the printer: the same surfaces, no light, no perspective ---- */
function flat(w, h, f) { const t = target(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); f(); gl.bindVertexArray(null); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); t.free(); return toCanvas(px, w, h); }
export function pageFlowers(back, o, ppi = 300) { // colour runs a little past the edge so the printed cut line can trim it cleanly
  const cen = new Float32Array(14); FL.forEach((n, i) => { cen[i * 2] = PLACE[n][0] / SHEET.w + .5; cen[i * 2 + 1] = PLACE[n][1] / SHEET.h + .5; });
  return flat(Math.round(SHEET.w * ppi), Math.round(SHEET.h * ppi), () => { gl.bindVertexArray(fl.page); for (const [k, a] of [[1.03, .03], [1.03, -.03], [1, 0]]) { P.page.use({ uCen: cen, uGrow: [k, Math.cos(a), Math.sin(a)], uBack: back ? 1 : 0, uMapF: layer('petalF'), uMapB: layer('petalB'), uLut: lut, uTopF: layer('topF'), uTopB: layer('topB'), uMap: [MAP.x0, MAP.y0, MAP.w, MAP.h], uMapOn: o.map ?? 1, uTopOn: o.top ?? 1, uGrain: sheetTexture(), uGrainOn: o.grain || 0 }); gl.drawElements(gl.TRIANGLES, mesh.IN * NF, gl.UNSIGNED_INT, 0); } });
}
export function pageCard(o, ppi = 300) { return flat(7 * ppi, 7 * ppi, () => { P.spread.use({ uIn: layer('cardIn'), uOut: layer('cardOut'), uTopIn: layer('topIn'), uTopOut: layer('topOut'), uPapIn: o.paperIn, uPapOut: o.paperOut, uTopOn: o.top ?? 1, uArtOn: o.art ?? 1, uGrain: sheetTexture(), uGrainOn: o.grain || 0 }); gl.bindVertexArray(P.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }); }
