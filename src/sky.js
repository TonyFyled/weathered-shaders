import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { skyFrag } from './glsl.js';

/**
 * Hazy sky whose glow follows kit.sun. Add `sky.mesh` to the scene; `scene.environment = sky.environment()` lights with it.
 * cloud: 0 to 1 · strength: brightness · call environment() again after moving the sun
 */
export class Sky {
  constructor( kit, { zenith = '#c3d8ec', horizon = '#fff3df', cloud = 0.75, strength = 1 } = {} ) {
    this.kit = kit; const U = kit.uniforms;
    this.material = new ShaderMaterial( { name: 'weathered sky', side: BackSide, depthWrite: false, fragmentShader: skyFrag,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 ); gl_Position = p.xyww; }',
      uniforms: { uSunDirW: U.uSunDirW, tNoise: U.tNoise, uSunTint: { value: new Color() }, uZenith: { value: new Color( zenith ) }, uHorizon: { value: new Color( horizon ) }, uSkyGain: { value: strength }, uCloud: { value: cloud } } } );
    this.mesh = new Mesh( new SphereGeometry( 1, 32, 20 ), this.material ); this.mesh.frustumCulled = false; this.mesh.renderOrder = - 10; this.mesh.name = 'sky';
  }
  update() { const sun = this.kit.sun; if ( sun ) this.material.uniforms.uSunTint.value.copy( sun.color ).multiplyScalar( Math.min( 1.6, sun.intensity * 0.13 ) ); }
  // The sky as a light source. The sun's own disc is left out, because kit.sun already supplies that light.
  environment() {
    const { renderer } = this.kit, u = this.material.uniforms, tint = u.uSunTint.value.clone(), scene = new Scene(), home = this.mesh.parent, sun = this.kit.sun;
    if ( sun ) { sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); u.uSunDirW.value.setFromMatrixPosition( sun.matrixWorld ).sub( new Vector3().setFromMatrixPosition( sun.target.matrixWorld ) ).normalize(); }
    this.pmrem ??= new PMREMGenerator( renderer ); u.uSunTint.value.set( 0, 0, 0 ); scene.add( this.mesh ); const rt = this.pmrem.fromScene( scene, 0.02 ); u.uSunTint.value.copy( tint ); if ( home ) home.add( this.mesh ); else scene.remove( this.mesh );
    this.env?.dispose(); this.env = rt; return rt.texture;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.env?.dispose(); this.pmrem?.dispose(); this.kit.live.delete( this ); }
}
