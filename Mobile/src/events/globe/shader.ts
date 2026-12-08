/**
 * The Earth as a sphere, drawn pixel by pixel (SkSL): NASA's Blue Marble by day, its city lights at night, the
 * twilight edge from where the sun really is, and a thin blue atmosphere. The night side's colours are the
 * website's (Client/src/page-scripts/events.js, nightTiles). No imports: the tests compile and draw this.
 */
export const GLOBE = `
uniform shader day;
uniform shader night;
uniform float2 size;       // the canvas, in points
uniform float radius;      // the globe's radius, in points
uniform float2 look;       // the latitude and longitude faced, in radians
uniform float3 sun;        // towards the sun, as seen from here (math.ts project)
uniform float2 daySize;    // the pictures, in pixels
uniform float2 nightSize;

const float PI = 3.14159265;
const float3 AIR = float3(0.42, 0.62, 1.0);

float2 pixel(float2 uv, float2 s) {
  return float2(uv.x * s.x, clamp(uv.y * s.y, 0.5, s.y - 0.5));
}

half4 main(float2 at) {
  float2 n = (at - size * 0.5) / radius;
  n.y = -n.y;
  float r = length(n);

  // The air around the edge, brightest on the sunlit side
  float lit = dot(float3(n / max(r, 0.0001), 0.0), sun);
  float glow = exp(-max(r - 1.0, 0.0) * 20.0) * mix(0.16, 0.7, smoothstep(-0.3, 0.4, lit));
  float4 air = float4(AIR * glow, glow);

  float inside = clamp((1.0 - r) * radius + 0.5, 0.0, 1.0);
  if (inside <= 0.0) return half4(air);

  float2 q = r > 1.0 ? n / r : n;
  float z = sqrt(max(0.0, 1.0 - dot(q, q)));
  float lat = asin(clamp(q.y * cos(look.x) + z * sin(look.x), -1.0, 1.0));
  float lng = look.y + atan(q.x, z * cos(look.x) - q.y * sin(look.x));
  float2 uv = float2(fract(lng / (2.0 * PI) + 0.5), 0.5 - lat / PI);

  float up = dot(float3(q, z), sun);   // the sine of the sun's height here
  float3 col = float3(day.eval(pixel(uv, daySize)).rgb) * (0.8 + 0.4 * clamp(up, 0.0, 1.0));

  // Night: from the sun 4 degrees up to 10 degrees down
  float t = clamp((up - 0.0698) / (-0.1736 - 0.0698), 0.0, 1.0);
  float3 lights = float3(night.eval(pixel(uv, nightSize)).rgb) * 255.0;
  float town = max(0.0, lights.r - 4.0);
  float land = max(0.0, lights.g - 20.0);
  float3 dark = float3(5.0 + town * 2.2, 7.0 + town * 1.7 + land * 0.14, 17.0 + town * 0.75 + land * 0.12) / 255.0;
  col = mix(col, clamp(dark, 0.0, 1.0), (240.0 / 255.0) * t * t * (3.0 - 2.0 * t));

  // Haze towards the limb, where there's daylight
  float haze = pow(1.0 - z, 3.0) * smoothstep(-0.2, 0.3, up);
  col = mix(col, AIR, haze * 0.75);

  return half4(mix(air, float4(clamp(col, 0.0, 1.0), 1.0), inside));
}
`;
