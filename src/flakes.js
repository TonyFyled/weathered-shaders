import { BufferAttribute, BufferGeometry, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, Points, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';
import { common } from './glsl.js';
import { makeRng } from './rng.js';
import { metalLibrary, patch } from './surfaces.js';

const WIDE = 256, CELL = 2.2;
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _e = new Vector3(), _n = new Vector3(), _p = new Vector3();

/**
 * Curled paint flakes as real geometry, for a mesh with a kit.metal() material.
 *
 * Candidate spots are scattered over the mesh. A small render pass runs the metal shader's own paint field at each of
 * them and notes how far away the nearest break is, and in which direction. The flake's vertex shader reads that back:
 * spots close to a break grow a flake hinged on the sound paint, all others collapse to nothing. Because it is the same
 * field, flakes follow the edges when the paint settings change.
 *
 * density: candidates per square metre · reach: metres at which flakes appear · filter( point, normal ): where they may grow
 */
export class PaintFlakes {

  constructor( kit, mesh, { density = 260, reach = 6, seed = 4711, filter = () => true } = {} ) {
    const source = mesh.material; if ( source.surface !== 'metal' ) throw new Error( 'weathered-shaders: paint flakes need a mesh with a kit.metal() material' );
    if ( Math.abs( mesh.scale.x - 1 ) + Math.abs( mesh.scale.y - 1 ) + Math.abs( mesh.scale.z - 1 ) > 1e-3 ) console.warn( 'weathered-shaders: scale the geometry rather than the mesh, or the flakes will be stretched' );
    this.kit = kit; this.mesh = mesh; this.source = source; this.reach = reach; this.patches = []; this.scene = new Scene(); this.seen = '';
    const r = makeRng( seed ), sheet = new BufferGeometry(), grid = [], ix = [], NX = 4, NY = 5;
    for ( let j = 0; j <= NY; j ++ ) for ( let i = 0; i <= NX; i ++ ) grid.push( i / NX - 0.5, j / NY, 0 );
    for ( let j = 0; j < NY; j ++ ) for ( let i = 0; i < NX; i ++ ) { const a = j * ( NX + 1 ) + i, c = a + NX + 1; ix.push( a, c, a + 1, a + 1, c, c + 1 ); }
    sheet.setAttribute( 'position', new BufferAttribute( new Float32Array( grid ), 3 ) ); sheet.setAttribute( 'normal', new BufferAttribute( new Float32Array( grid.length ), 3 ) ); sheet.setIndex( ix );

    const uniforms = { ...kit.uniforms, ...source.own, tFlakes: { value: null }, uRows: { value: 1 } };
    const mat = this.material = new MeshStandardMaterial( { side: DoubleSide } ); mat.name = 'weathered paint flakes';
    const probe = this.probe = new ShaderMaterial( { uniforms, blending: NoBlending, depthTest: false, depthWrite: false, defines: { FLAKE_PASS: '', METAL_DETAIL: 1 },
      vertexShader: `attribute vec3 iPos, iNrm; attribute vec4 iRnd; attribute vec2 iUv;
        varying vec3 vWPos, vWNrm, vTint; varying vec4 vData; varying float vBias; varying vec2 vJoint; uniform float uRows, uBias; uniform vec4 uObject; uniform vec3 uTint;
        #ifdef WS_PER_VERTEX
          attribute vec4 aData, aTint;
        #endif
        #ifdef WS_OBJECT_SPACE
          flat varying vec3 vCamS; flat varying mat3 vFrame;
        #endif
        void main() {
          #ifdef WS_OBJECT_SPACE
            vWPos = iPos; vWNrm = iNrm; vCamS = vec3( 0.0 ); vFrame = mat3( 1.0 );
          #else
            vWPos = ( modelMatrix * vec4( iPos, 1.0 ) ).xyz; vWNrm = mat3( modelMatrix ) * iNrm;
          #endif
          #ifdef WS_PER_VERTEX
            vData = aData; vTint = aTint.rgb * 2.0 * uTint; vBias = aTint.a;
          #else
            vData = uObject; vTint = uTint; vBias = uBias;
          #endif
          vJoint = iUv; float id = floor( iRnd.w + 0.5 ), y = floor( id / ${ WIDE }.0 ); gl_PointSize = 1.0; gl_Position = vec4( ( vec2( id - y * ${ WIDE }.0, y ) + 0.5 ) / vec2( ${ WIDE }.0, uRows ) * 2.0 - 1.0, 0.0, 1.0 ); }`,
      fragmentShader: `${ common }\n${ metalLibrary }\nvoid main() { gl_FragColor = vec4( metal( vWPos, normalize( vWNrm ), vData, vBias, vTint ).albedo, 1.0 ); }` } );
    for ( const m of [ mat, probe ] ) for ( const d of [ 'WS_OBJECT_SPACE', 'WS_PER_VERTEX' ] ) if ( d in source.defines ) m.defines[ d ] = '';
    mat.defines.METAL_DETAIL = 1; mat.defines.METAL_FLAKE = ''; patch( mat, 'flake', uniforms );

    // Scatter candidates over the mesh, in cells that can be hidden separately
    const geo = mesh.geometry, at = geo.attributes, index = geo.index, count = index ? index.count : at.position.count, id = k => index ? index.getX( k ) : k, bins = new Map(); let total = 0;
    const lists = { iPos: at.position, iNrm: at.normal, iUv: at.uv, ...( source.perVertex ? { aData: at.aData, aTint: at.aTint } : {} ) };
    const mix = ( a, i, j, k, u, v, w ) => { const o = []; for ( let q = 0; q < a.itemSize; q ++ ) o.push( a.getComponent( i, q ) * u + a.getComponent( j, q ) * v + a.getComponent( k, q ) * w ); return o; };
    for ( let t = 0; t < count; t += 3 ) {
      const i = id( t ), j = id( t + 1 ), k = id( t + 2 ); _a.fromBufferAttribute( at.position, i ); _b.fromBufferAttribute( at.position, j ); _c.fromBufferAttribute( at.position, k );
      const want = _e.subVectors( _b, _a ).cross( _n.subVectors( _c, _a ) ).length() / 2 * density;
      for ( let q = Math.floor( want ) + ( r() < want % 1 ? 1 : 0 ); q > 0; q -- ) {
        let u = r(), v = r(); if ( u + v > 1 ) { u = 1 - u; v = 1 - v; } const w = 1 - u - v; _p.set( ...mix( at.position, i, j, k, u, v, w ) ); _n.set( ...mix( at.normal, i, j, k, u, v, w ).slice( 0, 3 ) ).normalize(); if ( ! filter( _p, _n ) ) continue;
        const key = [ _p.x, _p.y, _p.z ].map( x => Math.floor( x / CELL ) ).join(); if ( ! bins.has( key ) ) bins.set( key, { iRnd: [], ...Object.fromEntries( Object.keys( lists ).map( n => [ n, [] ] ) ) } ); const o = bins.get( key );
        for ( const [ name, a ] of Object.entries( lists ) ) o[ name ].push( ...( name === 'iPos' ? _p.toArray() : name === 'iNrm' ? _n.toArray() : a ? mix( a, i, j, k, u, v, w ) : [ 0, 0 ] ) );
        o.iRnd.push( r(), r(), r(), total ++ );
      }
    }
    const size = { iPos: 3, iNrm: 3, iUv: 2, iRnd: 4, aData: 4, aTint: 4 };
    for ( const o of bins.values() ) {
      const g = new InstancedBufferGeometry(), pts = new BufferGeometry(); g.index = sheet.index; g.attributes.position = sheet.attributes.position; g.attributes.normal = sheet.attributes.normal; g.instanceCount = o.iRnd.length / 4;
      for ( const [ name, list ] of Object.entries( o ) ) { const data = new Float32Array( list ); g.setAttribute( name, new InstancedBufferAttribute( data, size[ name ] ) ); pts.setAttribute( name, new BufferAttribute( data, size[ name ] ) ); }
      pts.setAttribute( 'position', pts.attributes.iPos ); pts.computeBoundingSphere(); g.boundingSphere = pts.boundingSphere.clone(); g.boundingSphere.radius += 0.06;
      const m = new Mesh( g, mat ); m.receiveShadow = true; m.name = 'paint flakes'; m.userData.noReflect = true; mesh.add( m ); this.patches.push( m );
      const p = new Points( pts, probe ); p.frustumCulled = false; p.matrixAutoUpdate = false; this.scene.add( p );
    }
    this.count = total; const rows = uniforms.uRows.value = Math.max( 1, Math.ceil( total / WIDE ) );
    this.map = new WebGLRenderTarget( WIDE, rows, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } ); uniforms.tFlakes.value = this.map.texture;
  }

  update( delta, camera ) {
    const { renderer, settings } = this.kit, m = this.mesh; m.updateWorldMatrix( true, false );
    // Measured again only when a setting has changed (or, for world patterns, when the mesh has moved)
    const now = [ settings.revision, this.source.revision, 'WS_OBJECT_SPACE' in this.source.defines ? '' : m.matrixWorld.elements.join() ].join( '/' );
    if ( now !== this.seen ) { this.seen = now; for ( const p of this.scene.children ) { p.matrix.copy( m.matrixWorld ); p.matrixWorldNeedsUpdate = true; } const t = renderer.getRenderTarget(); renderer.setRenderTarget( this.map ); renderer.render( this.scene, camera ); renderer.setRenderTarget( t ); }
    for ( const p of this.patches ) p.visible = _p.copy( p.geometry.boundingSphere.center ).applyMatrix4( m.matrixWorld ).distanceTo( _a.setFromMatrixPosition( camera.matrixWorld ) ) - p.geometry.boundingSphere.radius < this.reach;
  }

  dispose() { for ( const p of this.patches ) { p.removeFromParent(); p.geometry.dispose(); } for ( const p of this.scene.children ) p.geometry.dispose(); this.map.dispose(); this.material.dispose(); this.probe.dispose(); this.kit.live.delete( this ); }
}
