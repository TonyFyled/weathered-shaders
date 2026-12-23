import { BufferAttribute, BufferGeometry, ConstantAlphaFactor, CustomBlending, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Plane, ReverseSubtractEquation, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { waterFrag } from './glsl.js';
import { fbm } from './rng.js';

const UP = new Vector3( 0, 1, 0 ), _p = new Vector3(), _t = new Vector3(), _v = new Vector3(), _plane = new Plane(), _c = new Vector4(), _q = new Vector4(), _s = new Vector2();

/**
 * Standing water with a real mirror of the scene, rain drips and murky depth. Add `puddle.mesh` to the scene.
 *
 * level: height of the water · size: [ width, length ] in metres · center: [ x, z ]
 * floor( x, z ): height of the ground at a point, so the water finds its own outline. Left out, you get one irregular puddle.
 * resolution: size of the reflection as a share of the screen
 *
 * A kit has one water level: several puddles are fine as long as they share it. kit.paving() turns damp around it.
 */
export class Puddle {

  constructor( kit, { level = 0, size = [ 3, 2 ], center = [ 0, 0 ], floor = null, segments = 96, depth = 0.03, clarity = 1, resolution = 0.5 } = {} ) {
    this.kit = kit; this.level = level; this.resolution = resolution; this.camera = new PerspectiveCamera();
    const [ W, L ] = size, [ cx, cz ] = center, U = kit.uniforms, nx = segments, nz = Math.max( 2, Math.round( segments * L / W ) );
    const ground = floor ?? ( ( x, z ) => { const u = ( x - cx ) / W * 2, v = ( z - cz ) / L * 2, r = Math.hypot( u, v ); return level - depth * ( 1 - r * r * 1.6 - ( fbm( x * 1.7 + 9, z * 1.7 + 4, 4 ) - 0.5 ) * 1.4 * ( 0.4 + r ) ); } );
    const P = [], D = [], I = []; for ( let j = 0; j <= nz; j ++ ) for ( let i = 0; i <= nx; i ++ ) { const x = cx + ( i / nx - 0.5 ) * W, z = cz + ( j / nz - 0.5 ) * L; P.push( x, level, z ); D.push( level - ground( x, z ) ); }
    for ( let j = 0; j < nz; j ++ ) for ( let i = 0; i < nx; i ++ ) { const a = j * ( nx + 1 ) + i, b = a + nx + 1; if ( Math.max( D[ a ], D[ a + 1 ], D[ b ], D[ b + 1 ] ) > 0 ) I.push( a, b, a + 1, a + 1, b, b + 1 ); }
    const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( P ), 3 ) ); g.setAttribute( 'aDepth', new BufferAttribute( new Float32Array( D ), 1 ) ); g.setIndex( I ); g.computeBoundingSphere();
    this.first = ! [ ...kit.live ].some( t => t instanceof Puddle );
    if ( this.first ) { this.rt = new WebGLRenderTarget( 2, 2, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter } ); U.tReflect.value = this.rt.texture; U.uWaterY.value = level; U.uReflectOn.value = 1; }
    else if ( U.uWaterY.value !== level ) console.warn( 'weathered-shaders: all puddles of one kit share the level of the first' );
    const m = this.material = new ShaderMaterial( {
      name: 'weathered puddle', transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float aDepth; varying vec3 vWPos; varying float vDepth; void main() { vec4 p = modelMatrix * vec4( position, 1.0 ); vWPos = p.xyz; vDepth = aDepth; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: waterFrag,
      uniforms: { uDepthScale: { value: 1 / clarity }, ...Object.fromEntries( [ 'tReflect', 'uReflectMatrix', 'tNoise', 'uSunDirW', 'uSunCol', 'uSkyGlow', 'uTime', 'uWetness', 'uReflectStrength', 'uRipple' ].map( k => [ k, U[ k ] ] ) ) }
    } );
    this.mesh = new Mesh( g, m ); this.mesh.name = 'puddle'; this.mesh.renderOrder = 2; this.mesh.userData.noReflect = true;
  }

  // For CameraEffects: frame alpha drops towards 0.5 where there is water, which marks it as a mirror
  marked( on ) { const m = this.material; m.blendEquationAlpha = on ? ReverseSubtractEquation : null; m.blendSrcAlpha = on ? ConstantAlphaFactor : null; m.blendDstAlpha = on ? OneFactor : null; m.blendAlpha = on ? 0.5 : 0; }

  // Draws the scene as seen from below the water line. Objects with userData.noReflect = true are left out.
  update( delta, camera, scene ) {
    if ( ! this.first ) return; if ( ! scene ) throw new Error( 'weathered-shaders: puddles need the scene: kit.update( delta, camera, scene )' );
    const { renderer, uniforms: U } = this.kit, y = this.level, cam = this.camera; _p.setFromMatrixPosition( camera.matrixWorld ); if ( _p.y < y + 0.02 ) return;
    renderer.getDrawingBufferSize( _s ).multiplyScalar( this.resolution ).floor(); if ( this.rt.width !== _s.x || this.rt.height !== _s.y ) this.rt.setSize( Math.max( 2, _s.x ), Math.max( 2, _s.y ) );
    camera.getWorldDirection( _t ); _v.set( 0, 1, 0 ).transformDirection( camera.matrixWorld );
    cam.position.set( _p.x, 2 * y - _p.y, _p.z ); cam.up.copy( _v ).reflect( UP ); _t.reflect( UP ).add( cam.position ); cam.lookAt( _t );
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy( camera.projectionMatrix );
    U.uReflectMatrix.value.set( 0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1 ).multiply( cam.projectionMatrix ).multiply( cam.matrixWorldInverse );
    // Oblique near plane, so nothing below the water line leaks into the mirror
    _plane.setFromNormalAndCoplanarPoint( UP, _v.set( 0, y, 0 ) ).applyMatrix4( cam.matrixWorldInverse ); _c.set( _plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant );
    const e = cam.projectionMatrix.elements; _q.set( ( Math.sign( _c.x ) + e[ 8 ] ) / e[ 0 ], ( Math.sign( _c.y ) + e[ 9 ] ) / e[ 5 ], - 1, ( 1 + e[ 10 ] ) / e[ 14 ] );
    _c.multiplyScalar( 2 / _c.dot( _q ) ); e[ 2 ] = _c.x; e[ 6 ] = _c.y; e[ 10 ] = _c.z + 1; e[ 14 ] = _c.w; cam.projectionMatrixInverse.copy( cam.projectionMatrix ).invert();
    const hidden = []; scene.traverse( o => { if ( o.visible && o.userData.noReflect ) { o.visible = false; hidden.push( o ); } } );
    const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; U.uMirror.value = 1; U.tReflect.value = null;      // a surface cannot read the picture it is being drawn into
    renderer.setRenderTarget( this.rt ); renderer.clear(); renderer.render( scene, cam ); renderer.setRenderTarget( old ); U.uMirror.value = 0; U.tReflect.value = this.rt.texture; renderer.shadowMap.autoUpdate = auto;
    for ( const o of hidden ) o.visible = true;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.rt?.dispose(); this.kit.live.delete( this ); if ( this.first ) { this.kit.uniforms.uReflectOn.value = 0; this.kit.uniforms.tReflect.value = null; this.kit.uniforms.uWaterY.value = - 1e3; } }
}
