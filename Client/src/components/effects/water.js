/* Momento's living background: clear water seen from straight above.
   You look down through it to the sea floor: pale sand in the shallows on the left, the bottom falling away
   into deep blue on the right. The light comes from overhead, so its ripples are drawn on the floor as
   caustics (the bright, shifting net of light you see in a pool), and the surface throws back a glare
   where the light source sits.
   Light ("Dusk"): a sunset reflected in the water: gold shallows, rose-mauve depths, a soft sun low in the water, with a coral glow.
   Dark ("Moonwater"): black-navy water, silver caustics, a soft moon with silver glints.

   The shallows sit under the left half on purpose: that is where pages put their text, so dark ink stays
   readable by day. Shared by Home (page-scripts/home.js) and the inner pages (effects/pageEffects.js):
   uniforms res, t and the palette c0..c3, eased between the rows of WATER_PAL by the theme. */

export const WATER_FRAG = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform vec2 res;
  uniform float t;
  uniform vec3 c0, c1, c2, c3;   // shallows over sand, deep water, the light's glare, caustics
  float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
    return s;
  }
  // Caustics: light focused by the moving surface into a bright, shifting net of thin lines on the floor.
  // The classic iterated-sine construction: the seams are where the warped field folds over itself.
  float caustic(vec2 uv, float time) {
    vec2 p = uv * 6.28318 - 250.0;
    vec2 i = p;
    float c = 1.0;
    for (int n = 0; n < 5; n++) {
      float tt = time * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
    }
    c /= 5.0;
    c = 1.17 - pow(c, 1.4);
    return clamp(pow(abs(c), 6.5), 0.0, 1.0);
  }
  void main() {
    vec2 uv = gl_FragCoord.xy / res;
    float asp = res.x / res.y;
    vec2 p = vec2(uv.x * asp, uv.y);
    float time = t * 0.35;

    // The surface: a slow swell whose slope bends the view of the floor (refraction)
    vec2 sp = p * 3.0;
    float h = fbm(sp + vec2(time * 0.35, -time * 0.25));
    vec2 slope = vec2(fbm(sp + vec2(0.07, 0.0) + vec2(time * 0.35, -time * 0.25)) - h,
                      fbm(sp + vec2(0.0, 0.07) + vec2(time * 0.35, -time * 0.25)) - h) / 0.07;
    vec2 fp = p + slope * 0.012;

    // Depth: shallow sand on the left, a soft drop-off into deep water on the right, with an uneven edge
    float shelf = uv.x * 0.95 + (1.0 - uv.y) * 0.12 + (fbm(fp * 1.6 + 4.0) - 0.5) * 0.45;
    float depth = smoothstep(0.38, 0.98, shelf);

    // The floor: sand ripples and darker patches, seen through the shallows and fading out in the deep
    float ripple = noise(vec2(fp.x * 9.0 + fbm(fp * 2.0) * 3.0, fp.y * 26.0));
    float patch = smoothstep(0.55, 0.8, fbm(fp * 3.5 + 11.0));
    vec3 floorCol = c0 * (0.94 + ripple * 0.08) * (1.0 - patch * 0.14);
    vec3 col = mix(floorCol, c1, depth);

    // Caustics on the floor: strongest in the shallows, two scales for a living, uneven net
    float k = caustic(fp * 1.15, time * 0.9);
    col = mix(col, c3, clamp(k * mix(0.9, 0.15, depth), 0.0, 1.0));

    // The sun (or moon) reflected in the surface, seen from above: no hard disc, just a soft glow and the
    // ripple faces that tilt toward the light catching it, so the reflection shimmers and breaks up naturally.
    // Everything here is smooth (no thresholds), so it stays soft when the buffer is scaled up.
    vec2 g = (uv - vec2(0.8, 0.8)) * vec2(asp, 1.0);
    float d2 = dot(g, g);
    float glow = exp(-d2 * 22.0);
    float bloom = exp(-d2 * 4.0);
    col = mix(col, c2, bloom * 0.18 + glow * 0.22);
    float facing = clamp(0.5 + slope.x * 0.18 - slope.y * 0.32, 0.0, 1.0);
    float shimmer = facing * facing * facing * exp(-d2 * 14.0);
    col = mix(col, mix(c3, vec3(1.0), 0.5), clamp(shimmer * 0.5, 0.0, 0.45));

    // A hint of the body itself: a soft, round reflection of the sun (or moon) seen through the surface.
    // The ripples nudge its outline so it wobbles gently, the edge fades over a wide band (no hard rim,
    // no pixel steps when the buffer is scaled up), and the ripple faces still break it up a little.
    vec2 gd = g + slope * 0.007;
    float r = length(gd);
    float disc = 1.0 - smoothstep(0.04, 0.068, r);
    float rim = exp(-r * r * 260.0);
    vec3 body = mix(mix(c2, c3, 0.5), vec3(1.0), 0.42);
    col = mix(col, body, clamp(disc * (0.5 + facing * 0.25) + rim * 0.14, 0.0, 0.7));

    // A whisper of noise (about one colour step) stops the smooth gradients from banding
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }`;

// Rows: c0 shallows over sand, c1 deep water, c2 the light's halo, c3 caustics (0..1 sRGB)
export const WATER_PAL = {
  // Dusk: golden shallows (#F6D8BC), rose-mauve deep water (#A97890), coral halo (#FF8A5C), gold caustics (#FFE3A3)
  light: [[.965, .847, .737], [.663, .471, .565], [1, .541, .361], [1, .890, .639]],
  // Moonwater: dark teal shallows (#0E232B), black-navy deep (#02060D), cool halo (#6E8FB3), silver caustics (#5C86AD)
  dark:  [[.055, .137, .169], [.008, .024, .051], [.431, .561, .702], [.361, .525, .678]],
};
