/**
 * Lightweight shared WebGL shader runner replacing the 686 KB Three.js bundle
 * for 2D/grid GLSL scroll shaders, with demand-driven rendering (zero idle rAF)
 * and automatic software-renderer throttling for headless/low-power devices.
 */
export function createShaderCanvas({
  host,
  vertexSource,
  fragmentSource,
  cols = 18,
  rows = 12,
  alpha = true,
  maxDpr = 1.5,
  getInitialUniforms,
}) {
  if (!host || typeof window === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';

  const gl =
    canvas.getContext('webgl', {
      alpha,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    }) ||
    canvas.getContext('experimental-webgl', {
      alpha,
      antialias: true,
      depth: false,
      powerPreference: 'low-power',
    });

  if (!gl) return null;

  let isSoftware = false;
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rendererName)) {
        isSoftware = true;
      }
    }
  } catch {
    // Ignore extension restriction
  }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('[webglShader] compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, vertexSource);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[webglShader] link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  // Build subdivided grid in clip space [-1, 1] with UVs [0, 1]
  const vertices = [];
  const indices = [];
  for (let iy = 0; iy <= rows; iy += 1) {
    const v = iy / rows;
    const y = v * 2 - 1;
    for (let ix = 0; ix <= cols; ix += 1) {
      const u = ix / cols;
      const x = u * 2 - 1;
      vertices.push(x, y, u, v);
    }
  }
  const stride = cols + 1;
  for (let iy = 0; iy < rows; iy += 1) {
    for (let ix = 0; ix < cols; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  const aPosLoc = gl.getAttribLocation(program, 'position');
  const aUvLoc = gl.getAttribLocation(program, 'uv');

  gl.useProgram(program);
  if (aPosLoc >= 0) {
    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 16, 0);
  }
  if (aUvLoc >= 0) {
    gl.enableVertexAttribArray(aUvLoc);
    gl.vertexAttribPointer(aUvLoc, 2, gl.FLOAT, false, 16, 8);
  }

  if (alpha) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  const uniforms = getInitialUniforms ? getInitialUniforms() : {};
  const uniformLocs = {};
  for (const name of Object.keys(uniforms)) {
    uniformLocs[name] = gl.getUniformLocation(program, name);
  }

  let width = 1;
  let height = 1;
  const resize = (w, h) => {
    const dpr = isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr);
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  host.innerHTML = '';
  host.appendChild(canvas);
  resize(host.clientWidth || window.innerWidth || 1200, host.clientHeight || window.innerHeight || 720);

  let disposed = false;
  let rafId = null;
  let lastRenderAt = 0;

  const drawNow = () => {
    if (disposed) return;
    lastRenderAt = performance.now();
    gl.useProgram(program);
    if (alpha) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    for (const [name, val] of Object.entries(uniforms)) {
      const loc = uniformLocs[name];
      if (!loc) continue;
      if (Array.isArray(val)) {
        if (val.length === 2) gl.uniform2f(loc, val[0], val[1]);
      } else {
        gl.uniform1f(loc, val);
      }
    }
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };

  const scheduleDraw = () => {
    if (disposed || rafId) return;
    if (isSoftware && performance.now() - lastRenderAt < 120) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      drawNow();
    });
  };

  drawNow();

  return {
    uniforms,
    isSoftware,
    resize,
    drawNow,
    scheduleDraw,
    dispose() {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (canvas.parentNode === host) host.removeChild(canvas);
    },
  };
}
