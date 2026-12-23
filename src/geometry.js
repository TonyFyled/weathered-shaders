import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { makeRng } from './rng.js';
import { PART } from './metalParts.js';

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), color = new Color();

/**
 * Writes the per-vertex data read by materials made with `perVertex: true`, so parts of different kinds can be merged
 * into one mesh and drawn in one go.
 *
 * seed 0..1 · wear 0..1 (1 at edges that get knocked) · part or kind (see metalParts.js, MASONRY) · tint · weathering 0..1
 * flex: only for leaves, 0 at the root to 1 at the tip. Any of these can be a function of ( x, y, z ).
 */
export function tagGeometry( geometry, { seed = 0.5, wear = 0, part, kind = 0, joints = false, flex, tint = 0xffffff, weathering = 0.5 } = {} ) {
  const p = geometry.attributes.position, n = p.count, d = new Float32Array( n * 4 ), t = new Float32Array( n * 4 ), at = ( f, i ) => typeof f === 'function' ? f( p.getX( i ), p.getY( i ), p.getZ( i ) ) : f;
  for ( let i = 0; i < n; i ++ ) {
    d.set( [ at( seed, i ), at( wear, i ), part !== undefined ? PART[ part ] : kind, flex !== undefined ? at( flex, i ) : joints ? 1 : 0 ], i * 4 );
    color.set( at( tint, i ) ); t.set( [ color.r / 2, color.g / 2, color.b / 2, at( weathering, i ) ], i * 4 );
  }
  geometry.setAttribute( 'aData', new BufferAttribute( d, 4 ) ); geometry.setAttribute( 'aTint', new BufferAttribute( t, 4 ) ); return geometry;
}

// Collects vertices together with that same data
class Builder {
  constructor() { this.p = []; this.n = []; this.d = []; this.t = []; this.i = []; this.data = [ 0.5, 0, 0, 0 ]; this.rgb = [ 1, 1, 1 ]; }
  set( ...data ) { this.data = data; return this; }
  tint( ...rgb ) { this.rgb = rgb; return this; }
  v( x, y, z, nx, ny, nz, wear = this.data[ 1 ] ) { const l = Math.hypot( nx, ny, nz ) || 1; this.p.push( x, y, z ); this.n.push( nx / l, ny / l, nz / l ); this.d.push( this.data[ 0 ], wear, this.data[ 2 ], this.data[ 3 ] ); this.t.push( this.rgb[ 0 ] / 2, this.rgb[ 1 ] / 2, this.rgb[ 2 ] / 2, 0.5 ); return this.p.length / 3 - 1; }
  tri( a, b, c ) { this.i.push( a, b, c ); }
  // Wound to agree with the stored normal
  face( a, b, c ) { const at = ( o, k ) => o.fromArray( this.p, k * 3 ); at( _c, a ); at( _a, b ).sub( _c ); at( _b, c ).sub( _c ); _a.cross( _b ).dot( _b.fromArray( this.n, a * 3 ) ) >= 0 ? this.tri( a, b, c ) : this.tri( a, c, b ); }
  build() {
    const g = new BufferGeometry(); for ( const [ name, list, size ] of [ [ 'position', this.p, 3 ], [ 'normal', this.n, 3 ], [ 'aData', this.d, 4 ], [ 'aTint', this.t, 4 ] ] ) g.setAttribute( name, new BufferAttribute( new Float32Array( list ), size ) );
    g.setAttribute( 'uv', new BufferAttribute( new Float32Array( this.p.length / 3 * 2 ), 2 ) ); g.setIndex( this.i ); g.computeBoundingSphere(); return g;
  }
}

// Half-outline of an ivy leaf, one unit long; the shader draws ribs and veins to match it
const IVY = [ [ 0.03, - 0.02 ], [ 0.50, 0.04 ], [ 0.36, 0.30 ], [ 0.58, 0.53 ], [ 0.24, 0.62 ], [ 0.01, 1.0 ] ];

// One ivy leaf, 1 unit long, pointing up +Y and facing +Z. Scatter it with an InstancedMesh scaled to about 0.08.
export function ivyLeaf( fold = 0.35 ) {
  const g = new Builder(), h = ( x, y ) => - Math.abs( x ) * fold + 0.08 * Math.sin( y * 2.6 );
  const v = ( x, y, vein ) => g.set( 0.5, vein, 1, 0.35 + 0.65 * y ).v( x, y, h( x, y ), Math.sign( x ) * fold, 0.18, 1 );
  for ( const s of [ - 1, 1 ] ) {                    // two halves share the midrib, so the fold catches light on one side only
    const rib = [ 0, 0.5, 1 ].map( y => v( 1e-4 * s, y, 1 ) ), rim = IVY.map( ( [ x, y ] ) => v( x * s, y, 0 ) ), far = ( a, i ) => Math.abs( g.p[ rib[ a ] * 3 + 1 ] - g.p[ rim[ i ] * 3 + 1 ] ); let a = 0;
    for ( let i = 0; i < rim.length - 1; i ++ ) { while ( a < 2 && far( a + 1, i ) < far( a, i ) ) { g.face( rib[ a ], rib[ a + 1 ], rim[ i ] ); a ++; } g.face( rib[ a ], rim[ i ], rim[ i + 1 ] ); }
    while ( a < 2 ) { g.face( rib[ a ], rib[ a + 1 ], rim[ rim.length - 1 ] ); a ++; }
  }
  return g.build();
}

// A tuft of grass up to 1 unit high. dry: share of dead blades
export function grassTuft( { blades = 26, segments = 4, dry = 0.25, seed = 1 } = {} ) {
  const g = new Builder(), r = makeRng( seed );
  for ( let b = 0; b < blades; b ++ ) {
    const a = r() * 6.283, rad = r() * 0.07, h = r.range( 0.35, 1 ), lean = r.range( 0.12, 0.75 ) * h, w = r.range( 0.009, 0.019 ), dx = Math.cos( a ), dz = Math.sin( a ), ba = a + r.range( - 0.6, 0.6 ), bx = Math.cos( ba ), bz = Math.sin( ba ), sx = - bz, sz = bx;
    g.tint( ...( r() < dry ? [ 1.9 * r.range( 0.8, 1 ), 1.25, 0.95 ] : [ r.range( 0.85, 1.2 ), r.range( 0.9, 1.15 ), 0.8 ] ) ); const seedling = r(); let prev = null;
    for ( let i = 0; i <= segments; i ++ ) {
      const k = i / segments, y = h * k * ( 1 - 0.28 * k * lean / h ), o = lean * k * k, x = dx * rad + bx * o, z = dz * rad + bz * o, ww = w * ( 1 - k ** 1.6 ) + 0.0008, nx = - bx * 0.5 * k + bx * 0.2, nz = - bz * 0.5 * k + bz * 0.2; g.set( seedling, 0.2 + 0.4 * k, 0, k );
      const l = g.v( x - sx * ww, y, z - sz * ww, nx - sx * 0.4, 0.55, nz - sz * 0.4 ), q = g.v( x + sx * ww, y, z + sz * ww, nx + sx * 0.4, 0.55, nz + sz * 0.4 );
      if ( prev ) { g.tri( prev[ 0 ], prev[ 1 ], q ); g.tri( prev[ 0 ], q, l ); } prev = [ l, q ];
    }
  }
  return g.build();
}

// A pigeon-like bird, 0.66 units across, flying towards -Z. aData.w says how much each vertex beats.
export function birdGeometry() {
  const g = new Builder().set( 0.5, 0, 0, 0 ).tint( 0.10, 0.105, 0.12 ), S = 8, body = [ [ 0, - 0.17, 0.006 ], [ 0.004, - 0.14, 0.028 ], [ 0.012, - 0.10, 0.034 ], [ 0, - 0.05, 0.052 ], [ - 0.008, 0.02, 0.058 ], [ 0, 0.10, 0.034 ], [ 0.004, 0.15, 0.016 ] ];
  const ring = body.map( ( [ y, z, r ] ) => Array.from( { length: S }, ( _, s ) => { const a = s / S * Math.PI * 2, x = Math.cos( a ), q = Math.sin( a ); return g.v( x * r, y + q * r, z, x, q, 0 ); } ) );
  for ( let i = 0; i < 6; i ++ ) for ( let s = 0; s < S; s ++ ) { const t = ( s + 1 ) % S; g.face( ring[ i ][ s ], ring[ i ][ t ], ring[ i + 1 ][ t ] ); g.face( ring[ i ][ s ], ring[ i + 1 ][ t ], ring[ i + 1 ][ s ] ); }
  for ( const s of [ 1, - 1 ] ) {
    const c = g.tint( 0.13, 0.135, 0.15 ).set( 0.5, 0, 0, 0.4 ).v( s * 0.12, 0.012, 0, 0, 1, 0 ), v = [ [ 0.04, - 0.06 ], [ 0.17, - 0.095 ], [ 0.33, - 0.04 ], [ 0.31, 0.02 ], [ 0.17, 0.055 ], [ 0.04, 0.075 ] ].map( ( [ x, z ] ) => { x > 0.28 ? g.tint( 0.03, 0.03, 0.035 ) : g.tint( 0.13, 0.135, 0.15 ); return g.set( 0.5, 0, 0, x / 0.33 ).v( s * x, 0.012, z, 0, 1, 0 ); } );
    for ( let i = 0; i < 6; i ++ ) g.face( c, v[ i ], v[ ( i + 1 ) % 6 ] );
  }
  const q = g.tint( 0.07, 0.072, 0.08 ).set( 0.5, 0, 0, 0 ), tail = [ [ - 0.02, 0.13 ], [ - 0.06, 0.25 ], [ 0.06, 0.25 ], [ 0.02, 0.13 ] ].map( ( [ x, z ] ) => q.v( x, 0.004, z, 0, 1, 0 ) ); g.face( tail[ 0 ], tail[ 1 ], tail[ 2 ] ); g.face( tail[ 0 ], tail[ 2 ], tail[ 3 ] );
  return g.build();
}
