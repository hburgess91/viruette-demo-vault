// Minimal WebGL2 renderer for the visualizer: nearest-neighbour textures, a single sprite
// batcher, full-screen shader passes and render targets. Everything is drawn into a
// low-resolution scene target and upscaled by the post chain in engine.js.

const VS_BATCH = `#version 300 es
in vec2 a_pos; in vec2 a_uv; in vec4 a_col; in vec2 a_mode;
uniform vec2 u_res;
out vec2 v_uv; out vec4 v_col; out vec2 v_mode;
void main(){ v_uv=a_uv; v_col=a_col; v_mode=a_mode;
  vec2 p = a_pos / u_res * 2.0 - 1.0; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
// mode.x = additive amount, mode.y = solid-colour amount (silhouette / flash)
const FS_BATCH = `#version 300 es
precision mediump float;
in vec2 v_uv; in vec4 v_col; in vec2 v_mode;
uniform sampler2D u_tex; out vec4 o;
void main(){ vec4 t = texture(u_tex, v_uv);
  vec3 c = mix(t.rgb * v_col.rgb, v_col.rgb, v_mode.y);
  float a = t.a * v_col.a;
  o = vec4(c * a, a * (1.0 - v_mode.x)); }`;
export const VS_QUAD = `#version 300 es
in vec2 a_pos; out vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FLOATS_PER_VERT = 10, MAX_QUADS = 2048;
const WHITE = [1, 1, 1];

export class GL {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.canvas = canvas;
    this.programs = new Map(); this.textures = new Set(); this.targets = new Set();
    this.batchProg = this._compile(VS_BATCH, FS_BATCH);
    this.verts = new Float32Array(MAX_QUADS * 6 * FLOATS_PER_VERT);
    this.n = 0; this.curTex = null; this.res = [1, 1];
    this.vbo = gl.createBuffer(); this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_VERT * 4; let off = 0;
    for (const [name, size] of [['a_pos', 2], ['a_uv', 2], ['a_col', 4], ['a_mode', 2]]) {
      const loc = gl.getAttribLocation(this.batchProg.p, name);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); off += size * 4;
    }
    this.quadVao = gl.createVertexArray(); this.quadVbo = gl.createBuffer();
    gl.bindVertexArray(this.quadVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.white = this.texture({ w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) });
    this.drawCalls = 0;
  }

  _compile(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a_pos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ''); u[name] = { loc: gl.getUniformLocation(p, info.name), type: info.type, size: info.size }; }
    return { p, u };
  }

  /** Full-screen fragment program (cached by key). */
  program(key, fs) {
    let pr = this.programs.get(key);
    if (!pr) { pr = this._compile(VS_QUAD, fs); this.programs.set(key, pr); }
    return pr;
  }

  texture(src, { repeat = false, linear = false } = {}) {
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    let w, h;
    if (src.data) { w = src.w; h = src.h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data); }
    else { w = src.width; h = src.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    const f = linear ? gl.LINEAR : gl.NEAREST, wr = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    const t = { tex, w, h }; this.textures.add(t); return t;
  }
  freeTexture(t) { if (t && this.textures.delete(t)) this.gl.deleteTexture(t.tex); }

  target(w, h, { linear = false } = {}) {
    const gl = this.gl, tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const t = { tex, fbo, w, h }; this.targets.add(t); return t;
  }
  freeTarget(t) { if (t && this.targets.delete(t)) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fbo); } }

  /** Bind a render target (null = screen) and set the logical resolution for the batcher. */
  bind(target, clear) {
    this.flush();
    const gl = this.gl; this._target = target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    const w = target ? target.w : gl.drawingBufferWidth, h = target ? target.h : gl.drawingBufferHeight;
    gl.viewport(0, 0, w, h); this.res = [w, h]; this.flipY = !target;
    if (clear) { gl.clearColor(clear[0], clear[1], clear[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  }

  flush() {
    if (!this.n) return;
    const gl = this.gl;
    gl.useProgram(this.batchProg.p);
    gl.uniform2f(this.batchProg.u.u_res.loc, this.res[0], this.res[1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.curTex.tex);
    gl.uniform1i(this.batchProg.u.u_tex.loc, 0);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts.subarray(0, this.n * 6 * FLOATS_PER_VERT));
    gl.drawArrays(gl.TRIANGLES, 0, this.n * 6);
    this.n = 0; this.drawCalls++;
  }

  /**
   * Draw a region of a texture. Coordinates are logical pixels, y down.
   * o: { tint:[r,g,b], a, add, solid, rot (radians), ox, oy (pivot, 0..1 of dest), flipX, flipY }
   */
  sprite(t, sx, sy, sw, sh, dx, dy, dw, dh, o) {
    if (this.curTex !== t || this.n >= MAX_QUADS) { this.flush(); this.curTex = t; }
    const tint = (o && o.tint) || WHITE, a = o && o.a != null ? o.a : 1, add = (o && o.add) || 0, solid = (o && o.solid) || 0;
    if (a <= 0.003) return;
    let u0 = sx / t.w, v0 = sy / t.h, u1 = (sx + sw) / t.w, v1 = (sy + sh) / t.h;
    if (o && o.flipX) { const q = u0; u0 = u1; u1 = q; }
    if (o && o.flipY) { const q = v0; v0 = v1; v1 = q; }
    let x0 = dx, y0 = dy, x1 = dx + dw, y1 = dy, x2 = dx, y2 = dy + dh, x3 = dx + dw, y3 = dy + dh;
    if (o && o.rot) {
      const px = dx + dw * (o.ox != null ? o.ox : 0.5), py = dy + dh * (o.oy != null ? o.oy : 0.5), c = Math.cos(o.rot), s = Math.sin(o.rot);
      const r = (x, y) => [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c];
      [x0, y0] = r(x0, y0); [x1, y1] = r(x1, y1); [x2, y2] = r(x2, y2); [x3, y3] = r(x3, y3);
    }
    const v = this.verts; let i = this.n * 6 * FLOATS_PER_VERT;
    const put = (x, y, u, w) => { v[i++] = x; v[i++] = y; v[i++] = u; v[i++] = w; v[i++] = tint[0]; v[i++] = tint[1]; v[i++] = tint[2]; v[i++] = a; v[i++] = add; v[i++] = solid; };
    put(x0, y0, u0, v0); put(x1, y1, u1, v0); put(x2, y2, u0, v1);
    put(x2, y2, u0, v1); put(x1, y1, u1, v0); put(x3, y3, u1, v1);
    this.n++;
  }
  /** Whole texture at integer position. */
  image(t, dx, dy, o) { this.sprite(t, 0, 0, t.w, t.h, Math.round(dx), Math.round(dy), t.w, t.h, o); }
  rect(x, y, w, h, color, a = 1, add = 0) { this.sprite(this.white, 0, 0, 1, 1, x, y, w, h, { tint: color, a, add }); }

  /** Run a full-screen fragment program into `target` (null = screen). `uniforms`: name -> number | array | texture. */
  pass(prog, target, uniforms) {
    this.flush();
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : gl.drawingBufferWidth, target ? target.h : gl.drawingBufferHeight);
    gl.useProgram(prog.p); gl.disable(gl.BLEND);
    let unit = 0;
    for (const name in uniforms) {
      const u = prog.u[name]; if (!u) continue; const val = uniforms[name];
      if (val && val.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, val.tex); gl.uniform1i(u.loc, unit++); }
      else if (typeof val === 'number') { if (u.type === gl.INT || u.type === gl.BOOL) gl.uniform1i(u.loc, val); else gl.uniform1f(u.loc, val); }
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, val);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, val);
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, val);
      else gl.uniform1fv(u.loc, val);
    }
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND); gl.bindVertexArray(null); this.drawCalls++;
    // restore the batcher's target
    const b = this._target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, b ? b.fbo : null);
    gl.viewport(0, 0, b ? b.w : gl.drawingBufferWidth, b ? b.h : gl.drawingBufferHeight);
  }

  dispose() {
    for (const t of [...this.textures]) this.freeTexture(t);
    for (const t of [...this.targets]) this.freeTarget(t);
    const ext = this.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
  }
}

export function loadImage(url) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error('image failed: ' + url)); im.src = url; });
}
