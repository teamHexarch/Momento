(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,27681,e=>{"use strict";var t=e.i(76040);let a={light:{surface:"#dedfe2",track:"#c6c5c9",accent:"#3291FF",accentDeep:"#02458f",frostCenter:"#f9fafc",frostEdge:"#e2e4e9",text:"#1d1d1f",textMuted:"#6e6e75",well:"rgba(0, 0, 0, 0.055)"},dark:{surface:"#17181c",track:"#34353b",accent:"#3291FF",accentDeep:"#02458f",frostCenter:"#2a2c31",frostEdge:"#1c1d21",text:"#f5f5f7",textMuted:"#8d8d95",well:"rgba(255, 255, 255, 0.06)"}},i=new Float32Array([-1,1,0,1,-1,-1,0,0,1,1,1,1,-1,-1,0,0,1,-1,1,0,1,1,1,1]),r=`#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,s=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

layout( std140 ) uniform Lens {
  vec2 uSize;
  float uUnit;
  vec2 uCenter;
  vec2 uStretch;
  vec2 uHalf;
  float uRadius;
  float uBevel;
  float uRefract;
  vec2 uShift;
  float uMag;
  float uDisp;
  float uBlurC;
  float uBlurE;
  float uBlurShift;
  vec3 uSurface;
  float uTopRefl;
  vec3 uFrostCenter;
  vec3 uFrostEdge;
  float uFrost;
  float uInner;
  vec2 uLightDir;
  float uLightMix;
  float uDevicePx;
  float uRim;
  float uCaustic;
  vec4 uLight;
  float uLensOn;
  float uFgHide;
  float uShSoft;
  float uShOff;
  float uShOp;
};
uniform sampler2D uBack;
uniform sampler2D uFront;

in vec2 vUv;
out vec4 outColor;

vec2 px;
vec2 p;
vec2 st;
vec2 stBack;
vec4 baseTexel;
vec4 base;
vec2 local;
vec2 q;
float dist;
vec2 qH;
float h;
vec2 qHx;
vec2 qHy;
vec3 normal;
float depth;
float edge;
vec2 qDx;
vec2 qDy;
vec2 sdfDir;
vec2 refr;
vec2 origin;
vec2 magnified;
vec2 atG;
vec2 uvG;
float disp;
vec2 atR;
vec2 uvR;
vec2 stR;
float lod;
vec4 texelR;
vec2 uvGreen;
vec2 stG;
vec4 texelG;
vec2 atB;
vec2 uvB;
vec2 stB;
vec4 texelB;
vec3 glass;
float nx;
float up;
float left;
float right;
float down;
float lightCos;
float facing;
vec3 rimCol;
float away;
float lean;
float rimW;
float aa;
float mask;
vec2 stFg;
vec2 stFront;
vec4 fgTexel;
vec4 fg;
vec2 qNear;
vec2 qFar;
float keep;
vec4 col;

void main() {
  px = ( vec2( vUv.x, ( 1.0 - vUv.y ) ) * uSize );
  p = ( px / vec2( uUnit ) );
  st = vec2( vUv.x, vUv.y );
  stBack = st;
  baseTexel = texture( uBack, stBack );
  base = baseTexel;

  // The lens: this pixel from its centre, and how far outside its edge (negative inside)
  local = ( ( p - uCenter ) / uStretch );
  q = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  dist = ( ( length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) ) - uRadius );

  // Surface normal from the bevel height field (0 at the rim, 1 across the flat middle)
  qH = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  h = sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qH, 0.0 ) ) + min( max( qH.x, qH.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) );
  qHx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qHy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  normal = normalize( vec3( ( - ( ( vec2( ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHx, 0.0 ) ) + min( max( qHx.x, qHx.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ), ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHy, 0.0 ) ) + min( max( qHy.x, qHy.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ) ) / vec2( 1.25 ) ) * vec2( 42.0 ) ) ), 1.0 ) );
  depth = clamp( ( 1.0 - h ), 0.0, 1.0 );
  edge = smoothstep( ( uBevel * 0.35 ), 0.0, ( - dist ) );
  qDx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qDy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  sdfDir = normalize( vec2( ( ( ( length( max( qDx, 0.0 ) ) + min( max( qDx.x, qDx.y ), 0.0 ) ) - uRadius ) - dist ), ( ( ( length( max( qDy, 0.0 ) ) + min( max( qDy.x, qDy.y ), 0.0 ) ) - uRadius ) - dist ) ) );

  // Refraction with chromatic dispersion; the layers are read where nothing was drawn as the
  // surface the control sits on
  refr = ( - ( ( sdfDir * vec2( uRefract ) ) * vec2( pow( edge, 1.6 ) ) ) );
  origin = ( uCenter + uShift );
  magnified = ( local * vec2( ( 1.0 / ( ( uMag * h ) + 1.0 ) ) ) );
  atG = ( ( ( origin + magnified ) + refr ) * vec2( uUnit ) );
  uvG = clamp( vec2( ( atG.x / uSize.x ), ( 1.0 - ( atG.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  disp = ( uDisp * 0.35 );
  atR = ( ( ( origin + magnified ) + ( refr * vec2( ( disp + 1.0 ) ) ) ) * vec2( uUnit ) );
  uvR = clamp( vec2( ( atR.x / uSize.x ), ( 1.0 - ( atR.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stR = uvR;
  lod = max( ( mix( uBlurC, uBlurE, pow( edge, 1.3 ) ) + uBlurShift ), 0.0 );
  texelR = textureLod( uBack, stR, lod );
  uvGreen = uvG;
  stG = uvGreen;
  texelG = textureLod( uBack, stG, lod );
  atB = ( ( ( origin + magnified ) + ( refr * vec2( ( 1.0 - disp ) ) ) ) * vec2( uUnit ) );
  uvB = clamp( vec2( ( atB.x / uSize.x ), ( 1.0 - ( atB.y / uSize.y ) ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stB = uvB;
  texelB = textureLod( uBack, stB, lod );
  glass = vec3( ( texelR.xyz + ( vec3( ( 1.0 - texelR.w ) ) * uSurface ) ).x, ( texelG.xyz + ( vec3( ( 1.0 - texelG.w ) ) * uSurface ) ).y, ( texelB.xyz + ( vec3( ( 1.0 - texelB.w ) ) * uSurface ) ).z );

  // Top reflection
  nx = ( local.x / uHalf.x );
  glass = ( glass * pow( clamp( ( vec3( 1.0 ) - ( vec3( 1.0, 1.0, 0.72 ) * vec3( ( ( ( ( smoothstep( 0.75, -0.05, ( local.y / uHalf.y ) ) * ( ( nx * -0.12 ) + 1.0 ) ) * uTopRefl ) * 0.6 ) + 0.02 ) ) ) ), vec3( 0.0 ), vec3( 1.0 ) ), vec3( 0.45454545454545453 ) ) );

  // Frosted resting state
  glass = mix( glass, mix( uFrostCenter, uFrostEdge, pow( depth, 1.6 ) ), uFrost );

  // Inner shading
  up = clamp( ( - sdfDir.y ), 0.0, 1.0 );
  left = clamp( ( - sdfDir.x ), 0.0, 1.0 );
  right = clamp( sdfDir.x, 0.0, 1.0 );
  down = clamp( sdfDir.y, 0.0, 1.0 );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.19 ), ( uBevel * -0.024 ), dist ) * ( ( ( up + ( left * 0.6 ) ) + ( right * 0.3 ) ) + ( down * 0.15 ) ) ) * uInner ) * 2.2 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.73 ), ( uBevel * -0.13 ), dist ) * left ) * uInner ) * 2.0 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( exp( ( - pow( ( ( dist + ( uBevel * 0.45 ) ) / ( uBevel * 0.26 ) ), 2.0 ) ) ) * ( ( ( ( right * 0.9 ) + ( up * 0.5 ) ) + ( left * 0.4 ) ) + ( down * 0.3 ) ) ) * uInner ) * 1.5 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );

  // Rim light + fresnel. With a pointer on the page the rim faces the cursor instead: a bright
  // lit side and a faint cool bounce on the far side, so the highlight drifts a little as the
  // cursor moves. Only lean the fixed studio lighting toward the cursor (0.4): a full swing
  // reads as fake.
  lightCos = dot( sdfDir, uLightDir );
  facing = clamp( lightCos, 0.0, 1.0 );
  rimCol = mix( vec3( 1.0, 1.0, 1.0 ), mix( vec3( 0.82, 0.9, 1.08 ), vec3( 1.2, 0.95, 0.78 ), smoothstep( 0.1, -0.5, nx ) ), ( down * 0.6 ) );
  away = clamp( ( - lightCos ), 0.0, 1.0 );
  lean = ( uLightMix * 0.4 );
  rimCol = mix( rimCol, vec3( 0.12, 0.6, 1.2 ), ( mix( left, away, lean ) * 0.85 ) );
  rimW = max( ( uDevicePx * 1.1 ), 1.0 );
  glass = ( glass + ( rimCol * vec3( ( ( ( smoothstep( ( rimW * 1.6 ), 0.0, abs( ( dist + ( rimW * 1.8 ) ) ) ) * mix( ( ( ( ( pow( right, 2.0 ) * exp( ( - pow( ( local.y / 30.0 ), 2.0 ) ) ) ) * 0.9 ) + ( pow( down, 2.0 ) * 0.2 ) ) + ( pow( left, 2.0 ) * 0.55 ) ), ( ( pow( facing, 2.0 ) * 0.9 ) + ( pow( away, 2.0 ) * 0.55 ) ), lean ) ) * uRim ) + ( ( pow( clamp( ( 1.0 - normal.z ), 0.0, 1.0 ), 6.0 ) * mix( right, facing, lean ) ) * 0.02 ) ) ) ) );

  // Caustic
  glass = ( glass + ( vec3( 1.0, 0.92, 0.86 ) * vec3( ( ( smoothstep( 0.72, 0.98, depth ) * down ) * uCaustic ) ) ) );

  // Pointer light (LIGHT in engine.ts): white laid over the glass, strongest under the
  // pointer and falling off evenly to nothing at its radius.
  glass = mix( glass, vec3( 1.0, 1.0, 1.0 ), ( uLight.w * max( ( 1.0 - ( length( ( ( p - uCenter ) - uLight.xy ) ) / max( uLight.z, 0.001 ) ) ), 0.0 ) ) );

  // The edge of the lens, one pixel soft
  aa = max( fwidth( dist ), 0.0001 );
  mask = ( smoothstep( aa, ( - aa ), dist ) * uLensOn );

  // Foreground layer on top (optionally hidden inside the clear lens)
  stFg = vec2( vUv.x, vUv.y );
  stFront = stFg;
  fgTexel = texture( uFront, stFront );
  fg = ( fgTexel * vec4( ( 1.0 - ( ( mask * ( 1.0 - uFrost ) ) * uFgHide ) ) ) );

  // Glass drop shadow (tight + ambient), kept close to the glass and faded at the canvas border
  qNear = ( ( abs( ( local - vec2( 0.0, uShOff ) ) ) - uHalf ) + vec2( uRadius ) );
  qFar = ( ( abs( ( local - vec2( 0.0, ( uShOff * 1.6 ) ) ) ) - uHalf ) + vec2( uRadius ) );
  keep = pow( clamp( ( 1.0 - ( ( clamp( ( ( ( ( ( 1.0 - smoothstep( -6.0, uShSoft, ( ( length( max( qNear, 0.0 ) ) + min( max( qNear.x, qNear.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) + ( ( 1.0 - smoothstep( -10.0, ( uShSoft * 1.5 ), ( ( length( max( qFar, 0.0 ) ) + min( max( qFar.x, qFar.y ), 0.0 ) ) - uRadius ) ) ) * uShOp ) ) * ( ( smoothstep( -0.1, 0.9, ( local.y / uHalf.y ) ) * 0.92 ) + 0.08 ) ) * smoothstep( -4.0, 14.0, dist ) ), 0.0, 0.85 ) * smoothstep( 0.0, 14.0, min( min( px.x, px.y ), min( ( uSize.x - px.x ), ( uSize.y - px.y ) ) ) ) ) * uLensOn ) ), 0.0, 1.0 ), 0.45454545454545453 );

  // Outside the lens the backdrop under its shadow, inside it the glass, and the foreground over both
  col = ( fg + ( mix( vec4( ( base.xyz * vec3( keep ) ), ( base.w + ( ( 1.0 - base.w ) * ( 1.0 - keep ) ) ) ), vec4( clamp( glass, vec3( 0.0 ), vec3( 1.0 ) ), 1.0 ), mask ) * vec4( ( 1.0 - fg.w ) ) ) );
  outColor = max( vec4( col.xyz, col.w ), 0.0 );
}
`,n=["uSize","uUnit","uCenter","uStretch","uHalf","uRadius","uBevel","uRefract","uShift","uMag","uDisp","uBlurC","uBlurE","uBlurShift","uSurface","uTopRefl","uFrostCenter","uFrostEdge","uFrost","uInner","uLightDir","uLightMix","uDevicePx","uRim","uCaustic","uLight","uLensOn","uFgHide","uShSoft","uShOff","uShOp"];function l(){let e=document.createElement("canvas");return e.width=2,e.height=2,e}function o(e){let t=e.closest("[data-theme]")?.getAttribute("data-theme");return t?"dark"===t?"dark":"light":document.documentElement.classList.contains("dark")?"dark":"light"}function u(e,t){let a,i,[r,s,n]=[((i=parseInt(3===(a=t.replace("#","")).length?a.replace(/./g,"$&$&"):a.slice(0,6),16))>>16&255)/255,(i>>8&255)/255,(255&i)/255];e[0]=r,e[1]=s,e[2]=n}async function c(){let e,c=document.createElement("canvas"),d=c.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!d)throw Error("WebGL2 is not available");let f=0,v=0,h=new Float32Array(0),m=!1;function g(){let t=(e,t)=>{let a=d.createShader(e);return d.shaderSource(a,t),d.compileShader(a),a},a=t(d.VERTEX_SHADER,r),l=t(d.FRAGMENT_SHADER,s),o=d.createProgram();if(d.attachShader(o,a),d.attachShader(o,l),d.bindAttribLocation(o,0,"aPos"),d.bindAttribLocation(o,1,"aUv"),d.linkProgram(o),!d.getProgramParameter(o,d.LINK_STATUS)){if(d.isContextLost())return!1;for(let e of[a,l])d.getShaderParameter(e,d.COMPILE_STATUS)||console.warn("[liquid-glass] control shader failed to compile",d.getShaderInfoLog(e));throw Error("The glass shader did not link")}d.useProgram(o),d.bindBuffer(d.ARRAY_BUFFER,d.createBuffer()),d.bufferData(d.ARRAY_BUFFER,i,d.STATIC_DRAW),d.enableVertexAttribArray(0),d.vertexAttribPointer(0,2,d.FLOAT,!1,16,0),d.enableVertexAttribArray(1),d.vertexAttribPointer(1,2,d.FLOAT,!1,16,8);let u=d.getUniformBlockIndex(o,"Lens");d.uniformBlockBinding(o,u,0);let c=d.getActiveUniforms(o,d.getUniformIndices(o,[...n]),d.UNIFORM_OFFSET);return e=Object.fromEntries(n.map((e,t)=>[e,c[t]/4])),h=new Float32Array(d.getActiveUniformBlockParameter(o,u,d.UNIFORM_BLOCK_DATA_SIZE)/4),d.bindBufferBase(d.UNIFORM_BUFFER,0,d.createBuffer()),d.bufferData(d.UNIFORM_BUFFER,h.byteLength,d.DYNAMIC_DRAW),d.uniform1i(d.getUniformLocation(o,"uBack"),0),d.uniform1i(d.getUniformLocation(o,"uFront"),1),d.disable(d.BLEND),d.disable(d.DEPTH_TEST),d.pixelStorei(d.UNPACK_FLIP_Y_WEBGL,!0),d.pixelStorei(d.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),d.pixelStorei(d.UNPACK_COLORSPACE_CONVERSION_WEBGL,d.NONE),!0}function x(e,t,a,i){return d.activeTexture(d.TEXTURE0+t),e?d.bindTexture(d.TEXTURE_2D,e):(e=d.createTexture(),d.bindTexture(d.TEXTURE_2D,e),d.texParameteri(d.TEXTURE_2D,d.TEXTURE_WRAP_S,d.CLAMP_TO_EDGE),d.texParameteri(d.TEXTURE_2D,d.TEXTURE_WRAP_T,d.CLAMP_TO_EDGE),d.texParameteri(d.TEXTURE_2D,d.TEXTURE_MAG_FILTER,d.LINEAR),d.texParameteri(d.TEXTURE_2D,d.TEXTURE_MIN_FILTER,i?d.LINEAR_MIPMAP_LINEAR:d.LINEAR)),d.texImage2D(d.TEXTURE_2D,0,d.RGBA8,d.RGBA,d.UNSIGNED_BYTE,a),i&&d.generateMipmap(d.TEXTURE_2D),e}m=g();let p=new Set,w=window.matchMedia("(prefers-reduced-motion: reduce)"),E=0,R=()=>{E||(E=requestAnimationFrame(H))};c.addEventListener("webglcontextlost",e=>{e.preventDefault(),m=!1}),c.addEventListener("webglcontextrestored",()=>{for(let e of p)e.bgTex=e.fgTex=null,e.dirty=!0;f=c.width,v=c.height,m=g(),R()});let b=new IntersectionObserver(e=>{for(let t of e)for(let e of p)e.canvas===t.target&&(e.visible=t.isIntersecting,e.visible&&(e.dirty=!0));R()}),y=()=>{p.forEach(e=>e.dirty=!0),R()};function T(e,t){let a=Math.min(window.devicePixelRatio||1,2),i=Math.max(2,Math.round(t.width*a)),r=Math.max(2,Math.round(t.height*a));if(i!==e.devW||r!==e.devH||a!==e.dpr)for(let t of(e.devW=i,e.devH=r,e.dpr=a,e.canvas.width=i,e.canvas.height=r,[e.bgCanvas,e.fgCanvas]))t.width=i,t.height=r}new MutationObserver(y).observe(document.documentElement,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),new MutationObserver(y).observe(document.documentElement,{attributes:!0,attributeFilter:["class"]});let S={x:0,y:0,active:!1,moved:!1,mix:0};for(let e of(window.addEventListener("pointermove",e=>{S.x=e.clientX,S.y=e.clientY,S.active=!0,S.moved=!0,R()},{passive:!0}),window.addEventListener("scroll",()=>{S.moved=!0,R()},{passive:!0,capture:!0}),document.documentElement.addEventListener("pointerleave",()=>{S.active=!1,S.moved=!0,R()}),["pointerdown","pointerup","pointercancel","pointerout"]))window.addEventListener(e,R,{passive:!0,capture:!0});let M={x:0,y:0,over:null,id:-1};window.addEventListener("pointermove",e=>{t.s.on&&e.pointerId===M.id&&(M.x=e.clientX,M.y=e.clientY,M.over=e.target)},{passive:!0,capture:!0}),window.addEventListener("pointerdown",e=>{!t.s.on||0!==e.button||t.z.has(e)||(M.x=e.clientX,M.y=e.clientY,M.over=e.target,M.id=e.pointerId)},{passive:!0,capture:!0});let B=e=>{if(e.pointerId===M.id)for(let e of(M.id=-1,p))e.light.press=!1};window.addEventListener("pointerup",B,{passive:!0,capture:!0}),window.addEventListener("pointercancel",B,{passive:!0,capture:!0});let L=e=>{if(" "!==e.key&&"Enter"!==e.key)return;let a="keydown"===e.type;if(a&&(!t.s.on||e.repeat))return;let i=document.activeElement;for(let e of p){let t=e.canvas.parentElement,r=a&&!!i&&!!t&&(t.contains(i)||i.contains(t));!r||e.light.key||e.light.press||(e.light.x=e.light.y=0),e.light.key=r}R()};function C(e,t){let a=e.canvas.getBoundingClientRect(),i=S.x-(a.left+e.lensX*t.unit),r=S.y-(a.top+e.lensY*t.unit),s=Math.hypot(i,r)>.5?Math.round(360/Math.PI*Math.atan2(r,i)):e.aim,n=t.cursorLight?S.mix:0,l=n===e.u.lightMix&&(0===n||s===e.aim);return s!==e.aim&&(e.aim=s,e.u.lightDir[0]=Math.cos(s*Math.PI/360),e.u.lightDir[1]=Math.sin(s*Math.PI/360)),e.u.lightMix=n,!l}function F(t){if(!m||!t.bgTex||!t.fgTex)return;(f<t.devW||v<t.devH)&&(f=c.width=Math.max(f,t.devW),v=c.height=Math.max(v,t.devH)),d.viewport(0,v-t.devH,t.devW,t.devH),d.activeTexture(d.TEXTURE0),d.bindTexture(d.TEXTURE_2D,t.bgTex),d.activeTexture(d.TEXTURE1),d.bindTexture(d.TEXTURE_2D,t.fgTex);let a=t.u;h.set(a.size,e.uSize),h[e.uUnit]=a.unit,h[e.uDevicePx]=a.devicePx,h[e.uBlurShift]=a.blurShift,h.set(a.center,e.uCenter),h.set(a.half,e.uHalf),h[e.uRadius]=a.radius,h[e.uBevel]=a.bevel,h[e.uRefract]=a.refract,h[e.uMag]=a.mag,h[e.uDisp]=a.disp,h[e.uBlurC]=a.blurC,h[e.uBlurE]=a.blurE,h[e.uFrost]=a.frost,h[e.uRim]=a.rim,h[e.uCaustic]=a.caustic,h[e.uInner]=a.inner,h[e.uTopRefl]=a.topRefl,h[e.uShOp]=a.shOp,h[e.uShSoft]=a.shSoft,h[e.uShOff]=a.shOff,h.set(a.stretch,e.uStretch),h.set(a.shift,e.uShift),h.set(a.frostCenter,e.uFrostCenter),h.set(a.frostEdge,e.uFrostEdge),h.set(a.surface,e.uSurface),h[e.uLensOn]=a.lensOn,h.set(a.lightDir,e.uLightDir),h[e.uLightMix]=a.lightMix,h.set(a.light,e.uLight),h[e.uFgHide]=a.fgHide,d.bufferSubData(d.UNIFORM_BUFFER,0,h),d.drawArrays(d.TRIANGLES,0,6),t.ctx.clearRect(0,0,t.devW,t.devH),t.ctx.drawImage(c,0,0,t.devW,t.devH,0,0,t.devW,t.devH)}window.addEventListener("keydown",L,!0),window.addEventListener("keyup",L,!0),window.addEventListener("focusout",()=>{for(let e of p)e.light.key=!1;R()},!0);let D=0;function H(e){E=0;let i=D?Math.min((e-D)/1e3,1/30):1/60;D=e;let r=+!!S.active,s=S.mix;S.mix=w.matches?r:S.mix+(r-S.mix)*Math.min(1,6*i),.002>Math.abs(S.mix-r)&&(S.mix=r);let n=S.moved||S.mix!==s;S.moved=!1;let l=S.mix!==r;for(let e of p){let r=e.spec(),s=r.step?.(i,w.matches)??!1;if(s&&(l=!0),!e.visible)continue;let c=function(e,a,i,r){let s=e.light,n=e.u.light;if(!t.s.on&&0===s.glow.x&&0===n[3])return{changed:!1,moving:!1};if(t.s.on&&e.lensHx>0&&-1!==M.id&&!s.press){let t=e.canvas.getBoundingClientRect(),i=t.left+e.lensX*a.unit,r=t.top+e.lensY*a.unit,n=e.canvas.parentElement;Math.abs(M.x-i)<=e.lensHx*a.unit&&Math.abs(M.y-r)<=e.lensHy*a.unit&&n&&M.over instanceof Node&&n.contains(M.over)&&!n.matches(':disabled, [data-disabled], [aria-disabled="true"]')&&(s.press=!0,s.x=M.x-i,s.y=M.y-r)}let l=s.press||s.key,u=t.s.on&&l?t.s.press:0,c=!1;r?(s.glow.x=u,s.glow.v=0):c=(0,t.Q)(s.glow,u,l?{omega:2*Math.PI/Math.max(t.s.rise,.01),zeta:Math.min(1,Math.max(.05,1-t.s.riseBounce))}:{omega:2*Math.PI/Math.max(t.s.fade,.01),zeta:1},i);let d=Math.min(1,Math.max(0,s.glow.x)),f="dark"===o(e.canvas)?t.s.strengthDark:t.s.strength,v=Math.min(Math.max(t.s.sizeMin,t.s.sizeMax),Math.max(t.s.sizeMin,2*t.s.size*Math.max(e.lensHx,e.lensHy)*a.unit)),h=d>0?[s.x/a.unit,s.y/a.unit,v/a.unit,d*Math.min(1,Math.max(0,f))]:[0,0,1,0],m=h[0]!==n[0]||h[1]!==n[1]||h[2]!==n[2]||h[3]!==n[3];if(m)for(let e=0;e<4;e++)n[e]=h[e];return{changed:m,moving:c}}(e,r,i,w.matches);if(c.moving&&(l=!0),s||e.dirty||r.alwaysRender){let t=e.dirty;e.dirty=!1,function(e,t){let i=performance.now(),r=e.spec();T(e,r);let s=o(e.canvas),n=a[s],l=e.bgCanvas.getContext("2d"),c=e.fgCanvas.getContext("2d");for(let t of[l,c])t.setTransform(1,0,0,1,0,0),t.clearRect(0,0,e.devW,e.devH),t.setTransform(e.dpr,0,0,e.dpr,0,0);let d=r.draw(l,c,n,s);m&&(e.bgTex=x(e.bgTex,0,e.bgCanvas,!0),e.fgTex=x(e.fgTex,1,e.fgCanvas,!1));let f=e.u;f.size[0]=e.devW,f.size[1]=e.devH,f.unit=r.unit*e.dpr,f.devicePx=1/(r.unit*e.dpr),f.blurShift=Math.log2(Math.max(r.unit*e.dpr/2.27,.001)),f.center[0]=d.x,f.center[1]=d.y,f.half[0]=Math.max(d.hx,.5),f.half[1]=Math.max(d.hy,.5),f.radius=Math.max(0,Math.min(d.radius,Math.min(d.hx,d.hy)-.5)),f.bevel=Math.max(d.bevel,1),f.refract=d.refract,f.mag=d.mag,f.disp=d.disp,f.blurC=d.blurCenter,f.blurE=d.blurEdge,f.frost=d.frost,f.rim=d.rim,f.caustic=d.caustic,f.inner=d.inner,f.topRefl=d.topRefl,f.shOp=d.shadowOpacity,f.shSoft=d.shadowSoftness,f.shOff=d.shadowOffset,f.stretch[0]=d.stretchX,f.stretch[1]=d.stretchY,f.shift[0]=d.shiftX,f.shift[1]=0,u(f.frostCenter,d.frostCenter??n.frostCenter),u(f.frostEdge,d.frostEdge??n.frostEdge),(t||!e.surface)&&(e.surface=getComputedStyle(e.canvas).getPropertyValue("--glass-surface").trim()||n.surface),u(f.surface,e.surface.startsWith("#")?e.surface:n.surface),f.lensOn=+(!1!==d.visible),f.fgHide=r.fgUnderLens??0,e.lensX=d.x,e.lensY=d.y,e.lensHx=!1===d.visible?0:d.hx*d.stretchX,e.lensHy=!1===d.visible?0:d.hy*d.stretchY,C(e,r),F(e),e.renders++,e.renderMs+=performance.now()-i}(e,t),r.alwaysRender&&(l=!0)}else if(n&&e.devW>0){let t=e.spec();(t.cursorLight&&C(e,t)||c.changed)&&F(e)}else c.changed&&e.devW>0&&F(e)}l?E=requestAnimationFrame(H):D=0}return R(),{async createView(e,t){let a={canvas:e,ctx:e.getContext("2d",{willReadFrequently:!1}),spec:t,bgCanvas:l(),fgCanvas:l(),bgTex:null,fgTex:null,u:{size:[1,1],unit:1,devicePx:1,blurShift:0,center:[0,0],half:[1,1],radius:1,bevel:1,refract:0,mag:0,disp:0,blurC:.35,blurE:2.2,frost:0,rim:.55,caustic:.08,inner:.1,topRefl:.3,shOp:.12,shSoft:34,shOff:22,stretch:[1,1],shift:[0,0],frostCenter:[.98,.98,.99],frostEdge:[.89,.89,.91],surface:[.87,.87,.89],lensOn:1,lightDir:[0,-1],lightMix:0,light:[0,0,1,0],fgHide:0},devW:0,devH:0,dpr:0,dirty:!0,visible:!0,surface:"",lensX:0,lensY:0,aim:9999,lensHx:0,lensHy:0,light:{glow:{x:0,v:0},x:0,y:0,press:!1,key:!1},renders:0,renderMs:0};return p.add(a),b.observe(e),T(a,t()),R(),{invalidate:()=>{a.dirty=!0,R()},stats:()=>({renders:a.renders,ms:a.renderMs}),dispose:()=>{p.delete(a),b.unobserve(e),d.deleteTexture(a.bgTex),d.deleteTexture(a.fgTex)}}}}}let d=null;e.s(["getGlassRuntime",0,function(){return d??=c()}],27681)}]);