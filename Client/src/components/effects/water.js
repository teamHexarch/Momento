/* The water (design language 2.0, PDF p. 8): clear water seen from above. Caustic filaments on the floor, a swell
   that moves the whole pattern, shallows under the left half (where pages put their text), and a sun (Shore) or moon
   (Moonlight) top right with a glittering path below it. Ported from the developer kit's bg.js; its colours are
   SKINS.final.bg from skins.js. Used by the inner pages (pageEffects.js) and Home (page-scripts/home.js), which keep
   their own pipeline: the small buffer, ~30 draws a second, pausing while scrolling or hidden, the fade-in once drawn,
   stillness under Reduce Motion, and the easing between the two palettes.

   const u = waterUniforms(gl, prog);   // after linking a program made from WATER_FRAG
   setWater(gl, u, a, b);               // a: the water and floor's theme mix (0 Shore, 1 Moonlight); b: the light's
   gl.uniform1f(u.t, WATER_T0 + t)      // time: the pipelines advance it at 0.6x real time, like the demo */
/* eslint-disable */
export const WATER_T0 = 20;
export const WATER_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform vec2 res; uniform float t;
  uniform vec3 cPaper, cTray, cLight, cLeakA, cLeakB;
  uniform float leakA, leakB, causticAmt, moon;
  // Stable hash (no sin), so the noise doesn't break into blocks at lower precision
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
  float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec2(3.1,7.7); a*=.5; } return s; }
  // The surface: wave trains crossing at different angles, lengths and speeds. Its slope bends the light; where the
  // bent light folds, it piles up into bright lines
  void waves(vec2 p, float tt, out vec2 g, out vec3 H){
    g = vec2(0.); H = vec3(0.);
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float ang = fi * 2.399 + .35;
      float k = 26. + fi * 6.5 + 5. * sin(fi * 1.7);
      vec2 d = vec2(cos(ang), sin(ang));
      float a = .055 / (k * k) * (1. + .5 * sin(fi * 3.1));
      float w = sqrt(9.8 * k) * .075;
      float ph = dot(d, p) * k - w * tt + fi * 1.9;
      float s = sin(ph), c = cos(ph);
      g += a * k * c * d;
      H += -a * k * k * s * vec3(d.x * d.x, d.y * d.y, d.x * d.y);
    }
  }
  // Caustic filaments: the coordinates are bent by the waves several times over (each pass bends the last); light
  // gathers where the bent field crosses zero: smooth, branching lines that brighten where they meet
  float causticLines(vec2 p, float tt, float sharp){
    vec2 i = p; float c = 0.;
    for (int n = 0; n < 4; n++) {
      float fn = float(n);
      float s = tt * (.32 + fn * .07);
      i = p + .85 * vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
      float v = sin(i.x + s) * cos(i.y - s * .8);
      c += exp(-abs(v) * sharp);
    }
    return c / 4.;
  }
  void main(){
    vec2 uv = gl_FragCoord.xy/res; float asp = res.x/res.y;
    vec2 q = vec2(uv.x*asp, uv.y);
    vec2 p = q * 1.25 + (vec2(fbm(q * 1.3 + t * .02), fbm(q * 1.3 + 7.7 - t * .018)) - .5) * .35;
    vec2 g; vec3 H; waves(p, t, g, H);
    // Caustics on the floor, with a touch of dispersion: red, green and blue focus a hair apart
    vec2 cp = q * 6.4 + (vec2(fbm(q * 1.1 + t * .015), fbm(q * 1.1 + 5.3 - t * .012)) - .5) * 1.4;
    vec3 caus = vec3(causticLines(cp * 1.006, t, 9.), causticLines(cp, t, 9.5), causticLines(cp * .994, t, 10.));
    caus = pow(caus, vec3(2.6)) * 1.7;
    caus = caus / (1. + caus * .9);
    caus *= .55 + .45 * smoothstep(.3, .7, fbm(q * 1.6 + vec2(t * .02, -t * .015) + 9.));
    // The floor: shallows at the edges, deeper toward the middle, gently mottled
    float depthTint = smoothstep(.0, 1.1, length((uv - .5) * vec2(asp, 1.) * 1.1));
    float mott = fbm(q * 6. + 3.) * .5 + fbm(q * 22.) * .5;
    vec3 col = mix(cTray, cPaper, depthTint * .8 + .2) * (.965 + mott * .07);
    col += cLight * caus * causticAmt * 1.15;
    float sheen = dot(g, normalize(vec2(-.6, .8)));
    col *= 1. + sheen * 1.6;
    // The sun or moon, top right, and a soft light low on the left
    vec2 la = vec2(asp*(.92 + .08*sin(t*.07)), .95 + .1*sin(t*.05+1.));
    vec2 lb = vec2(asp*(.05 + .07*cos(t*.06)), .08 + .12*sin(t*.045));
    float wob = fbm(q*1.5 + t*.03)*.35;
    float sc = clamp(asp, .55, 1.);
    float ga = exp(-pow(length(q-la)/((.62+wob*.4)*sc), 2.));
    float gb = exp(-pow(length(q-lb)/((.55+wob*.3)*sc), 2.));
    col = mix(col, cLeakA, ga*leakA);
    col = mix(col, cLeakB, gb*leakB);
    // Glints: where a ripple faces the low sun or moon it flashes, gathered into a path under the light
    if (moon > 0.) {
      float path = exp(-pow((q.x - la.x + .08 * sc + (1. - uv.y) * .1 * sc) / ((.1 + (1. - uv.y) * .16) * sc * sc), 2.)) * smoothstep(-.2, 1., uv.y);
      vec3 n = normalize(vec3(-g * 30., 1.));
      vec3 r = reflect(vec3(0., 0., -1.), n);
      vec3 L = normalize(vec3(.25, .9, .35));
      float spec = pow(max(dot(r, L), 0.), 24.) * (.4 + 1.2 * caus.g);
      col += moon * cLeakA * path * (spec * 2.2 * sc + .05);
    }
    // About one colour step of noise stops the smooth water from banding
    col += (hash(gl_FragCoord.xy + fract(t)) - .5) / 220.;
    gl_FragColor = vec4(col, 1.);
  }`;

// SKINS.final.bg (skins.js): Shore by day, Moonlight by night
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const PAL = {
  light: { cPaper: '#DCEBE2', cTray: '#9ED2CB', cLight: '#FFF4DA', cLeakA: '#FF9B45', cLeakB: '#EBD6AE', leakA: .55, leakB: .6, causticAmt: .72, moon: .8 },
  dark: { cPaper: '#0B2430', cTray: '#020A0F', cLight: '#8FB4C2', cLeakA: '#EAF2FF', cLeakB: '#03121A', leakA: .22, leakB: .6, causticAmt: .8, moon: 1 },
};
const RGB = { light: {}, dark: {} };
for (const m of ['light', 'dark']) for (const k of ['cPaper', 'cTray', 'cLight', 'cLeakA', 'cLeakB']) RGB[m][k] = hex(PAL[m][k]);
// The water and its floor change with `a`; the light (sun to moon, its glints) with `b`, a beat later
const FLOOR = ['cPaper', 'cTray', 'cLeakB'], LIGHT = ['cLight', 'cLeakA'];
const NUM_FLOOR = ['leakB', 'causticAmt'], NUM_LIGHT = ['leakA', 'moon'];

export const WATER_UNIFORMS = ['res', 't', ...FLOOR, ...LIGHT, ...NUM_FLOOR, ...NUM_LIGHT];
export function waterUniforms(gl, prog) {
  const u = {};
  for (const name of WATER_UNIFORMS) u[name] = gl.getUniformLocation(prog, name);
  return u;
}
// The colours only change while the theme eases: in between, nothing is sent (it runs on every frame drawn)
const sent = new WeakMap();
export function setWater(gl, u, a, b) {
  const last = sent.get(u);
  if (last && last[0] === a && last[1] === b) return;
  sent.set(u, [a, b]);
  const mix3 = (k, m) => RGB.light[k].map((v, c) => v + (RGB.dark[k][c] - v) * m);
  const mix1 = (k, m) => PAL.light[k] + (PAL.dark[k] - PAL.light[k]) * m;
  for (const k of FLOOR) gl.uniform3fv(u[k], mix3(k, a));
  for (const k of LIGHT) gl.uniform3fv(u[k], mix3(k, b));
  for (const k of NUM_FLOOR) gl.uniform1f(u[k], mix1(k, a));
  for (const k of NUM_LIGHT) gl.uniform1f(u[k], mix1(k, b));
}

/** Hands the vertex and fragment sources to the graphics driver, without waiting for it */
function startProgram(gl, frag) {
  const prog = gl.createProgram(), shaders = [];
  for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, frag]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
    shaders.push(sh);
  }
  gl.bindAttribLocation(prog, 0, 'a');
  gl.linkProgram(prog);
  return { prog, shaders };
}
/** The program if it linked, or null (and why, in the console). Asking makes the page wait until the driver has finished */
function linked(gl, { prog, shaders }, name) {
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) return prog;
  for (const sh of shaders) if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn(`${name} shader did not compile:`, gl.getShaderInfoLog(sh));
  return null;
}

/** Compiles a program from the vertex and fragment sources, or null if it doesn't link */
export function makeProgram(gl, frag, name = 'Water') { return linked(gl, startProgram(gl, frag), name); }

/**
 * The same, without holding the page up: the driver compiles on its own thread while the page goes on starting, and `then`
 * gets the program (or null) once it is ready. Compiling in one go froze a phone for a fifth of a second (MOM-085).
 */
export function makeProgramSoon(gl, frag, then, name = 'Water') {
  const ext = gl.getExtension('KHR_parallel_shader_compile'), job = startProgram(gl, frag), from = performance.now();
  const look = () => {
    if (gl.isContextLost()) { then(null); return; }
    if (ext && performance.now() - from < 4000 && !gl.getProgramParameter(job.prog, ext.COMPLETION_STATUS_KHR)) { setTimeout(look, 30); return; }
    then(linked(gl, job, name));
  };
  setTimeout(look, 30);
}
