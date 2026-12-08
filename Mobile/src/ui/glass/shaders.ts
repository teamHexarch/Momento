/**
 * The page's glows and the glass, as Skia runtime shaders. No imports: tests/shaders.test.ts compiles them in Node.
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

/** The five elliptical radial gradients, drawn bottom one first, with a little noise against banding */
export const BACKDROP = `
uniform float2 uPage;
uniform float uScroll;
uniform float uScale;
uniform float4 uBase;
uniform float4 uColor[5];
uniform float4 uPlace[5];
uniform float uUntil[5];

half4 main(float2 xy) {
  float2 p = xy * uScale + float2(0.0, uScroll);
  float3 col = uBase.rgb;
  for (int i = 4; i >= 0; i--) {
    float t = length((p - uPlace[i].xy * uPage) / uPlace[i].zw);
    col = mix(col, uColor[i].rgb, uColor[i].a * clamp(1.0 - t / uUntil[i], 0.0, 1.0));
  }
  col += (fract(52.9829189 * fract(dot(xy, float2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  return half4(half3(col), 1.0);
}
`;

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
