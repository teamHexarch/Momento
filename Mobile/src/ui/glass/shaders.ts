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
 * One rounded pane of glass, as the website draws its glass (Client/src/components/liquid-glass: GlassCard and its
 * buttons), with the optics of ybouane/liquidglass (github.com/ybouane/liquidglass, MIT License, the same terms as
 * above). What lies behind, `scene` (the page's water, or a picture of the screen under a pop-up), is bent in toward
 * the middle in a narrow band at the rim, the bend falling off steeply so the face stays flat and clear; the face is
 * lightly frosted, a little richer in colour and washed with the glass's own tint, the same all the way to the edge.
 * The edge is crisp: a 1.5 point white line just inside it, brightest at the top and bottom (the website's rim), a
 * hairline outline on its very edge, and a soft inner light. Lengths are in points.
 */
export const GLASS = `
uniform shader scene;
uniform float uScene;        // 1: there is a scene to look through; 0: the pane lies on uUnder
uniform float2 uOrigin;      // the pane's top left in the scene, in points
uniform float uTexScale;     // scene pixels per point
uniform float2 uTexSize;
uniform float2 uSize;
uniform float uRadius;
uniform float uPx;           // one screen pixel, in points
uniform float uBand;         // how far in from the edge the glass bends
uniform float uCurve;        // how steeply the bend falls off
uniform float uRefract;      // how far the edge pulls in, in points
uniform float uChroma;       // colour split at the edge
uniform float uSat;
uniform float uBlur;
uniform float4 uUnder;
uniform float4 uColor;       // the glass's own colour, and how much of it
uniform float3 uRim;         // the rim line's strength at the top, the sides and the bottom
uniform float uRimW;
uniform float4 uOutline;
uniform float uOutlineW;
uniform float uSheen;
uniform float uGloss;       // the shine of a curved slab: highlights, top gloss, a deeper bottom edge
uniform float2 uTouch;
uniform float uLight;
uniform float uLightR;
uniform float uGlow;
uniform float uGlowR;

float rr(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + float2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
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
  // anti-aliased over one screen pixel: a sharp edge
  float mask = clamp(0.5 - sdf / uPx, 0.0, 1.0);
  if (mask <= 0.0) return half4(0.0);
  float inside = -sdf;
  float maxD = min(half_.x, half_.y);

  // inward, from the slope of the rounded box
  float2 g = float2(rr(local + float2(0.5, 0.0), half_, r) - rr(local - float2(0.5, 0.0), half_, r),
                    rr(local + float2(0.0, 0.5), half_, r) - rr(local - float2(0.0, 0.5), half_, r));
  float2 inward = length(g) > 0.0001 ? -normalize(g) : float2(0.0);
  float k = pow(clamp(1.0 - inside / max(uBand, 1.0), 0.0, 1.0), uCurve);
  float2 bend = inward * uRefract * k;

  half3 col;
  if (uChroma > 0.0 && k > 0.002) {
    col = half3(frost(xy + bend * (1.0 - uChroma)).r, frost(xy + bend).g, frost(xy + bend * (1.0 + uChroma)).b);
  } else {
    col = frost(xy + bend);
  }
  half lum = dot(col, half3(0.299, 0.587, 0.114));
  col = clamp(mix(half3(lum), col, half(1.0 + uSat)), 0.0, 1.0);
  col = mix(col, half3(uColor.rgb), half(uColor.a));

  // gloss (liquidglass's lighting, on a hard edge): the slab's edge is a narrow rounded bevel, lit from the top left
  // and, more weakly, the bottom right, so it glints in thin bright crescents right at the rim; the top of the face
  // carries a glossy reflection; and light that has come through the glass gathers along the inside of the bottom
  // edge, a brighter version of the glass's own colour
  if (uGloss > 0.0) {
    float z = clamp(maxD * 0.5, 4.0, 12.0);
    float hC = inside >= z ? z : sqrt(max(inside * (2.0 * z - inside), 0.0));
    float2 hg = inward * (inside < z ? (z - inside) / max(hC, 0.35) : 0.0);
    float3 N = normalize(float3(-hg, 1.0));
    float3 V = float3(0.0, 0.0, 1.0);
    float s1 = pow(max(dot(N, normalize(normalize(float3(-0.45, -0.8, 0.55)) + V)), 0.0), 36.0);
    float s2 = pow(max(dot(N, normalize(normalize(float3(0.5, 0.75, 0.6)) + V)), 0.0), 28.0) * 0.5;
    float fres = pow(1.0 - N.z, 4.0) * 0.35;
    // the reflection over the top: strongest at the top edge, gone by a little under halfway down
    float down = (local.y + half_.y) / max(uSize.y, 1.0);
    float refl = (1.0 - smoothstep(0.30, 0.44, down)) * mix(0.34, 0.12, smoothstep(0.0, 0.44, down)) * smoothstep(1.5, 7.0, inside);
    // light gathered along the bottom edge, inside the glass
    float bottom = smoothstep(0.55, 1.0, down) * exp(-inside / 9.0);
    // a richer, deeper body under the highlights, as coloured glass is
    col = mix(col, col * half3(uColor.rgb) * 1.25, half(0.25 * uGloss * uColor.a));
    half3 lit = mix(half3(uColor.rgb), half3(1.0), 0.55);
    col = mix(col, lit, half(clamp(bottom * 0.75 * uGloss, 0.0, 1.0)));
    col = mix(col, half3(1.0), half(clamp(uGloss * (refl + s1 + s2 + fres), 0.0, 1.0)));
  }

  // a soft light inside the rim, stronger at the top (the website's inset highlights)
  float top = clamp(-local.y / max(half_.y, 1.0), -1.0, 1.0);
  float glowIn = exp(-inside / 7.0) * (0.55 + 0.45 * top);
  col = mix(col, half3(1.0), half(clamp(glowIn * uSheen, 0.0, 1.0)));

  // the rim: a crisp white line just inside the edge, brightest at the top and the bottom
  float line = clamp((sdf + uRimW) / uPx + 0.5, 0.0, 1.0);
  float t = local.y / max(half_.y, 1.0);
  float rimA = t < 0.0 ? mix(uRim.y, uRim.x, smoothstep(0.15, 1.0, -t)) : mix(uRim.y, uRim.z, smoothstep(0.3, 1.0, t));
  col = mix(col, half3(1.0), half(line * rimA));
  float outer = clamp((sdf + uOutlineW) / uPx + 0.5, 0.0, 1.0);
  col = mix(col, half3(uOutline.rgb), half(outer * uOutline.a));

  // a finger on it: a light where it presses, and the glass brightening around it
  if (uGlow > 0.0) {
    float2 gg = (xy - uTouch) / max(uGlowR, 1.0);
    col *= half(1.0 + uGlow * 0.12 * exp(-dot(gg, gg)));
  }
  if (uLight > 0.0) col = mix(col, half3(1.0), half(min(uLight * max(1.0 - length(xy - uTouch) / uLightR, 0.0), 1.0)));

  // over a photo (a see-through under colour) the pane is only as solid as its rim and colour
  float alpha = uScene > 0.5 ? 1.0 : max(uUnder.a, max(line * rimA, uColor.a));
  alpha *= mask;
  return half4(clamp(col, 0.0, 1.0) * half(alpha), half(alpha));
}
`;

/**
 * The website's tab lens (GlassLens): a drop of clear glass the size of a tab that swells when pressed and glides with
 * the finger. It magnifies the tabs' icons and words under it, bends them and the water at its rim with a little
 * rainbow, and catches the light along its edge. Drawn on a canvas a little bigger than the tab row, in points.
 *
 * The optics (bevel, bend, colour split, inner shading, rim light, caustic, shadow) are the website engine's, number for
 * number: Client/src/components/liquid-glass/engine.ts, from liquid-glass by bilalgursen, MIT,
 * https://github.com/bilalgursen/liquid-glass. Don't tune them here: change both or neither. Left out: what its rim
 * mirrors of the page around it (the rim takes the colour of the water and the bar instead).
 */
export const LENS = `
uniform shader water;
uniform shader labels;
uniform shader mark;          // the icon on the dock's raised button
uniform float uWater;         // 1 when the water is drawn
uniform float2 uOrigin;       // the canvas's top left in the water picture, in points
uniform float uTexScale;      // water pixels per point
uniform float2 uTexSize;
uniform float2 uRow;          // the tab row's top left on the canvas
uniform float uLabelScale;    // pixels of the tabs' picture per point
uniform float2 uCenter;       // the lens's middle on the canvas
uniform float2 uHalf;         // half its width and height
uniform float uOpen;          // 0 at rest (hidden), 1 while held or gliding
uniform float4 uTrack;        // the dock's colour, and how much it covers the water
uniform float uPx;            // one pixel, in points
uniform float4 uBar;          // a control's own track on the canvas: x, y, width, height (no width: none)
uniform float4 uBarColor;
uniform float4 uBarTop;       // the sheen laid on it: at its top, under its middle and at its bottom
uniform float4 uBarMid;
uniform float4 uBarLow;
uniform float4 uBarGlow;      // the light gathered inside its bottom edge
uniform float uBarLine;       // and the line along its top
uniform float2 uSize;         // the canvas, in points
uniform float4 uFill;         // the coloured part of that track, the same way
uniform float4 uFillColor;
uniform float4 uInkOn;        // the words' colour where they lie on the fill (alpha 0: as they are)
uniform float4 uPane;         // the bar of glass the row lies in: x, y, width, height (no width: none)
uniform float4 uPaneRim;      // its rim's strength at the top, the sides and the bottom, and its inner light
uniform float uPaneGloss;
uniform float3 uBead;         // the round button raised on it: its middle and radius (no radius: none)
uniform float4 uBeadColor;
uniform float uMarkSize;      // its icon's width in points, and the picture's pixels per point
uniform float uMarkScale;

float box(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// how much of a pill-shaped strip covers a point
float strip(float2 xy, float4 s) {
  if (s.z <= 0.0) return 0.0;
  float2 b = s.zw * 0.5;
  return clamp(0.5 - box(xy - s.xy - b, b, min(b.x, b.y)) / uPx, 0.0, 1.0);
}

half3 wet(float2 xy) {
  if (uWater < 0.5) return half3(uTrack.rgb);
  return water.eval(clamp((uOrigin + xy) * uTexScale, float2(0.5), uTexSize - 0.5)).rgb;
}

// the bar itself, as GLASS draws it: the water past its edge, then its rim, its wash and its shine
half3 pane(float2 xy) {
  half3 sea = wet(xy);
  float2 b = uPane.zw * 0.5;
  float2 p = xy - uPane.xy - b;
  float d = box(p, b, min(b.x, b.y));
  float cover = clamp(0.5 - d / uPx, 0.0, 1.0);
  if (cover <= 0.0) return sea;
  float inside = max(-d, 0.0);
  half lum = dot(sea, half3(0.299, 0.587, 0.114));
  half3 col = mix(clamp(mix(half3(lum), sea, 1.35), 0.0, 1.0), half3(uTrack.rgb), half(uTrack.a));
  float t = p.y / b.y;
  float down = t * 0.5 + 0.5;
  float refl = (1.0 - smoothstep(0.30, 0.44, down)) * mix(0.34, 0.12, smoothstep(0.0, 0.44, down)) * smoothstep(1.5, 7.0, inside);
  float glow = exp(-inside / 7.0) * (0.55 - 0.45 * t);
  col = mix(col, half3(1.0), half(clamp(refl * uPaneGloss + glow * uPaneRim.w, 0.0, 1.0)));
  float rim = t < 0.0 ? mix(uPaneRim.y, uPaneRim.x, smoothstep(0.15, 1.0, -t)) : mix(uPaneRim.y, uPaneRim.z, smoothstep(0.3, 1.0, t));
  col = mix(col, half3(1.0), half(rim * clamp((d + 1.5) / uPx + 0.5, 0.0, 1.0)));
  return mix(sea, col, half(cover));
}

// the raised button, a glossy bead, laid over what is under it (its icon is ink, below)
half3 bead(float2 xy, half3 under) {
  float2 p = xy - uBead.xy;
  float r = uBead.z;
  float d = length(p) - r;
  float cover = clamp(0.5 - d / uPx, 0.0, 1.0);
  if (cover <= 0.0) return under;
  float inside = max(-d, 0.0);
  half3 body = half3(uBeadColor.rgb);
  half3 col = mix(wet(xy), body, half(uBeadColor.a));
  float z = clamp(r * 0.5, 4.0, 12.0);
  float h = inside >= z ? z : sqrt(max(inside * (2.0 * z - inside), 0.0));
  float2 slope = p / max(length(p), 0.01) * (inside < z ? (z - inside) / max(h, 0.35) : 0.0);
  float3 N = normalize(float3(slope, 1.0));
  float3 V = float3(0.0, 0.0, 1.0);
  float s1 = pow(max(dot(N, normalize(normalize(float3(-0.45, -0.8, 0.55)) + V)), 0.0), 36.0);
  float s2 = pow(max(dot(N, normalize(normalize(float3(0.5, 0.75, 0.6)) + V)), 0.0), 28.0) * 0.5;
  float down = p.y / r * 0.5 + 0.5;
  float refl = (1.0 - smoothstep(0.30, 0.44, down)) * mix(0.34, 0.12, smoothstep(0.0, 0.44, down)) * smoothstep(1.5, 7.0, inside);
  col = mix(col, col * body * 1.25, half(0.25 * uBeadColor.a));
  col = mix(col, mix(body, half3(1.0), 0.55), half(clamp(smoothstep(0.55, 1.0, down) * exp(-inside / 9.0) * 0.75, 0.0, 1.0)));
  col = mix(col, half3(1.0), half(clamp((refl + s1 + s2) * uPaneGloss, 0.0, 1.0)));
  col = mix(col, half3(1.0), half(clamp((d + 1.5) / uPx + 0.5, 0.0, 1.0) * mix(0.25, 0.8, smoothstep(0.15, 1.0, abs(p.y) / r))));
  return mix(under, col, half(cover));
}

// the track's own glass (c.lg.rail): its colour, the sheen down it, the light in its bottom edge and along its top
half3 rail(float2 xy, half3 col) {
  float on = strip(xy, uBar);
  if (on <= 0.0) return col;
  col = mix(col, half3(uBarColor.rgb), half(uBarColor.a * on));
  float t = clamp((xy.y - uBar.y) / max(uBar.w, 1.0), 0.0, 1.0);
  float4 sheen = t < 0.47 ? mix(uBarTop, uBarMid, t / 0.47) : mix(uBarMid, uBarLow, (t - 0.47) / 0.53);
  col = mix(col, half3(sheen.rgb), half(sheen.a * on));
  float2 b = uBar.zw * 0.5;
  float inside = max(-box(xy - uBar.xy - b, b, min(b.x, b.y)), 0.0);
  col = mix(col, half3(uBarGlow.rgb), half(uBarGlow.a * on * exp(-inside / 5.0) * smoothstep(0.55, 1.0, t)));
  return mix(col, half3(1.0), half(uBarLine * on * exp(-inside / 0.8) * (1.0 - smoothstep(0.1, 0.4, t))));
}

half3 back(float2 xy) {
  half3 col = rail(xy, mix(wet(xy), half3(uTrack.rgb), half(uTrack.a)));
  return mix(col, half3(uFillColor.rgb), half(uFillColor.a * strip(xy, uFill)));
}

half4 word(float2 xy) {
  half4 w = labels.eval((xy - uRow) * uLabelScale);
  return mix(w, half4(half3(uInkOn.rgb) * w.a, w.a), half(uInkOn.a * strip(xy, uFill)));
}

// what is under the glass at a point, but for what's written on it: the control or the bar it lies in, the raised button
half3 under(float2 at) {
  half3 col = uPane.z > 0.0 ? rail(at, pane(at)) : back(at);
  return uBead.z > 0.0 ? bead(at, col) : col;
}

// and what's written there: the words and icons, or the icon on the raised button
half4 ink(float2 at) {
  half4 w = word(at);
  if (uBead.z <= 0.0) return w;
  float2 p = at - uBead.xy;
  half4 m = mark.eval((p + uMarkSize * 0.5) * uMarkScale);
  return mix(w, m, half(clamp(0.5 - (length(p) - uBead.z) / uPx, 0.0, 1.0)));
}

// the engine darkens linear colour; on sRGB values the same factor is k^(1/2.2)
half3 dim(float3 k) { return half3(pow(clamp(k, 0.0, 1.0), float3(1.0 / 2.2))); }
half dim1(float k) { return half(pow(clamp(k, 0.0, 1.0), 1.0 / 2.2)); }

float rise(float2 p, float2 b, float r, float bevel) {
  float t = pow(clamp(-box(p, b, r) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}

half4 main(float2 xy) {
  if (uOpen < 0.002) return half4(0.0);
  float pc = uOpen;
  // the engine's units: an option at rest is 80 tall, and the open lens 35 % taller than it
  float unit = max(2.0 * uHalf.y / (1.0 + 0.35 * pc) / 80.0, 0.05);
  float2 b = uHalf / unit;
  float r = min(b.x, b.y);
  float2 local = (xy - uCenter) / unit;
  float dist = box(local, b, r);
  float aa = uPx / unit;
  float show = smoothstep(0.0, 0.35, pc);
  float nx = local.x / b.x;
  float ny = local.y / b.y;

  // the shadow: one close to the glass, one wider, both gone before the canvas ends
  float soft = 30.6 * mix(0.6, 1.0, pc);
  float drop = 19.8 * mix(0.5, 1.0, pc);
  float near = 1.0 - smoothstep(-6.0, soft, box(local - float2(0.0, drop), b, r));
  float far = 1.0 - smoothstep(-10.0, soft * 1.5, box(local - float2(0.0, drop * 1.6), b, r));
  float border = min(min(xy.x, xy.y), min(uSize.x - xy.x, uSize.y - xy.y));
  float sh = clamp((near + far) * 0.12 * mix(0.55, 1.0, pc) * (smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08) * smoothstep(-4.0, 14.0, dist), 0.0, 0.85) * smoothstep(0.0, 8.0, border);
  half4 outside = half4(0.0, 0.0, 0.0, (1.0 - dim1(1.0 - sh)) * half(show));
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  if (mask <= 0.0) return outside;

  // the bevel: a curved rim a good way in, flat in the middle
  float bevel = mix(33.6, 55.8, pc);
  float e = 1.25;
  float h = rise(local, b, r, bevel);
  float2 grad = float2(rise(local + float2(e, 0.0), b, r, bevel) - h, rise(local + float2(0.0, e), b, r, bevel) - h) / e;
  float3 normal = normalize(float3(-grad * 42.0, 1.0));
  float edge = 1.0 - smoothstep(0.0, bevel * 0.35, -dist);
  // (along the middle no edge is nearer than another: there is no way to point, and nothing to divide by)
  float2 away = float2(box(local + float2(e, 0.0), b, r) - dist, box(local + float2(0.0, e), b, r) - dist);
  float2 dir = length(away) > 0.001 ? normalize(away) : float2(0.0);

  // it magnifies the middle, bends inwards at the rim and splits the colours slightly
  float2 magnified = local / (0.12 * pc * h + 1.0);
  float2 bend = -dir * mix(6.0, 37.0, pc) * 0.9 * mix(0.06, 1.0, pc) * pow(edge, 1.6);
  float split = 0.12 * pc * 0.35;
  half3 mid = under(uCenter + (magnified + bend) * unit);
  half3 col = mid;
  if (edge > 0.002) {
    col.r = under(uCenter + (magnified + bend * (1.0 + split)) * unit).r;
    col.b = under(uCenter + (magnified + bend * (1.0 - split)) * unit).b;
  }
  // What's written bends with it, but never splits into colours, and isn't mirrored along the top and bottom rims: at
  // rest on an option those caught a squashed copy of its own icon and word, as bright green and blue lines. The site's
  // lens has plainer words to pass over
  half4 w = ink(uCenter + (magnified + bend) * unit) * half(1.0 - smoothstep(0.04, 0.3, edge * max(abs(dir.y), 1.0 - pc)));
  col = col * (1.0 - w.a) + w.rgb;

  // the reflection over the top
  float top = (1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * 0.3 * pc * 0.6 + 0.02 * pc;
  col *= dim(1.0 - float3(1.0, 1.0, 0.72) * top);

  // shading inside: just in from the rim, a wide band on the left, a deep ring
  float up = clamp(-dir.y, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float inner = 0.1 * pc;
  col *= dim1(1.0 - smoothstep(bevel * -0.19, bevel * -0.024, dist) * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  col *= dim1(1.0 - smoothstep(bevel * -0.73, bevel * -0.13, dist) * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  col *= dim1(1.0 - exp(-hx * hx) * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  // the rim's light: white where it lands, and on the far side the colour of what is around it
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(aa * 1.1, 1.0);
  float line = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(local.y / 30.0) * (local.y / 30.0));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  half3 seen = under(uCenter + (local + dir * 16.0) * unit);
  float most = max(max(float(seen.r), float(seen.g)), float(seen.b));
  half3 bounce = mix(half3(1.0), seen / half(max(most, 0.001)), half(smoothstep(0.08, 0.5, most)));
  half3 rim = mix(mix(half3(1.0), bounce, half(down * 0.6)), bounce, half(left * 0.85));
  col += rim * half(line * studio * 0.55 * pc + fresnel * right * 0.02 * pc);

  // warm light gathering inside the bottom edge
  col += half3(1.0, 0.92, 0.86) * half(smoothstep(0.72, 0.98, 1.0 - h) * down * 0.08 * pc);

  half alpha = half(mask * show);
  return half4(clamp(col, 0.0, 1.0) * alpha, alpha) + outside * (1.0 - alpha);
}
`;
