// One full-screen WebGL2 fragment shader, drawn at any requested time. Browser code with no dependency and no network access.
// The still renderer uses it, and a film or web page can copy it: the same source at the same time and size gives the same picture.
//
//   const host = createShaderHost(canvas, fragmentSource, { uniforms: { uLightMode: 0 } });
//   host.draw(seconds, width, height);
//
// Two source forms are accepted:
//   - Shadertoy form: `void mainImage(out vec4, in vec2)` with no `#version` line. The Shadertoy uniforms and `main` are added.
//   - A complete `#version 300 es` fragment, as GLSL Studies ships: `uResolution`, `uTime` or the Shadertoy names are set when active.
// A shader that samples a texture or another pass is refused: this host draws one pass with no inputs.
(function (root) {
  const SHADERTOY_PRELUDE = [
    '#version 300 es',
    'precision highp float;',
    'precision highp int;',
    'uniform vec3 iResolution;',
    'uniform float iTime;',
    'uniform float iTimeDelta;',
    'uniform float iFrameRate;',
    'uniform int iFrame;',
    'uniform vec4 iMouse;',
    'uniform vec4 iDate;',
    'out vec4 hostFragColor;',
    '',
  ].join('\n');
  const SHADERTOY_MAIN = '\nvoid main() { mainImage(hostFragColor, gl_FragCoord.xy); hostFragColor.a = 1.0; }\n';
  const VERTEX = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }';

  function stripComments(source) {
    // Every character keeps its place and every line break stays, so a position in the result is a position in the source.
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, comment => comment.replace(/[^\n]/g, ' '));
  }

  /** The complete fragment for a source, and the number of lines added in front of it (to correct line numbers in compiler messages). */
  function completeFragment(source) {
    const code = stripComments(source);
    if (/^\s*#version/.test(code)) {
      if (!/^\s*#version\s+300\s+es/.test(code)) throw new Error('Only "#version 300 es" fragments are supported.');
      const start = code.indexOf('#version'); // GLSL wants this line first, so leading comments are cut and counted.
      return { form: 'webgl2', source: source.slice(start), addedLines: 1 - source.slice(0, start).split('\n').length };
    }
    if (!/\bmainImage\s*\(/.test(code)) throw new Error('No "mainImage" function and no "#version 300 es" line: this is not a complete shader.');
    if (/\biChannel\d|\biChannelResolution|\biChannelTime/.test(code)) {
      throw new Error('The shader reads an iChannel input (a texture or another pass). This host draws one pass with no inputs.');
    }
    return { form: 'shadertoy', source: SHADERTOY_PRELUDE + source + SHADERTOY_MAIN, addedLines: SHADERTOY_PRELUDE.split('\n').length - 1 };
  }

  function compile(gl, type, source, addedLines) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const log = (gl.getShaderInfoLog(shader) || 'no compiler message').replace(/\b(ERROR|WARNING): (\d+):(\d+)/g, (_, kind, file, line) => `${kind}: line ${Math.max(1, Number(line) - addedLines)}`);
    throw new Error(`The shader did not compile.\n${log.trim()}`);
  }

  function setUniform(gl, uniform, value, name) {
    const list = Array.isArray(value) ? value : [value];
    const sizes = new Map([[gl.FLOAT, 1], [gl.FLOAT_VEC2, 2], [gl.FLOAT_VEC3, 3], [gl.FLOAT_VEC4, 4], [gl.INT, 1], [gl.BOOL, 1], [gl.UNSIGNED_INT, 1]]);
    const size = sizes.get(uniform.type);
    if (!size) throw new Error(`Uniform ${name} has a type this host does not set.`);
    if (list.length !== size || list.some(v => typeof v !== 'number' || !Number.isFinite(v))) throw new Error(`Uniform ${name} needs ${size} number(s).`);
    if (uniform.type === gl.INT || uniform.type === gl.BOOL) gl.uniform1i(uniform.location, list[0]);
    else if (uniform.type === gl.UNSIGNED_INT) gl.uniform1ui(uniform.location, list[0]);
    else gl[`uniform${size}fv`](uniform.location, list);
  }

  function createShaderHost(canvas, fragmentSource, options = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
    if (!gl) throw new Error('This browser gives no WebGL2 context.');
    const fragment = completeFragment(fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX, 0));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment.source, fragment.addedLines));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`The shader did not link.\n${gl.getProgramInfoLog(program) || 'no linker message'}`);
    gl.useProgram(program);
    const samplers = new Set(Object.getOwnPropertyNames(WebGL2RenderingContext).filter(name => /SAMPLER_(2D|3D|CUBE)/.test(name)).map(name => gl[name]));
    const active = new Map();
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
      const { name, type } = gl.getActiveUniform(program, i);
      if (samplers.has(type)) {
        throw new Error(`The shader samples ${name}. This host draws one pass with no inputs.`);
      }
      active.set(name, { type, location: gl.getUniformLocation(program, name) });
    }
    const custom = options.uniforms || {};
    for (const name of Object.keys(custom)) if (!active.has(name)) throw new Error(`The shader has no active uniform ${name}.`);
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const builtIn = new Set(['uResolution', 'uTime', 'iResolution', 'iTime', 'iTimeDelta', 'iFrameRate', 'iFrame', 'iMouse', 'iDate']);

    return {
      form: fragment.form,
      renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'not reported',
      /** Active uniforms nobody set: they stay 0, which is the author's default only when the source says so. */
      unsetUniforms: [...active.keys()].filter(name => !builtIn.has(name) && !(name in custom)),
      /** Draw one time. `tile` draws in squares, so one slow frame does not hold the graphics card for seconds. */
      draw(seconds, width, height, tile = 0) {
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        const fps = options.fps || 60;
        const values = {
          uResolution: [width, height], uTime: seconds,
          iResolution: [width, height, 1], iTime: seconds, iTimeDelta: 1 / fps, iFrameRate: fps, iFrame: Math.round(seconds * fps),
          iMouse: [0, 0, 0, 0], iDate: [0, 0, 0, 0],
          ...custom,
        };
        for (const [name, value] of Object.entries(values)) if (active.has(name)) setUniform(gl, active.get(name), value, name);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT); // A shader may discard: without this the last picture would show through.
        const pixel = new Uint8Array(4);
        if (tile > 0) gl.enable(gl.SCISSOR_TEST);
        for (let y = 0; y < height; y += tile || height) {
          for (let x = 0; x < width; x += tile || width) {
            if (tile > 0) gl.scissor(x, y, Math.min(tile, width - x), Math.min(tile, height - y));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            if (tile > 0) gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // Waits for the tile, so the work cannot pile up.
          }
        }
        if (tile > 0) gl.disable(gl.SCISSOR_TEST);
        if (gl.isContextLost()) throw new Error('The graphics context was lost, often because the shader is too heavy for this size. Lower its quality setting or the size.');
        const error = gl.getError();
        if (error) throw new Error(`WebGL error ${error}.`);
      },
    };
  }

  root.createShaderHost = createShaderHost;
  root.completeFragment = completeFragment;
})(globalThis);
