// Thin WebGL2 layer: programs with typed uniform setters, textures, render targets.
export let gl = null, caps = {};
export function initGL(canvas) {
  gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  caps.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  caps.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  caps.maxAniso = caps.aniso ? Math.min(8, gl.getParameter(caps.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  caps.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  caps.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
  if (caps.half) { // make sure we can really draw into it
    const t = target(4, 4, 'rg16f'); caps.half = t.ok; t.free();
  }
  return gl;
}
const FMT = {
  rgba8: () => [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, 4], rg16f: () => [gl.RG16F, gl.RG, gl.HALF_FLOAT, 4], rg8: () => [gl.RG8, gl.RG, gl.UNSIGNED_BYTE, 2],
  r8: () => [gl.R8, gl.RED, gl.UNSIGNED_BYTE, 1], rgba16f: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, 8],
  depth: () => [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, 4],
};
export function texture(w, h, { fmt = 'rgba8', mips = false, wrap = 'clamp', filter = 'linear', data = null, aniso = false, compare = false } = {}) {
  const [i, f, t] = FMT[fmt](), tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, i, w, h);
  const F = filter == 'linear' ? gl.LINEAR : gl.NEAREST, W = wrap == 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, F);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, W); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, W);
  if (compare) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (aniso && caps.aniso) gl.texParameterf(gl.TEXTURE_2D, caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, caps.maxAniso);
  const o = {
    tex, w, h, fmt, mips, levels,
    upload(src, x = 0, y = 0, ww = w, hh = h) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      if (ArrayBuffer.isView(src)) gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, ww, hh, f, t, src); else gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, f, t, src);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    },
    genMips() { if (mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); } },
    free() { gl.deleteTexture(tex); if (o.fbo) gl.deleteFramebuffer(o.fbo); if (o.depth) o.depth.free(); },
  };
  if (data) o.upload(data);
  return o;
}
export function target(w, h, fmt = 'rgba8', opt = {}) {
  const o = texture(w, h, { ...opt, fmt }); o.fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0);
  if (opt.depth) { o.depth = texture(w, h, { fmt: 'depth', filter: 'nearest' }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.depth.tex, 0); }
  o.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) == gl.FRAMEBUFFER_COMPLETE;
  if (o.ok) { gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | (opt.depth ? gl.DEPTH_BUFFER_BIT : 0)); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return o;
}
export function depthTarget(w, h, compare = false) { // depth only, for shadows and visibility
  const o = texture(w, h, { fmt: 'depth', filter: compare ? 'linear' : 'nearest', compare }); o.fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.tex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return o;
}
export function program(vs, fs, attribs = []) {
  const P = gl.createProgram(), H = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n';
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, H + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) { const log = gl.getShaderInfoLog(o); console.error(log + '\n' + (H + s).split('\n').map((l, i) => (i + 1) + ' ' + l).join('\n')); throw new Error('shader: ' + log); }
    gl.attachShader(P, o);
  }
  attribs.forEach((a, i) => gl.bindAttribLocation(P, i, a)); gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(P));
  const U = {}; let unit = 0; const n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS) || 0;
  gl.useProgram(P);
  for (let i = 0; i < n; i++) {
    const { name, type, size } = gl.getActiveUniform(P, i), key = name.replace(/\[0\]$/, ''), l = gl.getUniformLocation(P, name);
    if (type == gl.SAMPLER_2D || type == gl.SAMPLER_2D_SHADOW || type == gl.SAMPLER_2D_ARRAY) {
      const u = unit++; gl.uniform1i(l, u); const T = type == gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      U[key] = v => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(T, v.tex || v); };
    } else U[key] = {
      [gl.FLOAT]: v => size > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v), [gl.FLOAT_VEC2]: v => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: v => gl.uniform3fv(l, v), [gl.FLOAT_VEC4]: v => gl.uniform4fv(l, v),
      [gl.INT]: v => gl.uniform1i(l, v), [gl.BOOL]: v => gl.uniform1i(l, v), [gl.INT_VEC2]: v => gl.uniform2iv(l, v), [gl.FLOAT_MAT4]: v => gl.uniformMatrix4fv(l, false, v), [gl.FLOAT_MAT3]: v => gl.uniformMatrix3fv(l, false, v),
    }[type];
  }
  return { P, U, use(o) { gl.useProgram(P); if (o) this.set(o); return this; }, set(o) { for (const k in o) { const f = U[k]; if (f && o[k] != null) f(o[k]); } return this; } };
}
let triVAO = null;
export const FULL_VS = 'out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
export function drawFull() { triVAO ||= gl.createVertexArray(); gl.bindVertexArray(triVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }
export function into(t, x = 0, y = 0, w = t.w, h = t.h) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(x, y, w, h); }
export function vao(list, index) { // list: [buffer, size, stride, offset, divisor]
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  list.forEach((a, i) => { if (!a) return; const [b, size, stride = 0, off = 0, div = 0] = a; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, off); if (div) gl.vertexAttribDivisor(i, div); });
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); return v;
}
export function buffer(data, dyn = false, kind) { const b = gl.createBuffer(), k = kind || gl.ARRAY_BUFFER; gl.bindVertexArray(null); gl.bindBuffer(k, b); gl.bufferData(k, data, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b; }
export function lost() { triVAO = null; }

export function fromCanvas(c) { // a drawn picture as a texture, right way up
  const t = texture(c.width, c.height, { mips: true, aniso: true }); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); return t;
}
