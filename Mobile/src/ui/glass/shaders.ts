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

/** One rounded pane of glass. Lengths are in points; uUnit is one design unit (the lens is designed 120 units tall) */
export const GLASS = `
uniform float2 uSize;
uniform float uRadius;
uniform float uPx;
uniform float uUnit;
uniform float uBevel;
uniform float4 uSurface;
uniform float4 uColor;
uniform float uTinted;
uniform float4 uBorder;
uniform float uBorderW;
uniform float4 uOutline;
uniform float uOutlineW;
uniform float uIris;
uniform float uNight;
uniform float uSheen;
uniform float2 uTouch;
uniform float uLean;
uniform float uLight;
uniform float uLightR;
uniform float uGlow;
uniform float uGlowR;

float sdf(float2 p) {
  float2 q = abs(p) - uSize * 0.5 + uRadius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
}
float bevelHeight(float d) {
  float t = pow(clamp(-d / uBevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));
}
float dim1(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
float3 dim3(float3 k) { return pow(clamp(k, 0.0, 1.0), float3(1.0 / 2.2)); }

// design.css --iris: conic-gradient(from 215deg, ...), premultiplied
float4 stop(float3 rgb, float day, float night) {
  float a = mix(day, night, uNight);
  return float4(rgb * a, a);
}
float4 iris(float t) {
  float3 white = float3(1.0);
  float3 pink = float3(1.0, 0.627, 0.784);
  float3 gold = float3(1.0, 0.871, 0.51);
  float3 mint = float3(0.51, 0.933, 0.843);
  float3 blue = float3(0.49, 0.725, 1.0);
  float3 violet = float3(0.804, 0.627, 1.0);
  float4 faint = stop(white, 0.35, 0.12);
  if (t < 22.0) return mix(stop(white, 0.98, 0.7), stop(pink, 0.9, 0.6), t / 22.0);
  if (t < 42.0) return mix(stop(pink, 0.9, 0.6), stop(gold, 0.85, 0.55), (t - 22.0) / 20.0);
  if (t < 80.0) return mix(stop(gold, 0.85, 0.55), faint, (t - 42.0) / 38.0);
  if (t < 150.0) return faint;
  if (t < 182.0) return mix(faint, stop(mint, 0.85, 0.55), (t - 150.0) / 32.0);
  if (t < 202.0) return mix(stop(mint, 0.85, 0.55), stop(blue, 0.9, 0.6), (t - 182.0) / 20.0);
  if (t < 222.0) return mix(stop(blue, 0.9, 0.6), stop(violet, 0.9, 0.6), (t - 202.0) / 20.0);
  if (t < 244.0) return mix(stop(violet, 0.9, 0.6), stop(white, 0.95, 0.65), (t - 222.0) / 22.0);
  if (t < 290.0) return mix(stop(white, 0.95, 0.65), faint, (t - 244.0) / 46.0);
  if (t < 335.0) return faint;
  return mix(faint, stop(white, 0.98, 0.7), (t - 335.0) / 25.0);
}

half4 main(float2 xy) {
  float2 local = xy - uSize * 0.5;
  float d = sdf(local);
  float mask = clamp(0.5 - d / uPx, 0.0, 1.0);
  if (mask <= 0.0) return half4(0.0);

  float e = 1.25 * uUnit;
  float dx = sdf(local + float2(e, 0.0));
  float dy = sdf(local + float2(0.0, e));
  float2 dir = normalize(float2(dx - d, dy - d) + 0.000001);
  float h = bevelHeight(d);
  float2 grad = float2(bevelHeight(dx) - h, bevelHeight(dy) - h) / 1.25;
  float3 normal = normalize(float3(-grad * 42.0, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, uBevel * 0.35, -d);

  float3 glass = uTinted > 0.5 ? mix(uSurface.rgb, uColor.rgb, 1.0 - edge * 0.2) : uSurface.rgb;

  float ny = local.y / (uSize.y * 0.5);
  float nx = local.x / (uSize.x * 0.5);
  float top = (1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * 0.18 + 0.02;
  glass *= dim3(1.0 - float3(1.0, 1.0, 0.72) * top);
  if (uTinted < 0.5) glass = mix(glass, uColor.rgb, uColor.a);

  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float innerBand = smoothstep(uBevel * -0.19, uBevel * -0.024, d);
  glass *= dim1(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * 0.22);
  float deepBand = smoothstep(uBevel * -0.73, uBevel * -0.13, d);
  glass *= dim1(1.0 - deepBand * left * 0.2);
  float hx = (d + uBevel * 0.45) / (uBevel * 0.26);
  glass *= dim1(1.0 - exp(-hx * hx) * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * 0.15);

  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uPx * 1.1, uUnit);
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(d + rimW * 1.8));
  float f = local.y / (30.0 * uUnit);
  float studio = right * right * exp(-f * f) * 0.9 + down * down * 0.2 + left * left * 0.55;
  float2 toLight = normalize(uTouch - uSize * 0.5 + float2(0.0, -0.001));
  float facing = clamp(dot(dir, toLight), 0.0, 1.0);
  float away = clamp(-dot(dir, toLight), 0.0, 1.0);
  float rimDir = mix(studio, facing * facing * 0.9 + away * away * 0.55, uLean);
  float front = mix(right, facing, uLean);
  float back = mix(left, away, uLean);
  float3 bounce = uSurface.rgb / max(max(uSurface.r, max(uSurface.g, uSurface.b)), 0.5);
  float3 rimColor = mix(float3(1.0), bounce, down * 0.6);
  rimColor = mix(rimColor, bounce * 0.6, back * 0.85);
  glass += rimColor * (rimLine * rimDir * 0.55 + fresnel * front * 0.02);

  if (uGlow > 0.0) {
    float2 g = (xy - uTouch) / max(uGlowR, 1.0);
    float lum = max(dot(glass, float3(0.2126, 0.7152, 0.0722)), 0.0001);
    glass *= pow(lum, 1.0 / (1.0 + uGlow * exp(-dot(g, g)))) / lum;
  }
  if (uLight > 0.0) glass = mix(glass, float3(1.0), min(uLight * max(1.0 - length(xy - uTouch) / uLightR, 0.0), 1.0));

  glass += float3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * 0.08;

  if (uSheen > 0.0) {
    float a = length((xy - float2(0.28, 0.0) * uSize) / (float2(0.9, 0.55) * uSize));
    float b = length((xy - float2(0.85, 1.0) * uSize) / (float2(0.6, 0.45) * uSize));
    glass = mix(glass, float3(1.0), uSheen * 0.55 * clamp(1.0 - a / 0.7, 0.0, 1.0));
    glass = mix(glass, float3(1.0), uSheen * 0.22 * clamp(1.0 - b / 0.7, 0.0, 1.0));
  }

  float line = smoothstep(-uBorderW - uPx, -uBorderW + uPx, d) * uBorder.a * step(0.001, uBorderW);
  glass = mix(glass, uBorder.rgb, line);
  glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineW - uPx, -uOutlineW + uPx, d) * uOutline.a * step(0.001, uOutlineW));

  float ring = 0.0;
  if (uIris > 0.0) {
    ring = clamp((d + 1.5) / uPx + 0.5, 0.0, 1.0) * uIris;
    float angle = mod(atan(local.x, -local.y) * 57.29578 - 215.0, 360.0);
    float4 color = iris(angle) * ring;
    glass = clamp(glass, 0.0, 1.0) * (1.0 - color.a) + color.rgb;
    ring = color.a;
  }

  // see-through glass (over a photo or the camera) is only as solid as what it sits on, and its edges
  float alpha = max(uSurface.a, max(line, ring)) * mask;
  return half4(half3(clamp(glass, 0.0, 1.0) * alpha), half(alpha));
}
`;
