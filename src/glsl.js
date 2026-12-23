// Generated from shaders/ by scripts/embed.mjs. Edit the files there, not here.

export const ballastFrag = /* glsl */`// Rocky ballast with earth and fines worked up between the stones.
Surf ballastBed( vec3 p, vec3 N, float seed, float wear ) {
  Surf s;
  Proj q; vec3 px = dFdx( p ), py = dFdy( p );
  q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 );
  if ( abs( N.y ) < 0.5 ) q = project( p, N );
  vec4 a = noise3( p * 0.07 ), b = noise3( p * 0.33 );
  vec3 G = texA( q, 15.0, 0.36, vec2( 0.0 ) ), n = texN( q, 15.0, 0.36, vec2( 0.0 ) );
  vec3 G2 = texA( q, 15.0, 0.83, vec2( 0.4 ) ); G = mix( G, G2, 0.3 ); float gl = luma( G ), pit = smoothstep( 0.085, 0.02, gl );
  G = mix( G, vec3( gl ) * vec3( 1.06, 1.0, 0.90 ), 0.72 );
  vec3 E = texA( q, 11.0, 0.45, vec2( 0.0 ) ), en = texN( q, 11.0, 0.45, vec2( 0.0 ) );
  float earth = smoothstep( 0.52, 0.72, a.g * 0.6 + b.r * 0.5 + wear * 0.5 );
  s.albedo = mix( G * vec3( 2.35, 2.2, 2.0 ) * ( 1.0 - 0.6 * pit ), E * vec3( 0.62, 0.58, 0.48 ), earth ) * ( 0.6 + 0.7 * b.g );
  s.N = bump( N, q, mix( n.xy * 1.9, en.xy, earth ), 1.2 );
  s.rough = 0.95; s.metal = 0.0; s.ao = 0.85; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}
`;

export const common = /* glsl */`// Shared by every surface shader --------------------------------------------------------------
//
// Patterns are laid out in the "surface frame". By default that is the object's own frame (rotation and position taken
// out, scale kept), so a pattern stays put when the object moves. Without WS_OBJECT_SPACE it is the world, so patterns
// run on unbroken from one mesh to the next. Everything called vWPos or N below is in that frame, in metres.
uniform highp sampler2DArray tAtlasA;   // photo-scanned albedo (sRGB)
uniform highp sampler2DArray tAtlasN;   // normal.xy, roughness
uniform highp sampler3D tNoise;         // tiling: r = low fbm, g = fine fbm, b = cellular, a = ridged cracks
uniform float uTime;
uniform float uFrame;

varying vec3 vWPos;
varying vec3 vWNrm;
varying vec4 vData;      // seed, wear, part or kind, uses the joint map
varying vec2 vJoint;     // where this point lies on the joint map
#ifdef WS_LEAF
varying vec3 vOPos;
#endif
varying vec3 vTint;

float gMicro = 1.0;           // sunlight left after a surface's own relief has shaded it
vec4 gAniso = vec4( 1.0, 0.0, 0.0, 0.0 );   // brushed direction (world) and strength
varying float vBias;          // how badly this particular object has weathered, 0.5 = average

uniform float uMirror;        // 1 while a puddle's reflection is being drawn: cheap versions will do
uniform vec3 uSunDirW, uSunCol, uSkyGlow;
#ifdef WS_OBJECT_SPACE
flat varying vec3 vCamS; flat varying mat3 vFrame;
#define WS_CAM vCamS
#define WS_SUN ( transpose( vFrame ) * uSunDirW )
#define WS_WORLD( v ) ( vFrame * ( v ) )
#else
#define WS_CAM cameraPosition
#define WS_SUN uSunDirW
#define WS_WORLD( v ) ( v )
#endif

struct Surf { vec3 albedo; float rough; float metal; vec3 N; float ao; vec3 glow; float wet; };
struct Proj { vec2 uv, gx, gy; vec3 T, B; };

float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec4 noise3( vec3 p ) { return texture( tNoise, p ); }
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float remap( float x, float a, float b ) { return sat( ( x - a ) / ( b - a ) ); }

// Box projection. The axis is picked per pixel with a dithered weight, so blends between axes cost
// one fetch and the temporal pass resolves them into a smooth transition.
Proj project( vec3 p, vec3 n ) {
  vec3 w = pow( abs( n ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
  float d = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 );
  vec3 px = dFdx( p ), py = dFdy( p );
  Proj q;
  if ( d < w.x )            { q.uv = p.zy; q.gx = px.zy; q.gy = py.zy; q.T = vec3( 0, 0, 1 ); q.B = vec3( 0, 1, 0 ); }
  else if ( d < w.x + w.y ) { q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 ); }
  else                      { q.uv = p.xy; q.gx = px.xy; q.gy = py.xy; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 1, 0 ); }
  return q;
}
Proj rotated( Proj q ) { q.uv = q.uv.yx; q.gx = q.gx.yx; q.gy = q.gy.yx; vec3 t = q.T; q.T = q.B; q.B = t; return q; }
vec3 texA( Proj q, float layer, float s, vec2 o ) { return textureGrad( tAtlasA, vec3( q.uv * s + o, layer ), q.gx * s, q.gy * s ).rgb; }
vec3 texN( Proj q, float layer, float s, vec2 o ) { vec3 t = textureGrad( tAtlasN, vec3( q.uv * s + o, layer ), q.gx * s, q.gy * s ).rgb; return vec3( t.xy * 2.0 - 1.0, t.z ); }
vec3 bump( vec3 N, Proj q, vec2 t, float k ) { return normalize( N + ( q.T * t.x + q.B * t.y ) * k ); }

// Turns any scalar height field into a normal using screen-space derivatives.
vec3 heightBump( vec3 N, float h, float k ) {
  vec3 dx = dFdx( vWPos ), dy = dFdy( vWPos );
  vec3 r1 = cross( dy, N ), r2 = cross( N, dx );
  float det = dot( dx, r1 );
  float fade = 1.0 / ( 1.0 + 30.0 * dot( dx, dx ) * 1e3 );
  vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  return normalize( abs( det ) * N - g * k * fade );
}
`;

export const compositeFrag = /* glsl */`// Merges half-resolution contact shading into the full-resolution frame with a depth-aware upsample. tVol is a slot for a fog or
// light-shaft pass of your own at the same half resolution (rgb: light scattered in, a: light let through); uVolOn = 0 leaves it out.
varying vec2 vUv;
uniform sampler2D tColor, tAO, tVol; uniform highp sampler2D tDepth;
uniform mat4 uProjInv; uniform vec2 uHalf; uniform float uAO, uVolOn;
float lin( vec2 uv ) { float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return - p.z / p.w; }
void main() {
  vec4 col = texture2D( tColor, vUv ); float z = lin( vUv );
  vec2 p = vUv / uHalf - 0.5, f = fract( p ), b = ( floor( p ) + 0.5 ) * uHalf;
  float ao = 0.0, w = 0.0; vec4 v = vec4( 0.0 );
  for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), uv = b + o * uHalf; vec2 a = texture2D( tAO, uv ).rg;
    float k = mix( 1.0 - f.x, f.x, o.x ) * mix( 1.0 - f.y, f.y, o.y ) / ( 0.02 + abs( a.g - z ) / z * 8.0 ) + 1e-5; ao += a.r * k; v += texture2D( tVol, uv ) * k; w += k; }
  ao /= w; v /= w;
  // Direct sunlight should not be occluded: fade AO out on bright pixels, tint it by the surface colour (multi-bounce)
  float l = dot( col.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); vec3 alb = clamp( col.rgb / ( l + 0.05 ) * 0.35, 0.0, 1.0 );
  float k = mix( 1.0, ao, uAO * ( 1.0 - smoothstep( 0.25, 1.6, l ) ) );
  vec3 mb = max( vec3( k ), ( ( k * ( 2.0404 * alb - 0.3324 ) + ( - 4.7951 * alb + 0.6417 ) ) * k + ( 2.7552 * alb + 0.6903 ) ) * k );
  col.rgb *= mb;
  if ( uVolOn > 0.5 ) col.rgb = col.rgb * v.a + v.rgb;
  gl_FragColor = vec4( min( col.rgb, vec3( 60.0 ) ), col.a );
}
`;

export const dofFrag = /* glsl */`// Lens blur: golden-angle disc gather. The disc scales with image height, so an exported still
// has the same depth of field as the live view.
varying vec2 vUv;
uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform mat4 uProjInv; uniform vec2 uTexel; uniform float uFocus, uAperture, uFrame;
float lin( vec2 uv ) { float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return - p.z / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  float R = 14.0 / 900.0 / uTexel.y, gain = uAperture * 26.0 / 900.0 / uTexel.y;
  float z = lin( vUv ), c = clamp( gain * abs( z - uFocus ) / z, 0.0, R );
  vec3 s = texture2D( tDiffuse, vUv ).rgb; float w = 1.0; const float N = 80.0;
  float spin = ign( gl_FragCoord.xy ) * 6.2831853, soft = R / sqrt( N ) * 1.4;
  for ( float i = 1.0; i < N; i ++ ) {
    float r = sqrt( i / N ), a = i * 2.39996323 + spin; vec2 uv = vUv + vec2( cos( a ), sin( a ) ) * r * R * uTexel;
    float zz = lin( uv ), cc = clamp( gain * abs( zz - uFocus ) / zz, 0.0, R ); if ( zz > z ) cc = min( cc, c * 2.0 );      // background never bleeds over a sharp foreground
    float k = smoothstep( r * R - soft, r * R + soft, cc ); vec3 t = min( texture2D( tDiffuse, uv ).rgb, vec3( 12.0 ) );
    k *= 1.0 + dot( t, vec3( 0.10 ) ); s += t * k; w += k;
  }
  gl_FragColor = vec4( s / w, 1.0 );
}
`;

export const dustFrag = /* glsl */`// A soft round mote. Drawn after the camera effects it has to test the scene depth itself (WS_SCENE_DEPTH).
uniform highp sampler2D tDepth; uniform vec3 uSunCol, uSkyGlow; uniform float uDustGain, uPhase;
varying float vLit, vFade, vSpark;
void main() {
  #ifdef WS_SCENE_DEPTH
  if ( texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r < gl_FragCoord.z ) discard;
  #endif
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot( q, q ); if ( r > 1.0 ) discard;
  float a = ( 1.0 - r ) * ( 1.0 - r ) * vFade * vSpark * uDustGain;
  vec3 c = uSunCol * vLit * 0.20 * uPhase + uSkyGlow * 0.022;
  gl_FragColor = vec4( c, a * 0.02 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= a;
}
`;

export const dustVert = /* glsl */`// Motes drift on slow curl-like currents in a box that follows the camera, so density stays constant
// wherever you walk. Each one asks the sun's shadow map whether it is in a beam.
attribute vec4 aSeed;
uniform float uTime, uSize, uPixels, uDustGain; uniform float uFloor; uniform vec3 uCenter, uBox; uniform mat4 uShadowMatrix;
uniform highp sampler2DShadow tShadow; uniform float uHasShadow; uniform vec2 uWind;
varying float vLit, vFade, vSpark;
void main() {
  vec3 p = position * uBox;
  float t = uTime, s = aSeed.x * 6.2831;
  p += vec3( sin( t * 0.11 + s ) + 0.5 * sin( t * 0.27 + s * 2.3 ), 0.6 * sin( t * 0.09 + s * 1.7 ) + 0.35 * sin( t * 0.23 + aSeed.y * 9.0 ), cos( t * 0.10 + s * 1.3 ) + 0.5 * sin( t * 0.21 + aSeed.z * 9.0 ) ) * ( 0.25 + 0.5 * aSeed.w );
  p.xz += uWind * t * 0.035 * ( 0.5 + aSeed.y ); p.y -= t * 0.006 * aSeed.z;
  p = mod( p - uCenter + 0.5 * uBox, uBox ) - 0.5 * uBox + uCenter;             // wrap around the viewer
  vec4 c = uShadowMatrix * vec4( p, 1.0 );
  vLit = uHasShadow > 0.5 ? texture( tShadow, vec3( c.xy, c.z - 0.0006 ) ) : 0.0;
  vec4 mv = viewMatrix * vec4( p, 1.0 ); float d = - mv.z;
  vec3 e = abs( p - uCenter ) / ( 0.5 * uBox );
  vFade = ( 1.0 - smoothstep( 0.75, 1.0, max( e.x, max( e.y, e.z ) ) ) ) * smoothstep( 0.25, 0.9, d ) * step( uFloor, p.y );
  float px = uSize * ( 0.45 + aSeed.w * aSeed.w * 1.5 ) * uPixels / max( d, 0.1 );
  vSpark = ( 0.6 + 0.4 * sin( t * ( 0.7 + aSeed.y * 1.9 ) + s * 5.0 ) ) * min( 1.0, px * px / 2.2 );   // sub-pixel motes dim instead of shrinking away
  gl_PointSize = clamp( px, 1.5, 9.0 );
  gl_Position = projectionMatrix * mv;
}
`;

export const flakeVert = /* glsl */`// A loose flake of paint: a small sheet hinged where the coating still holds, rolled up and away from the metal at the
// edge where it broke. tFlakes holds, for each candidate spot, how far the break is and which way (see src/flakes.js).
attribute vec3 iPos, iNrm; attribute vec4 iRnd;
uniform sampler2D tFlakes; uniform vec4 uPaintK;
varying vec2 vFlake;
vec3 flakePos, flakeN;

void placeFlake() {
  int id = int( iRnd.w + 0.5 ); vec3 m = texelFetch( tFlakes, ivec2( id & 255, id >> 8 ), 0 ).xyz, N = iNrm;
  vec3 T = abs( N.y ) > 0.92 ? vec3( 1, 0, 0 ) : normalize( cross( vec3( 0, 1, 0 ), N ) ); T = normalize( T - N * dot( T, N ) ); vec3 B = cross( N, T );
  float d = m.x, size = mix( 0.014, 0.040, iRnd.x * iRnd.x );                                                      // metres of paint left before the break
  vec3 D = normalize( T * m.y + B * m.z + 1e-6 ), A = cross( N, D );                                             // towards bare metal, along the break
  float keep = step( 0.001, d ) * step( d, size ) * step( iRnd.y, uPaintK.x * 1.25 ) * smoothstep( 6.0, 4.2, distance( cameraPosition, ( modelMatrix * vec4( iPos, 1.0 ) ).xyz ) );
  float len = ( d + 0.004 + 0.012 * iRnd.z ) * keep, wide = size * ( 0.9 + 0.7 * fract( iRnd.z * 7.0 ) ) * keep;
  float roll = mix( 0.35, 1.9, fract( iRnd.x * 13.0 + iRnd.z ) ) * ( 0.4 + uPaintK.x ), a = roll * position.y, x = position.x * mix( 1.0, 0.45 + 0.6 * iRnd.y, position.y ) + 0.5 * ( iRnd.z - 0.5 ) * position.y;
  float cup = wide * 0.55 * x * x * position.y;                                                                  // edges lift a little more than the middle
  flakePos = iPos + D * ( len * sin( a ) / roll ) + N * ( 0.0003 + len * ( 1.0 - cos( a ) ) / roll + cup ) + A * x * wide;
  flakeN = normalize( N * cos( a ) - D * sin( a ) - A * 1.1 * x * position.y ); vFlake = position.xy;
}
`;

export const glassFrag = /* glsl */`// Roof and window glazing. Panes are individually seeded: grime in the corners and along the lower
// edge, run marks, wiped scratches, radial cracks, and holes with jagged rims cut per fragment.
varying vec4 vPane;      // seed, dirt, damage, size ratio
varying vec2 vPaneUv;
uniform float uGlassDirt, uSilt;

float hash1( float n ) { return fract( sin( n ) * 43758.5453 ); }

// > 0 where glass remains; the value falls to 0 at the broken rim
float paneHole( vec2 uv, vec4 pane ) {
  if ( pane.z < 0.35 ) return 1.0;
  vec2 c = vec2( 0.25 + 0.5 * hash1( pane.x * 91.7 ), 0.25 + 0.5 * hash1( pane.x * 37.1 ) );
  vec2 d = ( uv - c ) * vec2( 1.0, pane.w );
  float a = atan( d.y, d.x ) / 6.28318 + 0.5, n = 7.0 + floor( hash1( pane.x * 11.0 ) * 6.0 );
  float i = floor( a * n ), f = fract( a * n );
  float r0 = hash1( i + pane.x * 57.0 ), r1 = hash1( mod( i + 1.0, n ) + pane.x * 57.0 );
  float r = mix( r0, r1, f ) * 0.55 + 0.45 + ( f < 0.5 ? f : 1.0 - f ) * 0.3;
  return length( d ) - r * ( pane.z - 0.35 ) * 1.05;
}
float paneCracks( vec2 uv, vec4 pane ) {
  if ( pane.z < 0.12 ) return 0.0;
  vec2 c = vec2( 0.25 + 0.5 * hash1( pane.x * 91.7 ), 0.25 + 0.5 * hash1( pane.x * 37.1 ) );
  vec2 d = ( uv - c ) * vec2( 1.0, pane.w );
  float l = length( d ), a = atan( d.y, d.x ) / 6.28318 + 0.5 + 0.006 * sin( l * 31.0 + pane.x * 9.0 ), n = 9.0;
  float i = floor( a * n + hash1( pane.x ) );
  float f = abs( fract( a * n + hash1( pane.x ) ) - 0.5 + ( hash1( i + pane.x * 5.0 ) - 0.5 ) * 0.6 );
  return smoothstep( 0.0016 / max( l, 0.05 ), 0.0, f / n ) * step( l, 0.35 + hash1( i ) * 0.9 ) * 0.7;
}
float paneDirt( vec2 uv, vec3 p, vec4 pane ) {
  vec4 a = noise3( vec3( uv * vec2( 0.32, 0.16 ), pane.x * 3.0 ) ), b = noise3( p * 0.9 );
  vec2 e = min( uv, 1.0 - uv );
  float rim = 1.0 - smoothstep( 0.0, 0.17, min( e.x, e.y ) + ( b.g - 0.5 ) * 0.13 );
  float sill = 1.0 - smoothstep( 0.0, 0.42, uv.y + ( a.r - 0.5 ) * 0.45 );
  float run = smoothstep( 0.45, 0.8, noise3( vec3( uv.x * 1.3, uv.y * 0.07, pane.x * 5.0 ) ).g );
  // For large roofs: whole stretches silt up while others are washed clean, so light arrives as broad separate beams
  float bay = noise3( vec3( p.x * 0.021 + 0.13, p.y * 0.014, p.z * 0.034 + 0.31 ) ).r * 0.7 + noise3( vec3( p.x * 0.06, 0.6, p.z * 0.082 ) ).r * 0.3;
  float silt = ( smoothstep( 0.44, 0.56, bay ) * 0.62 - 0.14 ) * uSilt;
  return sat( pane.y * ( 0.45 + 0.75 * a.g ) + rim * 0.42 + sill * 0.24 + run * 0.20 - 0.10 + silt ) * uGlassDirt;
}
`;

export const gradeFrag = /* glsl */`// Print stage: exposure, ACES filmic, split-tone grade, vignette, fine grain.
#include <common>
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D tDiffuse; uniform float uExposure, uVignette, uGrain, uWarmth, uContrast, uSaturation, uTime, uAspect;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
void main() {
  vec3 c = texture2D( tDiffuse, vUv ).rgb * uExposure;
  vec2 q = ( vUv - 0.5 ) * vec2( mix( 1.0, uAspect, 0.6 ), 1.0 );
  c *= mix( 1.0, 1.0 - smoothstep( 0.18, 1.05, dot( q, q ) * 1.5 ) * 0.85, uVignette );
  c *= mix( vec3( 1.0 ), vec3( 1.055, 1.0, 0.875 ), uWarmth );
  c = ACESFilmicToneMapping( c );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( l ), c, uSaturation );
  c += uWarmth * ( vec3( 0.012, 0.004, - 0.014 ) * smoothstep( 0.0, 0.5, l ) + vec3( - 0.003, 0.0, 0.003 ) * ( 1.0 - smoothstep( 0.0, 0.25, l ) ) );
  c = clamp( c, 0.0, 1.0 );
  vec3 s = c * c * ( 3.0 - 2.0 * c ); c = mix( c, mix( c, s, 0.7 ), uContrast );
  c = mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float g = hash( gl_FragCoord.xy + fract( uTime ) * 311.0 ) + hash( gl_FragCoord.yx * 1.37 + fract( uTime * 1.7 ) * 173.0 ) - 1.0;
  c += g * uGrain * 0.045 * ( 1.0 - 0.65 * l );
  gl_FragColor = vec4( c, 1.0 );
}
`;

export const gtaoFrag = /* glsl */`// Ground-truth style horizon AO reconstructed from depth, two rotated slices per frame. Every sample is at least one
// texel away: a pixel compared with itself reads as a horizon and falsely darkens surfaces seen edge-on.
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform mat4 uProjInv; uniform mat4 uProj;
uniform vec2 uTexel, uFull; uniform float uFrame, uRadius, uReach;       // uReach: no contact shading beyond this distance
#ifndef SLICES
#define SLICES 2
#define STEPS 5
#endif
vec3 viewPos( vec2 uv ) { uv = ( floor( uv * uFull + 0.25 ) + 0.5 ) / uFull; float d = texture2D( tDepth, uv ).r; vec4 p = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return p.xyz / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  vec3 P = viewPos( vUv );
  if ( - P.z > uReach ) { gl_FragColor = vec4( 1.0, - P.z, 0.0, 1.0 ); return; }
  vec3 r = viewPos( vUv + vec2( uTexel.x, 0 ) ) - P, l = P - viewPos( vUv - vec2( uTexel.x, 0 ) ), u = viewPos( vUv + vec2( 0, uTexel.y ) ) - P, d = P - viewPos( vUv - vec2( 0, uTexel.y ) );
  vec3 N = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
  vec3 V = normalize( - P );
  float n1 = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 ), n2 = fract( ign( gl_FragCoord.yx + 17.0 ) + uFrame * 0.75488 );
  float px = clamp( uRadius * uProj[ 1 ][ 1 ] * 0.5 / - P.z, uTexel.y * 3.0, 0.16 );
  float occ = 0.0; const int SL = SLICES, ST = STEPS;
  for ( int s = 0; s < SL; s ++ ) {
    float a = ( float( s ) + n1 ) * 3.14159265 / float( SL ); vec2 dir = vec2( cos( a ) * uTexel.x / uTexel.y, sin( a ) );
    vec3 sd = vec3( cos( a ), sin( a ), 0.0 ), axis = normalize( cross( sd, V ) ), T = cross( V, axis ), pn = N - axis * dot( N, axis );
    float pl = max( length( pn ), 1e-4 ), g = sign( dot( T, pn ) ) * acos( clamp( dot( pn, V ) / pl, - 1.0, 1.0 ) );
    vec2 hz = vec2( - 1.0 );
    for ( int k = 0; k < 2; k ++ ) { float sg = k == 0 ? - 1.0 : 1.0;
      for ( int j = 0; j < ST; j ++ ) { float t = ( float( j ) + n2 ) / float( ST ); vec3 q = viewPos( vUv + sg * dir * max( px * t * t, uTexel.y ) ) - P; float len = length( q ), w = clamp( 1.0 - ( len * len ) / ( uRadius * uRadius ), 0.0, 1.0 ); hz[ k ] = max( hz[ k ], mix( - 1.0, dot( q, V ) / max( len, 1e-4 ), w ) ); } }
    float h0 = - acos( hz.x ), h1 = acos( hz.y ); h0 = g + max( h0 - g, - 1.5708 ); h1 = g + min( h1 - g, 1.5708 );
    occ += pl * 0.25 * ( - cos( 2.0 * h0 - g ) + cos( g ) + 2.0 * h0 * sin( g ) - cos( 2.0 * h1 - g ) + cos( g ) + 2.0 * h1 * sin( g ) );
  }
  gl_FragColor = vec4( clamp( occ / float( SL ), 0.0, 1.0 ), - P.z, 0.0, 1.0 );
}
`;

export const masonryFrag = /* glsl */`// Plaster over brick, dressed stone, timber and small objects. The coat fails in patches, exposing what is underneath.
// Damp and algae rise from y = 0, so build walls standing on the ground plane.
uniform float uDecay;

Surf plasterWall( vec3 p, vec3 N, Proj q, float seed, float wear ) {
  Surf s;
  vec4 a = noise3( p * 0.043 + seed ), b = noise3( p * 0.19 ), c = noise3( p * 0.83 );
  vec3 A = texA( q, 2.0, 0.34, vec2( seed ) ), An = vec3( 0.0, 0.0, 0.9 ), Dn = An, Rn = An;
  vec3 D = texA( q, 3.0, 0.40, vec2( 0.31 ) );
  vec3 R = texA( q, 4.0, 0.62, vec2( 0.0 ) );
  float relief = 1.0 - smoothstep( 32.0, 45.0, distance( WS_CAM, p ) );
  if ( relief > 0.0 ) { vec3 k = vec3( relief, relief, 1.0 ); An = texN( q, 2.0, 0.34, vec2( seed ) ) * k; Dn = texN( q, 3.0, 0.40, vec2( 0.31 ) ) * k; Rn = texN( q, 4.0, 0.62, vec2( 0.0 ) ) * k; }
  float low = 1.0 - smoothstep( 0.0, 3.2, p.y );
  float f = a.r * 0.75 + b.g * 0.45 + ( 0.62 - luma( A ) ) * 0.35 + low * 0.10 + wear * 0.08;
  float t1 = mix( 0.95, 0.62, uDecay ), brick = smoothstep( t1, t1 + 0.022, f ), scar = smoothstep( t1 - 0.11, t1 - 0.05, f ) * ( 1.0 - brick );
  vec3 plaster = mix( A, vec3( luma( A ) ), 0.25 ) * vec3( 0.98, 0.88, 0.72 );
  plaster = mix( plaster, D * vec3( 0.80, 0.70, 0.58 ), scar );
  vec4 k = noise3( vec3( p.x * 0.55, p.y * 0.03, p.z * 0.55 ) + 0.37 );
  float run = smoothstep( 0.56, 0.86, k.g * 0.5 + k.r * 0.5 + ( a.g - 0.5 ) * 0.7 );
  plaster *= mix( 1.0, 0.5, run * 0.8 );
  plaster *= 0.70 + 0.55 * b.r; plaster *= mix( vec3( 1.0 ), vec3( 0.78, 0.70, 0.60 ), smoothstep( 0.35, 0.7, a.r ) );
  s.albedo = mix( plaster, R * vec3( 0.78, 0.64, 0.55 ) * ( 0.6 + 0.6 * c.r ), brick );
  s.N = bump( N, q, mix( mix( An.xy, Dn.xy, scar ), Rn.xy * 1.35, brick ), 0.9 );
  s.N = heightBump( s.N, ( 1.0 - brick ) * 0.012, 0.8 );
  s.rough = mix( An.z, 0.95, 0.5 );
  // Damp and algae rise from the floor and follow the leaks
  float damp = sat( low * 0.9 * ( 0.4 + b.g ) + run * 0.25 - 0.15 );
  s.albedo = mix( s.albedo, s.albedo * vec3( 0.46, 0.46, 0.36 ), damp );
  s.metal = 0.0; s.ao = 1.0 - 0.3 * scar; s.glow = vec3( 0.0 ); s.wet = damp * 0.2;
  return s;
}

Surf dressedStone( vec3 p, vec3 N, Proj q, float seed, float wear, vec3 tint ) {
  Surf s;
  vec4 a = noise3( p * 0.07 + seed * 3.0 ), b = noise3( p * 0.31 + seed ), c = noise3( p * 1.7 );
  vec3 A = texA( q, 1.0, 0.55, vec2( seed * 5.1, seed * 2.3 ) ), n = texN( q, 1.0, 0.55, vec2( seed * 5.1, seed * 2.3 ) );
  vec3 M = texA( q, 0.0, 0.41, vec2( seed ) ), mn = texN( q, 0.0, 0.41, vec2( seed ) );
  float m = smoothstep( 0.38, 0.62, a.g * 0.5 + b.r * 0.5 );
  s.albedo = mix( A * vec3( 1.42, 1.28, 1.05 ), M * vec3( 1.25, 1.12, 0.95 ), m ) * tint;
  vec4 k = noise3( vec3( p.x * 0.8, p.y * 0.05, p.z * 0.8 ) + seed );
  float soot = sat( smoothstep( 0.42, 0.75, k.g * 0.7 + k.r * 0.45 ) * ( 1.0 - abs( N.y ) ) + max( - N.y, 0.0 ) * 0.7 + max( N.y, 0.0 ) * 0.35 * b.g );
  s.albedo *= mix( 1.0, 0.40, soot );
  s.albedo *= 1.0 + wear * 0.35 * c.r;
  float moss = smoothstep( 0.56, 0.74, a.r * 0.5 + b.g * 0.42 + max( N.y, 0.0 ) * 0.2 + ( 1.0 - smoothstep( 0.0, 1.2, p.y ) ) * 0.16 );
  s.albedo = mix( s.albedo, texA( q, 12.0, 0.9, vec2( 0.0 ) ) * vec3( 0.6, 0.72, 0.5 ), moss * 0.55 );
  s.N = bump( N, q, mix( n.xy, mn.xy, m ), 0.8 );
  s.rough = mix( 0.78, 0.96, c.g ); s.metal = 0.0; s.ao = 1.0; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}

Surf timber( vec3 p, vec3 N, Proj q, float seed, float wear, float layer, vec3 tint, bool turn ) {
  Surf s;
  if ( turn ) q = rotated( q );
  vec2 o = vec2( seed * 9.7, floor( seed * 7.0 ) * 0.137 );
  vec3 A = texA( q, layer, 0.5, o ), n = texN( q, layer, 0.5, o );
  vec4 a = noise3( p * 0.13 + seed ), c = noise3( p * 0.9 );
  s.albedo = A * tint * ( 0.62 + 0.75 * fract( seed * 13.7 ) ) * ( 0.7 + 0.6 * a.r );
  float stain = smoothstep( 0.5, 0.75, a.g * 0.8 + c.g * 0.3 );
  s.albedo *= mix( 1.0, 0.38, stain );
  s.albedo = mix( s.albedo, vec3( luma( s.albedo ) ) * vec3( 1.02, 1.0, 0.95 ), 0.25 );
  s.N = bump( N, q, n.xy, 0.9 );
  s.rough = clamp( n.z + 0.08 - wear * 0.1, 0.45, 1.0 ); s.metal = 0.0; s.ao = 1.0; s.glow = vec3( 0.0 ); s.wet = 0.0;
  return s;
}

// Everything else: leather, brass, loose brick, or a plain painted object
Surf commonObject( vec3 p, vec3 N, Proj q, float seed, float wear, float zone, vec3 tint ) {
  Surf S;
  vec4 a = noise3( p * 0.21 + seed ), c = noise3( p * 1.9 + seed * 3.0 );
  float layer = zone == 5.0 ? 10.0 : zone == 9.0 ? 4.0 : zone == 7.0 ? 5.0 : 1.0;
  float sc = zone == 5.0 ? 1.4 : 0.9;
  vec3 A = texA( q, layer, sc, vec2( seed * 7.0 ) ), n = texN( q, layer, sc, vec2( seed * 7.0 ) );
  if ( zone == 5.0 ) {                                       // hide: desaturate the scan, then age it
    vec3 hide = luma( A ) * vec3( 1.18, 0.96, 0.74 ); A = mix( A, hide, 0.72 );
    vec4 fine = noise3( p * 6.3 + seed ), hair = noise3( p * vec3( 9.0, 1.7, 9.0 ) + seed * 2.0 );
    float scuff = smoothstep( 0.54, 0.86, fine.g * 0.50 + c.g * 0.22 + wear * 0.46 ), scar = smoothstep( 0.93, 0.99, hair.a ) * smoothstep( 0.45, 0.65, a.g );
    A = mix( A * tint * ( 0.72 + 0.5 * c.r ), vec3( 0.21, 0.145, 0.09 ) * ( 0.5 + luma( A ) * 2.6 ), scuff * 0.55 ); A = mix( A, vec3( 0.23, 0.17, 0.115 ), scar * 0.4 ) / max( tint, vec3( 0.05 ) );
  }
  S.albedo = zone == 5.0 ? A * tint * 1.5 : zone == 9.0 ? A * tint : tint * ( 0.55 + 1.8 * luma( A ) );
  S.albedo *= 0.55 + 0.6 * a.g + 0.25 * c.r;
  S.albedo = mix( S.albedo, vec3( 0.105, 0.088, 0.066 ), sat( max( N.y, 0.0 ) * 0.42 * a.r + wear * 0.22 ) );   // settled dust, scuffed edges
  S.N = bump( N, q, n.xy, zone == 5.0 ? 0.8 : 0.35 );
  S.rough = zone == 7.0 ? 0.34 + 0.4 * c.g : zone == 5.0 ? clamp( n.z * 0.7 + 0.18 + 0.3 * a.r, 0.35, 0.95 ) : 0.72 + 0.2 * c.g;
  S.metal = zone == 7.0 ? 0.85 * step( 0.35, c.r + a.g * 0.4 ) : 0.0;
  S.ao = 1.0; S.glow = vec3( 0.0 ); S.wet = 0.0;
  return S;
}

// kind: 0 plaster, 1 dressed stone, 2 timber, 4 roof boards, 5 leather, 6 plain, 7 brass, 8 timber turned 90 degrees, 9 brick
Surf masonry( vec3 p, vec3 N, float seed, float wear, float kind, vec3 tint ) {
  float zone = floor( kind + 0.5 ); Proj q = project( p, N );
  if ( zone == 0.0 ) return plasterWall( p, N, q, seed, wear );
  if ( zone == 1.0 ) return dressedStone( p, N, q, seed, wear, tint );
  if ( zone == 2.0 || zone == 8.0 ) return timber( p, N, q, seed, wear, 9.0, tint, zone == 8.0 );
  if ( zone == 4.0 ) return timber( p, N, q, seed, wear, 13.0, tint, abs( N.x ) > 0.6 );
  return commonObject( p, N, q, seed, wear, zone, tint );
}
`;

export const metalFrag = /* glsl */`// Layered metal and corrosion -----------------------------------------------------------------
//
// One height field, in metres, describes the whole surface: a paint film that cracks, cups and lifts; the
// metal under it; and rust that grows out of it as laminated scale, lumps and grain, eaten into by pits.
// Relief, parallax, self-shadowing, colour, roughness and wetness are all read from that same field, so what
// looks raised is lit as raised and what looks hollow holds dirt and water.
//
// METAL_DETAIL compiles the same source at three costs, chosen with the \`detail\` option:
//   2  within reach      parallax, relief shadows, hairline scratches, exact slopes
//   1  across the hall   full layering, slopes from neighbouring pixels
//   0  far away          only what is still larger than a pixel
#ifndef METAL_DETAIL
#define METAL_DETAIL 0
#endif
uniform highp sampler3D tRelief, tPits, tCells;           // baked by src/metalNoise.js from metalNoise.glsl
uniform sampler2D tJoints;                                // optional, in UV space. r: joints and rivets, g: runs below them, b: rubbed areas
uniform vec4 uPart[ PART_ROWS ];                          // four rows per kind of part, see src/metalParts.js
uniform vec4 uCorrosionA;    // rust coverage, colour variation, depth, patch scale
uniform vec4 uCorrosionB;    // oxidation, pitting, paint coverage, paint fading
uniform vec4 uPaintK;        // peeling, cracks, exposed metal, roughness
uniform vec4 uSurfaceK;      // micro detail, scratches, dents, normal strength
uniform vec4 uExposure;      // wetness, water streaks, dirt, moisture spread
uniform vec3 uRustTint;

float gPx = 0.001, gLod = 0.0;                            // size of this pixel on the surface, and its level in a 128-texel volume of 1 m
vec4 relief( vec3 p, float s ) { vec4 t = textureLod( tRelief, p * s, gLod + log2( s ) ); return vec4( ( t.xyz - 0.5 ) * RELIEF_SLOPE * s, t.w - 0.5 ); }
float pits( vec3 p, float s ) { return textureLod( tPits, p * s, gLod + log2( s ) ).w; }
vec4 cells( vec3 p, float s ) { return textureLod( tCells, p * s, gLod + log2( s ) ); }
float quantile( float c ) { c = clamp( c, 0.004, 0.996 ); return 0.6 * log( c / ( 1.0 - c ) ); }        // share of the surface -> threshold in standard deviations
vec3 rnd3( vec2 c, float s ) { uvec3 v = uvec3( ivec3( ivec2( c ), int( s ) ) + 32768 ); v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v ) / 4294967295.0; }

// Oxide colours, dark and dense to dry and powdery: #321D18 #54291D #783A23 #A14E2B #BB683B #C28B59 (linear)
vec3 oxide( float t ) {
  t = clamp( t, 0.0, 1.0 ) * 5.0;
  vec3 c = mix( vec3( 0.0319, 0.0123, 0.0091 ), vec3( 0.0887, 0.0222, 0.0123 ), sat( t ) );
  c = mix( c, vec3( 0.1878, 0.0423, 0.0168 ), sat( t - 1.0 ) ); c = mix( c, vec3( 0.3564, 0.0762, 0.0242 ), sat( t - 2.0 ) );
  c = mix( c, vec3( 0.4969, 0.1384, 0.0437 ), sat( t - 3.0 ) ); return mix( c, vec3( 0.5395, 0.2582, 0.0999 ), sat( t - 4.0 ) );
}

// ---- The height field ------------------------------------------------------------------------
struct Ground { float base; vec3 slope; vec3 at; float chip, lift, crack, depth, pit, grain, film, paint; };   // everything that changes slowly
struct Layer { float h, f, fail, under, crack, wall, pit, scale, mid, fine, id; };

#if METAL_DETAIL > 0
// level 0: parallax and shadow rays, 1: middle distance, 2: full
Layer layers( vec3 p, Ground g, int level ) {
  Layer r; vec4 F = relief( p, 8.3 ); vec4 C = cells( p, 2.7 );
  float M = g.base + dot( g.slope, p - g.at );
  vec4 c = level == 2 ? cells( p + 5.3, 8.9 ) : vec4( 0.5 );
  r.mid = M; r.fine = F.w; r.wall = C.r; r.id = C.g;

  // Where the coating has gone. Whole chips let go along the crack network, so its cell ids break up the edge.
  r.f = M + F.w * 0.30 + ( ( C.g - 0.5 ) * 0.20 + ( c.g - 0.5 ) * 0.11 ) * g.chip;
  float aa = 0.006 + gPx * 1.3; r.fail = mix( 1.0, smoothstep( - aa, aa, r.f ), g.paint );

  float layer = 0.030 + 0.16 * sat( C.a * 1.4 - 0.55 + F.w * 0.9 + ( c.g - 0.5 ) * 0.35 ); r.under = smoothstep( - aa, aa, r.f + layer ) * g.paint;      // the top coat sheds first and leaves an older one showing

  // Coating: cracked into cells that cup upwards as they dry, most of all beside a break
  float edge = exp( min( r.f, 0.0 ) * 8.0 ), groove = 0.030 + gPx * 14.0, zone = edge * 0.75 + ( C.b - 0.35 ) * 0.75 + F.w * 0.5;
  float cr = ( 1.0 - smoothstep( 0.0, groove, C.r ) ) * smoothstep( 0.55 - g.crack * 0.75, 0.95 - g.crack * 0.75, zone );
  float cr2 = ( 1.0 - smoothstep( 0.0, groove * 2.4, c.r ) ) * smoothstep( 0.72 - g.crack * 0.7, 1.05 - g.crack * 0.7, zone + F.w * 0.4 ) * 0.7;
  r.crack = max( cr, cr2 ) * min( 1.0, 0.006 / gPx );
  float cup = ( 1.0 - C.r ); float coat = g.film * ( 1.0 - 0.45 * r.under ) + g.lift * edge * cup * cup + g.lift * 0.45 * edge * sat( c.g - 0.4 ) * ( 1.0 - c.r ) - r.crack * g.film * 1.6;

  // Rust: laminated scale in terraces, lumps, then pits that eat back through it, then grain
  float age = smoothstep( - 0.02, 0.34, r.f ), x = ( F.w * 1.3 + M * 1.6 + 0.5 * ( C.r - 0.3 ) * age ) * 5.0, k = floor( x ), q = x - k;
  r.scale = smoothstep( 0.0, 0.16 + gPx * 30.0, q );
  float oxideH = ( ( k + r.scale ) * 0.00075 + F.w * 0.0030 ) * ( 0.35 + 0.65 * age );
  float d = pits( p + F.xyz * 0.000012, 7.0 ), herd = smoothstep( 0.40, 0.72, C.b + F.w * 0.5 + M * 0.25 ), size = ( 0.05 + 0.50 * sat( 0.40 + F.w * 2.6 + C.a * 1.6 - 0.8 ) ) * ( 0.35 + 0.65 * herd ) * min( 0.5 + g.pit * 0.6, 1.4 ); r.pit = ( 1.0 - smoothstep( size * 0.35, size + 0.03, d ) ) * sat( g.pit * 1.4 ) * smoothstep( 0.07, 0.16, size );
  oxideH -= r.pit * 0.0023 * ( 0.4 + 0.6 * age );
  if ( level == 2 ) { float s = pits( p + 2.7, 23.0 ), e = pits( p, 61.0 ); float small = ( 1.0 - smoothstep( 0.06, 0.30, s ) ) * sat( g.pit ) * ( 0.25 + 0.75 * herd ); r.pit = max( r.pit, small * 0.5 ); oxideH += ( ( s - 0.55 ) * 0.0007 + ( e - 0.55 ) * 0.00034 ) * g.grain - small * 0.0006; coat += ( e - 0.55 ) * 0.00003 * g.grain; }
  r.h = mix( coat, oxideH * g.depth, r.fail );
  return r;
}
#else
// Every finer pattern has averaged out by now, so what is left is the large field and typical values for the rest
Layer layers( vec3 p, Ground g, int level ) {
  float f = g.base + dot( g.slope, p - g.at ), aa = 0.05 + gPx * 1.3, fail = mix( 1.0, smoothstep( - aa, aa, f ), g.paint );
  return Layer( 0.0, f, fail, smoothstep( - aa, aa, f + 0.05 ) * g.paint, 0.05 * g.crack, 0.3, 0.16 * g.pit, 0.5, f, 0.0, 0.5 );
}
#endif

#if METAL_DETAIL > 0
// ---- Scratches: real line segments in metres, so they stay crisp however close the camera gets ----
// Returns depth in x and the groove's cross slope in y. \`len\` and \`wide\` in metres, \`spread\` in radians.
vec2 scratch( vec2 uv, vec2 cell, float wide, float share, float spread, float seed, out float turn ) {
  vec2 i = floor( uv / cell ), f = uv - ( i + 0.5 ) * cell; vec3 a = rnd3( i, seed ), b = rnd3( i, seed + 1.0 ); turn = ( a.y - 0.5 ) * 2.0 * spread;
  if ( a.x > share ) return vec2( 0.0 );
  float co = cos( turn ), si = sin( turn ), half_ = min( cell.x * 0.48, cell.y * 0.40 / max( abs( si ), 0.02 ) ) * ( 0.45 + 0.55 * b.x );
  f.y -= ( b.y - 0.5 ) * cell.y * 0.3 * ( 1.0 - abs( si ) ); vec2 q = vec2( co * f.x + si * f.y, co * f.y - si * f.x ); q.y += q.x * q.x * ( b.z - 0.5 ) * 0.5;
  float ends = 1.0 - smoothstep( half_ * 0.5, half_, abs( q.x ) ), w = wide * ( 0.4 + a.z ) * ( 0.35 + 0.65 * ends ), v = abs( q.y );
  float m = ( 1.0 - smoothstep( w * 0.5, w + gPx, v ) ) * min( 1.0, 2.0 * w / gPx ) * ends;
  return vec2( m, m * clamp( q.y / w, - 1.0, 1.0 ) );
}
#endif

Surf metal( vec3 P, vec3 N, vec4 data, float bias, vec3 tint ) {
  int row = int( data.z + 0.5 ) * 4; vec4 A = uPart[ row ], B = uPart[ row + 1 ], C = uPart[ row + 2 ], D = uPart[ row + 3 ];
  // A: paint colour, paint share · B: rust, streaks, grime, paint gloss · C: scratches, dents, damp, brushed · D: patch size, pits, polish, oil
  vec3 dx = dFdx( P ), dy = dFdy( P ), V = normalize( WS_CAM - P ), sunL = WS_SUN;
  gPx = clamp( sqrt( length( dx ) * length( dy ) ), 5e-5, 0.5 );
  #ifdef FLAKE_PASS
  gPx = 0.0015;
  #endif
  gLod = log2( gPx * 128.0 );
  float dist = distance( WS_CAM, P ), wear = data.y, side = 1.0 - abs( N.y ), up = max( N.y, 0.0 ); bool mirror = uMirror > 0.5;

  // Surface frame: the horizontal direction and the direction water runs
  vec3 T = abs( N.y ) > 0.92 ? vec3( 1, 0, 0 ) : normalize( cross( vec3( 0, 1, 0 ), N ) ); T = normalize( T - N * dot( T, N ) ); vec3 Bt = cross( N, T );
  vec3 an = abs( N ); vec2 uv = an.y > 0.72 ? P.xz : an.x > an.z ? P.zy : P.xy;

  // Joint, run and rub masks, painted wherever this object has seams, rivets and handles (see JointMap in src/joints.js)
  vec3 W = vec3( 0.0 );
  if ( data.w > 0.5 ) {
    #ifdef FLAKE_PASS
    W = textureLod( tJoints, vJoint, 0.0 ).rgb;
    #else
    W = texture2D( tJoints, vJoint ).rgb;
    #endif
  }

  // ---- Large pattern: warped, seeded per part, drawn out downhill on upright faces
  vec3 o = fract( data.x * vec3( 7.31, 3.17, 5.73 ) ) * 4.0; float size = max( D.x * uCorrosionA.w, 0.05 );
  vec3 p = P + o, warp = textureLod( tRelief, p * 0.61 / size + 0.37, gLod - 0.7 ).xyz - 0.5, fall = vec3( 1.0, mix( 1.0, 0.52, side * B.y ), 1.0 );
  vec4 big = relief( ( p + warp * 0.42 * size ) * fall, 0.27 / size ), mid = relief( p + warp * 0.10 + 1.7, 1.55 / size );
  vec4 old = cells( p + warp * 0.3 + vec3( mid.w, relief( p.zxy + 0.6, 6.1 ).w, relief( p.yzx + 1.9, 6.1 ).w ) * 0.055, 0.41 ); float grow = big.w * 1.10 + mid.w * 0.70;

  // Water: runs under joints where the map knows them, elsewhere from noise pulled straight down
  float thin = relief( vec3( p.x, p.y * 0.025, p.z ) + 0.9, 5.1 ).w, wide = relief( vec3( p.x, p.y * 0.05, p.z ) + 2.3, 0.83 ).w;
  float run = side * sat( W.g * ( 0.90 + thin * 2.4 ) * 1.9 + smoothstep( 0.05, 0.26, thin * 0.7 + wide * 0.75 + wear * 0.10 ) * B.y * ( data.w > 0.5 ? 0.45 : 0.85 ) ) * uExposure.y * 1.5;
  float damp = C.z + W.r * 0.30 + W.g * 0.35 + run * 0.22 + up * 0.10 + wear * 0.16 + smoothstep( 1.5, 0.0, P.y ) * 0.16 * side + mid.w * 0.55 + big.w * 0.35;

  // Knocks: shallow bowls whose rims have shed their paint
  vec3 dentN = vec3( 0.0 ); float knock = 0.0;
  #if METAL_DETAIL > 0
  {
    vec2 g = uv / 0.62, i = floor( g ); vec3 r = rnd3( i, 91.0 + floor( data.x * 9.0 ) ); vec2 q = ( g - i - 0.5 - ( r.yz - 0.5 ) * 0.6 ) * 0.62; float R = 0.02 + 0.075 * r.y * r.y, l = length( q ) / R;
    if ( r.x < 0.42 * C.y * uSurfaceK.z * 2.0 && l < 1.5 ) { float bowl = exp( - l * l * 2.2 ); vec2 s = q / R * bowl * ( 0.55 + 0.5 * r.z ); vec3 e1 = an.y > 0.72 ? vec3( 1, 0, 0 ) : an.x > an.z ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ), e2 = an.y > 0.72 ? vec3( 0, 0, 1 ) : vec3( 0, 1, 0 ); dentN = ( e1 * s.x + e2 * s.y ) * 0.9; knock = bowl * r.z; }
    vec4 sag = relief( P + 11.0, 0.42 ); dentN -= sag.xyz * 0.055 * C.y * uSurfaceK.z * 2.0;        // sheet metal is never flat
  }
  #endif

  // ---- Assemble the slowly varying part of the field
  float strain = B.x + ( wear - 0.25 ) * 0.26 + W.r * 0.24 + W.b * 0.10 + min( run, 1.0 ) * 0.10 + up * 0.10 + knock * 0.30 + ( bias - 0.5 ) * 0.42;
  Ground G; G.paint = step( 0.001, A.w ); G.at = p; G.slope = big.xyz * fall * 1.10 + mid.xyz * 0.70;
  G.base = grow + strain + 0.205 * quantile( 1.0 - clamp( uCorrosionB.z + A.w - 0.5, 0.0, 1.0 ) ) + ( 1.0 - G.paint ) * 0.25;
  G.chip = 0.45 + 1.1 * uPaintK.x; G.lift = 0.0020 * uPaintK.x * G.paint; G.crack = uPaintK.y; G.film = 0.00045; G.depth = uCorrosionA.z * 1.55; G.pit = uCorrosionB.y * D.y * 1.5; G.grain = uSurfaceK.x * 1.25;

  #ifdef FLAKE_PASS                    // how far away is the nearest broken edge, and which way? Read by src/flakes.js
  { Surf Q; float f0 = layers( p, G, 2 ).f, d = 0.0; vec2 g = vec2( 0.0 ); for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 0.7854; vec2 v = vec2( cos( a ), sin( a ) ); g += v * layers( p + ( T * v.x + Bt * v.y ) * 0.012, G, 2 ).f; }
    g = normalize( g + 1e-5 ); vec3 D = T * g.x + Bt * g.y;
    if ( f0 < - 0.01 ) for ( int i = 1; i <= 12; i ++ ) { float t = float( i ) * 0.0025; if ( layers( p + D * t, G, 2 ).f > 0.0 ) { d = layers( p + D * ( t + 0.008 ), G, 2 ).f > 0.0 && layers( p - D * 0.008, G, 2 ).f < 0.0 ? t : 0.0; break; } }
    Q.albedo = vec3( d, g ); return Q; }
  #endif

  // ---- Parallax: march the view ray through the relief, for surfaces within arm's reach
  float reach = 0.0;
  #if METAL_DETAIL > 1
  float ndv = max( dot( N, V ), 0.0 ); reach = mirror ? 0.0 : 1.0 - smoothstep( 1.6, 2.6, dist );
  if ( reach > 0.0 && ndv > 0.05 ) {
    float top = 0.0022 * reach, depth = 0.0058 * reach * ( 0.4 + 0.6 * uCorrosionA.z ), k = 1.0 / max( ndv, 0.22 ); vec3 a = p + V * top * k, st = - V * ( ( top + depth ) * k / 9.0 ); float y = top, dyy = ( top + depth ) / 9.0, prev = - 1.0;
    float j = fract( ign( gl_FragCoord.xy ) + uFrame * 0.61803 ); a += st * j; y -= dyy * j;
    for ( int i = 0; i < 9; i ++ ) { float h = layers( a, G, 0 ).h * reach; if ( h > y ) { float w = prev < 0.0 ? ( h - y ) / dyy : ( h - y ) / max( h - y + prev, 1e-6 ); a -= st * w; break; } prev = max( y - h, 0.0 ); a += st; y -= dyy; }
    p = a;
  }
  #endif

  int level = METAL_DETAIL > 0 && dist < 7.0 && ! mirror ? 2 : 1; Layer L = layers( p, G, level );
  #ifdef METAL_FLAKE
  L.f = min( L.f, - 0.10 ); L.fail = L.under = L.h = 0.0; L.crack *= 0.3;            // a flake is all paint, wherever it hangs
  #endif

  // ---- Relief -> normal, from the height field itself. Within reach the slope is measured exactly, by sampling to
  // either side; further off, where a feature covers a few pixels, neighbouring pixels already hold the answer.
  vec3 n = N;
  #if METAL_DETAIL > 0
  vec3 r1 = cross( dy, N ), r2 = cross( N, dx ); float det = dot( dx, r1 ), hx = dFdx( L.h ), hy = dFdy( L.h );
  #if METAL_DETAIL > 1
  if ( reach > 0.0 ) {
    float e = max( gPx * 0.85, 0.00022 ); vec2 s = vec2( layers( p + T * e, G, 2 ).h - L.h, layers( p + Bt * e, G, 2 ).h - L.h ) / e * uSurfaceK.w;
    s /= max( 1.0, length( s ) / 1.6 ); n = normalize( N - T * s.x - Bt * s.y );
  } else
  #endif
  if ( dist < 17.0 && ! mirror ) {
    vec3 s = ( hx * r1 + hy * r2 ) / ( abs( det ) > 1e-12 ? det : 1e-12 ) * uSurfaceK.w; s /= max( 1.0, length( s ) / 1.6 ); n = normalize( N - s * smoothstep( 16.0, 9.0, dist ) );
  }
  #endif
  n = normalize( n + dentN );

  // ---- Which layer is on top here
  float fail = L.fail, age = smoothstep( 0.0, 0.36, L.f ), stain = exp( min( L.f, 0.0 ) * 9.0 ) * ( 1.0 - fail );
  float rustField = L.f * 0.55 + L.fine * 0.55 + ( L.id - 0.5 ) * 0.10 + W.r * 0.2 + ( old.b - 0.47 ) * 0.30 - W.b * 0.35 * D.z - D.z * 0.16 + B.x * 0.3;
  float aa = 0.03 + gPx * 2.0, rusted = smoothstep( - aa, aa, rustField - 0.02 + 0.16 * quantile( uCorrosionA.x ) + 0.20 - uPaintK.z * 0.42 );
  float primer = fail * ( 1.0 - smoothstep( 0.012, 0.045 + 0.05 * L.id, L.f ) ) * G.paint * step( 0.35, L.id + mid.w );

  // ---- Scratches
  float sc = 0.0, shine = 0.0; vec3 scN = vec3( 0.0 );
  #if METAL_DETAIL > 0
  if ( dist < 9.0 && ! mirror ) {
    float amt = C.x * uSurfaceK.y * 2.0, rub = sat( W.b * 1.3 + wear * 0.25 ), t; vec2 s, q = uv + data.x * 3.7; vec2 acc = vec2( 0.0 );
    vec3 e1 = an.y > 0.72 ? vec3( 1, 0, 0 ) : an.x > an.z ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ), e2 = an.y > 0.72 ? vec3( 0, 0, 1 ) : vec3( 0, 1, 0 );
    #define SCRATCH( K, DEEP ) sc = max( sc, s.x * DEEP ); acc += vec2( - sin( t ), cos( t ) ) * s.y * K;
    s = scratch( q, vec2( 0.62, 0.085 ), 0.00085, 0.44 * amt + 0.3 * rub, 0.14, 3.0, t ); SCRATCH( 0.6, 0.8 )                       // long
    s = scratch( q.yx + 0.31, vec2( 0.36, 0.36 ), 0.0016, 0.42 * amt, 1.5, 13.0, t ); t = 1.5708 - t; SCRATCH( 0.8, 1.0 )              // deep, any direction
    #if METAL_DETAIL > 1
    if ( dist < 2.6 ) { float close = smoothstep( 2.6, 1.8, dist );
      s = scratch( q + 0.17, vec2( 0.13, 0.0085 ), 0.00016, 0.30 * amt + 0.75 * rub, 0.05, 23.0, t ) * close; SCRATCH( 0.25, 0.45 )            // hairlines
      s = scratch( q + 0.53, vec2( 0.075, 0.0046 ), 0.00012, 0.12 * amt + 0.8 * rub * rub, 0.09, 33.0, t ) * close; SCRATCH( 0.2, 0.4 )   // abrasion
    }
    #endif
    scN = - ( e1 * acc.x + e2 * acc.y ); shine = sat( rub * D.z * 1.5 + 0.18 );
  }
  #endif

  // ---- Paint
  float fade = uCorrosionB.w, m1 = mid.w, sun = sat( 0.5 + big.w * 1.6 + 0.35 * up );
  vec3 paint = A.rgb * tint; float pl = luma( paint );
  paint *= 1.0 + 0.55 * m1 + 0.35 * L.fine + 0.25 * ( L.id - 0.5 ) * sat( stain + 0.25 );
  paint = mix( paint, vec3( pl ) * vec3( 1.10, 1.03, 0.92 ) + 0.018, fade * ( 0.25 + 0.55 * sun ) ); paint *= 1.0 + 0.30 * fade * ( sun - 0.4 );                 // chalked and bleached
  vec3 older = mix( vec3( luma( paint ) ), vec3( 0.23, 0.225, 0.20 ), 0.45 ) * vec3( 1.02, 1.0, 0.90 ) * ( 0.80 + 0.5 * L.fine ); paint = mix( paint, older, L.under * 0.85 );
  float drain = side * smoothstep( 0.02, 0.30, wide * 0.8 + thin * 0.55 + W.g * 0.25 ) * uExposure.y; paint *= mix( vec3( 1.0 ), vec3( 0.46, 0.41, 0.34 ), sat( drain * 1.25 ) * ( 0.4 + 0.6 * B.y ) );       // soot washed down in sheets
  vec3 wash = oxide( 0.50 + thin * 0.9 ); wash = mix( wash, vec3( luma( wash ) ) * vec3( 1.3, 0.98, 0.72 ), 0.35 ); float soak = sat( run * 1.0 + stain * 0.95 * ( 0.60 + thin * 1.8 + L.fine ) );
  paint = mix( paint, paint * vec3( 0.86, 0.60, 0.40 ), sat( soak * 1.1 ) ); paint = mix( paint, wash * 0.85, soak * soak * 0.70 );                         // rust carried down in rainwater
  float grime = sat( B.z * uExposure.z * 2.0 * ( 0.30 + 1.1 * sat( 0.45 + big.w + m1 ) ) + W.r * 0.35 * uExposure.z + wear * 0.20 * uExposure.z );
  float pr = B.w + 0.14 * fade + 0.12 * L.fine, metalness = 0.0;
  paint = mix( paint, vec3( 0.034, 0.028, 0.022 ), grime * 0.62 ); pr = mix( pr, 0.92, grime * 0.7 );
  paint = mix( paint, vec3( 0.022, 0.014, 0.010 ), L.crack * 0.88 );
  paint *= 1.0 - 0.60 * exp( - abs( L.f ) * 55.0 ) * ( 1.0 - fail );                                                                                        // dirt drawn along every broken edge
  if ( sc > 0.0 ) { paint = mix( paint, paint * 1.45 + 0.05, min( sc, 0.6 ) * 1.1 ); }                                                                         // a light scratch only bruises the paint

  // ---- Metal and rust
  float var = uCorrosionA.y, ox = uCorrosionB.x, speck = METAL_DETAIL > 0 ? cells( P, 17.0 ).a - 0.5 : 0.0, blot = old.b - 0.47;
  float tone = 0.375 + ( mid.w * 0.85 + L.fine * 0.95 + speck * 0.9 + blot * 0.55 + thin * 0.35 ) * ( 0.35 + 1.05 * var ) + ( ox - 0.5 ) * 0.5 + run * 0.10 + ( 1.0 - age ) * 0.12 - age * 0.16 - L.pit * 0.20 + ( L.scale - 0.5 ) * 0.13 + ( bias - 0.5 ) * 0.2;
  vec3 rust = oxide( tone ) * uRustTint; rust = mix( rust, vec3( luma( rust ) ) * vec3( 1.31, 0.99, 0.66 ), 0.73 );
  float dead = smoothstep( 0.06, 0.30, big.w * 0.6 - mid.w * 0.5 + blot * 0.8 + L.fine * 0.42 + age * 0.12 + W.r * 0.12 ); rust *= mix( vec3( 1.0 ), vec3( 0.34, 0.33, 0.36 ), dead * ( 0.35 + 0.65 * var ) );      // dense, nearly black magnetite
  float rr = 0.94 + 0.10 * speck - 0.16 * dead - 0.08 * ( 1.0 - L.scale );
  vec3 steel = mix( vec3( 0.105, 0.098, 0.092 ), vec3( 0.30, 0.285, 0.265 ), sat( 0.35 + L.fine * 1.4 + W.b * D.z * 0.6 + D.z * 0.3 ) ); steel = mix( steel, steel * vec3( 0.72, 0.50, 0.36 ), sat( 0.55 + mid.w * 2.0 - D.z ) );
  float sr = clamp( 0.52 + 0.35 * L.fine + 0.25 * m1 - 0.12 * D.z, 0.24, 0.8 );
  vec3 raw = mix( steel, rust, rusted ); float rawR = mix( sr, rr, rusted ), rawM = mix( 0.88, 0.04, rusted );
  raw = mix( raw, vec3( 0.150, 0.050, 0.032 ) * ( 1.0 + L.fine ), primer * 0.75 ); rawR = mix( rawR, 0.85, primer ); rawM *= 1.0 - primer;                    // red-oxide primer shows as a thin band
  raw *= 1.0 - 0.62 * exp( - max( L.f, 0.0 ) * 34.0 ) * G.paint;                                                                                         // shadow and dirt under the lifted lip
  float crust = smoothstep( 0.62, 0.86, old.b + L.fine * 0.7 + run * 0.18 - 0.1 ) * run * 0.55 * ( 1.0 - L.pit ); raw = mix( raw, vec3( 0.36, 0.33, 0.27 ), crust ); paint = mix( paint, vec3( 0.44, 0.41, 0.34 ), crust * 0.6 ); rawR = mix( rawR, 0.97, crust );   // mineral bloom left by drying water
  raw = mix( raw, vec3( 0.026, 0.021, 0.017 ), min( grime * ( 0.22 + 0.42 * smoothstep( 0.5, 1.0, B.z ) + 0.30 * L.pit + 0.25 * wear ), 0.92 ) ); rawM *= 1.0 - 0.6 * grime;

  Surf S; S.albedo = mix( paint, raw, fail ); S.rough = mix( pr, rawR, fail ); metalness = rawM * fail;
  // A deep scratch cuts through to steel. Out in the weather it has rusted over; where hands and boots still rub it is bright.
  if ( sc > 0.0 ) { float cut = smoothstep( 0.42, 0.62, sc ), bright = cut * shine; S.albedo = mix( S.albedo, mix( rust * 0.8, steel * 1.5, shine ), cut * 0.85 ); S.rough = mix( S.rough, mix( 0.85, 0.30, shine ), cut ); metalness = mix( metalness, 0.95 * shine, cut ); n = normalize( n + scN * ( 0.35 + 0.65 * ( 1.0 - fail ) ) ); }
  float polish = W.b * D.z * smoothstep( 0.35, 0.75, W.b + L.fine + mid.w * 0.8 ) * fail; S.albedo = mix( S.albedo, steel, polish * 0.8 ); S.rough = mix( S.rough, 0.36, polish * 0.8 ); metalness = mix( metalness, 0.92, polish * 0.8 );

  // Dry dust settles on ledges
  float dust = up * smoothstep( 0.25, 0.75, up ) * sat( 0.45 + big.w + L.fine ) * uExposure.z; S.albedo = mix( S.albedo, vec3( 0.115, 0.092, 0.068 ), dust * 0.62 ); S.rough = mix( S.rough, 0.96, dust * 0.7 ); metalness *= 1.0 - dust * 0.7;

  // ---- Water. It darkens the pores, fills the hollows and lies smooth over them, so it shines where the metal cannot.
  float wetK = uExposure.x, soakW = smoothstep( 0.0, 0.30, damp * ( 0.55 + 0.9 * uExposure.w ) - 0.62 + wetK * 0.95 ) * smoothstep( 0.0, 0.08, wetK );
  float hollow = sat( 0.5 - L.h * 260.0 * ( 1.0 - 0.7 * fail ) + L.pit * 0.4 ), film = soakW * smoothstep( 0.62, 0.20, 1.0 - soakW * 0.75 - hollow * 0.32 - thin * 1.1 * side + ( 1.0 - fail ) * 0.10 );
  #if METAL_DETAIL > 1
  float bead = smoothstep( 0.30, 0.16, pits( vec3( p.x, p.y * 0.55, p.z ), 11.0 ) ) * soakW * ( 1.0 - fail ) * ( 1.0 - film ) * smoothstep( 2.6, 1.8, dist );
  #else
  const float bead = 0.0;
  #endif
  S.albedo = mix( S.albedo, S.albedo * S.albedo * 0.6 + S.albedo * vec3( 0.46, 0.41, 0.38 ), soakW * mix( 0.35, 0.95, fail ) );
  S.rough = mix( S.rough, S.rough * 0.62, soakW * 0.6 ); S.rough = mix( S.rough, 0.17 + 0.16 * sat( 0.5 + L.fine * 2.0 ), film ); S.rough = mix( S.rough, 0.10, bead * 0.8 );
  n = normalize( mix( n, N + dentN * 0.5, film * 0.62 ) ); metalness *= 1.0 - film * 0.5;
  // Old oil on running gear: black, smooth, patchy
  float oil = D.w * smoothstep( 0.02, 0.20, big.w * 0.7 + mid.w * 0.8 - 0.02 + wear * 0.05 ); S.albedo = mix( S.albedo, vec3( 0.012, 0.010, 0.008 ), oil * 0.8 ); S.rough = mix( S.rough, 0.30 + 0.25 * sat( 0.5 + L.fine * 2.0 ), oil * 0.75 ); metalness *= 1.0 - oil;

  // Roughness control, plus the relief this pixel is too small to show
  S.rough = clamp( S.rough * mix( 0.45, 1.10, uPaintK.w ) + 0.10 * uSurfaceK.w * sat( gPx * 120.0 ) * fail, 0.06, 1.0 ); S.metal = sat( metalness );
  S.ao = 1.0 - fail * ( 0.34 * L.pit + 0.18 * ( 1.0 - L.scale ) ) * sat( uCorrosionA.z * 1.4 ) - 0.5 * L.crack * ( 1.0 - fail ) - 0.30 * exp( - max( L.f, 0.0 ) * 40.0 ) * fail * G.paint;
  S.ao = max( S.ao, 0.25 );
  S.N = n; S.glow = vec3( 0.0 ); S.wet = film;
  gAniso = vec4( abs( N.y ) > 0.92 ? T : Bt, sat( C.w * S.metal * ( 1.0 - film ) + 0.35 * polish ) );

  // ---- Relief casts its own shadows: a short march towards the sun
  #if METAL_DETAIL > 1
  if ( reach > 0.0 ) {
    float ndl = dot( N, sunL );
    if ( ndl > 0.02 ) { float sh = 0.0, h0 = L.h + 0.00012; for ( int i = 1; i <= 5; i ++ ) { float t = 0.0007 * float( i * i ) * ( 0.75 + 0.5 * fract( ign( gl_FragCoord.xy + 3.0 ) + uFrame * 0.75488 ) ); vec3 q = p + ( sunL - N * ndl ) * t; sh = max( sh, ( layers( q, G, 0 ).h - h0 - t * ndl ) / ( 0.00025 + t * 0.10 ) ); } gMicro = 1.0 - sat( sh ) * reach * 0.92; }
  }
  #endif
  return S;
}
`;

export const metalNoise = /* glsl */`// Procedural noise used by the corrosion system. Every function repeats with period P (in cells), so the
// results can be stored in a tiling volume. Domain warping and incommensurate scales hide the repeat.

uvec3 pcg3( uvec3 v ) {
  v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v;
}
vec3 hash33( vec3 c, float P, float seed ) { c = mod( c, P ); return vec3( pcg3( uvec3( c + 0.5 ) + uvec3( uint( seed ) * 7919u, uint( seed ) * 104729u, uint( seed ) * 1299709u ) ) ) / 4294967295.0; }

// 3D Perlin gradient noise, quintic fade, range about -0.7 .. 0.7
float perlin( vec3 p, float P, float seed ) {
  vec3 i = floor( p ), f = p - i, u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  #define G( o ) dot( normalize( hash33( i + o, P, seed ) * 2.0 - 1.0 + 1e-4 ), f - o )
  float a = mix( mix( mix( G( vec3( 0, 0, 0 ) ), G( vec3( 1, 0, 0 ) ), u.x ), mix( G( vec3( 0, 1, 0 ) ), G( vec3( 1, 1, 0 ) ), u.x ), u.y ),
                 mix( mix( G( vec3( 0, 0, 1 ) ), G( vec3( 1, 0, 1 ) ), u.x ), mix( G( vec3( 0, 1, 1 ) ), G( vec3( 1, 1, 1 ) ), u.x ), u.y ), u.z );
  #undef G
  return a;
}

// Fractal Brownian motion
float fbm( vec3 p, float P, int octaves, float gain, float seed ) {
  float v = 0.0, a = 1.0, n = 0.0;
  for ( int i = 0; i < octaves; i ++ ) { v += a * perlin( p, P, seed + float( i ) ); n += a * a; p *= 2.0; P *= 2.0; a *= gain; }
  return v / sqrt( n );
}

// Ridged multifractal: sharp crests that branch, weighted by the previous octave
float ridged( vec3 p, float P, int octaves, float seed ) {
  float v = 0.0, a = 0.5, w = 1.0;
  for ( int i = 0; i < octaves; i ++ ) { float n = 1.0 - abs( perlin( p, P, seed + float( i ) ) ) * 1.9; n *= n * w; w = clamp( n * 2.0, 0.0, 1.0 ); v += n * a; p *= 2.0; P *= 2.0; a *= 0.5; }
  return v;
}

// Domain warping: the noise is looked up at a position that other noise has pushed around
float warped( vec3 p, float P, int octaves, float amount, float seed ) {
  vec3 w = vec3( fbm( p, P, 2, 0.5, seed + 11.0 ), fbm( p + 3.7, P, 2, 0.5, seed + 23.0 ), fbm( p + 9.1, P, 2, 0.5, seed + 37.0 ) );
  return fbm( p + w * amount, P, octaves, 0.55, seed );
}

// Worley cellular noise. x: distance to the nearest point, y: distance to the cell wall (Voronoi edge), z: cell id
vec3 worley( vec3 p, float P, float seed ) {
  vec3 i = floor( p ), f = p - i, best = vec3( 0.0 ), cell = vec3( 0.0 ); float d = 9.0;
  for ( int z = - 1; z <= 1; z ++ ) for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec3 o = vec3( float( x ), float( y ), float( z ) ), r = o + hash33( i + o, P, seed ) - f; float q = dot( r, r ); if ( q < d ) { d = q; best = r; cell = o; }
  }
  float e = 9.0;
  for ( int z = - 2; z <= 2; z ++ ) for ( int y = - 2; y <= 2; y ++ ) for ( int x = - 2; x <= 2; x ++ ) {
    vec3 o = vec3( float( x ), float( y ), float( z ) ), r = o + hash33( i + o, P, seed ) - f, s = r - best;
    if ( dot( s, s ) > 1e-5 ) e = min( e, dot( 0.5 * ( best + r ), normalize( s ) ) );
  }
  return vec3( sqrt( d ), e, hash33( i + cell, P, seed + 5.0 ).x );
}
`;

export const skyFrag = /* glsl */`// Hazy sky with drifting cloud, a glow round the sun and mist at the horizon.
varying vec3 vDir;
uniform vec3 uSunDirW, uSunTint, uZenith, uHorizon;
uniform float uSkyGain, uCloud;
uniform highp sampler3D tNoise;
float luminance_( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
void main() {
  vec3 d = normalize( vDir );
  float h = max( d.y, 0.0 ), m = max( dot( d, uSunDirW ), 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - exp( - h * 2.6 ) );
  vec2 p = d.xz / ( h + 0.22 );
  float n = texture( tNoise, vec3( p * 0.11, 0.2 ) ).r * 0.6 + texture( tNoise, vec3( p * 0.31, 0.6 ) ).g * 0.4;
  float cl = smoothstep( 0.44, 0.66, n ) * uCloud;
  c = mix( c, vec3( luminance_( uHorizon ) ) * mix( vec3( 1.0 ), uSunTint, 0.35 ) * 1.12, cl * 0.7 );
  c += uSunTint * ( pow( m, 6.0 ) * 0.22 + pow( m, 48.0 ) * 0.9 + pow( m, 900.0 ) * 9.0 );
  c = mix( c, uHorizon * vec3( 0.32, 0.30, 0.26 ), smoothstep( 0.0, - 0.12, d.y ) );
  c *= mix( 0.66, 1.0, smoothstep( 0.03, 0.34, d.y ) );                    // ground mist takes the glare off the horizon
  gl_FragColor = vec4( c * uSkyGain, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const surfaceVert = /* glsl */`// Injected after <project_vertex> in every surface material: hands the fragment shader its position, normal and object data.
{
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = M * instanceMatrix;
  #endif
  vec3 s2 = vec3( dot( M[ 0 ].xyz, M[ 0 ].xyz ), dot( M[ 1 ].xyz, M[ 1 ].xyz ), dot( M[ 2 ].xyz, M[ 2 ].xyz ) );    // squared scale
  vec3 wn = normalize( mat3( M ) * ( objectNormal / s2 ) );
  #ifdef WS_OBJECT_SPACE
    vec3 sc = sqrt( s2 ); vFrame = mat3( M[ 0 ].xyz / sc.x, M[ 1 ].xyz / sc.y, M[ 2 ].xyz / sc.z );
    vWPos = transformed * sc; vWNrm = transpose( vFrame ) * wn; vCamS = transpose( vFrame ) * ( cameraPosition - M[ 3 ].xyz );
  #else
    vWPos = ( M * vec4( transformed, 1.0 ) ).xyz; vWNrm = wn;
  #endif
  #ifdef WS_LEAF
    vOPos = position;
  #endif
  #ifdef WS_PER_VERTEX
    vData = aData; vTint = aTint.rgb * 2.0 * uTint; vBias = aTint.a;
  #else
    vData = uObject; vTint = uTint; vBias = uBias;
  #endif
  vJoint = WS_JOINT_UV;
  #ifdef USE_INSTANCING                                     // no two copies weather alike
    vData.x = fract( vData.x + dot( M[ 3 ].xyz, vec3( 0.137, 0.071, 0.193 ) ) );
    vBias = clamp( vBias + ( fract( sin( dot( M[ 3 ].xz, vec2( 12.99, 78.23 ) ) ) * 4375.85 ) - 0.5 ) * 0.5, 0.0, 1.0 );
  #endif
}
`;

export const taaFrag = /* glsl */`// Temporal resolve: sub-pixel jitter, depth reprojection, variance clipping. When the camera rests it
// keeps accumulating, so a held view converges towards a clean, supersampled photograph.
varying vec2 vUv;
uniform sampler2D tCur, tHist; uniform highp sampler2D tDepth;
uniform mat4 uInvViewProj, uViewProj, uPrevViewProj; uniform vec3 uCam; uniform vec2 uTexel; uniform float uBlend, uStill, uReset, uMirrorDepth;
vec3 toY( vec3 c ) { return vec3( 0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, - 0.25 * c.r + 0.5 * c.g - 0.25 * c.b ); }
vec3 toR( vec3 c ) { return vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); }
vec3 tm( vec3 c ) { return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
vec3 itm( vec3 c ) { return c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 1e-3 ); }
vec3 hist( vec2 uv ) {                                     // softened 5-tap Catmull-Rom keeps history sharp in motion
  vec2 s = uv / uTexel, c = floor( s - 0.5 ) + 0.5, f = s - c, w0 = f * ( - 0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( - 2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( - 0.5 + 0.5 * f ), w12 = w1 + w2;
  vec2 t0 = ( c - 1.0 ) * uTexel, t3 = ( c + 2.0 ) * uTexel, t12 = ( c + w2 / w12 ) * uTexel;
  vec4 r = vec4( tm( texture2D( tHist, vec2( t12.x, t0.y ) ).rgb ), 1.0 ) * ( w12.x * w0.y ) + vec4( tm( texture2D( tHist, vec2( t0.x, t12.y ) ).rgb ), 1.0 ) * ( w0.x * w12.y ) + vec4( tm( texture2D( tHist, t12 ).rgb ), 1.0 ) * ( w12.x * w12.y ) + vec4( tm( texture2D( tHist, vec2( t3.x, t12.y ) ).rgb ), 1.0 ) * ( w3.x * w12.y ) + vec4( tm( texture2D( tHist, vec2( t12.x, t3.y ) ).rgb ), 1.0 ) * ( w12.x * w3.y );
  // Full Catmull-Rom overshoots on highlights and the error compounds every frame, so the picture brightened
  // while moving and dimmed again at rest. Half-way to bilinear the two errors cancel: brightness holds steady.
  return mix( tm( texture2D( tHist, uv ).rgb ), clamp( r.rgb / r.a, 0.0, 0.98 ), 0.5 );
}
void main() {
  vec3 cur = tm( texture2D( tCur, vUv ).rgb );
  if ( uReset > 0.5 ) { gl_FragColor = vec4( itm( cur ), 1.0 ); return; }
  float mask = texture2D( tCur, vUv ).a, rc = mask;               // 0 = birds, 0.5 to 1 = how much of a mirror the surface is
  vec3 m1 = vec3( 0.0 ), m2 = vec3( 0.0 ), lo = vec3( 9.0 ), hi = vec3( - 9.0 ); float best = 1.0; vec2 bo = vec2( 0.0 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { vec2 o = vec2( float( x ), float( y ) ) * uTexel; vec4 s = texture2D( tCur, vUv + o ); rc = min( rc, s.a ); vec3 c = toY( tm( s.rgb ) ); m1 += c; m2 += c * c; lo = min( lo, c ); hi = max( hi, c ); float d = texture2D( tDepth, vUv + o ).r; if ( d < best ) { best = d; bo = o; } }
  vec2 uv = vUv;
  if ( uStill < 0.5 ) { bool mirror = mask > 0.4 && mask < 0.8 && hi.x > 0.12; if ( mirror ) best = texture2D( tDepth, vUv ).r;
    vec2 q = mirror ? vUv : vUv + bo; vec4 w = uInvViewProj * vec4( q * 2.0 - 1.0, best * 2.0 - 1.0, 1.0 ); w /= w.w;
    if ( mirror ) { vec3 r = normalize( w.xyz - uCam ); w.xyz += r * min( uMirrorDepth / max( abs( r.y ), 0.02 ), 120.0 ); }   // a puddle shows what is overhead, which moves like something that far below the floor
    vec4 a = uViewProj * w, b = uPrevViewProj * w; uv = vUv - ( a.xy / a.w - b.xy / b.w ) * 0.5; }
  if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) { gl_FragColor = vec4( itm( cur ), 1.0 ); return; }
  vec3 h = uStill > 0.5 ? tm( texture2D( tHist, vUv ).rgb ) : hist( uv );
  m1 /= 9.0; vec3 sd = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) ); float g = uStill > 0.5 ? 3.5 : 1.15;
  vec3 hy = toY( h ), e = sd * g + ( uStill > 0.5 ? 0.012 : 0.001 ), d = hy - m1, a = abs( d / e ); float k = max( a.x, max( a.y, a.z ) );
  if ( k > 1.0 ) hy = m1 + d / k;
  if ( uStill < 0.5 ) hy = clamp( hy, lo, hi );
  h = max( toR( hy ), 0.0 );
  float bl = uBlend;
  rc = min( rc * 2.0, 1.0 ); float past = texture2D( tHist, uv ).a, react = 1.0 - min( rc, past );
  if ( react > 0.02 ) bl = max( bl, mix( bl, 0.85, react ) );
  gl_FragColor = vec4( itm( mix( h, cur, bl ) ), rc );
}
`;

export const vegetationFrag = /* glsl */`// Leaves and grass: ribs, veins and a quilted blade drawn from the leaf's own outline, browned patches, and light through the blade.
float segDist( vec2 p, vec2 a, vec2 b, out float t ) { vec2 d = b - a; t = sat( dot( p - a, d ) / dot( d, d ) ); return length( p - a - d * t ); }

Surf leafSurface( vec3 p, vec3 N, float seed, float vein, vec3 tint ) {
  Surf s;
  vec4 a = noise3( p * 0.11 ), c = noise3( p * 5.0 + seed );
  vec3 young = vec3( 0.150, 0.205, 0.052 ), old = vec3( 0.048, 0.080, 0.026 ), dead = vec3( 0.16, 0.095, 0.038 );
  vec3 col = mix( old, young, sat( seed * 0.75 + a.r * 0.5 - 0.15 ) );
  float withered = smoothstep( 0.95, 1.05, fract( seed * 7.31 ) + a.g * 0.12 );
  col = mix( col, dead, withered );
  col *= tint * ( 0.72 + 0.55 * c.g );
  s.N = normalize( N + vec3( 0.0, 0.7, 0.0 ) ); s.rough = 0.52 + 0.25 * c.r;

  // Broad leaves carry their own outline coordinates: draw ribs, side veins and a quilted blade
  vec2 q = vec2( abs( vOPos.x ), vOPos.y ); float fw = max( length( fwidth( q ) ), 1e-4 ), detail = step( 0.5, vData.z ) * ( 1.0 - smoothstep( 0.03, 0.14, fw ) );
  float t0, t1, t2, d0 = segDist( q, vec2( 0.0, 0.0 ), vec2( 0.0, 0.97 ), t0 ), d1 = segDist( q, vec2( 0.0, 0.05 ), vec2( 0.55, 0.52 ), t1 ), d2 = segDist( q, vec2( 0.0, 0.03 ), vec2( 0.47, 0.06 ), t2 );
  float w0 = d0 - 0.016 * ( 1.0 - 0.75 * t0 ), w1 = d1 - 0.012 * ( 1.0 - 0.8 * t1 ), w2 = d2 - 0.010 * ( 1.0 - 0.8 * t2 ), main = min( w0, min( w1, w2 ) );
  float rib = 1.0 - smoothstep( - fw * 0.5, fw + 0.006, main );
  float along = d0 < d1 ? q.y * 13.0 - q.x * 9.0 : ( d1 < d2 ? t1 * 9.0 - d1 * 16.0 : t2 * 7.0 - d2 * 16.0 );
  float tri = abs( fract( along ) - 0.5 ) * 2.0, fine = smoothstep( 1.0 - 0.12 - fw * 14.0, 1.0, tri ) * ( 1.0 - smoothstep( 0.02, 0.07, fw ) );
  vec4 mott = noise3( vec3( vOPos.xy * 0.55, seed * 5.0 ) );
  vec3 blade = col * ( 0.62 + 0.62 * mott.g ) * ( 1.0 - 0.18 * tri );
  blade = mix( blade, dead * 0.75, smoothstep( 0.60, 0.78, mott.r + 0.10 * mott.g ) * 0.65 );                  // browned patches
  blade = mix( blade, blade * 1.5 + vec3( 0.018, 0.022, 0.008 ), fine * 0.40 );
  blade = mix( blade, mix( vec3( 0.20, 0.235, 0.105 ), vec3( 0.17, 0.12, 0.06 ), withered ), rib * 0.72 );
  float puff = - smoothstep( 0.0, 0.09, max( main, 0.0 ) ) * 0.0022 + fine * 0.0006;
  s.N = mix( s.N, heightBump( s.N, - puff, 1.0 ), detail );
  col = mix( mix( col, col * 1.55 + vec3( 0.012, 0.014, 0.004 ), vein * 0.5 ), blade, detail );
  s.rough = mix( s.rough, 0.40 + 0.28 * mott.b + 0.15 * rib, detail );

  s.albedo = col; s.metal = 0.0; s.ao = 1.0; s.wet = 0.0;
  s.glow = col * vec3( 1.25, 1.45, 0.45 );            // tint of light that passes through the blade
  return s;
}
`;

export const vegetationVert = /* glsl */`// Wind: a slow travelling gust bends the whole plant, a fast flutter shakes individual leaves.
// aData.w is flexibility (0 at the root, 1 at the tip); added to the vertex after <begin_vertex>.
uniform vec2 uWindDir;
uniform float uWindStrength;
vec3 windOffset( vec3 world, float flex, float seed ) {
  float gust = sin( dot( world.xz, uWindDir ) * 0.35 - uTime * 1.1 ) * 0.5 + sin( dot( world.xz, uWindDir ) * 0.13 - uTime * 0.43 + 1.7 ) * 0.5;
  float flutter = sin( uTime * ( 3.1 + seed * 2.7 ) + seed * 40.0 );
  vec3 d = vec3( uWindDir.x, 0.0, uWindDir.y );
  vec3 side = vec3( - uWindDir.y, 0.35, uWindDir.x );
  return ( d * ( 0.55 + gust ) * 0.06 + side * flutter * 0.012 ) * flex * flex * uWindStrength;
}
`;

export const waterFrag = /* glsl */`// Puddle surface: mirrored scene through a planar reflection, Fresnel-weighted, disturbed by a faint
// draught and by the occasional drip from the roof. Depth (from the paving) sets how murky it looks.
varying vec3 vWPos; varying float vDepth;
uniform sampler2D tReflect; uniform mat4 uReflectMatrix; uniform highp sampler3D tNoise;
uniform vec3 uSunDirW, uSunCol, uSkyGlow; uniform float uTime, uRipple, uReflectStrength, uWetness, uDepthScale;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
vec2 drips( vec2 p ) {
  vec2 g = vec2( 0.0 ), c = floor( p / 1.7 );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    vec2 k = c + vec2( float( x ), float( y ) ); float per = 5.0 + 9.0 * hash( k ), t = mod( uTime + hash( k + 7.0 ) * per, per ), n = floor( ( uTime + hash( k + 7.0 ) * per ) / per );
    vec2 o = ( k + 0.2 + 0.6 * vec2( hash( k + n ), hash( k + n + 3.0 ) ) ) * 1.7, d = p - o; float r = length( d ), w = r - t * 0.32;
    g += d / max( r, 0.01 ) * sin( w * 58.0 ) * exp( - abs( w ) * 13.0 ) * exp( - t * 1.5 ) * smoothstep( 0.0, 0.05, r );
  }
  return g;
}
void main() {
  float depth = ( vDepth + ( uWetness - 0.55 ) * 0.02 ) * uDepthScale;
  float shore = smoothstep( 0.0, 0.007, depth ); if ( shore < 0.01 ) discard;
  vec3 V = normalize( cameraPosition - vWPos ); float dist = length( cameraPosition - vWPos );
  vec2 p = vWPos.xz;
  vec4 a = texture( tNoise, vec3( p * 0.33 + uTime * 0.006, uTime * 0.011 ) ), b = texture( tNoise, vec3( p.yx * 1.05 - uTime * 0.012, uTime * 0.02 + 0.4 ) );
  vec2 n = ( a.rg - 0.5 ) * 0.006 + ( b.rg - 0.5 ) * 0.0025 + drips( p ) * 0.018;
  n *= uRipple * ( 0.35 + smoothstep( 0.0, 0.03, depth ) );
  vec3 N = normalize( vec3( n.x, 1.0, n.y ) );
  float F = 0.02 + 0.98 * pow( 1.0 - max( dot( V, N ), 0.0 ), 5.0 );
  vec4 c = uReflectMatrix * vec4( vWPos, 1.0 ); vec2 uv = c.xy / c.w;
  uv += n * vec2( - 1.0, 1.0 ) * ( 0.9 + 2.0 / dist );
  float scum = smoothstep( 0.55, 0.78, texture( tNoise, vec3( p * 0.21, 0.7 ) ).g + 0.18 * smoothstep( 0.012, 0.0, depth ) );   // dust film
  vec3 mir = textureLod( tReflect, clamp( uv, 0.002, 0.998 ), scum * 3.2 + ( 1.0 - shore ) * 2.5 ).rgb;
  float k = clamp( F * 1.75 * uReflectStrength + 0.06, 0.0, 0.94 ) * ( 1.0 - scum * 0.35 );
  float absorb = ( 1.0 - exp( - depth * 26.0 ) ) * 0.88;
  vec3 murk = vec3( 0.022, 0.017, 0.011 ) * ( 0.35 + 0.35 * dot( uSkyGlow, vec3( 0.333 ) ) ) + scum * vec3( 0.02, 0.016, 0.010 );
  vec3 H = normalize( V + uSunDirW );
  float al = ( k + ( 1.0 - k ) * absorb ) * shore;
  gl_FragColor = vec4( ( mir * k + murk * absorb * ( 1.0 - k ) ) * shore / max( al, 1e-4 ), al );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= al;
}
`;

export const wetGroundFrag = /* glsl */`// Weathered paving: per-slab stone, dirt-packed joints, moss, stains, and a water line that
// follows the real slab heights. Wet stone darkens and turns glossy; it reflects the mirrored scene.
uniform float uWetness;
uniform float uWaterY;
uniform float uReflectStrength;
uniform sampler2D tReflect;
uniform mat4 uReflectMatrix;
uniform float uReflectOn;

uniform vec2 uSlab;          // average slab, in metres

// Flagstones for a plain floor: rows of slabs of random length. x: seed of this slab, y: 0 in the middle to 1 at its edge, z: joint
vec3 flagstones( vec2 p ) {
  vec2 w = noise3( vec3( p * 0.31, 0.4 ) ).rg - 0.5; p += w * 0.05;                     // hand-cut edges are never straight
  float row = floor( p.y / uSlab.y ), h = fract( sin( row * 91.7 ) * 4375.5 ), y = fract( p.y / uSlab.y ) * uSlab.y;
  float x = p.x / uSlab.x + h * 7.0, i = floor( x ), a = i + 0.32 * ( fract( sin( ( i + row * 17.0 ) * 12.98 ) * 4375.8 ) - 0.5 ), b = i + 1.0 + 0.32 * ( fract( sin( ( i + 1.0 + row * 17.0 ) * 12.98 ) * 4375.8 ) - 0.5 );
  if ( x < a ) { b = a; i -= 1.0; a = i + 0.32 * ( fract( sin( ( i + row * 17.0 ) * 12.98 ) * 4375.8 ) - 0.5 ); }
  else if ( x > b ) { a = b; i += 1.0; b = i + 1.0 + 0.32 * ( fract( sin( ( i + 1.0 + row * 17.0 ) * 12.98 ) * 4375.8 ) - 0.5 ); }
  float d = min( min( x - a, b - x ) * uSlab.x, min( y, uSlab.y - y ) );                // metres to the nearest joint
  return vec3( fract( sin( i * 37.7 + row * 113.3 ) * 4375.5 ), 1.0 - smoothstep( 0.0, 0.16, d ), 1.0 - smoothstep( 0.004, 0.016, d ) );
}

float dampness( vec3 p, float clearance ) {
  vec4 a = noise3( vec3( p.x, 0.0, p.z ) * 0.047 ), b = noise3( vec3( p.x, 3.1, p.z ) * 0.23 );
  float edge = clearance - ( b.g - 0.5 ) * 0.016;                              // capillary creep around the puddles
  float shore = 1.0 - smoothstep( 0.001, mix( 0.006, 0.034, sat( uWetness ) ), edge );
  float film = smoothstep( 0.50, 0.66, a.r * 0.7 + b.r * 0.42 + ( uWetness - 0.5 ) * 0.42 ); // rain-damp patches away from water
  return sat( max( shore, film * 0.62 ) * smoothstep( 0.0, 0.12, uWetness ) );
}

Surf wetStone( vec3 p, vec3 N, float seed, float edge, float clearance ) {
  Surf s;
  Proj q; vec3 px = dFdx( p ), py = dFdy( p );
  q.uv = p.xz; q.gx = px.xz; q.gy = py.xz; q.T = vec3( 1, 0, 0 ); q.B = vec3( 0, 0, 1 );
  if ( abs( N.y ) < 0.6 ) q = project( p, N );
  float turn = seed * 6.283; mat2 R = mat2( cos( turn ), - sin( turn ), sin( turn ), cos( turn ) );
  Proj r = q; r.uv = R * q.uv; r.gx = R * q.gx; r.gy = R * q.gy;
  vec2 o = vec2( seed * 13.1, seed * 5.9 );

  vec3 A = texA( r, 0.0, 0.62, o ), n0 = texN( r, 0.0, 0.62, o );
  vec3 B = texA( r, 1.0, 0.55, o.yx ), n1 = texN( r, 1.0, 0.55, o.yx );
  vec3 G = vec3( 0.40 ), n2 = vec3( 0.0 ), F = vec3( 1.0 ), n3 = vec3( 0.0 );
  float near = 1.0 - smoothstep( 14.0, 24.0, distance( WS_CAM, p ) );
  if ( near > 0.0 ) { G = mix( G, texA( r, 8.0, 0.9, o ), near ); n2 = texN( r, 8.0, 0.9, o ) * near; F = mix( F, texA( r, 2.0, 0.30, o.yx + 0.3 ), near ); n3 = texN( r, 2.0, 0.30, o.yx + 0.3 ) * near; }
  vec4 a = noise3( p * 0.061 ), b = noise3( p * 0.27 + seed ), c = noise3( p * 1.13 ), f = noise3( p * 3.7 );
  float m = smoothstep( 0.3, 0.7, fract( seed * 3.7 ) * 0.6 + b.r * 0.5 );
  A = mix( A, vec3( luma( A ) ), 0.55 ) * vec3( 1.02, 1.0, 0.95 );
  vec3 col = mix( A * vec3( 3.5, 3.3, 2.9 ), B * vec3( 2.4, 2.26, 1.98 ), m );
  col *= 0.55 + 0.9 * luma( G ) / 0.40 * 0.5;                                      // granular aggregate
  float flake = smoothstep( 0.30, 0.18, luma( F ) ) * smoothstep( 0.35, 0.6, b.r );   // spalled surface
  col *= 1.0 - 0.45 * flake;
  col *= 0.72 + 0.50 * fract( seed * 17.3 );                                    // each slab was quarried separately
  col *= 0.72 + 0.56 * a.g;

  // Hairline cracks and pitting
  float crack = smoothstep( 0.885, 0.965, noise3( p * 0.35 + seed * 2.0 ).a ) * smoothstep( 0.42, 0.62, b.g );
  vec4 net = noise3( p * 0.92 + seed * 5.0 ), net2 = noise3( p * 0.27 + seed * 3.0 );
  crack = max( crack, smoothstep( 0.93, 0.985, net.a ) * smoothstep( 0.44, 0.62, net2.r ) * 0.9 );
  float pit = smoothstep( 0.70, 0.82, f.b ) * 0.5;
  col *= 1.0 - 0.72 * crack - 0.35 * pit;

  // Mineral tide marks
  float ring = abs( fract( clearance * 95.0 + b.g * 1.6 ) - 0.5 ) * 2.0;
  col *= 1.0 - 0.16 * smoothstep( 0.75, 1.0, ring ) * ( 1.0 - smoothstep( 0.0, 0.05, clearance ) );

  // Dirt and leaf mould collects at the edges, moss follows it
  float grime = smoothstep( 0.30, 0.95, edge * 0.85 + c.g * 0.42 + ( a.r - 0.5 ) * 0.7 );
  if ( grime > 0.01 ) col = mix( col, texA( q, 11.0, 0.55, vec2( 0.0 ) ) * vec3( 0.52, 0.46, 0.38 ), grime * 0.72 );
  float mossMask = smoothstep( 0.74, 0.92, a.r * 0.60 + b.g * 0.34 + edge * 0.30 + c.r * 0.14 );
  if ( mossMask > 0.01 ) { vec3 moss = texA( q, 12.0, 0.8, vec2( 0.0 ) ) * vec3( 0.50, 0.56, 0.62 ) * ( 0.55 + 0.8 * f.g );
  col = mix( col, moss, mossMask * 0.85 ); }

  vec2 tn = mix( n0.xy, n1.xy, m ) * 1.5 + n2.xy * 0.45 + n3.xy * 0.8 * smoothstep( 0.3, 0.6, b.r ); tn = tn * R;
  s.N = bump( N, q, tn, 1.0 );
  s.N = heightBump( s.N, - crack * 0.0035 - pit * 0.0008 + mossMask * f.g * 0.004, 1.0 );
  s.rough = clamp( mix( n0.z, n1.z, m ) * 0.35 + 0.52 + mossMask * 0.2, 0.5, 1.0 );

  float wet = dampness( p, clearance ) * ( 1.0 - mossMask * 0.5 );
  s.wet = wet;
  col *= mix( 1.0, 0.40, wet );                                                  // water fills the pores: darker, more saturated
  col = mix( vec3( luma( col ) ), col, 1.0 + 0.25 * wet );
  s.rough = mix( s.rough, 0.13 + 0.22 * c.g, wet * wet );
  s.N = normalize( mix( s.N, N, wet * 0.62 ) );
  s.albedo = col; s.metal = 0.0; s.ao = 1.0 - 0.45 * smoothstep( 0.6, 1.0, edge ); s.glow = vec3( 0.0 );
  return s;
}

// Blurred lookup into the planar mirror for damp stone
vec3 wetReflection( vec3 p, vec3 N, float rough ) {
  vec4 c = uReflectMatrix * vec4( p, 1.0 );
  vec2 uv = c.xy / c.w + N.xz * vec2( 0.10, 0.22 );
  return textureLod( tReflect, clamp( uv, 0.002, 0.998 ), rough * 7.0 ).rgb;
}
`;

export const wingsVert = /* glsl */`// Wing beat for simple birds. aData.w is 0 on the body and rises to 1 at the wing tip; aFlap holds each bird's own rate and phase.
attribute vec4 aData; attribute vec4 aTint; attribute vec2 aFlap;
uniform float uTime;
varying vec3 vFeather;
float beatAngle() { return ( sin( uTime * aFlap.x + aFlap.y ) * 0.95 + 0.25 ) * aData.w * 1.05; }
vec3 beat( vec3 p ) {
  float a = beatAngle(), x = abs( p.x );
  return aData.w > 0.0 ? vec3( sign( p.x ) * ( 0.03 + ( x - 0.03 ) * cos( a ) ), p.y + ( x - 0.03 ) * sin( a ), p.z ) : p;
}
vec3 beatNormal( vec3 n, vec3 p ) { float a = beatAngle(); return aData.w > 0.0 ? vec3( - sign( p.x ) * sin( a ) * n.y, cos( a ) * n.y, n.z ) : n; }
`;
