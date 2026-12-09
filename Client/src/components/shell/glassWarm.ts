// The first time a computer draws the glass, its graphics driver needs a few seconds to prepare the program, and asking
// for it directly froze the page for that long. This prepares an identical one in the background first; the browser keeps
// it, so the library's own request is then answered at once. (Later visits are quick anyway.)

import { FRAGMENT, VERTEX } from './glassShaders';

declare global { interface Window { __glassWarm?: Promise<void> } }

export function warmGlass(): Promise<void> {
  // started from <head> by public/assets/glasswarm.js, long before this code ran
  if (window.__glassWarm) return window.__glassWarm;
  const gl = document.createElement('canvas').getContext('webgl2');
  const parallel = gl?.getExtension('KHR_parallel_shader_compile');
  const program = gl?.createProgram();
  if (!gl || !parallel || !program) return Promise.resolve();
  // (software graphics compile on the main thread anyway: a second copy only doubles the wait)
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))) return Promise.resolve();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return Promise.resolve();
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return new Promise((resolve) => {
    const started = performance.now();
    const look = () => {
      // asking whether it is finished does not wait for it
      if (!gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) && performance.now() - started < 20000) { setTimeout(look, 8); return; }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      resolve();
    };
    look();
  });
}
