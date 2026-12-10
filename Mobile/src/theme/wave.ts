import { Skia } from '@shopify/react-native-skia';

/**
 * The light/dark change (Issue 3): a wave in the new page colour runs up the screen from the bottom like the sea up a
 * beach, with a foam edge and the backdrop's light moving in it. While it covers the page the app is redrawn in the new
 * colours underneath; then it runs back down, leaving a brief wet shine. It's drawn, not a picture of the screen
 * (taking that picture took about a second on a phone).
 *
 * `level`: how far up the wave has run (0 = bottom edge, 1 = top edge; a little past 1 hides the foam too).
 * `time`: seconds, for the movement. `back` 0..1: how far into running back down (for the wet shine).
 * `tint`: the new page colour, `foam`: the foam and light colour.
 */
const WAVE = `
uniform float2 size;
uniform float level;
uniform float time;
uniform float back;
uniform float3 tint;
uniform float3 foam;

half4 main(float2 p) {
  // the wave's edge, uneven like water running up sand
  float swash = sin(p.x * 0.011 + time * 2.1) * 22.0 + sin(p.x * 0.029 - time * 3.3) * 9.0 + sin(p.x * 0.067 + time * 5.0) * 3.0;
  float edge = size.y * (1.0 - level) + swash;
  float below = p.y - edge;
  // the foam: a bright lip at the edge, thicker and thinner along it as it moves
  float thick = 16.0 + 10.0 * sin(p.x * 0.023 - time * 2.4 + sin(p.x * 0.009) * 3.0);
  float lip = smoothstep(-5.0, 3.0, below) * (1.0 - smoothstep(2.0, thick, below));
  float froth = lip * (0.8 + 0.2 * sin(p.x * 0.051 + time * 3.7 + sin(p.x * 0.017 - time) * 2.0));
  // inside the wave: the page colour with light moving through it, as in the backdrop
  float light = sin(p.x * 0.018 + p.y * 0.006 + time * 1.6) * sin(p.y * 0.022 - time * 1.2);
  float3 body = tint + foam * (light * 0.035 + smoothstep(140.0, 0.0, below) * 0.06);
  float inside = smoothstep(-2.0, 3.0, below);
  // above the water as it runs back: a wet shine fading up the page
  float wet = exp(min(below, 0.0) / 160.0) * back * (1.0 - back) * 4.0 * 0.12;
  float3 col = mix(body, foam, froth * 0.85);
  float a = clamp(max(max(inside, froth * 0.9), wet), 0.0, 1.0);
  col = inside > 0.0 || froth > 0.0 ? col : foam;
  return half4(half3(col * a), half(a));
}
`;

export const waveEffect = Skia.RuntimeEffect.Make(WAVE);

/** ms for the wave to run up past the top */
export const WAVE_IN = 400;
/** ms after the tap when the colours change under the wave (it covers the page by then) */
export const WAVE_SWITCH_AT = 320;
/** the wave holds the page at least until this long after the tap, so it reads as one wave (ms) */
export const WAVE_HOLD = 460;
/** ms for the wave to run back down once the new colours are on screen */
export const WAVE_OUT = 560;
