// Injected after <project_vertex> in every surface material: hands the fragment shader its position, normal and object data.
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
