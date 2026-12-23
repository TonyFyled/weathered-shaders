import { DepthTexture, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, NormalBlending, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { compositeFrag, dofFrag, gradeFrag, gtaoFrag, taaFrag } from './glsl.js';
import { Dust } from './dust.js';
import { Puddle } from './water.js';

export const fullscreenVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }';
const mat = ( fragmentShader, uniforms, defines = {} ) => new ShaderMaterial( { vertexShader: fullscreenVert, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false } );
const half = ( w, filter, depthBuffer = false ) => new WebGLRenderTarget( w, w, { type: HalfFloatType, depthBuffer, minFilter: filter, magFilter: filter } );
const halton = ( i, b ) => { let f = 1, r = 0; while ( i > 0 ) { f /= b; r += f * ( i % b ); i = Math.floor( i / b ); } return r; };
const COPY = 'varying vec2 vUv; uniform sampler2D t; void main() { gl_FragColor = texture2D( t, vUv ); }';

// The scene in linear light with depth, then contact shading at half resolution, merged
class ScenePass extends Pass {
  constructor( fx ) {
    super(); this.fx = fx; this.quad = new FullScreenQuad(); this.rt = half( 4, LinearFilter, true ); this.rt.depthTexture = new DepthTexture( 4, 4, UnsignedIntType ); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = NearestFilter; this.aoRT = half( 2, NearestFilter );
    this.ao = mat( gtaoFrag, { tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uProj: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uFull: { value: new Vector2() }, uFrame: fx.frameUniform, uRadius: { value: 1.3 }, uReach: { value: 170 } }, { SLICES: 2, STEPS: 5 } );
    this.comp = mat( compositeFrag, { tColor: { value: null }, tAO: { value: null }, tVol: { value: null }, tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uHalf: { value: new Vector2() }, uAO: { value: 1 }, uVolOn: { value: 0 } } );
  }
  setSize( w, h ) { this.rt.setSize( w, h ); this.aoRT.setSize( Math.max( 1, Math.ceil( w / 2 ) ), Math.max( 1, Math.ceil( h / 2 ) ) ); }
  render( r, write ) {
    const fx = this.fx, { camera } = fx, d = this.rt.depthTexture, a = this.ao.uniforms, c = this.comp.uniforms, clear = r.getClearAlpha();
    r.setClearAlpha( 1 ); r.setRenderTarget( this.rt ); r.clear(); r.render( fx.scene, camera ); r.setClearAlpha( clear );
    a.uTexel.value.set( 1 / this.aoRT.width, 1 / this.aoRT.height );
    if ( fx.ao > 0 ) { a.tDepth.value = d; a.uProj.value.copy( camera.projectionMatrix ); a.uProjInv.value.copy( camera.projectionMatrixInverse ); a.uFull.value.set( this.rt.width, this.rt.height ); a.uRadius.value = fx.aoRadius; this.quad.material = this.ao; r.setRenderTarget( this.aoRT ); this.quad.render( r ); }
    c.tColor.value = this.rt.texture; c.tAO.value = this.aoRT.texture; c.tDepth.value = d; c.uProjInv.value.copy( camera.projectionMatrixInverse ); c.uHalf.value.copy( a.uTexel.value ); c.uAO.value = fx.ao; c.tVol.value = fx.scatter; c.uVolOn.value = fx.scatter ? 1 : 0;
    this.quad.material = this.comp; r.setRenderTarget( write ); this.quad.render( r );
  }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); this.aoRT.dispose(); this.ao.dispose(); this.comp.dispose(); this.quad.dispose(); }
}

// Averages the picture over time, following the camera
class TemporalPass extends Pass {
  constructor( fx ) {
    super(); this.fx = fx; this.quad = new FullScreenQuad(); this.a = half( 4, LinearFilter ); this.b = half( 4, LinearFilter ); this.reset = true; this.copy = mat( COPY, { t: { value: null } } );
    this.m = mat( taaFrag, { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uInvViewProj: { value: new Matrix4() }, uViewProj: { value: new Matrix4() }, uPrevViewProj: { value: new Matrix4() }, uCam: { value: new Vector3() }, uTexel: { value: new Vector2() }, uBlend: { value: 0.1 }, uStill: { value: 0 }, uReset: { value: 1 }, uMirrorDepth: { value: 20 } } );
  }
  setSize( w, h ) { if ( this.a.width === w && this.a.height === h ) return; this.a.setSize( w, h ); this.b.setSize( w, h ); this.m.uniforms.uTexel.value.set( 1 / w, 1 / h ); this.reset = true; }
  render( r, write, read ) {
    const u = this.m.uniforms, fx = this.fx; if ( this.reset ) fx.count = 0;
    u.tCur.value = read.texture; u.tHist.value = this.a.texture; u.tDepth.value = fx.scenePass.rt.depthTexture; u.uInvViewProj.value.copy( fx.invVP ); u.uViewProj.value.copy( fx.cleanVP ); u.uPrevViewProj.value.copy( fx.prevVP ); u.uCam.value.setFromMatrixPosition( fx.camera.matrixWorld );
    u.uStill.value = fx.still > 0 ? 1 : 0; u.uBlend.value = Math.max( 1 / ( fx.count + 1 ), 0.035 ); u.uReset.value = this.reset ? 1 : 0; u.uMirrorDepth.value = fx.mirrorDepth; this.reset = false;
    this.quad.material = this.m; r.setRenderTarget( this.b ); this.quad.render( r ); this.copy.uniforms.t.value = this.b.texture; this.quad.material = this.copy; r.setRenderTarget( write ); this.quad.render( r ); [ this.a, this.b ] = [ this.b, this.a ];
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.m.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

// Dust is drawn after the averaging, which would otherwise smear it
class DustPass extends Pass {
  constructor( fx ) { super(); this.needsSwap = false; this.fx = fx; this.scene = new Scene(); }
  render( r, write, read ) {
    const fx = this.fx, auto = r.autoClear; r.autoClear = false; r.setRenderTarget( read );
    for ( const d of fx.dust ) { d.material.uniforms.tDepth.value = fx.scenePass.rt.depthTexture; d.points.visible = true; const home = d.points.parent; this.scene.children = [ d.points ]; d.points.parent = this.scene; r.render( this.scene, fx.camera ); d.points.parent = home; this.scene.children = []; }
    r.autoClear = auto;
  }
}

class QuadPass extends Pass {
  constructor( m, before ) { super(); this.m = m; this.before = before; this.quad = new FullScreenQuad( m ); }
  render( r, write, read ) { this.m.uniforms.tDiffuse.value = read.texture; this.before( this.m.uniforms ); r.setRenderTarget( this.renderToScreen ? null : write ); this.quad.render( r ); }
  dispose() { this.m.dispose(); this.quad.dispose(); }
}

// Thin bright slits flick across the glow threshold as the view moves, and the widest glow layers spread each flick over
// the whole picture. Those three layers are averaged over a few frames; they are far too blurred for the lag to show.
class SteadyBloom extends UnrealBloomPass {
  constructor( fx ) {
    super( new Vector2( 256, 256 ), 0.25, 0.75, 0.8 ); this.fx = fx; this.highPassUniforms.smoothWidth.value = 0.4;
    this.past = [ 2, 3, 4 ].map( i => { const t = half( 256, LinearFilter ); this.compositeMaterial.uniforms[ `blurTexture${ i + 1 }` ].value = t.texture; return t; } );
    this.ease = mat( 'varying vec2 vUv; uniform sampler2D t; uniform float a; void main() { vec3 c = texture2D( t, vUv ).rgb; if ( ! ( c.r + c.g + c.b < 1e4 ) ) c = vec3( 0.0 ); gl_FragColor = vec4( c, a ); }', { t: { value: null }, a: { value: 1 } } ); this.ease.transparent = true; this.ease.blending = NormalBlending; this.easeQuad = new FullScreenQuad( this.ease );
  }
  render( r, ...rest ) {
    super.render( r, ...rest ); const auto = r.autoClear, target = r.getRenderTarget(), u = this.ease.uniforms; r.autoClear = false; u.a.value = Math.max( 1 / Math.max( 1, this.fx.count ), 0.14 );
    this.past.forEach( ( p, i ) => { u.t.value = this.renderTargetsVertical[ i + 2 ].texture; r.setRenderTarget( p ); this.easeQuad.render( r ); } ); r.setRenderTarget( target ); r.autoClear = auto;
  }
  dispose() { super.dispose(); for ( const p of this.past ) p.dispose(); this.ease.dispose(); this.easeQuad.dispose(); }
}

const DEFAULTS = {
  ao: 1, aoRadius: 1.3,                                             // contact shading, and how far it reaches in metres
  taa: true, animated: false,                                       // smoothing over time; animated: true if large objects move while the camera rests
  bloom: 0.25, dof: false, focus: 10, aperture: 0.3,                // glow; lens blur and the distance that stays sharp
  exposure: 1, warmth: 0.2, contrast: 0.25, saturation: 1, vignette: 0.35, grain: 0.35,
  mirrorDepth: 20,                                                  // how far above a puddle the things it reflects are
  scatter: null                                                     // slot for a fog or light-shaft texture of your own, see composite.frag
};

/**
 * Everything between the scene and the screen: contact shading, smoothing, glow, lens blur and film grade.
 *
 *   const fx = new CameraEffects( renderer, scene, camera, kit, { bloom: 0.3 } );
 *   // every frame, instead of renderer.render( scene, camera ):
 *   kit.update( delta, camera, scene ); fx.render();
 *
 * Every option above can be changed at any time: fx.dof = true. It applies its own tone mapping (ACES).
 */
export class CameraEffects {

  constructor( renderer, scene, camera, kit = null, options = {} ) {
    for ( const k of Object.keys( options ) ) if ( ! ( k in DEFAULTS ) ) console.warn( `weathered-shaders: camera effects have no option called "${ k }"` );
    Object.assign( this, DEFAULTS, options, { renderer, scene, camera, kit } );
    this.invVP = new Matrix4(); this.cleanVP = new Matrix4(); this.prevVP = new Matrix4(); this.still = 0; this.frame = 0; this.count = 0; this.size = new Vector2(); this.light = ''; this.dust = [];
    this.frameUniform = kit ? kit.uniforms.uFrame : { value: 0 }; this.time = kit ? kit.uniforms.uTime : { value: 0 };
    this.composer = new EffectComposer( renderer, new WebGLRenderTarget( 4, 4, { type: HalfFloatType, depthBuffer: false } ) ); this.composer.setPixelRatio( 1 );
    this.scenePass = new ScenePass( this ); this.temporal = new TemporalPass( this ); this.dustPass = new DustPass( this ); this.bloomPass = new SteadyBloom( this );
    this.dofPass = new QuadPass( mat( dofFrag, { tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uFocus: { value: 10 }, uAperture: { value: 0.3 }, uFrame: this.frameUniform } ), u => { u.tDepth.value = this.scenePass.rt.depthTexture; u.uProjInv.value.copy( this.camera.projectionMatrixInverse ); u.uFocus.value = this.focus; u.uAperture.value = this.aperture; u.uTexel.value.set( 1 / this.size.x, 1 / this.size.y ); } );
    this.gradePass = new QuadPass( mat( gradeFrag, { tDiffuse: { value: null }, uExposure: { value: 1 }, toneMappingExposure: { value: 1 }, uVignette: { value: 0 }, uGrain: { value: 0 }, uWarmth: { value: 0 }, uContrast: { value: 0 }, uSaturation: { value: 1 }, uTime: this.time, uAspect: { value: 1.7 } } ), u => { u.uExposure.value = this.exposure; u.uVignette.value = this.vignette; u.uGrain.value = this.grain; u.uWarmth.value = this.warmth; u.uContrast.value = this.contrast; u.uSaturation.value = this.saturation; u.uAspect.value = this.size.x / this.size.y; } );
    for ( const p of [ this.scenePass, this.temporal, this.dustPass, this.dofPass, this.bloomPass, this.gradePass ] ) this.composer.addPass( p );
  }

  render( delta = 1 / 60 ) {
    const { renderer, camera, size, kit } = this, w = size.x, h = size.y; renderer.getDrawingBufferSize( size ); if ( ! size.x || ! size.y ) return;
    if ( w !== size.x || h !== size.y ) { this.composer.setSize( size.x, size.y ); this.bloomPass.setSize( Math.round( size.x / 2 ), Math.round( size.y / 2 ) ); this.count = 0; }
    if ( ! kit ) this.time.value += delta;

    // How much of the past to trust: everything while nothing changes, a short running average while the view moves
    camera.updateMatrixWorld(); this.prevVP.copy( this.cleanVP ); this.cleanVP.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
    const light = kit ? [ ...kit.uniforms.uSunDirW.value.toArray(), ...kit.uniforms.uSunCol.value.toArray(), kit.settings.revision ].join() : '', moved = this.animated || light !== this.light || this.cleanVP.elements.some( ( v, i ) => Math.abs( v - this.prevVP.elements[ i ] ) > 1e-7 );
    if ( light !== this.light ) { this.count = Math.min( this.count, 2 ); this.light = light; }
    this.still = moved ? 0 : this.still + 1; this.count = Math.min( this.count + 1, moved ? 9 : 1e4 ); this.frame ++; this.frameUniform.value = this.taa ? this.frame % 64 : 0;

    const e = camera.projectionMatrix.elements, x = e[ 8 ], y = e[ 9 ];             // shift the picture by a fraction of a pixel, differently every frame
    if ( this.taa ) { const i = this.frame % 32 + 1; e[ 8 ] += ( halton( i, 2 ) - 0.5 ) * 2 / size.x; e[ 9 ] += ( halton( i, 3 ) - 0.5 ) * 2 / size.y; camera.projectionMatrixInverse.copy( camera.projectionMatrix ).invert(); }
    this.invVP.multiplyMatrices( camera.matrixWorld, camera.projectionMatrixInverse );

    const live = kit ? [ ...kit.live ] : []; this.dust = live.filter( t => t instanceof Dust && t.points.visible && t.points.parent ); for ( const d of this.dust ) { d.afterEffects( true ); d.points.visible = false; } for ( const p of live ) if ( p instanceof Puddle ) p.marked( true );
    if ( kit ) kit.uniforms.uEffects.value = 1;
    this.temporal.enabled = this.taa; this.dustPass.enabled = this.dust.length > 0; this.dofPass.enabled = this.dof; this.bloomPass.enabled = this.bloom > 0.001; this.bloomPass.strength = this.bloom; if ( ! this.taa ) this.temporal.reset = true;
    this.composer.render( delta );
    if ( kit ) kit.uniforms.uEffects.value = 0; for ( const d of this.dust ) d.points.visible = true;
    e[ 8 ] = x; e[ 9 ] = y; camera.projectionMatrixInverse.copy( camera.projectionMatrix ).invert();
  }

  // Back to plain renderer.render( scene, camera )
  release() { if ( this.kit ) for ( const t of this.kit.live ) { t instanceof Dust && t.afterEffects( false ); t instanceof Puddle && t.marked( false ); } this.frameUniform.value = 0; }
  dispose() { this.release(); for ( const p of [ this.scenePass, this.temporal, this.dofPass, this.bloomPass, this.gradePass ] ) p.dispose(); this.composer.dispose(); }
}
