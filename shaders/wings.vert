// Wing beat for simple birds. aData.w is 0 on the body and rises to 1 at the wing tip; aFlap holds each bird's own rate and phase.
attribute vec4 aData; attribute vec4 aTint; attribute vec2 aFlap;
uniform float uTime;
varying vec3 vFeather;
float beatAngle() { return ( sin( uTime * aFlap.x + aFlap.y ) * 0.95 + 0.25 ) * aData.w * 1.05; }
vec3 beat( vec3 p ) {
  float a = beatAngle(), x = abs( p.x );
  return aData.w > 0.0 ? vec3( sign( p.x ) * ( 0.03 + ( x - 0.03 ) * cos( a ) ), p.y + ( x - 0.03 ) * sin( a ), p.z ) : p;
}
vec3 beatNormal( vec3 n, vec3 p ) { float a = beatAngle(); return aData.w > 0.0 ? vec3( - sign( p.x ) * sin( a ) * n.y, cos( a ) * n.y, n.z ) : n; }
