// Copies the Liquid Glass library's two shader programs, so the browser can prepare them in the background before the
// library asks. Writes:
//   src/components/shell/glassShaders.ts    for src/components/shell/glassWarm.ts (the fallback)
//   public/assets/glasswarm.js              an early script, loaded from <head>, so the graphics card starts on it while the
//                                           page is still being read
// Runs before dev and build, so the copies always match the library, whose files are never edited.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const engine = fs.readFileSync(path.join(root, 'src/components/liquid-glass/engine.ts'), 'utf8').replace(/\r\n/g, '\n');
const literal = (name) => {
  const found = engine.match(new RegExp(`\\nconst ${name} = (\`#version 300 es\\n[^\`]*\`)\\n`));
  if (!found || found[1].includes('${')) throw new Error(`glass-shaders: ${name} not found as plain text in engine.ts`);
  return found[1];
};
const write = (file, text) => {
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text) fs.writeFileSync(file, text);
};

write(path.join(root, 'src/components/shell/glassShaders.ts'), `// Written by scripts/glass-shaders.mjs from components/liquid-glass/engine.ts (MIT). Do not edit.
export const VERTEX = ${literal('VERTEX')};
export const FRAGMENT = ${literal('FRAGMENT')};
`);

write(path.join(root, 'public/assets/glasswarm.js'), `// Written by scripts/glass-shaders.mjs. Do not edit.
(function () {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var gl = document.createElement('canvas').getContext('webgl2');
  var parallel = gl && gl.getExtension('KHR_parallel_shader_compile');
  var program = gl && gl.createProgram();
  if (!gl || !parallel || !program) return;
  // Software graphics (no graphics card: a test machine, a virtual machine) compile on the main thread anyway, so preparing a
  // second copy only doubles the wait
  var info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))) { window.__glassWarm = Promise.resolve(); return; }
  var sources = [[gl.VERTEX_SHADER, ${literal('VERTEX')}], [gl.FRAGMENT_SHADER, ${literal('FRAGMENT')}]];
  for (var i = 0; i < 2; i++) {
    var shader = gl.createShader(sources[i][0]);
    gl.shaderSource(shader, sources[i][1]);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  window.__glassWarm = new Promise(function (resolve) {
    var started = performance.now();
    (function look() {
      if (!gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) && performance.now() - started < 20000) { setTimeout(look, 8); return; }
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      resolve();
    })();
  });
})();
`);
