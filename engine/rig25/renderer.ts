// WebGL2 renderer for the 2.5D rig (clean-room, MIT).
// Each part is a textured grid mesh whose vertices are moved on the CPU every frame (deform.ts).
// Masks: eye whites and the open mouth write their alpha into channels of an offscreen mask texture;
// irises, highlights, teeth and tongue multiply by that channel, so they never leave the eye or mouth
// and get covered smoothly (anti-aliased) when the eye closes.
import type {MaskChannel, Rig, RigPart} from './types';

const VS = `#version 300 es
in vec2 aPos; in vec2 aUV;
uniform vec4 uCam;   // centre x, centre y, scale
uniform vec2 uRes;
out vec2 vUV;
void main() {
  vec2 sp = (aPos - uCam.xy) * uCam.z + uRes * 0.5;
  gl_Position = vec4(sp.x / uRes.x * 2.0 - 1.0, 1.0 - sp.y / uRes.y * 2.0, 0.0, 1.0);
  vUV = aUV;
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform sampler2D uMask;
uniform vec4 uSel; uniform float uClip; uniform float uAlpha; uniform vec2 uRes;
in vec2 vUV; out vec4 o;
void main() {
  vec4 c = texture(uTex, vUV) * uAlpha;            // textures are premultiplied
  if (uClip > 0.5) c *= dot(texture(uMask, gl_FragCoord.xy / uRes), uSel);
  o = c;
}`;

const FS_MASK = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uAlpha;
in vec2 vUV; out vec4 o;
void main() { o = vec4(texture(uTex, vUV).a * uAlpha); }`;

const SEL: Record<MaskChannel, [number, number, number, number]> = {
  R: [1, 0, 0, 0], G: [0, 1, 0, 0], B: [0, 0, 1, 0], A: [0, 0, 0, 1],
};

type Mesh = {part: RigPart; vao: WebGLVertexArrayObject; pos: WebGLBuffer; count: number; rest: Float32Array; cur: Float32Array; tex: WebGLTexture};

const compile = (gl: WebGL2RenderingContext, vs: string, fs: string) => {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('rig25 shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.bindAttribLocation(p, 1, 'aUV');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('rig25 link: ' + gl.getProgramInfoLog(p));
  return p;
};

export class RigRenderer {
  gl: WebGL2RenderingContext;
  meshes: Mesh[] = [];
  prog: WebGLProgram;
  progMask: WebGLProgram;
  maskTex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;

  constructor(canvas: HTMLCanvasElement, rig: Rig, images: Record<string, HTMLImageElement>) {
    const gl = canvas.getContext('webgl2', {premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: true});
    if (!gl) throw new Error('rig25: WebGL2 not available');
    this.gl = gl;
    this.w = canvas.width;
    this.h = canvas.height;
    this.prog = compile(gl, VS, FS);
    this.progMask = compile(gl, VS, FS_MASK);

    const texCache = new Map<string, WebGLTexture>();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const part of rig.parts) {
      let tex = texCache.get(part.src);
      if (!tex) {
        tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[part.src]);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        texCache.set(part.src, tex);
      }
      const [cols, rows] = part.mesh;
      const [bx, by, bw, bh] = part.bounds;
      const rest = new Float32Array((cols + 1) * (rows + 1) * 2);
      const uv = new Float32Array(rest.length);
      for (let j = 0, k = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++, k += 2) {
          uv[k] = i / cols;
          uv[k + 1] = j / rows;
          rest[k] = bx + uv[k] * bw;
          rest[k + 1] = by + uv[k + 1] * bh;
        }
      const idx: number[] = [];
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const pos = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, rest, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ub = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, ub);
      gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      this.meshes.push({part, vao, pos, count: idx.length, rest, cur: new Float32Array(rest.length), tex});
    }

    this.maskTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // deform(part, rest, out) fills `out`; alpha(part) gives its opacity this frame
  draw(cam: [number, number, number], deform: (part: RigPart, rest: Float32Array, out: Float32Array) => void, alpha: (part: RigPart) => number) {
    const gl = this.gl;
    const alphas = this.meshes.map((m) => alpha(m.part));
    this.meshes.forEach((m, k) => {
      if (alphas[k] <= 0.002) return;
      deform(m.part, m.rest, m.cur);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.cur);
    });
    gl.enable(gl.BLEND);
    gl.viewport(0, 0, this.w, this.h);

    // pass 1: masks (unbind the mask texture first, so it is never read while being drawn)
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.progMask);
    this.setCommon(this.progMask, cam);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.meshes.forEach((m, k) => {
      if (!m.part.mask || alphas[k] <= 0.002) return;
      const s = SEL[m.part.mask];
      gl.colorMask(!!s[0], !!s[1], !!s[2], !!s[3]);
      this.drawMesh(this.progMask, m, alphas[k]);
    });
    gl.colorMask(true, true, true, true);

    // pass 2: picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    this.setCommon(this.prog, cam);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uMask'), 1);
    const uSel = gl.getUniformLocation(this.prog, 'uSel');
    const uClip = gl.getUniformLocation(this.prog, 'uClip');
    this.meshes.forEach((m, k) => {
      if (alphas[k] <= 0.002) return;
      gl.uniform4fv(uSel, m.part.clip ? SEL[m.part.clip] : [0, 0, 0, 0]);
      gl.uniform1f(uClip, m.part.clip ? 1 : 0);
      this.drawMesh(this.prog, m, alphas[k]);
    });
    gl.activeTexture(gl.TEXTURE0);
  }

  private setCommon(prog: WebGLProgram, cam: [number, number, number]) {
    const gl = this.gl;
    gl.uniform4f(gl.getUniformLocation(prog, 'uCam'), cam[0], cam[1], cam[2], 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'uRes'), this.w, this.h);
    gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
  }

  private drawMesh(prog: WebGLProgram, m: Mesh, a: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, m.tex);
    gl.uniform1f(gl.getUniformLocation(prog, 'uAlpha'), a);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }
}
