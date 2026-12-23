import { Color, DoubleSide, FrontSide, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk, Vector4 } from 'three';
import * as glsl from './glsl.js';
import { SLOPE } from './metalNoise.js';
import { METAL_PARTS, PART, PART_ROWS, partKeys, writePart } from './metalParts.js';

// Kinds for kit.masonry()
export const MASONRY = { plaster: 0, stone: 1, timber: 2, boards: 4, leather: 5, plain: 6, brass: 7, timberTurned: 8, brick: 9 };
const OWN_COLOR = { plain: '#7c7668', brass: '#ad9159' };        // these two are coloured by tint alone, the others by photo scans

export const metalLibrary = `#define PART_ROWS ${ PART_ROWS }\n#define RELIEF_SLOPE ${ SLOPE.relief.toFixed( 4 ) }\n${ glsl.metalFrag }`;

// What each kind of surface adds to the fragment shader, and the line that fills in S
const LIBRARY = { metal: metalLibrary, flake: metalLibrary + '\nvarying vec2 vFlake;', masonry: glsl.masonryFrag, paving: glsl.wetGroundFrag, gravel: glsl.ballastFrag, leaf: glsl.vegetationFrag };
const CALL = {
  metal: 'S = metal( vWPos, gN, vData, vBias, vTint );',
  flake: `
    float rag = relief( vWPos, 37.0 ).w * 0.75 + relief( vWPos + 3.0, 13.0 ).w * 0.6, rim = 0.47 - pow( pow( abs( vFlake.x ), 2.4 ) + pow( max( vFlake.y - 0.30, 0.0 ) * 0.72, 2.4 ), 0.4167 ) - rag;
    if ( rim < 0.0 ) discard;
    S = metal( vWPos, gN, vData, vBias, vTint );
    if ( ! gl_FrontFacing ) { S.albedo = mix( vec3( 0.125, 0.062, 0.038 ), S.albedo * 0.6, sat( 0.30 + rag * 2.0 ) ); S.rough = 0.95; S.metal = 0.0; S.ao *= mix( 0.35, 1.0, vFlake.y ); }      // the side that let go: primer and rust dust
    else S.albedo *= mix( 1.25, 1.0, smoothstep( 0.0, 0.05, rim ) );    // the broken edge shows clean paint
    `,
  masonry: 'S = masonry( vWPos, gN, vData.x, vData.y, vData.z, vTint );',
  paving: `
    #ifdef WS_PER_VERTEX
      S = wetStone( vWPos, gN, vData.x, vData.y, vWPos.y - uWaterY );
    #else
      vec3 slab = flagstones( vWPos.xz ); S = wetStone( vWPos, gN, slab.x, slab.y, vWPos.y - uWaterY );
      S.albedo *= 1.0 - 0.72 * slab.z; S.ao *= 1.0 - 0.6 * slab.z; S.N = heightBump( S.N, - slab.z * 0.008, 1.0 );
    #endif
    S.albedo *= vTint;`,
  gravel: 'S = ballastBed( vWPos, gN, vData.x, vData.y ); S.albedo *= vTint;',
  leaf: 'S = leafSurface( vWPos, gN, vData.x, vData.y, vTint );'
};

// Relief shades the first directional light, which is taken to be the sun
const lightsBegin = ShaderChunk.lights_fragment_begin.replace( 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\n directLight.color *= gMicro;\n#endif' );

// Ten shadow samples instead of five, on a pattern that changes every frame: soft shadow edges stay smooth up close
const shadowPars = ShaderChunk.shadowmap_pars_fragment
  .replaceAll( 'interleavedGradientNoise( gl_FragCoord.xy )', 'fract( interleavedGradientNoise( gl_FragCoord.xy ) + uFrame * 0.61803399 )' )
  .replace( /shadow = \(\s*texture\( shadowMap, vec3[\s\S]*?\) \* 0\.2;/, 'shadow = 0.0; for ( int i = 0; i < 10; i ++ ) shadow += 0.1 * texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 10, phi ) * radius, shadowCoord.z ) );' );

// The stock anisotropic highlight, driven by the brushed direction the metal shader reports instead of by a UV tangent
const aniso = s => s.replaceAll( 'USE_ANISOTROPY', 'WS_ANISO' );
const lightsPhysical = ShaderChunk.lights_physical_fragment.replace( /#ifdef USE_ANISOTROPY[\s\S]*$/, `
  #ifdef WS_ANISO
    material.anisotropy = gAniso.w; material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( gAniso.w ) );
    vec3 anT = ( viewMatrix * vec4( WS_WORLD( gAniso.xyz ), 0.0 ) ).xyz; material.anisotropyT = normalize( anT - normal * dot( anT, normal ) + vec3( 1e-5, 0.0, 0.0 ) ); material.anisotropyB = cross( normal, material.anisotropyT );
  #endif\n` );

const varyings = `
  varying vec3 vWPos, vWNrm; varying vec4 vData; varying vec3 vTint; varying float vBias; varying vec2 vJoint;
  uniform vec4 uObject; uniform vec3 uTint; uniform float uBias;
  #ifdef WS_LEAF
    varying vec3 vOPos;
  #endif
  #ifdef WS_OBJECT_SPACE
    flat varying vec3 vCamS; flat varying mat3 vFrame;
  #endif
  #ifdef WS_PER_VERTEX
    attribute vec4 aData; attribute vec4 aTint;
  #endif`;

export function patch( material, kind, uniforms ) {
  const leaf = kind === 'leaf', flake = kind === 'flake';
  if ( leaf ) material.defines.WS_LEAF = '';
  material.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, uniforms );
    sh.vertexShader = sh.vertexShader
      .replace( '#include <common>', `#include <common>\n${ varyings }\n#define WS_JOINT_UV ${ flake ? 'iUv' : 'uv' }\n${ leaf ? 'uniform float uTime;\n' + glsl.vegetationVert : flake ? 'attribute vec2 iUv;\n' + glsl.flakeVert : '' }` )
      .replace( '#include <beginnormal_vertex>', flake ? 'placeFlake(); vec3 objectNormal = flakeN;' : '#include <beginnormal_vertex>' )
      .replace( '#include <begin_vertex>', flake ? 'vec3 transformed = flakePos;' : ! leaf ? '#include <begin_vertex>' : `#include <begin_vertex>
        {
          mat4 M = modelMatrix;
          #ifdef USE_INSTANCING
            M = M * instanceMatrix;
          #endif
          mat3 inv = transpose( mat3( M ) ); inv /= max( dot( inv[ 0 ], inv[ 0 ] ), 1e-6 );
          transformed += inv * windOffset( M[ 3 ].xyz + position * 0.2, aData.w, fract( aData.x + M[ 3 ].x * 3.7 + M[ 3 ].z * 1.9 ) );
        }` )
      .replace( '#include <project_vertex>', '#include <project_vertex>\n' + glsl.surfaceVert );

    sh.fragmentShader = sh.fragmentShader
      .replace( '#include <common>', `#include <common>\n${ glsl.common }\n${ LIBRARY[ kind ] }` )
      .replace( '#include <shadowmap_pars_fragment>', shadowPars )
      .replace( '#include <map_fragment>', `
        vec3 gN = normalize( vWNrm );
        #ifdef DOUBLE_SIDED
          gN *= gl_FrontFacing ? 1.0 : - 1.0;
        #endif
        Surf S; { ${ CALL[ kind ] } }
        diffuseColor.rgb *= max( S.albedo, vec3( 0.0 ) );` )
      .replace( '#include <roughnessmap_fragment>', 'float roughnessFactor = S.rough * roughness;' )
      .replace( '#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;' )
      .replace( '#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( WS_WORLD( S.N ), 0.0 ) ).xyz );' )
      .replace( '#include <envmap_physical_pars_fragment>', aniso( ShaderChunk.envmap_physical_pars_fragment ) )
      .replace( '#include <lights_physical_pars_fragment>', aniso( ShaderChunk.lights_physical_pars_fragment ) )
      .replace( '#include <lights_physical_fragment>', lightsPhysical )
      .replace( '#include <lights_fragment_begin>', lightsBegin )
      .replace( '#include <lights_fragment_maps>', aniso( ShaderChunk.lights_fragment_maps ) + ( kind !== 'paving' ? '' : `
        #if defined( RE_IndirectSpecular )
          if ( S.wet > 0.02 && uMirror < 0.5 && uReflectOn > 0.5 ) radiance = mix( radiance, wetReflection( vWPos, S.N, S.rough ) * uReflectStrength, smoothstep( 0.02, 0.5, S.wet ) * step( abs( vWPos.y - uWaterY ), 0.25 ) );
        #endif` ) )
      .replace( '#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= S.ao; reflectedLight.indirectSpecular *= S.ao;
        ${ leaf ? `{
          reflectedLight.indirectDiffuse *= 1.25;       // blades are thin: skylight on the far side comes through too
          float shade = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            if ( receiveShadow ) shade = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
          #endif
          vec3 V = normalize( WS_CAM - vWPos ), L = WS_SUN;
          float through = sat( - dot( S.N, L ) ), halo = pow( sat( dot( - V, L ) ), 4.0 );
          reflectedLight.directDiffuse += S.glow * uSunCol * shade * through * ( 0.30 + 0.7 * halo );
        }` : '' }` );
  };
  material.customProgramCacheKey = () => 'weathered-' + kind;
  return material;
}

const color = new Color();
const OBJECT = [ 'seed', 'wear', 'weathering', 'tint', 'joints', 'part', 'kind', 'space', 'detail', 'side', 'perVertex', 'slab' ];

// One weathered surface. `kit.metal()` and its siblings make these; `tune()` changes one of them later without recompiling.
export class WeatheredMaterial extends MeshStandardMaterial {

  constructor( kit, surface, options = {} ) {
    const { space = surface === 'metal' ? 'object' : 'world', detail = 2, side = surface === 'leaf' ? DoubleSide : FrontSide, perVertex = surface === 'leaf' } = options;
    super( { side } );
    this.name = 'weathered ' + surface; this.shadowSide = surface === 'leaf' ? DoubleSide : FrontSide; this.kit = kit; this.surface = surface; this.perVertex = perVertex; this.options = {};
    if ( space === 'object' ) this.defines.WS_OBJECT_SPACE = '';
    if ( perVertex ) this.defines.WS_PER_VERTEX = '';
    if ( surface === 'metal' ) { this.defines.WS_ANISO = ''; this.defines.METAL_DETAIL = detail; }
    this.own = { uObject: { value: new Vector4() }, uTint: { value: new Color( 1, 1, 1 ) }, uBias: { value: 0.5 }, tJoints: { value: null }, uPart: kit.uniforms.uPart, uSlab: { value: kit.uniforms.uSlab.value.clone() } };
    this.settings = kit.settings.own( this.own );
    patch( this, surface, { ...kit.uniforms, ...this.own } );
    this.tune( options );
    this.addEventListener( 'dispose', () => this.settings.release() );
  }

  tune( options ) {
    const o = Object.assign( this.options, options ), u = this.own, metal = this.surface === 'metal', known = this.settings.keys;
    for ( const k of Object.keys( options ) ) if ( ! OBJECT.includes( k ) && ! known.includes( k ) && ! ( metal && partKeys.includes( k ) ) ) console.warn( `weathered-shaders: ${ this.surface } has no option called "${ k }"` );
    const table = metal ? PART : MASONRY, name = metal ? o.part ?? 'column' : o.kind ?? 'plaster', index = table[ name ];
    if ( index === undefined ) throw new Error( `weathered-shaders: no ${ metal ? 'part' : 'kind' } called "${ name }". Choose from ${ Object.keys( table ).join( ', ' ) }.` );
    u.uObject.value.set( o.seed ?? 0.5, o.wear ?? 0, index, o.joints ? 1 : 0 ); u.uBias.value = o.weathering ?? 0.5; u.uTint.value.set( o.tint ?? ( ! metal && ! this.perVertex && OWN_COLOR[ o.kind ] || 0xffffff ) ); u.tJoints.value = o.joints?.texture ?? o.joints ?? null;
    if ( o.slab ) u.uSlab.value.set( ...o.slab );
    if ( metal && partKeys.some( k => k in o ) ) {                    // this material's own version of the part
      if ( u.uPart === this.kit.uniforms.uPart ) { u.uPart = { value: this.kit.uniforms.uPart.value.map( v => v.clone() ) }; patch( this, 'metal', { ...this.kit.uniforms, ...u } ); this.needsUpdate = true; }
      writePart( u.uPart.value, index, { ...METAL_PARTS[ name ], ...Object.fromEntries( partKeys.filter( k => k in o ).map( k => [ k, o[ k ] ] ) ) } );
    }
    this.settings.set( Object.fromEntries( Object.entries( options ).filter( ( [ k ] ) => known.includes( k ) ) ) );
    this.revision = ( this.revision ?? 0 ) + 1;
    return this;
  }
}

// ---- Glass ----------------------------------------------------------------------------------------------------------
const glassHead = `
  #ifdef WS_PER_VERTEX
    attribute vec4 aPane;
  #else
    uniform vec4 uPane;
  #endif
  varying vec4 vPane; varying vec2 vPaneUv; varying vec3 vWPos, vWNrm; varying vec4 vData; varying vec3 vTint; varying float vBias; varying vec2 vJoint;`;
const glassBody = `
  #ifdef WS_PER_VERTEX
    vPane = aPane;
  #else
    vPane = uPane;
  #endif
  vPaneUv = uv; vData = vec4( 0.0 ); vTint = vec3( 1.0 ); vBias = 0.5; vJoint = uv;
  { mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = M * instanceMatrix;
    #endif
    vWPos = ( M * vec4( transformed, 1.0 ) ).xyz; vWNrm = normalize( mat3( M ) * vec3( 0.0, 0.0, 1.0 ) ); }`;

const glassUniforms = ( kit, o ) => ( { ...kit.uniforms, uPane: { value: new Vector4( o.seed ?? 0.37, o.dirt ?? 0.5, o.damage ?? 0, o.aspect ?? 1 ) }, uPaneOpacity: { value: o.opacity ?? 1 }, uPaneGlow: { value: o.glow ?? 1 } } );

export function glassMaterial( kit, o = {} ) {
  const m = new MeshPhysicalMaterial( { color: o.tint ?? 0xffffff, transparent: true, side: DoubleSide, depthWrite: false, roughness: 0.12, metalness: 0, ior: 1.52 } ), own = glassUniforms( kit, o );
  m.name = 'weathered glass'; m.forceSinglePass = true; if ( o.perVertex ) m.defines.WS_PER_VERTEX = ''; m.uniforms = own;
  m.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, own );
    sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\n' + glassHead ).replace( '#include <project_vertex>', '#include <project_vertex>\n' + glassBody );
    sh.fragmentShader = sh.fragmentShader
      .replace( '#include <common>', `#include <common>\nuniform float uPaneOpacity, uPaneGlow;\n${ glsl.common }\n${ glsl.glassFrag }` )
      .replace( '#include <shadowmap_pars_fragment>', shadowPars )
      .replace( '#include <map_fragment>', `
        float hole = paneHole( vPaneUv, vPane ); if ( hole < 0.0 ) discard;
        float dirt = paneDirt( vPaneUv, vWPos, vPane ), crk = paneCracks( vPaneUv, vPane );
        float rim = 1.0 - smoothstep( 0.0, 0.018, hole );
        float scratch = smoothstep( 0.86, 0.95, noise3( vec3( vPaneUv * vec2( 1.7, 0.3 ), vPane.x ) ).a ) * 0.25;
        vec3 grime = mix( vec3( 0.62, 0.615, 0.565 ), vec3( 0.36, 0.34, 0.265 ), sat( dirt * 1.1 - 0.1 ) );
        grime = mix( grime, vec3( 0.25, 0.29, 0.17 ), smoothstep( 0.6, 0.85, noise3( vWPos * 0.12 ).g ) * 0.5 );    // algae film
        diffuseColor.rgb *= grime * 0.35;` )
      .replace( '#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.06, 0.55, dirt );' )
      .replace( '#include <normal_fragment_maps>', `
        { vec4 w = noise3( vWPos * 0.55 + vPane.x );      // old cylinder glass is never flat
          normal = normalize( normal + ( w.rgb - 0.5 ) * 0.035 + ( hash1( vPane.x * 71.0 ) - 0.5 ) * 0.03 ); }` )
      .replace( '#include <opaque_fragment>', `
        { float fres = pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 5.0 );
          float behind = sat( dot( normalize( vWNrm ), uSunDirW ) * 0.9 + 0.1 );
          vec3 trans = grime * ( uSkyGlow * 0.85 + uSunCol * behind * 0.10 ) * uPaneGlow;       // light diffused by the dirt film
          float a = sat( mix( 0.16, 0.95, dirt ) + rim * 0.5 + crk * 0.55 + scratch + fres * 0.45 ) * uPaneOpacity;
          outgoingLight = outgoingLight + trans * ( 0.72 - 0.42 * dirt ) * uPaneOpacity + ( rim * 0.4 + crk * 0.25 ) * uSkyGlow * ( 0.05 + 0.55 * uPaneGlow );
          diffuseColor.a = a; }
        #include <opaque_fragment>` );
  };
  m.customProgramCacheKey = () => 'weathered-glass';
  return m;
}

// Panes cast a stochastic shadow in proportion to their grime: dirty glass dims a sunbeam, a hole lets it through
export function glassShadowMaterial( kit, o = {} ) {
  const m = new MeshDepthMaterial( { side: DoubleSide } ), own = glassUniforms( kit, o ); if ( o.perVertex ) m.defines = { WS_PER_VERTEX: '' };
  m.uniforms = own;
  m.onBeforeCompile = sh => {
    Object.assign( sh.uniforms, own );
    sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\n' + glassHead ).replace( '#include <project_vertex>', '#include <project_vertex>\n' + glassBody );
    sh.fragmentShader = sh.fragmentShader.replace( '#include <common>', `#include <common>\n${ glsl.common }\n${ glsl.glassFrag }` )
      .replace( '#include <map_fragment>', `
        if ( paneHole( vPaneUv, vPane ) < 0.0 ) discard;
        float block = mix( 0.10, 0.97, sat( paneDirt( vPaneUv, vWPos, vPane ) * 1.35 ) );
        if ( fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) > block ) discard;` );
  };
  m.customProgramCacheKey = () => 'weathered-glass-shadow';
  return m;
}
