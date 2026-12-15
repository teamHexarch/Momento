/**
 * The page's water and the glass, as Skia runtime shaders. No imports: tests/shaders.test.ts compiles them in Node.
 *
 * The glass optics (bevel, top reflection, inner shading, rim light, press glow, pointer light, caustic, edge lines)
 * are ported from the website's Client/src/components/liquid-glass/engine.ts: Liquid Glass components
 * (liquidglass.onemorethink.dev), with work from bilalgursen/liquid-glass, Glass-HQ/liquid-glass, Glisse and
 * Liquid Glass Studio. MIT License:
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
 * persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
 * this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS
 * PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
 * HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
 * ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

/** The website's water (Client/src/components/effects/water.js), line for line in Skia's shader language */
export const WATER = `
  uniform float2 res; uniform float t; uniform float px;
  uniform float3 cPaper, cTray, cLight, cLeakA, cLeakB;
  uniform float leakA, leakB, causticAmt, moon;
  // Stable hash (no sin), so the noise doesn't break into blocks at lower precision
  float hash(float2 p){ float3 p3 = fract(float3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  float noise(float2 p){ float2 i=floor(p), f=fract(p); float2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+float2(1,0)),u.x), mix(hash(i+float2(0,1)),hash(i+float2(1,1)),u.x), u.y); }
  float fbm(float2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+float2(3.1,7.7); a*=.5; } return s; }
  // The surface: wave trains crossing at different angles, lengths and speeds. Its slope bends the light; where the
  // bent light folds, it piles up into bright lines
  void waves(float2 p, float tt, out float2 g, out float3 H){
    g = float2(0.); H = float3(0.);
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float ang = fi * 2.399 + .35;
      float k = 26. + fi * 6.5 + 5. * sin(fi * 1.7);
      float2 d = float2(cos(ang), sin(ang));
      float a = .055 / (k * k) * (1. + .5 * sin(fi * 3.1));
      float w = sqrt(9.8 * k) * .075;
      float ph = dot(d, p) * k - w * tt + fi * 1.9;
      float s = sin(ph), c = cos(ph);
      g += a * k * c * d;
      H += -a * k * k * s * float3(d.x * d.x, d.y * d.y, d.x * d.y);
    }
  }
  // Caustic filaments: the coordinates are bent by the waves several times over (each pass bends the last); light
  // gathers where the bent field crosses zero: smooth, branching lines that brighten where they meet
  float causticLines(float2 p, float tt, float sharp){
    float2 i = p; float c = 0.;
    for (int n = 0; n < 4; n++) {
      float fn = float(n);
      float s = tt * (.32 + fn * .07);
      i = p + .85 * float2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
      float v = sin(i.x + s) * cos(i.y - s * .8);
      c += exp(-abs(v) * sharp);
    }
    return c / 4.;
  }
  half4 main(float2 xy){
    // GL counts up from the bottom, Skia down from the top
    float2 frag = float2(xy.x, res.y - xy.y);
    float2 uv = frag/res; float asp = res.x/res.y;
    float2 q = float2(uv.x*asp, uv.y);
    float2 p = q * 1.25 + (float2(fbm(q * 1.3 + t * .02), fbm(q * 1.3 + 7.7 - t * .018)) - .5) * .35;
    float2 g; float3 H; waves(p, t, g, H);
    // Caustics on the floor, with a touch of dispersion: red, green and blue focus a hair apart
    float2 cp = q * 6.4 + (float2(fbm(q * 1.1 + t * .015), fbm(q * 1.1 + 5.3 - t * .012)) - .5) * 1.4;
    float3 caus = float3(causticLines(cp * 1.006, t, 9.), causticLines(cp, t, 9.5), causticLines(cp * .994, t, 10.));
    caus = pow(caus, float3(2.6)) * 1.7;
    caus = caus / (1. + caus * .9);
    caus *= .55 + .45 * smoothstep(.3, .7, fbm(q * 1.6 + float2(t * .02, -t * .015) + 9.));
    // The floor: shallows at the edges, deeper toward the middle, gently mottled
    float depthTint = smoothstep(.0, 1.1, length((uv - .5) * float2(asp, 1.) * 1.1));
    float mott = fbm(q * 6. + 3.) * .5 + fbm(q * 22.) * .5;
    float3 col = mix(cTray, cPaper, depthTint * .8 + .2) * (.965 + mott * .07);
    col += cLight * caus * causticAmt * 1.15;
    float sheen = dot(g, normalize(float2(-.6, .8)));
    col *= 1. + sheen * 1.6;
    // The sun or moon, top right, and a soft light low on the left
    float2 la = float2(asp*(.92 + .08*sin(t*.07)), .95 + .1*sin(t*.05+1.));
    float2 lb = float2(asp*(.05 + .07*cos(t*.06)), .08 + .12*sin(t*.045));
    float wob = fbm(q*1.5 + t*.03)*.35;
    float sc = clamp(asp, .55, 1.);
    float ga = exp(-pow(length(q-la)/((.62+wob*.4)*sc), 2.));
    float gb = exp(-pow(length(q-lb)/((.55+wob*.3)*sc), 2.));
    col = mix(col, cLeakA, ga*leakA);
    col = mix(col, cLeakB, gb*leakB);
    // Glints: where a ripple faces the low sun or moon it flashes, gathered into a path under the light
    if (moon > 0.) {
      float path = exp(-pow((q.x - la.x + .08 * sc + (1. - uv.y) * .1 * sc) / ((.1 + (1. - uv.y) * .16) * sc * sc), 2.)) * smoothstep(-.2, 1., uv.y);
      float3 n = normalize(float3(-g * 30., 1.));
      float3 r = reflect(float3(0., 0., -1.), n);
      float3 L = normalize(float3(.25, .9, .35));
      float spec = pow(max(dot(r, L), 0.), 24.) * (.4 + 1.2 * caus.g);
      col += moon * cLeakA * path * (spec * 2.2 * sc + .05);
    }
    // About one colour step of noise stops the smooth water from banding
    col += (hash(frag * px + fract(t)) - .5) / 220.;
    return half4(half3(col), 1.0);
  }
`;

/** Its colours: Shore by day, Moonlight by night (water.js PAL) */
export const WATER_PALETTE = {
  light: { cPaper: '#DCEBE2', cTray: '#9ED2CB', cLight: '#FFF4DA', cLeakA: '#FF9B45', cLeakB: '#EBD6AE', leakA: 0.55, leakB: 0.6, causticAmt: 0.72, moon: 0.8 },
  dark: { cPaper: '#0B2430', cTray: '#020A0F', cLight: '#8FB4C2', cLeakA: '#EAF2FF', cLeakB: '#03121A', leakA: 0.22, leakB: 0.6, causticAmt: 0.8, moon: 1 },
};

/**
 * One rounded pane of glass, after ybouane/liquidglass (github.com/ybouane/liquidglass, MIT License, the same terms as
 * above): a slab with a rounded, pill-shaped bevel that bends what lies behind it in toward its middle, splits it a
 * little into its colours at the rim, catches a Fresnel sheen at grazing angles and has a fine inner stroke, bright at
 * the top. What lies behind is `scene`: the page's water (or a picture of the screen, under a pop-up), sampled where
 * the pane stands. Lengths are in points.
 */
export const GLASS = `
uniform shader scene;
uniform float uScene;        // 1: there is a scene to look through; 0: the pane lies on uUnder
uniform float2 uOrigin;      // the pane's top left in the scene, in points
uniform float uTexScale;     // scene pixels per point
uniform float2 uTexSize;
uniform float2 uSize;
uniform float uRadius;
uniform float uZ;            // bevel depth
uniform float uPx;
uniform float uRefract;
uniform float uChroma;
uniform float uEdge;
uniform float uFresnel;
uniform float uSat;
uniform float uBright;
uniform float uBlur;
uniform float4 uUnder;
uniform float4 uColor;       // the glass's own colour, and how much of it
uniform float uStroke;
uniform float2 uTouch;
uniform float uLight;
uniform float uLightR;
uniform float uGlow;
uniform float uGlowR;

float rr(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + float2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
}
float bevel(float d, float z) {
  if (d <= 0.0) return 0.0;
  if (d >= z) return z;
  return sqrt(d * (2.0 * z - d));
}
half3 look(float2 p) {
  if (uScene < 0.5) return half3(uUnder.rgb);
  float2 q = clamp((uOrigin + p) * uTexScale, float2(0.5), uTexSize - 0.5);
  return scene.eval(q).rgb;
}
half3 frost(float2 p) {
  if (uBlur <= 0.0) return look(p);
  float b = uBlur;
  return (look(p) * 2.0 + look(p + float2(b, 0.0)) + look(p - float2(b, 0.0)) + look(p + float2(0.0, b)) + look(p - float2(0.0, b))) / 6.0;
}

half4 main(float2 xy) {
  float2 half_ = uSize * 0.5;
  float2 local = xy - half_;
  float r = min(uRadius, min(half_.x, half_.y));
  float sdf = rr(local, half_, r);
  float mask = 1.0 - smoothstep(-uPx * 1.5, uPx * 0.5, sdf);
  if (mask <= 0.0) return half4(0.0);

  float maxD = min(half_.x, half_.y);
  float inside = -sdf;
  float edge = smoothstep(maxD * 0.35, 0.0, inside);

  // the bevel's slope, and the surface's normal
  float z = uZ;
  float e = 1.0;
  float hC = bevel(inside, z);
  float hR = bevel(-rr(local + float2(e, 0.0), half_, r), z);
  float hL = bevel(-rr(local - float2(e, 0.0), half_, r), z);
  float hU = bevel(-rr(local + float2(0.0, e), half_, r), z);
  float hD = bevel(-rr(local - float2(0.0, e), half_, r), z);
  float2 grad = float2(hR - hL, hU - hD) / (2.0 * e);
  float3 N = normalize(float3(-grad, 1.0));
  float depth = smoothstep(0.0, z, inside);

  // light through both faces of a biconvex slab (index 1.5)
  float pow_ = 1.0 - 1.0 / 1.5;
  float thick = hC * 2.0 / max(z * 2.0, 1.0);
  float2 bend = (grad * pow_ * 2.0 + grad * pow_ * thick * 0.5) * uRefract * 30.0;
  bend += (-local / max(half_, float2(1.0))) * uRefract * 4.0 * depth;

  // the colours part at the rim
  float ca = uChroma * 18.0 * (edge * 0.7 + 0.3) * 2.0;
  float2 cd = N.xy * ca;
  float2 at = xy + bend;
  half3 col = half3(frost(at + cd).r, frost(at).g, frost(at - cd).b);

  col *= half(1.0 + uBright);
  half lum = dot(col, half3(0.299, 0.587, 0.114));
  col = mix(half3(lum), col, half(1.0 + uSat));
  col *= half(1.0 + 0.06 * depth);
  // the glass's own colour: a wash on clear glass, nearly all of it on the orange and green beads
  col = mix(col, half3(uColor.rgb), half(uColor.a * (1.0 - edge * 0.25)));

  float fres = pow(1.0 - abs(N.z), 4.0) * uFresnel;
  float bw = 1.5;
  float stroke = smoothstep(-bw - 1.0, -bw, sdf) * (1.0 - smoothstep(-1.0, 0.0, sdf));
  stroke *= 0.4 + 0.6 * (0.5 + 0.5 * (-local.y / half_.y));
  float rim = edge * uEdge * 0.22;
  float glow = smoothstep(5.0, 0.0, inside) * uEdge * 0.15;
  float env = (-N.y * 0.5 + 0.5) * fres * 0.08;

  half3 fin = col;
  fin += half3(rim + glow + env);
  fin += half3(stroke * uStroke);
  fin = mix(fin, half3(1.0), half(fres * 0.2));

  // a finger on it: a light where it presses, and the glass brightening around it
  if (uGlow > 0.0) {
    float2 g = (xy - uTouch) / max(uGlowR, 1.0);
    fin *= half(1.0 + uGlow * 0.12 * exp(-dot(g, g)));
  }
  if (uLight > 0.0) fin = mix(fin, half3(1.0), half(min(uLight * max(1.0 - length(xy - uTouch) / uLightR, 0.0), 1.0)));

  // over a photo (a see-through under colour) the pane is only as solid as its edges and colour
  float alpha = uScene > 0.5 ? 1.0 : max(uUnder.a, max(stroke * uStroke, uColor.a));
  alpha *= mask;
  return half4(clamp(fin, 0.0, 1.0) * half(alpha), half(alpha));
}
`;
