import { DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { wingsVert } from './glsl.js';
import { birdGeometry } from './geometry.js';
import { makeRng } from './rng.js';

const _m = new Matrix4(), _p = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3();

/**
 * Birds circling on their own loops, wings beating in the vertex shader. Add `flock.mesh` to the scene.
 * center, spread: where the middles of the loops lie · radius: [ smallest, largest ] loop · size: 1 is a pigeon
 */
export class Flock {
  constructor( kit, { count = 11, center = [ 0, 8, 0 ], spread = [ 6, 2, 6 ], radius = [ 2, 5 ], size = 1, seed = 15 } = {} ) {
    this.kit = kit; this.size = size; this.time = 0; const r = makeRng( seed ), U = kit.uniforms;
    this.birds = Array.from( { length: count }, () => ( { c: center.map( ( v, i ) => v + r.range( - 1, 1 ) * spread[ i ] ), a: r.range( ...radius ), b: r.range( ...radius ), s: r.range( 0.20, 0.33 ) * r.sign(), p: r() * 6.28, h: r.range( 0.4, 1.4 ) } ) );
    const flap = new Float32Array( count * 2 ); for ( let i = 0; i < count; i ++ ) flap.set( [ r.range( 13, 19 ), r() * 6 ], i * 2 );
    this.material = new MeshStandardMaterial( { roughness: 0.95, side: DoubleSide } ); this.material.name = 'weathered birds';
    this.material.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uEffects = U.uEffects;
      sh.vertexShader = sh.vertexShader.replace( '#include <common>', '#include <common>\n' + wingsVert ).replace( '#include <beginnormal_vertex>', 'vec3 objectNormal = beatNormal( normal, position );' ).replace( '#include <begin_vertex>', 'vec3 transformed = beat( position ); vFeather = aTint.rgb * 2.0;' );
      sh.fragmentShader = sh.fragmentShader.replace( '#include <common>', '#include <common>\nvarying vec3 vFeather; uniform float uEffects;' ).replace( '#include <map_fragment>', 'diffuseColor.rgb *= vFeather * 0.42;' )
        .replace( '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.0 - uEffects;' );      // tells CameraEffects not to blend them with earlier frames
    };
    this.material.customProgramCacheKey = () => 'weathered-birds';
    const g = birdGeometry(); g.setAttribute( 'aFlap', new InstancedBufferAttribute( flap, 2 ) ); this.mesh = new InstancedMesh( g, this.material, count ); this.mesh.frustumCulled = false; this.mesh.name = 'birds'; this.update( 0 );
  }
  update( delta ) {
    const t = this.time += delta, at = ( o, b, q ) => o.set( b.c[ 0 ] + Math.cos( q ) * b.a, b.c[ 1 ] + Math.sin( q * 1.7 + b.p ) * b.h, b.c[ 2 ] + Math.sin( q ) * b.b );
    this.birds.forEach( ( b, i ) => {
      const a = t * b.s + b.p; at( _p, b, a ); at( _x, b, a + 0.02 * Math.sign( b.s ) ); _z.copy( _p ).sub( _x ).normalize();
      _y.set( - Math.cos( a ) * 0.35, 1, - Math.sin( a ) * 0.2 ).normalize(); _x.crossVectors( _y, _z ).normalize(); _y.crossVectors( _z, _x );
      this.mesh.setMatrixAt( i, _m.makeBasis( _x, _y, _z ).scale( _x.setScalar( this.size ) ).setPosition( _p ) );
    } ); this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.material.dispose(); this.kit.live.delete( this ); }
}
