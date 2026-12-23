import { BufferAttribute, BufferGeometry, CustomBlending, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { dustFrag, dustVert } from './glsl.js';
import { makeRng } from './rng.js';

const _f = new Vector3(), _s = new Vector2();

/**
 * Motes that drift round the camera and light up where the sun reaches them. Add `dust.points` to the scene.
 *
 * count: how many · density: brightness · size: metres across · box: size of the cloud that follows the camera · floor: none below this height
 * They read the sun's shadow map, so they need a sun that casts shadows and renderer.shadowMap.type = PCFShadowMap.
 */
export class Dust {
  constructor( kit, { count = 9000, density = 0.6, size = 0.0058, box = [ 17, 9, 17 ], floor = 0, seed = 12 } = {} ) {
    this.kit = kit; this.box = new Vector3( ...box ); const r = makeRng( seed ), g = new BufferGeometry(), U = kit.uniforms;
    g.setAttribute( 'position', new BufferAttribute( new Float32Array( count * 3 ).map( () => r() ), 3 ) ); g.setAttribute( 'aSeed', new BufferAttribute( new Float32Array( count * 4 ).map( () => r() ), 4 ) );
    this.material = new ShaderMaterial( { name: 'weathered dust', vertexShader: dustVert, fragmentShader: dustFrag, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: {
      tDepth: { value: null }, uTime: U.uTime, uWind: U.uWindDir, uSunCol: U.uSunCol, uSkyGlow: U.uSkyGlow, uSize: { value: size }, uPixels: { value: 900 }, uDustGain: { value: density * 1.6 }, uFloor: { value: floor }, uCenter: { value: new Vector3() }, uBox: { value: this.box },
      uShadowMatrix: { value: new Matrix4() }, tShadow: { value: null }, uHasShadow: { value: 0 }, uPhase: { value: 1 } } } );
    this.points = new Points( g, this.material ); this.points.frustumCulled = false; this.points.renderOrder = 8; this.points.name = 'dust'; this.points.userData.noReflect = true;
  }
  update( delta, camera ) {
    const u = this.material.uniforms, sun = this.kit.sun, sh = sun?.castShadow && sun.shadow; camera.getWorldDirection( _f );
    u.uCenter.value.setFromMatrixPosition( camera.matrixWorld ).addScaledVector( _f, this.box.x * 0.38 );
    const map = sh && sh.map?.depthTexture?.compareFunction ? sh.map.depthTexture : null; u.tShadow.value = map; u.uHasShadow.value = map ? 1 : 0; if ( map ) u.uShadowMatrix.value.copy( sh.matrix );
    u.uPixels.value = this.kit.renderer.getDrawingBufferSize( _s ).y * 0.5 * camera.projectionMatrix.elements[ 5 ];
    u.uPhase.value = 0.35 + 1.5 * Math.pow( Math.max( 0, _f.dot( this.kit.uniforms.uSunDirW.value ) * 0.5 + 0.5 ), 4 );          // brightest looking towards the sun
  }
  // For CameraEffects, which draws dust last: the shader then tests the scene's depth itself
  afterEffects( on ) { const m = this.material; if ( on === 'WS_SCENE_DEPTH' in m.defines ) return; if ( on ) m.defines.WS_SCENE_DEPTH = ''; else delete m.defines.WS_SCENE_DEPTH; m.depthTest = ! on; m.needsUpdate = true; }
  dispose() { this.points.removeFromParent(); this.points.geometry.dispose(); this.material.dispose(); this.kit.live.delete( this ); }
}
