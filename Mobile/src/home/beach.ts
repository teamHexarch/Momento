/**
 * The opening's beach, drawn over the page's own water: seen from above, warm sand at the foot of the screen, the
 * shallows over it, a thin line of foam where they meet and the wet sand it leaves. Everything above is the water
 * itself, untouched, so the beach can fade away and leave Home standing on it. No imports: tests/shaders.test.ts
 * compiles it in Node.
 *
 * `res`: the size in points. `tide` 0..1: how far the water has eased up the sand. `t`: seconds, for the foam's slow
 * breathing. The rest are colours.
 */
export const BEACH = `
  uniform float2 res; uniform float tide; uniform float t;
  uniform float3 cSand, cWet, cFoam;
  float hash(float2 p){ float3 p3 = fract(float3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  float noise(float2 p){ float2 i=floor(p), f=fract(p); float2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+float2(1,0)),u.x), mix(hash(i+float2(0,1)),hash(i+float2(1,1)),u.x), u.y); }
  float fbm(float2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+float2(3.1,7.7); a*=.5; } return s; }
  half4 main(float2 p){
    float w = res.x;
    float x = p.x / w;
    // the shore's own line: long and lazy, never level
    float shore = (sin(x * 3.1 + .6) * .030 + sin(x * 6.7 + 2.1) * .012 + (fbm(float2(x * 3.5, 1.7)) - .5) * .07) * w;
    float reach = res.y * (.700 + .045 * tide) + shore + sin(t * .5 + x * 4.) * 1.2;
    float d = p.y - reach;                       // below 0: water, above 0: sand
    // the sand, in soft drifts and a fine grain
    float drift = fbm(float2(x * 5., p.y / w * 9.) + 4.);
    float grain = hash(floor(p * 2.)) - .5;
    float3 sand = cSand * (.955 + drift * .09 + grain * .035);
    // wet where the water has just been, drying away from it
    float wet = 1. - smoothstep(0., w * .20, d + (drift - .5) * w * .05);
    sand = mix(sand, cWet * (.97 + drift * .06), wet * .85);
    // through the shallows the sand shows less and less
    float under = exp(min(d, 0.) / (w * .16)) * .78;
    float a = mix(under, 1., smoothstep(-1.5, 1.5, d));
    float3 col = sand;
    // the foam: a thin lace at the edge, and a fainter line it left a little way out
    float lace = fbm(float2(x * 9., p.y / w * 14.) + float2(t * .03, 0.));
    float froth = noise(p * .16 + 3.) * .5 + noise(p * .34 + 11.) * .5;
    float edge = smoothstep(-8. - 16. * lace, -1., d) * (1. - smoothstep(0., 3., d));
    float foam = edge * (.55 + .45 * smoothstep(.25, .75, froth + smoothstep(-7., 0., d) * .5));
    float far = d + w * .075 + (fbm(float2(x * 7., 9.)) - .5) * w * .05;
    foam = max(foam, exp(-far * far / 26.) * smoothstep(.35, .7, lace) * .30);
    col = mix(col, cFoam, foam);
    a = max(a, foam * .95);
    // the thin shadow the water's lip throws on the sand
    col *= 1. - .10 * smoothstep(9., 1., d) * smoothstep(-1., 2., d);
    return half4(half3(col * a), half(a));
  }
`;

/** By day and by moonlight */
export const BEACH_PALETTE = {
  light: { cSand: '#F3E3C8', cWet: '#D9C5A3', cFoam: '#FFFEFA' },
  dark: { cSand: '#3C4245', cWet: '#1F2B31', cFoam: '#C4D8E0' },
};
