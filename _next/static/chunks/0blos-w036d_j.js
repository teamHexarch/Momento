(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,76040,e=>{"use strict";let t;function a(e,t,{omega:o,zeta:r},i){let l=e.x-t;if(r>.9995){let a=e.v+o*l,r=Math.exp(-o*i);e.x=t+(l+a*i)*r,e.v=(e.v-o*a*i)*r}else{let a=o*Math.sqrt(1-r*r),s=(e.v+r*o*l)/a,n=Math.exp(-r*o*i),h=Math.cos(a*i),d=Math.sin(a*i),u=(l*h+s*d)*n;e.x=t+u,e.v=n*a*(s*h-l*d)-r*o*u}let s=Math.max(1,Math.abs(t)),n=Math.abs(e.x-t)<5e-4*s&&Math.abs(e.v)<.005*s;return n&&(e.x=t,e.v=0),!n}let o={amount:3.55,stack:3,select:.45,selectReach:1.6,selectSpread:1.2,selectLeave:.5,reach:1.65,spread:3,hold:.2,riseSpeed:60,fadeSpeed:5.5,spreadSpeed:5,cover:.9,coverUntil:.1,coverFadeSpeed:10,halo:.35},r={...o,reach:.7,spread:.7,riseSpeed:24,coverUntil:.5},i={hold:.05,riseSpeed:90,fadeSpeed:11,spreadSpeed:10},l={...o,stack:3.5,hold:.5},s={...r,stack:l.stack,hold:l.hold},n={on:!0,strength:.3,strengthDark:.16,press:1,size:.9,sizeMin:36,sizeMax:180,rise:.24,riseBounce:.2,fade:.42},h={on:!0,smallUntil:72,smallReach:4,smallReachPerPx:.15,reach:3,reachPerPx:.04,reachMax:10,resistance:.55,follow:.18,followPerPx:5e-4,release:.5,releaseBounce:.42,stretch:.5,stretchPerSpeed:7e-5,stretchPerDrift:5e-5,smallStretchMax:.2,stretchMax:.12,driftIn:12,driftOut:10},d={on:!0,reach:1.2,reachMin:2,reachMax:6,light:.07,lightFade:1};function u(e){return d.on?Math.min(Math.max(d.reach*e,d.reachMin),Math.max(d.reachMin,d.reachMax)):0}let f=new WeakSet,c="default",m=new Set,g=`[data-glass-tempo=quick]{--glass-swap-time:.25s;--glass-swap-ease:cubic-bezier(0.23,1,0.32,1);--glass-letter-time:.25s;--glass-letter-ease:cubic-bezier(0.23,1,0.32,1)}
[data-glass-tempo=default]{--glass-swap-time:.38s;--glass-swap-ease:cubic-bezier(.2,.8,.2,1);--glass-letter-time:.4s;--glass-letter-ease:ease-out}`;function p(e,t,a=.55){return t>0?Math.sign(e)*t*(1-1/(Math.abs(e)*a/t+1)):0}let b=(e,t,a)=>e+(t-e)*a,x=(e,t=0,a=1)=>Math.max(t,Math.min(a,e)),w=(e,t,a)=>{let o=x((a-e)/(t-e));return o*o*(3-2*o)},v=e=>!!e&&"transparent"!==e&&!/rgba\(.*,\s*0\)$/.test(e)&&!/\/\s*0\)$/.test(e),y=["uDrops[0]","uDrops[1]","uDrops[2]","uDrops[3]"],M=`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`,S=`#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
// The body's four corners, where they differ (GlassLens.corners): top left, top right, bottom
// right, bottom left. uCorners is their radius, uFieldCorners the radius the bend follows at each
// (as uRadius and uFieldRadius, which all four equal on every other glass).
uniform vec4 uCorners, uFieldCorners;
uniform vec3 uDrop;
// More droplets (GlassLens.droplets), four at most: centre, radius, bridge softness.
uniform vec4 uDrops[4];
uniform float uDropCount;
uniform vec4 uBlob;
uniform vec2 uBlobShape, uBlobNeck, uBlobFade;
uniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;
uniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;
uniform float uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth, uBorderAlpha;
// An outline (GlassLens.outline): its colour and opacity, and its width.
uniform vec4 uOutline;
uniform float uOutlineWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;
uniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;
uniform vec2 uRadial;
uniform vec4 uBezel;
uniform float uBezelShine;
uniform vec4 uGlow;
uniform vec2 uGlowHalo;
uniform float uGlowBlob;
uniform vec4 uLight;
uniform vec4 uBlobMat;
uniform vec4 uBlobLine;
uniform vec4 uBlobLook;
// The frost of large glass, worked out beforehand at a fraction of the size (FROST_PASS in the
// engine). uFrostPass.x: 0 = no such picture, the frost is worked out here as ever; 1 = this draw
// is that picture; 2 = this draw reads it. Then how many pixels one of its texels covers each
// way, and 1 / (that x the picture's size), to find a pixel in it.
uniform sampler2D uFrostPic;
uniform vec4 uFrostPass;
// How many halvings smaller the picture of the page was painted (BACK_SKIP in the engine): its
// mip levels are read that many lower.
uniform float uBackSkip;
uniform float uCssPx;
uniform sampler2D uAround;
uniform vec4 uAroundBox;
uniform float uAroundScale, uReach;
uniform vec4 uMirror, uSeen;
uniform vec2 uBounce;
uniform float uFall, uSoft;
uniform vec2 uUnder;
// The glass this one melts into (COHESION), up to four, in this glass's design units. uNear: centre
// (from the lens centre) and half size. uNearShape: corner radius, the radius its bend follows (as
// uFieldRadius), the bridge's softness, bevel. What the two share across the bridge: uNearTint
// (tint colour and how much of it covers clear glass, or the colour of tinted glass), uNearLine
// (rim line colour and opacity), uNearLook (bend, 1 = clear, rim line width, cursor light angle),
// uNearShade (shadow, its softness and offset, its design unit in this glass's), uNearMirror (as
// uMirror.z, uReach and uSoft, and how much it mirrors, \xd7 this glass's) and the light of a press,
// uNearGlow and uNearLight (as uGlow and uLight).
// uNearPair: 1 = that glass's canvas lies over this one's; how joined the two are (0 = apart, 1 =
// the bridge between them has some body: the light of a press on either fills both).
uniform float uNearCount;
uniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];
uniform vec2 uNearPair[4];
// How far the light of a press runs into the glass it reaches before it has faded (\xd7 its half height).
uniform float uNearFade;
out vec4 outColor;

// design units -> texture uv (textures are uploaded flipped: top row at v = 1)
vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// What surrounds the glass (GlassLens.reflection), at a point of the canvas in design units and
// blurred over spread. Where the picture is empty, or there is none, it is the surface colour.
vec3 around(vec2 d, float spread) {
  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));
  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// Frosted glass: the backdrop under a gaussian blur of deviation sigma (design units),
// gathered from 32 taps on a golden-angle spiral out to 2.5 deviations. Each tap reads a
// mip about as wide as the gap between taps, so the frost stays smooth while the backdrop moves.
vec3 frosted(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;
    total += w;
  }
  return sum / total;
}
// The sharp bend: the backdrop at p pushed by bend, its colours split slightly.
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// The body: a rounded box with a radius of its own in each corner. (The four distances agree
// where the quadrants meet: away from a corner, a rounded box does not depend on its radius.)
float bodyRect(vec2 p, vec4 r) {
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}
float melt(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(a, b, h) - k * h * (1.0 - h);
}
// The glass shape: a pill body, smoothly unioned with a separating droplet.
float bodyShape(vec2 p) {
  float body = bodyRect(p - vec2(uBodyX, 0.0), uCorners);
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  // A row of droplets: each melts into the body and the droplets before it, so they leave as a chain.
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uDropCount) break;
    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));
  }
  return body;
}
// ...and with the optional second box (uBlobShape.y = its bridge softness, 0 = none).
float blobSoft(vec2 p) {
  float k = uBlobShape.y;
  if (uBlobNeck.y > 0.0) {
    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;
    // A peaked falloff: as the softness drops, the bridge thins into a thread before it breaks.
    k *= exp(0.2 - sqrt(n * n + 0.04));
  }
  // On a small body the bridge belongs to the side that faces the second box: towards the far
  // edge the softness fades out (uBlobFade: how much, and how far in), or it raises a ridge there.
  if (uBlobFade.x > 0.0) {
    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));
    k *= mix(1.0, back, uBlobFade.x);
  }
  return max(k, 1e-3);
}
// The glass's own shape: the body, its droplet and its blob.
float selfShape(vec2 p) {
  float s = bodyShape(p);
  if (uBlobShape.y <= 0.0) return s;
  return melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), s, blobSoft(p));
}
// A glass this one melts into (COHESION): a rounded box.
float nearBox(int i, vec2 p) {
  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);
}
// The shape: its own, melted into every glass within reach.
float shape(vec2 p) {
  float s = selfShape(p);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));
  }
  return s;
}
// What casts the drop shadow: the body alone once a blob has a glass of its own.
float caster(vec2 p) {
  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);
}
// The body with corners at least as round as the bend is deep (see uBand in main).
float field(vec2 p) {
  float f = bodyRect(p - vec2(uBodyX, 0.0), uFieldCorners);
  if (uBlobShape.y > 0.0) f = melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), f, blobSoft(p));
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));
  }
  return f;
}
// The reference darkens linear colour; on sRGB values the same factor is k^(1/2.2).
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}
// Radial bend (the SVG card's): towards the centre, strongest at the rim, fading over the
// half size. uRadial is the full bend per axis (design units); uEdgeBand / 0.35 = bendDepth.
float radialRatio(float d) {
  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);
}
// d = shape(q): the caller has it already.
vec2 radialBend(vec2 q, float d) {
  vec2 c = q - vec2(uBodyX, 0.0);
  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);
  return -c / max(length(c), 1e-4) * k * uRadial;
}
// Frost after the bend: every tap is bent on its own, and taps outside the glass are left
// out (the SVG filter saw nothing beyond the card), so the rim keeps its colour.
vec3 frostedRadial(vec2 q, float dq, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    vec2 t = q + r * vec2(cos(a), sin(a));
    // One shape per tap: it masks the tap and bends it.
    float dt = shape(t);
    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);
    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;
    total += w;
  }
  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);
}
// How much of the frost this deep in the glass is read from the picture (0 = worked out here).
// Within four of the picture's texels of the rim it is worked out in full: it changes too fast
// there for a smaller picture. The picture fades in over the inner half of that band.
float frostDeep(float d) {
  if (uFrostPass.x < 1.5) return 0.0;
  float band = 4.0 * uFrostPass.y * uDevicePx;
  return 1.0 - smoothstep(-band, -0.5 * band, d);
}
vec3 frostPicture() {
  return texture(uFrostPic, gl_FragCoord.xy * uFrostPass.zw).rgb;
}

void main() {
  // The frost's own pass draws one texel for every uFrostPass.y pixels each way, and a little
  // past the rim, so that a pixel on the rim finds its neighbours in the picture.
  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;
  vec2 fc = pre ? gl_FragCoord.xy * uFrostPass.y : gl_FragCoord.xy;
  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;
  vec2 px = vec2(fc.x, uSize.y - fc.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);

  // Melted into other glass (COHESION), both canvases draw one body: each its own side of the line
  // where the two glasses are as near (side: how much nearer the nearest neighbour is here). What
  // the look depends on is shared across the bridge: a neighbour takes r / (1 + Σ r) of it, none
  // deep in this glass, half on that line, all of it deep in its own glass. Both canvases work out
  // the same values on the line, so it does not show. Without neighbours, each is this glass's own.
  float side = -1.0;
  float share = 1.0;
  float mine = dist;
  float nearTotal = 1.0;
  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float scale = 1.0;
  float bevel = uBevel;
  float refract = uRefract;
  float blurShift = uBlurShift;
  float shadowAmount = uShadow;
  float shadowSoft = uShadowSoft;
  float shadowOffset = uShadowOffset;
  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float ly = local.y;
  vec2 lightDir = uLightDir;
  vec3 lineColor = uBorder;
  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;
  float lineWidth = uBorderWidth;
  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);
  float glowNear = 0.0;
  float lightNear = 0.0;
  float ownLight = 1.0;
  if (uNearCount > 0.0) {
    mine = selfShape(local);
    float nearest = 1e9;
    float sumScale = 1.0;
    float sumBevel = uBevel;
    float sumRefract = uRefract;
    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);
    vec3 sumPlace = vec3(ny, nx, ly);
    vec2 sumDir = uLightDir;
    vec3 sumLine = uBorder * lineAlpha;
    float sumAlpha = lineAlpha;
    float sumWidth = uBorderWidth * lineAlpha;
    vec3 sumMirror = mirrorShape;
    float apartAll = 0.0;
    float glowJoined = 0.0;
    float lightJoined = 0.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float d = nearBox(i, local);
      nearD[i] = d;
      nearest = min(nearest, d);
      // How far this point has gone over to the neighbour: 0 to 1 across the bridge's softness.
      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);
      nearT[i] = t;
      float r = t / max(1.0 - t, 1e-4);
      nearTotal += r;
      vec4 n = uNear[i];
      sumScale += r * uNearShade[i].w;
      sumBevel += r * uNearShape[i].w;
      sumRefract += r * uNearLook[i].x;
      sumShadow += r * uNearShade[i].xyz;
      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);
      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));
      float a = uNearLine[i].w;
      sumLine += r * a * uNearLine[i].rgb;
      sumAlpha += r * a;
      sumWidth += r * a * uNearLook[i].z;
      sumMirror += r * uNearMirror[i].xyz;
      // The light of a press on either glass: shared like the rest while they are apart, and all of
      // it everywhere once they are joined, so it runs on through the whole body.
      // ...fading as it goes deeper into this glass from the line between them, as a reflection would.
      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));
      float apart = r * (1.0 - join);
      apartAll += apart;
      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);
      float glow = uNearGlow[i].w * exp(-dot(gd, gd));
      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);
      glowNear += apart * glow;
      lightNear += apart * light;
      glowJoined += join * glow;
      lightJoined += join * light;
    }
    side = mine - nearest;
    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);
    // Lengths built into the look (in design units) follow the shared design unit.
    scale = sumScale / nearTotal;
    bevel = sumBevel / nearTotal;
    refract = sumRefract / nearTotal;
    blurShift = uBlurShift + log2(max(scale, 1e-3));
    shadowAmount = sumShadow.x / nearTotal;
    shadowSoft = sumShadow.y / nearTotal;
    shadowOffset = sumShadow.z / nearTotal;
    ny = sumPlace.x / nearTotal;
    nx = sumPlace.y / nearTotal;
    ly = sumPlace.z / nearTotal;
    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);
    lineAlpha = sumAlpha / nearTotal;
    if (sumAlpha > 1e-4) {
      lineColor = sumLine / sumAlpha;
      lineWidth = sumWidth / sumAlpha;
    }
    mirrorShape = sumMirror / nearTotal;
    glowNear = glowNear / nearTotal + glowJoined;
    lightNear = lightNear / nearTotal + lightJoined;
    ownLight = 1.0 - apartAll / nearTotal;
  }

  // Drop shadow: tight + ambient, kept near the glass, faded before the canvas edge.
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  // (uShadowFlush: the shadow is whole from the edge on, with no lighter band between it and the glass.)
  float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);
  float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));
  float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));
  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));
  float sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  // Glow (see below): its strength here. It stays inside the glass unless a halo is asked for
  // (uGlowHalo: 1 = around the body, 2 = around the blob; and how much).
  float glowAt = 0.0;
  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    glowAt = uGlow.w * exp(-dot(gd, gd));
    if (uGlowHalo.x > 0.5) {
      // Past that edge it brightens the page the same way: the page's own colour at its
      // brightest, laid over just thick enough to lift the surface colour to L^(1 / (1 + halo)).
      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : bodyRect(local - vec2(uBodyX, 0.0), uCorners);
      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);
      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);
      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);
      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));
    }
  }

  // Outside the glass the shadow (and the halo) is the whole pixel: about half of every canvas
  // stops here, before the bevel, the bend and the light are worked out.
  float aa = max(fwidth(dist), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  // Past the line, the neighbour's own canvas draws the body: here only this glass's share of the
  // shadow the two cast together. Along the line the two canvases cross-fade over a few px: the
  // one beneath draws its glass a little past the line, and the one above fades in over it, so
  // what little the two pictures differ by (each blurs its own picture of the page) does not show
  // as a line. cover: how much of the glass this canvas draws here.
  float cover = 1.0;
  if (uNearCount > 0.0) {
    outsideCol *= share;
    float fade = 4.0 * uCssPx;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float s = mine - nearD[i];
      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);
      else cover *= smoothstep(fade, -fade, s);
    }
    if (cover <= 0.0 && !pre) {
      outColor = outsideCol * (1.0 - mask);
      return;
    }
  }
  if (mask <= 0.0 && !pre) {
    outColor = outsideCol;
    return;
  }

  // The lighting belongs to the body. A melted blob takes none of it (no reflection, inner
  // shading, rim light or caustic): its face stays flat, and the light fades out where it begins.
  float lit = 1.0;
  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners));
  // A blob with a glass of its own: its tint, frost and bend take over where the light leaves.
  float own = (1.0 - lit) * uBlobLine.z;
  float frostCover = mix(uFrost, uBlobMat.x, own);
  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);
  float bendCurve = mix(uBendCurve, uBlobMat.z, own);
  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);

  // Surface normal from the bevel height field.
  float e = 1.25 * scale;
  float h = height(local, bevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
  if (uTextured > 0.5 && uBezel.x > 0.0) {
    // Bezel bend (Glisse's optics, MIT). uBezel: the bevel's width, the pull at the very edge
    // (design units), the zoom, and how far apart the colours are read along the pull.
    // The way in from the rim turns smoothly round each corner: that of a shape whose corners
    // are at least as round as the bevel is wide (the field; see uFieldRadius).
    float fd = field(local);
    vec2 way = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    float x = clamp(-dist / uBezel.x, 0.0, 1.0);
    float pull = uBezel.y * (1.0 - sqrt((2.0 - x) * x));
    vec2 middle = uCenter + vec2(uBodyX, 0.0);
    vec2 base = middle + (local - vec2(uBodyX, 0.0)) / uBezel.z - way * pull;
    vec2 spread = way * pull * uBezel.w;
    // (Read apart by under a fifth of a device px, the colours are one reading.)
    bool split = dot(spread, spread) * uUnit * uUnit >= 0.04;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted: each colour gathers its own patch, where the weight of its readings lies.
      // (Deep in large glass it is read from the frost's own picture, as on every other bend.)
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) {
        vec3 here = split
          ? vec3(frosted(base + spread * 0.7778, frostBlur).r, frosted(base, frostBlur).g, frosted(base - spread * 0.7778, frostBlur).b)
          : frosted(base, frostBlur);
        frost = mix(here, frost, deep);
      }
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = frost;
    } else if (split) {
      // Seven readings along the bend: red weighted to the far end, blue to the near, green
      // between, each as soft as the readings are apart, so the colours run into each other.
      float wide = max(log2(max(length(spread) * uUnit / 3.0, 1.0)), 0.0);
      vec3 a = backdrop(toUv(base + spread), wide);
      vec3 b = backdrop(toUv(base + spread * 0.6667), wide);
      vec3 c = backdrop(toUv(base + spread * 0.3333), wide);
      vec3 d = backdrop(toUv(base), wide);
      vec3 f = backdrop(toUv(base - spread * 0.3333), wide);
      vec3 g = backdrop(toUv(base - spread * 0.6667), wide);
      vec3 k = backdrop(toUv(base - spread), wide);
      glass = vec3(
        (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
        (b.g * 0.3333 + c.g * 0.6667 + d.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
        (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5);
    } else {
      glass = backdrop(toUv(base), 0.0);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {
    // Radial bend, then frost: the old SVG card's rim.
    float ratio = radialRatio(dist);
    float sharpLod = max(uBlurShift, 0.0);
    if (uFrostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;
    } else {
      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5) {
    // Refraction: magnify the middle, bend inwards at the rim, split colours slightly.
    // A lens with square corners (uBand > 0) bends deeper than its corner radius. The
    // bend then follows a shape whose corners are at least that round: on the real
    // shape its direction would break along the diagonals. Mask and light keep the real shape.
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = field(local);
      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);
    float split = uDisp * 0.35 * (1.0 - own);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);
    vec2 at = uCenter + magnified;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted (inside the glass only: outside, nothing of it shows). The frost hides the
      // colour split, so one bent point is enough; uFrostMix lets the sharp bend show through.
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;
    } else {
      glass = bent(at, bend, split, lod);
    }
    // Vibrancy: what shows through, more (or less) saturated; a blob's own glass has its own.
    float vivid = mix(uSaturation, uBlobLook.w, own);
    if (vivid != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, vivid), 0.0);
  } else {
    // Tinted glass: its own colour in the middle, thinning towards the rim.
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  // (The frost's own pass ends here: where there is no frost, its picture is empty.)
  if (pre) {
    outColor = vec4(0.0);
    return;
  }

  // Top reflection.
  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;
  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass *= topDim;
  vec3 seenThrough = glass;

  // Frosted resting state: a still lens is the flat highlight colour.
  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));
  // Melted into a neighbour (COHESION), the glass turns into that one's tint or colour across the
  // bridge. Clear glass beside tinted turns all the way by the line, for the tinted side cannot
  // draw what lies behind: that one keeps its own look, and the clear side meets it there.
  float mirrorShare = 1.0;
  if (uNearCount > 0.0) {
    vec3 sumLook = glass;
    float sumW = 1.0;
    float sumMirrors = 1.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      bool clearNear = uNearLook[i].y > 0.5;
      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));
      float w = t / max(1.0 - t, 1e-4);
      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;
      sumLook += w * look;
      sumW += w;
      sumMirrors += w * uNearMirror[i].w;
    }
    glass = sumLook / sumW;
    // What it mirrors is shared the same way: towards tinted glass, which mirrors nothing, it fades
    // out. Each canvas mirrors its own picture of the surroundings, so the mirror fades out across
    // the bridge too, to nothing on the line: the middle of one body mirrors nothing anyway.
    mirrorShare = sumMirrors / sumW;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);
    }
  }

  // Inner shading: just inside the rim, a wide band on the left, a deep ring.
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float inner = uInner * lit;
  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  // Rim light + fresnel; leans a little towards the cursor when there is one.
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.4;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  float back = mix(left, away, lean);
  // What this point of the glass mirrors. The bevel is a curved mirror: its very edge looks far
  // out, the way the rim faces there, and the look shortens with depth, down to nothing at the
  // band's inner end (uMirror.z). So a neighbour's picture is squeezed into the rim, deepest
  // where it is nearest and thinner as the rim turns away from it: a crescent on a round glass,
  // on a pill a band that tapers round the ends. Each point gathers a soft patch of the
  // surroundings (uSoft wide) at three places along its look, so the picture has no hard edge.
  // What the glass lies on is gathered the same way on the rim's inner side, as far in as the
  // look goes out (no further than the glass's shorter half): the mirror shows what differs from
  // that, so a picture the glass lies on is not taken for a neighbour. It counts once it differs
  // from the page's surface by more than a neighbour's colour can reach in through those soft
  // patches (uUnder: from where, and where in full): on a plain page it is the surface itself.
  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);
  float look = mirrorShape.y * (1.0 - into);
  vec2 rimAt = uCenter + local - dir * dist;
  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;
  bool mirrors = uMirror.x + uMirror.y > 0.0 && into < 1.0;
  float inside = min(uHalf.x, uHalf.y);
  vec3 seen = vec3(0.0);
  vec3 under = mirrors ? vec3(0.0) : uSurface;
  for (int i = 0; i < 3; i++) {
    float ahead = look * (0.4 + 0.3 * float(i));
    vec2 at = rimAt + dir * ahead;
    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];
    if (mirrors) {
      vec2 below = rimAt - dir * min(ahead, inside);
      under += (around(below, mirrorShape.z) * 0.4 + around(below + across, mirrorShape.z) * 0.3 + around(below - across, mirrorShape.z) * 0.3) * uSeen[i];
    }
  }
  vec3 lies = abs(under - uSurface);
  under = mix(uSurface, under, smoothstep(uUnder.x, uUnder.y, max(max(lies.r, lies.g), lies.b)));
  // The light is white where it lands; the far side and the bottom are lit by what bounces back
  // from the surroundings, and take their colour (white from anything dark or grey).
  float seenMax = max(max(seen.r, seen.g), seen.b);
  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);
  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);
  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;

  // Reflection: the rim mirrors what differs from what the glass lies on (the page's surface, or
  // the picture under it). A neighbour of another colour shows on the rim that faces it; a darker
  // one dims it a little. What lies under the glass itself shows through it and is mirrored
  // nowhere: the tint covers the glass to its edge.
  // (uMirror: on the line, in the band inside it, that band's depth, the dimming. uSeen.w: the gain.)
  // much: how far what is seen differs from what is under; hue: that difference at full strength.
  vec3 differs = (seen - under) * uSeen.w;
  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));
  vec3 hue = differs / max(much, 1e-4);
  much = min(much, 1.0);
  // On the rim it is the rim light's own line, no thicker; the band begins inside that line.
  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);
  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;
  // What it lacks of the colour under the glass is taken out of the glass; then the glass is
  // lifted towards the neighbour's colour: dark glass mirrors it on any page.
  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;
  glass += max(clamp(under + hue, 0.0, 1.0) - glass, 0.0) * mirror;

  // Glow: light let in at one point, fading smoothly with distance. It brightens whatever glass
  // is near, evenly from the middle to the rim, a melted blob included (the halo is above),
  // unless the light is kept to the body (uGlowBlob: how much of it the blob takes).
  // Melted, the light of a press on a neighbour runs on into this side of the bridge.
  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);
  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;
  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;

  // Pointer light (LIGHT): white laid over the glass, strongest where the press landed and falling
  // off evenly to nothing at its radius. (uLight: its centre, its radius, how white.)
  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (uNearCount > 0.0) white = white * ownLight + lightNear;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  // Caustic: warm light gathering inside the bottom edge.
  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;

  // Bordered body (outline buttons): a flat line just inside the edge.
  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);
  // An outline on the very edge, over that line: what is left of the line shows just inside it.
  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);
  // The light on a bezel's rim (Glisse's, as iOS draws it): a line brightest at the very edge
  // and gone 1.22px in, slightly bowed. A light from the upper left lights the left side and the
  // top, its echo the right side and the bottom; it fades out over the corners between and is a
  // little wider on the two it faces.
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.22 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
  }
  // ...and the line of a blob with its own glass, in its own shade.
  glass = mix(glass, vec3(uBlobLine.w), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);
  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);
  // Front layer (selected labels) sits on the frosted pill and fades as the lens clears.
  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * cover * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
}
`;e.s(["J",0,{wait:.117,lead:.05,stagger:.02,from:.5,seed:.35,grown:.55,grownStep:.05,overshoot:.06,softness:.26},"M",0,d,"e",0,120,"W",0,o,"I",0,r,"m",0,{weight:6,openSpeed:11,openDamping:1,closeSpeed:26,detachAt:.1,snapSpeed:5.6,neckSoftness:50,neckPull:11,kick:6,recoilSpeed:4,recoilDamping:1,triggerJolt:0,panelJolt:0,triggerSag:6,itemsAt:.85,itemsGap:.06,itemsFade:.22,smallNeckSoftness:14,smallEdgeFade:1,smallEdgeReach:.5,smallNeck:.6,smallNeckWide:1.2},"z",0,f,"s",0,n,"t",0,{open:.94,openBounce:.18,close:.56,closeBounce:.1,lead:1.6,follow:1.4,round:.34,roundFrom:.35,roundUntil:.8,labelFrom:.02,labelTo:.3,labelBlur:3,contentFrom:.4,contentTo:.9,closeFade:.12,contentBlur:6,frostFrom:0,frostTo:.3},"c",0,{openSpeed:30,openDamping:1,crossSpeed:16,crossDamping:.58,pinch:0,calmSpeed:12,closePace:1.7,labelOut:.02,contentFade:.75,labelBlur:0,contentBlur:5.5,zoom:1,gooey:0,softness:40,seed:1,cornersFrom:.3,weight:8,kick:8,swingSpeed:17.5,swingDamping:.6,throw:80,openDelay:.1,drop:60,dropDelay:.2,dropSpeed:9,dropDamping:1,closeDelay:0,closeSoft:1,closeSpeed:14,closeFade:.12,closeGlowReach:1,closeKick:1,frostFrom:0,frostTo:.05},"R",0,l,"H",0,s,"n",0,h,"o",0,{stretch:{open:2.12,close:1.12},morph:{open:3.4,close:2.08},menu:{open:.4,close:.27}},"k",0,{press:{omega:16,zeta:.6},hoverX:{omega:17,zeta:.42},hoverY:{omega:12,zeta:.34},dropletOut:{omega:5,zeta:.72},dropletIn:{omega:13,zeta:.7},budBody:{omega:9,zeta:.6},budOut:{omega:10.8,zeta:.75},budIn:{omega:31.46,zeta:1},slide:{omega:14,zeta:.75},drag:{omega:40,zeta:.999}},"V",0,g,"O",0,x,"N",0,u,"_",0,function(){return void 0===t&&(t=function(){let e=document.createElement("canvas"),l=e.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!l)return null;let s=(e,t)=>{let a=l.createShader(e);return a?(l.shaderSource(a,t),l.compileShader(a),a):null},c=s(l.VERTEX_SHADER,M),m=s(l.FRAGMENT_SHADER,S),g=l.createProgram();if(!c||!m||!g)return null;if(l.attachShader(g,c),l.attachShader(g,m),l.linkProgram(g),!l.getProgramParameter(g,l.LINK_STATUS)){for(let e of[c,m])l.getShaderParameter(e,l.COMPILE_STATUS)||console.warn("[liquid-glass] shader failed to compile",l.getShaderInfoLog(e));return null}l.useProgram(g),l.bindBuffer(l.ARRAY_BUFFER,l.createBuffer()),l.bufferData(l.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),l.STATIC_DRAW);let v=l.getAttribLocation(g,"a");l.enableVertexAttribArray(v),l.vertexAttribPointer(v,2,l.FLOAT,!1,0,0);let T=()=>{let e=document.createElement("canvas");return{canvas:e,ctx:e.getContext("2d")}},B=e=>{l.texParameteri(l.TEXTURE_2D,l.TEXTURE_WRAP_S,l.CLAMP_TO_EDGE),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_WRAP_T,l.CLAMP_TO_EDGE),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_MAG_FILTER,l.LINEAR),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_MIN_FILTER,e?l.LINEAR_MIPMAP_LINEAR:l.LINEAR)},k=e=>{let t=l.createTexture();return l.bindTexture(l.TEXTURE_2D,t),l.texImage2D(l.TEXTURE_2D,0,l.RGBA,1,1,0,l.RGBA,l.UNSIGNED_BYTE,new Uint8Array(4)),B(e),e&&l.generateMipmap(l.TEXTURE_2D),t},E=T(),R=(e,t,a,o)=>{let r=t.width,i=t.height;if(e.tex&&e.w===r&&e.h===i?l.bindTexture(l.TEXTURE_2D,e.tex):(e.tex&&l.deleteTexture(e.tex),e.tex=l.createTexture(),l.bindTexture(l.TEXTURE_2D,e.tex),B(a),l.texStorage2D(l.TEXTURE_2D,a?Math.floor(Math.log2(Math.max(r,i)))+1:1,l.RGBA8,r,i),e.w=r,e.h=i,o=null),o&&E.ctx){let e=Math.min(r,Math.max(E.canvas.width,o.w)),a=Math.min(i,Math.max(E.canvas.height,o.h));(E.canvas.width!==e||E.canvas.height!==a)&&(E.canvas.width=e,E.canvas.height=a),o={x:Math.min(o.x,r-e),y:Math.min(o.y,i-a),w:e,h:a};let s=E.ctx;s.globalCompositeOperation="copy",s.imageSmoothingEnabled=!1,s.drawImage(t,o.x,o.y,o.w,o.h,0,0,o.w,o.h),l.texSubImage2D(l.TEXTURE_2D,0,o.x,i-o.y-o.h,l.RGBA,l.UNSIGNED_BYTE,E.canvas)}else o=null,l.texSubImage2D(l.TEXTURE_2D,0,0,0,l.RGBA,l.UNSIGNED_BYTE,t);return a&&l.generateMipmap(l.TEXTURE_2D),o??null},F=T(),L=T();if(!F.ctx||!L.ctx)return null;let C=new Map,N=0,A=(e,t)=>{let a=T();return a.canvas.width=e,a.canvas.height=t,a},D=new Map,z=T();if(!z.ctx)return null;let P=[],U=new Map,X=!1,_=!1,I={back:k(!0),front:k(!1)};l.activeTexture(l.TEXTURE3),l.bindTexture(l.TEXTURE_2D,I.front),l.activeTexture(l.TEXTURE0),l.pixelStorei(l.UNPACK_FLIP_Y_WEBGL,!0),l.pixelStorei(l.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),l.uniform1i(l.getUniformLocation(g,"uBack"),0),l.uniform1i(l.getUniformLocation(g,"uFront"),1),l.uniform1i(l.getUniformLocation(g,"uAround"),2);l.uniform1i(l.getUniformLocation(g,"uFrostPic"),3);let O=l.getUniformLocation(g,"uFrostPass"),W=0,G={tex:null,fbo:null,w:0,h:0,broken:!1},H=new Map,Y=e=>(H.has(e)||H.set(e,l.getUniformLocation(g,e)),H.get(e)??null),q=[],$=[],j=[],J=(e,t,a,o,r)=>{$.push(e),j.push(void 0===a?1:void 0===o?2:void 0===r?3:4),q.push(t,a??0,o??0,r??0)},K=new Map,V=new WeakMap,Q=new Set,Z=window.matchMedia("(prefers-reduced-motion: reduce)"),ee=!1,et=document.createElement("canvas");et.width=et.height=1;let ea=et.getContext("2d",{willReadFrequently:!0}),eo=/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i,er=new Map,ei={x:0,y:0,active:!1,moved:!1,mix:0},el={x:0,y:0,over:null,id:-1},es=new Map,en=!1,eh=e=>e.canvas.parentElement,ed=e=>!!e.blob&&Math.abs(el.x-(e.sx-e.bodyX+e.blob.x))<=e.blob.hx&&Math.abs(el.y-(e.sy+e.blob.y))<=e.blob.hy,eu=(e,t)=>{if((Math.abs(el.x-t.sx)>t.hx||Math.abs(el.y-t.sy)>t.hy)&&!ed(t))return!1;if(t.free)return!0;let a=eh(e);return!!a&&el.over instanceof Node&&a.contains(el.over)&&!a.matches(':disabled, [data-disabled], [aria-disabled="true"]')},ef=(e,t,o)=>{let r=es.get(e);if(!r)return!1;let i=r.press||r.key,l=n.on&&i?n.press:0;if(o){let e=r.glow.x!==l;return r.glow.x=l,r.glow.v=0,e}return a(r.glow,l,i?{omega:2*Math.PI/Math.max(n.rise,.01),zeta:x(1-n.riseBounce,.05,1)}:{omega:2*Math.PI/Math.max(n.fade,.01),zeta:1},t)},ec=":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])",em=new Map,eg=(e,t=!1)=>{if(t)return{...eg(e),...i};if(e<=0)return o;if(e>=1)return r;let a={...o};for(let t of Object.keys(a))a[t]=b(o[t],r[t],e);return a},ep=(e,t,a,o,r,i=!1,l=!1)=>{let s=eh(e);if(!s)return null;let n=em.get(e);n||em.set(e,n={glow:{x:0,v:0},spread:{x:0,v:0},x:0,y:0,hold:0,level:0,small:0,height:0,by:-1,key:!1,choice:!1,halo:!1,brief:!1});let h=s.getBoundingClientRect();n.glow.x<.08&&(n.spread.x=n.spread.v=0),n.x=void 0===t?0:x(t-(h.left+h.width/2),-h.width/2,h.width/2),n.y=void 0===a?0:x(a-(h.top+h.height/2),-h.height/2,h.height/2),n.choice=!!o,n.halo=i,n.brief=l,n.height=(o??r??s).offsetHeight,n.small=o?0:1-w(2,2.4,(r??s).offsetWidth/Math.max(n.height,1));let d=eg(n.small,n.brief);return n.level=Math.min(Math.max(n.glow.x,0)+(o?d.select:1),d.stack),n.hold=d.hold,eY(),n},eb=(e,t,o)=>{let r=em.get(e);if(!r)return!1;if(o){let e=0!==r.glow.x;return r.glow.x=r.glow.v=r.spread.x=r.spread.v=r.hold=0,e}let i=-1!==r.by||r.key||r.hold>0,l=r.hold>0;r.hold=Math.max(0,r.hold-t);let s=eg(r.small,r.brief),n=a(r.glow,i?r.level:0,{omega:i?s.riseSpeed:s.fadeSpeed,zeta:1},t),h=a(r.spread,i||r.glow.x>.004?1:0,{omega:s.spreadSpeed,zeta:1},t);return l||n||h&&r.glow.x>.004},ex=e=>{let t=em.get(e);if(!t||t.glow.x<=.004)return;let a=eg(t.small,t.brief),o=Math.max(.5,e.grow??1),r=x(t.spread.x),i=t.choice?a.selectReach+a.selectSpread*r:a.reach+a.spread*r;return{x:t.x/o,y:t.y/o,r:t.height*i,amount:Math.max(0,t.glow.x)*a.amount,blob:1,halo:t.halo?{around:"body",amount:a.halo}:void 0}},ew=new Map,ev=e=>{let t=ew.get(e);return t||ew.set(e,t={x:{x:0,v:0},y:{x:0,v:0},by:null,driftX:0,driftY:0,own:null,moved:"",scaled:""}),t},ey=(e,t)=>{let a=e.getBoundingClientRect();return{x:a.left+a.width/2-t.x.x,y:a.top+a.height/2-t.y.x}},eM=(e,t)=>{t.by=null,e.held=!1},eS=(e,t,o)=>{let r=ew.get(e);if(!r&&void 0===e.grow)return!1;let i=eh(e);if(!i)return!1;let l=r??ev(e);l.by&&(!0!==e.pull||!h.on)&&eM(e,l);let s=1,n=1,d=!1;if(o)l.x.x=l.x.v=l.y.x=l.y.v=l.driftX=l.driftY=0;else if(l.by||0!==l.x.x||0!==l.y.x||0!==l.x.v||0!==l.y.v||0!==l.driftX||0!==l.driftY){let e=Math.max(i.offsetWidth,1),o=Math.max(i.offsetHeight,1),r=Math.max(e,o),u=r<=h.smallUntil,f=0,c=0,m=l.by;if(m){let a=ey(i,l),s=u?m.nowX-m.x-(a.x-m.cx):m.nowX-x(m.nowX,a.x-e/2,a.x+e/2),n=u?m.nowY-m.y-(a.y-m.cy):m.nowY-x(m.nowY,a.y-o/2,a.y+o/2),d=u?h.smallReach+h.smallReachPerPx*r:Math.min(h.reachMax,h.reach+h.reachPerPx*r);f=p(s,d,h.resistance),c=p(n,d,h.resistance),t>0&&(l.driftX+=((a.x-m.lastX)/t-l.driftX)*Math.min(1,t*h.driftIn),l.driftY+=((a.y-m.lastY)/t-l.driftY)*Math.min(1,t*h.driftIn)),m.lastX=a.x,m.lastY=a.y}else l.driftX=1>Math.abs(l.driftX)?0:l.driftX*Math.exp(-t*h.driftOut),l.driftY=1>Math.abs(l.driftY)?0:l.driftY*Math.exp(-t*h.driftOut);let g=m?{omega:2*Math.PI/(h.follow+h.followPerPx*m.size),zeta:1}:{omega:2*Math.PI/h.release,zeta:1-h.releaseBounce},b=a(l.x,f,g,t),w=a(l.y,c,g,t),v=u?h.smallStretchMax:h.stretchMax,y=(e,t,a)=>Math.min(v,h.stretch*Math.abs(e.x)/t+h.stretchPerSpeed*Math.abs(e.v)+h.stretchPerDrift*Math.abs(a)),M=y(l.x,e,l.driftX),S=y(l.y,o,l.driftY);s=(1+M)/Math.sqrt(1+S),n=(1+S)/Math.sqrt(1+M),d=!!m||b||w||0!==l.driftX||0!==l.driftY}let u=Math.abs(l.x.x)>.01||Math.abs(l.y.x)>.01,f=`${l.x.x.toFixed(3)}px`,c=`${l.y.x.toFixed(3)}px`,m=u?l.own?`calc(${l.own[0]} + ${f}) calc(${l.own[1]??"0px"} + ${c})`:`${f} ${c}`:"",g=e.grow??1,b=1e-4>Math.abs(s-1)&&1e-4>Math.abs(n-1),w=b?1===g?"":g.toFixed(4):`${(g*s).toFixed(5)} ${(g*n).toFixed(5)}`;(m!==l.moved||w!==l.scaled)&&(d=!0),m!==l.moved&&(i.style.translate=l.moved=m),w!==l.scaled&&(i.style.scale=l.scaled=w);let v=e.pulled??(e.pulled={x:0,y:0,sx:1,sy:1});return v.x=u?l.x.x:0,v.y=u?l.y.x:0,v.sx=b?1:s,v.sy=b?1:n,d},eT=e=>{let t=ei.x-e.screenX,a=ei.y-e.screenY,o=Math.hypot(t,a),r=e.cursorLight?ei.mix:0;return{aim:r>0&&o>.5?Math.round(360/Math.PI*Math.atan2(a,t))*Math.PI/360:-Math.PI/2,mix:r}},eB=(e,t)=>{let a=n.on&&!1!==t.pointerLight?x(e.glow.x):0;if(a<=0)return null;let o=.2126*t.surface[0]+.7152*t.surface[1]+.0722*t.surface[2],r=e.onBlob&&e.blob?Math.max(e.blob.hx,e.blob.hy):Math.max(t.hx,t.hy),i=x(2*n.size*r,n.sizeMin,Math.max(n.sizeMin,n.sizeMax));return[e.x,e.y,i,a*x(b(n.strengthDark,n.strength,w(.25,.6,o)))]},ek=Array.from({length:4},(e,t)=>["uNear","uNearShape","uNearTint","uNearLine","uNearLook","uNearShade","uNearMirror","uNearGlow","uNearLight"].map(e=>`${e}[${t}]`)),eE=Array.from({length:4},(e,t)=>`uNearPair[${t}]`),eR=4*ek[0].length+2,eF=e=>e.refraction?e.strength*Math.max(0,e.tune?.mirror??1)*x((1-e.refraction.frost)/.4):0,eL=new Map,eC=new Set,eN=!1,eA=(e,t)=>{let a=eh(e);if(!a||!t||t.width<2||t.height<2)return null;let o=t.scale&&t.scale>0?t.scale:1,r=Math.max(0,Math.min(t.radius,t.hx-.5,t.hy-.5)),i=t.refraction?(t.band??0)*t.unit:0;return{v:e,m:t,host:a,g:o,sx:t.screenX,sy:t.screenY,x:t.screenX+t.bodyX*o,y:t.screenY,hx:Math.max(t.hx,.5*t.unit)*o,hy:Math.max(t.hy,.5*t.unit)*o,r:r*o,fr:Math.min(Math.max(r,i),Math.max(0,Math.min(t.hx,t.hy)-.5))*o,rest:120*t.unit*o,du:t.unit*o}},eD=(e,t,a,o,r)=>{let i,l=1/e.du,s=t.m,n=s.refraction,h=s.border?Math.max(0,s.borderWidth??1):0,d=s.border??s.color;r.push((t.x-e.sx)*l,(t.y-e.sy)*l,t.hx*l,t.hy*l),r.push(t.r*l,t.fr*l,Math.max(a*l,.001),Math.max(s.bevel,2)*t.du*l),r.push(s.color[0],s.color[1],s.color[2],n?x(n.frost):0),r.push(d[0],d[1],d[2],h>0?x(s.borderAlpha??1):0),r.push((n?.refract??0)*t.du*l,+!!n,h*t.g*l,eT(s).aim),r.push(s.shadow*s.strength,s.shadowSoftness*t.du*l,s.shadowOffset*t.du*l,t.du*l);let u=(i=s.reflection?x(.55*s.reflection.height,24,96):0,{deep:.58*Math.max(1,Math.min(s.hx,s.hy,i||1/0)),reach:eF(s)>0&&s.reflection?i:0,soft:+i}),f=eF(e.m);r.push(u.deep*t.g*l,u.reach*t.g*l,u.soft*t.g*l,f>0?eF(s)/f:0);let c=s.glow??ex(t.v);c?r.push((t.sx+c.x*t.g-e.sx)*l,(t.sy+c.y*t.g-e.sy)*l,c.r*t.g*l,Math.max(0,c.amount)):r.push(0,0,1,0);let m=es.get(t.v),g=m?eB(m,s):null;g?r.push((t.sx+g[0]*t.g-e.sx)*l,(t.sy+g[1]*t.g-e.sy)*l,g[2]*t.g*l,g[3]):r.push(0,0,1,0),r.push(e.host.compareDocumentPosition(t.host)&Node.DOCUMENT_POSITION_FOLLOWING?1:0,o)},ez=(t,a,o,r)=>{let i,s,h,u=void 0!==r?r:t.lens(a),f=V.get(t);if(f||V.set(t,f={sent:[],box:""}),!u||u.width<2||u.height<2){t.ctx.clearRect(0,0,t.canvas.width,t.canvas.height),f.sent.length=0;return}let c=`${u.left}|${u.top}|${u.width}|${u.height}`;if(c!==f.box){f.box=c;let e=t.canvas.style;e.left=`${u.left}px`,e.top=`${u.top}px`,e.width=`${u.width}px`,e.height=`${u.height}px`}let m=Math.min(window.devicePixelRatio||1,2),g=Math.max(2,Math.round(u.width*m)),p=Math.max(2,Math.round(u.height*m));(t.canvas.width!==g||t.canvas.height!==p)&&(t.canvas.width=g,t.canvas.height=p,f.sent.length=0);let b=u.unit,w=u.refraction,v=!0,M=!!w&&w.paint.length>1,S=((e,t)=>{let a=e.refraction;if(!a||e.blob?.material||1>x(a.blurMix??1))return 0;let o=Math.max(0,a.blur??0)*Math.min(1,Math.max(.05,e.tune?.frostEdge??1))*t;return o>0?x(Math.floor(Math.log2(.8*o)-.5),0,2):0})(u,m),T=w?.part?((e,t,a,o,r,i)=>{let l=t.refraction;if(!l?.part||i||(l.blur??0)>0||(l.radial??0)>0||l.bezel&&l.bezel.depth>0||l.magnify<=-1||t.blob||t.droplet&&t.droplet.r>0||t.droplets?.length||!0===e.button&&d.on&&eL.get(e)?.length)return null;let s=t.unit,n=l.magnify>=0?1:1/(1+l.magnify),h=Math.max(t.hx,s/2)+2,u=Math.max(t.hy,s/2)+2,f=Math.abs(l.refract)*(1+.35*Math.abs(l.dispersion))*s,c=Math.max(l.blurCenter,l.blurEdge)+Math.log2(Math.max(s*a/2.27,.001)),m=2**(Math.ceil(Math.max(c,0))+2)+4,g=(e,t,o)=>{let r=Math.max(0,Math.floor(x(e*a,0,o)-m)),i=Math.min(o,Math.ceil(x(t*a,0,o)+m)),l=Math.min(o,32*Math.ceil((i-r)/32));return[Math.max(0,Math.min(r,o-l)),l]},[p,b]=g(t.cx+Math.min(0,n*(t.bodyX-h))-f,t.cx+Math.max(0,n*(t.bodyX+h))+f,o),[w,v]=g(t.cy-n*u-f,t.cy+n*u+f,r);return b*v<.85*o*r?{x:p,y:w,w:b,h:v}:null})(t,u,m,g,p,S):null;if(w){let e;(i=D.get(t))||D.set(t,i={back:{tex:null,w:0,h:0},front:{tex:null,w:0,h:0},w:0,h:0,skip:0,at:0,held:null});let a=performance.now(),r=i.w===g&&i.h===p&&i.skip===S,l=(e=i.held,!e||!!T&&e.x<=T.x&&e.y<=T.y&&e.x+e.w>=T.x+T.w&&e.y+e.h>=T.y+T.h);if(!(v=!o&&r&&l&&a-i.at<120)){let e=S?Math.max(2,Math.ceil(g/2**S)):g,t=S?Math.max(2,Math.ceil(p/2**S)):p,o=((e,t,a,o)=>{let r=`${e}x${t}|${a}x${o}`,i=C.get(r);if(!i){if(C.size>=12){let e="",t=1/0;for(let[a,o]of C)o.used<t&&([e,t]=[a,o.used]);let a=C.get(e);for(let e of a?[a.back,a.front]:[])e&&(e.canvas.width=e.canvas.height=0);C.delete(e)}C.set(r,i={back:A(e,t),front:null,used:0})}return a&&!i.front&&(i.front=A(a,o)),i.used=++N,i})(e,t,M?g:0,M?p:0);o.back.ctx.setTransform(1,0,0,1,0,0),o.back.ctx.clearRect(0,0,e,t),S?o.back.ctx.setTransform(e/u.width,0,0,t/u.height,0,0):o.back.ctx.setTransform(m,0,0,m,0,0),M&&o.front&&(o.front.ctx.setTransform(1,0,0,1,0,0),o.front.ctx.clearRect(0,0,g,p),o.front.ctx.setTransform(m,0,0,m,0,0)),(v=!1===w.paint(o.back.ctx,(o.front??L).ctx)&&r&&l)||(s=o,i.w=g,i.h=p,i.skip=S,i.at=a)}}q.length=$.length=j.length=0;let k=w?x((1-w.frost)/.4):0,E=u.strength*Math.max(0,u.tune?.mirror??1)*k,F=E>.001?u.reflection:void 0;if(a&&u.reflection&&!F){let e=U.get(t);e&&(e.due=!0)}if(F){let e=U.get(t);e||U.set(t,e={pic:{tex:null,w:0,h:0},w:0,h:0,at:0,left:0,top:0,reach:0,due:!0,timer:0,busy:!1});let r=e,i=x(.55*F.height,24,96),l=Math.max(2,Math.ceil((u.width+2*i)*.5)),s=Math.max(2,Math.ceil((u.height+2*i)*.5)),n=performance.now();if((a||F.live&&o||e.w!==l||e.h!==s||e.reach!==i)&&(e.due=!0),e.due&&e.w&&X&&!F.live&&n-e.at<2e3)e.busy=!0;else if(e.due&&e.w&&n-e.at<400)e.timer||(e.timer=window.setTimeout(()=>{r.timer=0,U.get(t)===r&&(t.repaint=!0,eY())},400-(n-e.at)));else if(e.due){e.due=!1,(z.canvas.width!==l||z.canvas.height!==s)&&(z.canvas.width=l,z.canvas.height=s);let t=z.ctx;t.setTransform(1,0,0,1,0,0),t.clearRect(0,0,l,s),t.setTransform(.5,0,0,.5,.5*i,.5*i),F.paint(t,i),h=e,e.w=l,e.h=s,e.at=n,e.left=u.left,e.top=u.top,e.reach=i,P.push(e),v=!1}J("uAroundBox",(e.left-u.left-e.reach)/b,(e.top-u.top-e.reach)/b,e.w/.5/b,e.h/.5/b),J("uAroundScale",.5*b),J("uReach",i/b)}else J("uAroundBox",0,0,1,1),J("uAroundScale",1),J("uReach",0);J("uTextured",+!!w),J("uRefract",w?.refract??0),J("uMag",w?.magnify??0),J("uDisp",w?.dispersion??0),J("uBlurCenter",w?.blurCenter??0),J("uBlurEdge",w?.blurEdge??0),J("uBlurShift",Math.log2(Math.max(b*m/2.27,.001))),J("uFrost",w?.frost??0),J("uBackSkip",S),J("uFrostBlur",Math.max(0,w?.blur??0)/b),J("uFrostMix",x(w?.blurMix??1));let _=Math.max(0,w?.radial??0);J("uRadial",_*window.innerWidth/b,_*window.innerHeight/b);let H=w?.bezel&&w.bezel.depth>0?w.bezel:void 0;J("uBezel",H?H.depth/b:0,H?H.bend/b:0,H?x(H.zoom??1,.25,8):1,H?Math.max(0,H.split??0):0),J("uBezelShine",H?x(H.shine??0):0),J("uCssPx",1/b),J("uSize",g,p),J("uUnit",b*m),J("uDevicePx",1/(b*m)),J("uCenter",u.cx/b,u.cy/b),J("uHalf",Math.max(u.hx/b,.5),Math.max(u.hy/b,.5));let Q=Math.max(0,Math.min(u.radius,u.hx-.5,u.hy-.5)/b);J("uRadius",Q);let Z=w?H?H.depth/b:u.band??0:0;J("uBand",Z);let ee=e=>Math.min(Math.max(e,Z),Math.max(0,(Math.min(u.hx,u.hy)-.5)/b));J("uFieldRadius",ee(Q));let[et,ea,eo,er]=u.corners?u.corners.map(e=>Math.max(0,Math.min(e,u.hx-.5,u.hy-.5)/b)):[Q,Q,Q,Q];J("uCorners",et,ea,eo,er),J("uFieldCorners",ee(et),ee(ea),ee(eo),ee(er)),J("uBodyX",u.bodyX/b),J("uDrop",(u.droplet?.x??0)/b,(u.droplet?.r??0)/b,(u.droplet?.k??0)/b);let ei=u.droplets,ef=ei?Math.min(y.length,ei.length):0;J("uDropCount",ef);for(let e=0;e<ef;e++)J(y[e],ei[e].x/b,ei[e].y/b,ei[e].r/b,ei[e].k/b);let ec=u.blob;J("uBlob",(ec?.x??0)/b,(ec?.y??0)/b,(ec?.hx??0)/b,(ec?.hy??0)/b),J("uBlobShape",(ec?.r??0)/b,(ec?.k??0)/b),J("uBlobNeck",(ec?.neck?.x??0)/b,(ec?.neck?.w??0)/b),J("uBlobFade",ec?.fade?.amount??0,ec?.fade?.reach??.5);let em=ec?.material;J("uBlobMat",x(em?.frost??0),Math.max(0,em?.blur??0)/b,Math.max(.05,em?.bendCurve??1.6),.35*Math.max(.05,em?.bendDepth??1)),J("uBlobLine",Math.max(0,em?.borderWidth??0)/b,x(em?.borderAlpha??0),+!!em,x(em?.borderShade??1));let eg=em?.color??u.color;J("uBlobLook",eg[0],eg[1],eg[2],Math.max(0,em?.saturation??u.tune?.saturation??1)),J("uBevel",Math.max(u.bevel,2));let ep=u.tune??{};J("uRim",.55*u.strength*(ep.rim??1)),J("uCaustic",.08*u.strength*(ep.caustic??1)),J("uInner",.1*u.strength*(ep.inner??1)),J("uTopRefl",.3*u.strength*(ep.reflection??1)),J("uTopBase",.02*u.strength*(ep.reflection??1)),J("uRimWidth",Math.max(.05,ep.rimWidth??1)),J("uFresnel",.02*(ep.fresnel??1));let eb=u.reflection?x(.55*u.reflection.height,24,96):0,ew=.58*Math.max(1,Math.min(u.hx,u.hy,eb||1/0))/b;J("uMirror",x(1)*E,.7*E,ew,x(.65)),J("uSoft",eb/b);let ev=Math.max(1,.001);J("uSeen",.25/ev,.35/ev,.4/ev,1.8),J("uBounce",.6,x(1)*k),J("uFall",1),J("uUnder",.08,Math.max(.081,.24)),J("uBendCurve",Math.max(.05,ep.bendCurve??1.6)),J("uEdgeBand",.35*Math.max(.05,ep.bendDepth??1)),J("uSaturation",Math.max(0,ep.saturation??1)),J("uFrostEdge",Math.max(.05,ep.frostEdge??1)),J("uShadow",u.shadow*u.strength),J("uShadowSoft",u.shadowSoftness),J("uShadowOffset",u.shadowOffset),J("uShadowFlush",+!!u.shadowFlush),J("uSurface",...u.surface),J("uColor",...u.color),J("uEdgeClear",u.edgeClear),J("uBorder",...u.border??u.color);let ey=u.outline&&u.outline.alpha>0?Math.max(0,u.outline.width):0;J("uBorderWidth",u.border?(Math.max(0,u.borderWidth??1)+ey)/b:0),J("uOutline",...u.outline?.color??u.color,ey?x(u.outline.alpha):0),J("uOutlineWidth",ey/b),J("uBorderAlpha",x(u.borderAlpha??1));let{aim:eM,mix:eS}=eT(u);J("uLightDir",Math.cos(eM),Math.sin(eM)),J("uLightMix",eS);let eF=u.glow??ex(t);J("uGlow",(eF?.x??0)/b,(eF?.y??0)/b,(eF?.r??0)/b,Math.max(0,eF?.amount??0)),J("uGlowHalo",eF?.halo?"blob"===eF.halo.around&&ec?2:1:0,x(eF?.halo?.amount??0)),J("uGlowBlob",x(eF?.blob??1));let eC=es.get(t),eN=u.lightOf&&u.lightOf!==t?es.get(u.lightOf):void 0;if(eN)eC={...eN,x:eN.x+eN.sx-eN.bodyX-u.screenX,y:eN.y+eN.sy-u.screenY};else if(n.on&&!1!==u.pointerLight){if(!eC){let e=eh(t);eC={glow:{x:0,v:0},x:0,y:0,press:!1,key:!1,free:!!e&&"none"===getComputedStyle(e).pointerEvents,sx:0,sy:0,hx:0,hy:0,bodyX:0,blob:null,onBlob:!1},es.set(t,eC)}eC.sx=u.screenX+u.bodyX,eC.sy=u.screenY,eC.hx=u.hx,eC.hy=u.hy,eC.bodyX=u.bodyX,eC.blob=ec?{x:ec.x,y:ec.y,hx:ec.hx,hy:ec.hy}:null;let e=eC.press||-1!==el.id&&eu(t,eC)&&(e=>{let t=eh(e);for(let[a,o]of es){let r=eh(a);if(a!==e&&!o.free&&a.visible&&t&&r&&r!==t&&t.contains(r)&&eu(a,o))return!1}return!0})(t);e!==eC.press&&(en=!0,e&&(eC.x=el.x-u.screenX,eC.y=el.y-u.screenY,eC.onBlob=ed(eC)&&(Math.abs(el.x-eC.sx)>eC.hx||Math.abs(el.y-eC.sy)>eC.hy))),eC.press=e}let eA=eC?eB(eC,u):null;eA?J("uLight",eA[0]/b,eA[1]/b,eA[2]/b,eA[3]):J("uLight",0,0,1,0);let eD=!0===t.button&&d.on?eL.get(t):void 0,ez=eD?Math.min(4,eD.length/eR):0;J("uNearCount",ez),ez&&J("uNearFade",Math.max(.01,d.lightFade));for(let e=0;e<ez;e++){let t=ek[e];for(let a=0;a<t.length;a++){let o=e*eR+4*a;J(t[a],eD[o],eD[o+1],eD[o+2],eD[o+3])}J(eE[e],eD[e*eR+eR-2],eD[e*eR+eR-1])}if(v&&f.sent.length===q.length&&q.every((e,t)=>e===f.sent[t]))return;f.sent=q.slice(),(e.width<g||e.height<p)&&(e.width=Math.max(e.width,g),e.height=Math.max(e.height,p)),l.viewport(0,0,g,p),l.activeTexture(l.TEXTURE0),i&&s?i.held=R(i.back,s.back.canvas,!0,T):l.bindTexture(l.TEXTURE_2D,i?.back.tex??I.back),l.activeTexture(l.TEXTURE1),i&&s?.front&&M?R(i.front,s.front.canvas,!1):l.bindTexture(l.TEXTURE_2D,M&&i?.front.tex||I.front),l.activeTexture(l.TEXTURE2),h?R(h.pic,z.canvas,!0):l.bindTexture(l.TEXTURE_2D,F&&U.get(t)?.pic.tex||I.back),(()=>{for(let e=0;e<$.length;e++){let t=4*e,a=q[t],o=q[t+1],r=q[t+2],i=q[t+3],s=K.get($[e]);if(s&&s[0]===a&&s[1]===o&&s[2]===r&&s[3]===i)continue;s?[s[0],s[1],s[2],s[3]]=[a,o,r,i]:K.set($[e],s=[a,o,r,i]);let n=Y($[e]);1===j[e]?l.uniform1f(n,a):2===j[e]?l.uniform2f(n,a,o):3===j[e]?l.uniform3f(n,a,o,r):l.uniform4f(n,a,o,r,i)}})();let eP=w&&!ec?.material?Math.max(0,w.blur??0)*Math.min(1,Math.max(.05,ep.frostEdge??1))*m:0,eU=eP>=5&&4*u.hx*u.hy*m*m>=15e4?Math.min(3,Math.floor(eP/2.5)):0,eX=eU>=2?Math.ceil(g/eU)+1:0,e_=eU>=2?Math.ceil(p/eU)+1:0;if(eU>=2&&((e,t)=>{if(G.broken)return!1;if(G.tex&&G.w>=e&&G.h>=t)return!0;let a=Math.max(G.w,e),o=Math.max(G.h,t);return G.tex&&l.deleteTexture(G.tex),G.tex=l.createTexture(),l.activeTexture(l.TEXTURE3),l.bindTexture(l.TEXTURE_2D,G.tex),B(!1),l.texStorage2D(l.TEXTURE_2D,1,l.RGBA8,a,o),G.fbo??=l.createFramebuffer(),l.bindFramebuffer(l.FRAMEBUFFER,G.fbo),l.framebufferTexture2D(l.FRAMEBUFFER,l.COLOR_ATTACHMENT0,l.TEXTURE_2D,G.tex,0),G.broken=l.checkFramebufferStatus(l.FRAMEBUFFER)!==l.FRAMEBUFFER_COMPLETE,l.bindFramebuffer(l.FRAMEBUFFER,null),G.w=a,G.h=o,!G.broken})(eX,e_)){let e=1/(eU*G.w),t=1/(eU*G.h);l.activeTexture(l.TEXTURE3),l.bindTexture(l.TEXTURE_2D,I.front),l.bindFramebuffer(l.FRAMEBUFFER,G.fbo),l.invalidateFramebuffer(l.FRAMEBUFFER,[l.COLOR_ATTACHMENT0]),l.viewport(0,0,eX,e_),l.uniform4f(O,1,eU,e,t),l.drawArrays(l.TRIANGLES,0,3),l.bindFramebuffer(l.FRAMEBUFFER,null),l.viewport(0,0,g,p),l.bindTexture(l.TEXTURE_2D,G.tex),l.uniform4f(O,2,eU,e,t),W=2}else W&&(l.uniform4f(O,0,1,0,0),W=0);let eI=((e,t,a,o,r,i)=>{if(r||i||e.blob||e.droplet&&e.droplet.r>0||e.droplets?.length)return null;let l=e.unit,s=Math.max(e.hx/l,.5),n=Math.max(e.hy/l,.5),h=s,d=n,u=n;if(e.shadow*e.strength>0){let t=e.shadowSoftness,a=e.shadowOffset;if(!(t>0)||!Number.isFinite(a))return null;h=s+1.5*t,d=n+Math.max(0,t-a,1.5*t-1.6*a),u=n+Math.max(0,t+a,1.5*t+1.6*a)}let f=l*t,c=(e.cx+e.bodyX)/l,m=e.cy/l,g=Math.max(0,Math.floor((c-h)*f)-3),p=Math.min(a,Math.ceil((c+h)*f)+3),b=Math.max(0,Math.floor((m-d)*f)-3),x=Math.min(o,Math.ceil((m+u)*f)+3);return p>g&&x>b&&(p-g)*(x-b)<.85*a*o?{x:g,y:b,w:p-g,h:x-b}:null})(u,m,g,p,ez,!!eF?.halo);eI&&(l.enable(l.SCISSOR_TEST),l.scissor(eI.x,p-eI.y-eI.h,eI.w,eI.h)),l.drawArrays(l.TRIANGLES,0,3),t.ctx.clearRect(0,0,g,p),eI?(l.disable(l.SCISSOR_TEST),t.ctx.drawImage(e,eI.x,e.height-p+eI.y,eI.w,eI.h,eI.x,eI.y,eI.w,eI.h)):t.ctx.drawImage(e,0,e.height-p,g,p,0,0,g,p),t.drawn?.()},eP=new Set,eU=e=>{let t=!1;for(let a of[...eP])a(e)?t=!0:eP.delete(a);return t},eX=!1,e_=0,eI=e=>{let t=e_?Math.min((e-e_)/1e3,1/30):1/60;e_=e,(eX=eU(t))?requestAnimationFrame(eI):e_=0},eO=()=>{!eX&&eP.size&&(eX=!0,requestAnimationFrame(eI))},eW=0,eG=0,eH=e=>{if(eW=0,ee)return;let t=eG?Math.min((e-eG)/1e3,1/30):1/60;eG=e;let a=Z.matches,o=ei.active&&!a?1:0,r=ei.mix;ei.mix+=(o-ei.mix)*Math.min(1,6*t),.002>Math.abs(ei.mix-o)&&(ei.mix=o);let i=ei.moved||ei.mix!==r;ei.moved=!1;let l=ei.mix!==o;X=_||l,eU(t)&&(l=X=!0);let s=d.on;if(!s&&eL.size){for(let e of eL.keys())e.near=void 0,e.dirty=!0;eL.clear()}let n=[],h=eN;for(let e of(eN=!1,Q)){let o=e.step(t,a),r=eS(e,t,a),d=o||r,u=ef(e,t,a),f=eb(e,t,a),c=u||f;(d||c)&&(l=X=!0);let m=s&&!0===e.button;if(m&&e.visible!==eC.has(e)&&(h=!0),!e.visible)continue;let g=!0===e.repaint;if(d||c||e.dirty||g||i){let t=e.dirty;e.dirty=!1,e.repaint=!1,m?n.push({v:e,refresh:t,repaint:d||t||g}):ez(e,t,d||t||g)}}if(s&&(n.length||h)){let e=new Map;for(let t of n)e.set(t.v,t.v.lens(t.refresh));let{changed:t,regrouped:a}=(e=>{let t=[],a=new Set;for(let o of Q){if(!0!==o.button||!o.visible)continue;a.add(o);let r=e.get(o);void 0===r&&e.set(o,r=o.lens(!1));let i=eA(o,r);i&&t.push(i)}eC=a;let o=new Set,r=new Set,i=new Set;for(let e of t){let a=[];for(let o of t){if(o===e||e.host.contains(o.host)||o.host.contains(e.host))continue;let t=u(Math.min(e.rest,o.rest));if(t<=0)continue;let r=Math.max(Math.abs(o.x-e.x)-e.hx-o.hx,Math.abs(o.y-e.y)-e.hy-o.hy),i=t*(1-w(.5,1,r/t));i>.05&&a.push({b:o,gap:r,k:i,join:(1-w(t/4,t/2,r))*x(d.light)})}a.sort((e,t)=>e.gap-t.gap);let l=[],s=[];for(let{b:t,k:o,join:r}of a.slice(0,4))eD(e,t,o,r,l),s.push(t.host);let n=eL.get(e.v);((n?.length??0)!==l.length||l.some((e,t)=>e!==n[t]))&&o.add(e.v),l.length?(eL.set(e.v,l),i.add(e.v)):eL.delete(e.v);let h=e.v.near??[];(h.length!==s.length||s.some(e=>!h.includes(e)))&&(e.v.near=s.length?s:void 0,r.add(e.v))}for(let e of[...eL.keys()])i.has(e)||(eL.delete(e),o.add(e));return{changed:o,regrouped:r}})(e);for(let t of n)ez(t.v,t.refresh,t.repaint||a.has(t.v),e.get(t.v));for(let o of t)o.visible&&!n.some(e=>e.v===o)&&ez(o,!1,a.has(o),e.get(o))}if(en&&(l=!0),en=!1,l)for(let e of P)e.busy=!0;if(P.length=0,_=l,l)eY();else{eW||(eG=0);let e=!1;for(let[t,a]of U)a.busy&&(a.busy=!1,a.due=!0,a.at=0,t.repaint=!0,e=!0);e&&eY()}},eY=()=>{eW||ee||(eW=requestAnimationFrame(eH))},eq=()=>{for(let e of Q)e.dirty=!0;eY()};window.addEventListener("pointermove",e=>{"mouse"===e.pointerType&&(ei.x=e.clientX,ei.y=e.clientY,ei.active=!0,ei.moved=!0,eY())},{passive:!0}),document.documentElement.addEventListener("pointerleave",()=>{ei.active=!1,ei.moved=!0,eY()}),window.addEventListener("pointerdown",e=>{if(!h.on||0!==e.button||Z.matches||!(e.target instanceof Node)||f.has(e))return;let t=null,a=null;for(let o of Q){let r=eh(o);if(!(!0!==o.pull||!r||!r.contains(e.target)||r.matches(':disabled, [data-disabled], [aria-disabled="true"]'))){if(ew.get(o)?.by)return;(!a||a.contains(r))&&(t=o,a=r)}}if(!t||!a)return;let o=ev(t);if(!o.moved){let e=getComputedStyle(a).translate;o.own=e&&"none"!==e?e.split(" "):null}let r=ey(a,o);o.by={id:e.pointerId,x:e.clientX,y:e.clientY,nowX:e.clientX,nowY:e.clientY,cx:r.x,cy:r.y,lastX:r.x,lastY:r.y,size:Math.max(a.offsetWidth,a.offsetHeight)},o.driftX=o.driftY=0,t.held=!0,eY()},{passive:!0,capture:!0}),window.addEventListener("pointermove",e=>{for(let t of ew.values())t.by?.id===e.pointerId&&(t.by.nowX=e.clientX,t.by.nowY=e.clientY,eY())},{passive:!0,capture:!0});let e$=e=>{for(let[t,a]of ew)a.by?.id===e.pointerId&&(eM(t,a),eY())};window.addEventListener("pointerup",e$,{passive:!0,capture:!0}),window.addEventListener("pointercancel",e$,{passive:!0,capture:!0});let ej=()=>{ei.moved=!0,eY()};window.addEventListener("pointermove",e=>{n.on&&e.pointerId===el.id&&(el.x=e.clientX,el.y=e.clientY,el.over=e.target,ej())},{passive:!0,capture:!0}),window.addEventListener("pointerdown",e=>{!n.on||0!==e.button||f.has(e)||(el.x=e.clientX,el.y=e.clientY,el.over=e.target,el.id=e.pointerId,ej())},{passive:!0,capture:!0});let eJ=e=>{if(e.pointerId===el.id){for(let e of(el.id=-1,es.values()))e.press=!1;ej()}};window.addEventListener("pointerup",eJ,{passive:!0,capture:!0}),window.addEventListener("pointercancel",eJ,{passive:!0,capture:!0}),window.addEventListener("pointerdown",e=>{if(0!==e.button||f.has(e)||!(e.target instanceof Node))return;let t=e.target instanceof Element?e.target.closest(ec):null,a=t&&!t.matches('[data-disabled], [aria-disabled="true"]')?t:null,o=null,r=null;for(let t of Q){let i=eh(t);!(!i||i.matches(':disabled, [data-disabled], [aria-disabled="true"]'))&&(!0===t.button?(t.pressArea??i).contains(e.target):a&&!1!==t.choices&&t.visible&&i.contains(a))&&(!r||r.contains(i))&&(o=t,r=i)}let i=o&&ep(o,e.clientX,e.clientY,!0===o.button?void 0:a??void 0);i&&(i.by=e.pointerId)},{passive:!0,capture:!0});let eK=e=>{for(let t of em.values())t.by===e.pointerId&&(t.by=-1,eY())};window.addEventListener("pointerup",eK,{passive:!0,capture:!0}),window.addEventListener("pointercancel",eK,{passive:!0,capture:!0});let eV=e=>{if(" "!==e.key&&"Enter"!==e.key)return;let t="keydown"===e.type;if(t&&e.repeat)return;if(!t){for(let e of em.values())e.key=!1;return eY()}let a=document.activeElement;if(!a)return;let o=a.closest(ec),r=o&&!o.matches('[data-disabled], [aria-disabled="true"]')?o:null,i=null,l=null;for(let e of Q){let t=eh(e);if(!(!t||t.matches(':disabled, [data-disabled], [aria-disabled="true"]')))if(!0===e.button){if(!a.contains(e.canvas))continue;let t=ep(e);t&&(t.key=!0)}else r&&!1!==e.choices&&e.visible&&t.contains(r)&&(!l||l.contains(t))&&(i=e,l=t)}if(i&&r){let e=r.getBoundingClientRect(),t=ep(i,e.left+e.width/2,e.top+e.height/2,r);t&&(t.key=!0)}eY()};window.addEventListener("keydown",eV,!0),window.addEventListener("keyup",eV,!0),window.addEventListener("focusout",()=>{for(let e of em.values())e.key=!1;eY()},!0);let eQ=e=>{if(" "!==e.key&&"Enter"!==e.key)return;let t="keydown"===e.type;if(t&&(!n.on||e.repeat))return;let a=document.activeElement;for(let[e,o]of es){let r=t&&!o.free&&!!a&&a.contains(e.canvas);!r||o.key||o.press||(o.x=o.bodyX,o.y=0),o.key=r}eY()};return window.addEventListener("keydown",eQ,!0),window.addEventListener("keyup",eQ,!0),window.addEventListener("focusout",()=>{for(let e of es.values())e.key=!1;eY()},!0),new MutationObserver(eq).observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]}),new MutationObserver(eq).observe(document.body,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",eq),window.addEventListener("resize",eq,{passive:!0}),e.addEventListener("webglcontextlost",()=>{for(let e of(ee=!0,Q))e.lost(),e.ctx.clearRect(0,0,e.canvas.width,e.canvas.height);for(let[e,t]of ew){let a=eh(e);e.held=!1,a&&t.moved&&(a.style.translate=""),a&&t.scaled&&(a.style.scale="")}ew.clear(),eO(),t=void 0}),{add:e=>{Q.add(e),eN=!0,eY()},remove:e=>{Q.delete(e),es.delete(e),em.delete(e),!0===e.button&&(eN=!0,eY()),eL.delete(e),eC.delete(e),e.near=void 0;let t=ew.get(e);if(t){ew.delete(e),e.held=!1;let a=eh(e);a&&t.moved&&(a.style.translate=""),a&&t.scaled&&(a.style.scale="")}let a=U.get(e);a&&(U.delete(e),clearTimeout(a.timer),l.deleteTexture(a.pic.tex));let o=D.get(e);o&&(D.delete(e),l.deleteTexture(o.back.tex),l.deleteTexture(o.front.tex))},wake:eY,light:(e,t)=>{!0===e.button||t?.press?ep(e,void 0,void 0,void 0,t?.on,t?.press===!0&&!0!==e.button,t?.brief):ep(e,void 0,void 0,t?.on??eh(e)??void 0,void 0,!1,t?.brief)},lit:e=>(em.get(e)?.glow.x??0)>.004||(es.get(e)?.glow.x??0)>.004,drive:e=>(eP.add(e),ee?eO():eY(),()=>void eP.delete(e)),resolveColor:e=>{if(!ea)return[1,1,1,1];let t=eo.test(e)&&!/currentcolor/i.test(e),a=t?er.get(e):void 0;if(a)return[a[0],a[1],a[2],a[3]];let o=document.createElement("span");o.style.color=e,document.body.appendChild(o);let r=getComputedStyle(o).color;o.remove(),ea.clearRect(0,0,1,1),ea.fillStyle=r,ea.fillRect(0,0,1,1);let[i,l,s,n]=ea.getImageData(0,0,1,1).data;return t&&(er.size>400&&er.clear(),er.set(e,[i/255,l/255,s/255,n/255])),[i/255,l/255,s/255,n/255]}}}()),t},"h",0,b,"l",0,(e,t,a)=>[b(e[0],t[0],a),b(e[1],t[1],a),b(e[2],t[2],a)],"Z",0,function(e){return m.add(e),()=>void m.delete(e)},"i",0,e=>`rgb(${Math.round(255*e[0])} ${Math.round(255*e[1])} ${Math.round(255*e[2])})`,"r",0,function(e){c=e,"u">typeof document&&("quick"===e?document.documentElement.dataset.glassTempo="quick":delete document.documentElement.dataset.glassTempo),m.forEach(e=>e())},"p",0,w,"Q",0,a,"T",0,function(e){for(let t=e;t;t=t.parentElement){let e=getComputedStyle(t).backgroundColor;if(v(e))return e}return getComputedStyle(document.documentElement).colorScheme.includes("dark")?"black":"white"},"X",0,e=>e??c])}]);