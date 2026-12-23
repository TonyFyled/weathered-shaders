import { BoxGeometry, CylinderGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { grassTuft, ivyLeaf, JointMap } from 'weathered-shaders';

const add = ( parent, geometry, material, x = 0, y = 0, z = 0, ry = 0 ) => { const m = new Mesh( geometry, material ); m.position.set( x, y, z ); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add( m ); return m; };
const Y = new Vector3( 0, 1, 0 ), random = seed => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };

// A slab floor of bumpy geometry, for gravel and uneven ground
function ground( w, d, n, height ) { const g = new PlaneGeometry( w, d, n, n ).rotateX( - Math.PI / 2 ), p = g.attributes.position; for ( let i = 0; i < p.count; i ++ ) p.setY( i, height( p.getX( i ), p.getZ( i ) ) ); g.computeVertexNormals(); return g; }

const floor = ( kit, g ) => add( g, new PlaneGeometry( 70, 70 ).rotateX( - Math.PI / 2 ), kit.paving() );

function panel( kit, g, paint, options = {} ) {
  const W = 2.4, H = 1.5, joints = new JointMap( W, H ).seam( 0, 0.52, W, 0.52 ).rivets( 0.09, 0.47, W - 0.09, 0.47, 17 ).rivets( 0.09, 0.57, W - 0.09, 0.57, 17 ).rivets( 0.09, H - 0.08, W - 0.09, H - 0.08, 17 ).rivets( 0.09, 0.08, W - 0.09, 0.08, 17 ).rubbed( 1.9, 0.95, 0.16 );
  const plate = add( g, new BoxGeometry( W, H, 0.05 ), kit.metal( { part: 'bodyLower', paint, joints, weathering: 0.6, ...options } ), 0, H / 2 + 0.12, 0 );
  const heads = new InstancedMesh( new SphereGeometry( 0.014, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2 ).rotateX( Math.PI / 2 ).scale( 1, 1, 0.7 ), kit.metal( { part: 'bodyLower', paint, weathering: 0.75, size: 0.3 } ), 17 * 4 ), m = new Matrix4();
  [ 0.47, 0.57, H - 0.08, 0.08 ].forEach( ( y, r ) => { for ( let i = 0; i < 17; i ++ ) heads.setMatrixAt( r * 17 + i, m.makeTranslation( - W / 2 + 0.09 + ( W - 0.18 ) * i / 16, y - H / 2, 0.025 ) ); } ); heads.castShadow = heads.receiveShadow = true; plate.add( heads );
  return plate;
}

export const EXHIBITS = {

  metal: { name: 'Rust and metal', eye: [ 2.3, 1.35, 3.0 ], look: [ 0.15, 0.72, 0 ], code: `const joints = new JointMap( 2.4, 1.5 ).seam( 0, 0.52, 2.4, 0.52 ).rivets( 0.1, 0.47, 2.3, 0.47, 17 );
new Mesh( panel, kit.metal( { part: 'bodyLower', paint: '#4d5f50', joints } ) );
new Mesh( pipe, kit.metal( { part: 'column', paint: '#7a2a1c', rustCoverage: 0.6 } ) );`,
    build( kit, g ) {
      floor( kit, g ); panel( kit, g, '#4d5f50' );
      add( g, new CylinderGeometry( 0.13, 0.13, 2.1, 48, 1 ), kit.metal( { part: 'column', paint: '#7a2a1c', rustCoverage: 0.6, seed: 0.2 } ), - 1.62, 1.05, 0.25 );
      const wheel = add( g, new TorusGeometry( 0.32, 0.035, 20, 64 ), kit.metal( { part: 'handled', paint: '#8d2618', cover: 0.5, seed: 0.7 } ), 1.55, 0.95, 0.35, - 0.5 ); for ( let i = 0; i < 5; i ++ ) { const s = add( wheel, new CylinderGeometry( 0.018, 0.022, 0.31, 16 ).translate( 0, 0.155, 0 ), wheel.material ); s.rotation.z = i / 5 * Math.PI * 2; } add( wheel, new CylinderGeometry( 0.06, 0.06, 0.09, 32 ).rotateX( Math.PI / 2 ), wheel.material ); add( g, new CylinderGeometry( 0.045, 0.06, 0.95, 24 ), kit.metal( { part: 'casting' } ), 1.55, 0.47, 0.27 );
      add( g, new SphereGeometry( 0.19, 64, 40 ), kit.metal( { part: 'casting', seed: 0.9 } ), 0.72, 0.19, 0.85 );
      add( g, new BoxGeometry( 1.3, 0.07, 0.07 ), kit.metal( { part: 'rail' } ), - 0.35, 0.035, 0.85, 0.25 );
      return t => { wheel.rotation.z = t * 0.25; };                 // the pattern stays fixed to a turning object
    } },

  flakes: { name: 'Peeling paint', eye: [ - 0.42, 1.12, 0.58 ], look: [ - 0.12, 0.98, 0 ], code: `const door = new Mesh( geometry, kit.metal( { part: 'bodyLower', paint: '#4d5f50', peeling: 0.9 } ) );
kit.paintFlakes( door, { density: 1400 } );      // curled flakes, real geometry`,
    build( kit, g ) { floor( kit, g ); const plate = panel( kit, g, '#7d8f86', { peeling: 0.9, cracks: 0.8, seed: 0.31 } ); kit.paintFlakes( plate, { density: 1400, filter: ( p, n ) => n.z > 0.5 } ); } },

  paving: { name: 'Wet paving and puddles', eye: [ 2.1, 1.15, 3.1 ], look: [ - 0.1, 0.2, 0 ], code: `await kit.loadTextures( 'textures' );
const floor = new Mesh( plane, kit.paving( { slab: [ 1.15, 0.78 ] } ) );
scene.add( kit.puddle( { level: 0.004, size: [ 3.4, 2.6 ] } ).mesh );`,
    build( kit, g ) {
      floor( kit, g ); kit.set( { wetness: 0.8 } ); g.add( kit.puddle( { level: 0.004, size: [ 3.8, 3 ], center: [ 0.2, 0.7 ], depth: 0.03 } ).mesh );
      for ( const [ x, z, s ] of [ [ - 1.1, - 0.9, 0.1 ], [ 0.6, - 1.3, 0.6 ] ] ) { add( g, new CylinderGeometry( 0.14, 0.16, 2.6, 48 ), kit.metal( { part: 'column', paint: '#35503f', seed: s } ), x, 1.42, z ); add( g, new CylinderGeometry( 0.24, 0.28, 0.14, 48 ), kit.metal( { part: 'column', paint: '#35503f', seed: s + 0.1, weathering: 0.8 } ), x, 0.07, z ); }
      add( g, new BoxGeometry( 1.0, 0.45, 0.45 ), kit.masonry( { kind: 'brick', seed: 0.3 } ), 1.5, 0.225, - 0.5, 0.5 );
    } },

  masonry: { name: 'Plaster, brick, stone, timber', eye: [ 0.9, 1.4, 5.3 ], look: [ 0, 1.0, 0 ], code: `new Mesh( wall, kit.masonry( { kind: 'plaster' } ) );
new Mesh( wall, kit.masonry( { kind: 'brick', decay: 0.8 } ) );   // also stone, timber, boards, leather, plain, brass`,
    build( kit, g ) { floor( kit, g ); [ [ 'plaster', 0xffffff ], [ 'brick', 0xffffff ], [ 'stone', 0xffffff ], [ 'timber', 0xffffff ] ].forEach( ( [ kind, tint ], i ) => add( g, new BoxGeometry( 1.25, 2.1, 0.3 ), kit.masonry( { kind, tint, seed: 0.17 + i * 0.21, decay: 0.7 } ), - 2.1 + i * 1.4, 1.05, i % 2 ? - 0.12 : 0 ) ); } },

  gravel: { name: 'Gravel', eye: [ 1.75, 0.62, 1.5 ], look: [ 0.55, 0.08, - 0.3 ], code: `new Mesh( unevenGround, kit.gravel() );`,
    build( kit, g ) { add( g, ground( 24, 24, 320, ( x, z ) => 0.05 * Math.sin( x * 1.3 ) * Math.cos( z * 1.1 ) + 0.02 * Math.sin( x * 5.1 + z * 3.7 ) ), kit.gravel() ); for ( const x of [ - 0.72, 0.72 ] ) { add( g, new BoxGeometry( 0.07, 0.1, 24 ), kit.metal( { part: 'rail', seed: 0.4 + x * 0.3 } ), x, 0.21, 0 ); add( g, new BoxGeometry( 0.15, 0.02, 24 ), kit.metal( { part: 'rail', seed: 0.5 } ), x, 0.155, 0 ); } for ( let i = - 17; i < 18; i ++ ) add( g, new BoxGeometry( 2.3, 0.14, 0.24 ), kit.masonry( { kind: 'timber', seed: Math.abs( i * 0.137 ) % 1, tint: 0x9a8a78 } ), 0, 0.075, i * 0.68 ); } },

  glass: { name: 'Grimy glass', eye: [ 0.9, 1.35, 3.1 ], look: [ 0, 1.15, 0 ], code: `const pane = new Mesh( plane, kit.glass( { dirt: 0.5, damage: 0.6, aspect: 1.3 } ) );
pane.customDepthMaterial = kit.glassShadow( { dirt: 0.5, damage: 0.6, aspect: 1.3 } );   // grime dims its shadow`,
    build( kit, g ) {
      floor( kit, g ); const r = random( 14 ), frame = kit.metal( { part: 'truss', paint: '#22251f' } ), W = 0.62, H = 0.8;
      for ( let y = 0; y < 2; y ++ ) for ( let x = 0; x < 4; x ++ ) { const o = { seed: r(), dirt: [ 0.15, 0.6, 0.35, 0.85 ][ ( x + y * 2 ) % 4 ], damage: [ 0, 0.3, 0.72, 0, 0.55, 0, 0.2, 0 ][ y * 4 + x ], aspect: H / W }, m = add( g, new PlaneGeometry( W, H ), kit.glass( o ), ( x - 1.5 ) * W, 0.72 + y * H, 0 ); m.customDepthMaterial = kit.glassShadow( o ); m.renderOrder = 3; }
      for ( let x = 0; x < 5; x ++ ) add( g, new BoxGeometry( 0.035, H * 2 + 0.3, 0.05 ), frame, ( x - 2 ) * W, 1.12, 0 ); for ( let y = 0; y < 3; y ++ ) add( g, new BoxGeometry( W * 4 + 0.035, 0.035, 0.05 ), frame, 0, 0.32 + y * H, 0 );
      add( g, new BoxGeometry( 0.5, 0.9, 0.5 ), kit.masonry( { kind: 'brick' } ), - 0.5, 0.45, - 1.3, 0.4 ); add( g, new CylinderGeometry( 0.1, 0.1, 2.4, 32 ), kit.metal( { part: 'column', paint: '#7a2a1c' } ), 0.7, 1.2, - 1.1 );
    } },

  leaves: { name: 'Ivy and grass in wind', eye: [ 0.75, 0.95, 1.75 ], look: [ 0, 0.62, 0 ], code: `const ivy = new InstancedMesh( ivyLeaf(), kit.leaf(), 1500 );
const grass = new InstancedMesh( grassTuft(), kit.leaf(), 90 );
kit.set( { windStrength: 1 } ).setWind( 37 );`,
    build( kit, g ) {
      floor( kit, g ); add( g, new BoxGeometry( 3.4, 2.2, 0.3 ), kit.masonry( { kind: 'brick', decay: 0.8 } ), 0, 1.1, - 0.3 );
      const r = random( 7 ), leaf = kit.leaf( { tint: '#bfc9a4' } ), M = new Matrix4(), q = new Quaternion(), e = new Quaternion(), p = new Vector3(), s = new Vector3(), Z = new Vector3( 0, 0, 1 ), X = new Vector3( 1, 0, 0 ), ivy = new InstancedMesh( ivyLeaf(), leaf, 1500 );
      for ( let i = 0; i < 1500; i ++ ) { const y = r() ** 1.5 * 1.7, x = ( r() - 0.5 ) * 2 * ( 1.5 - y * 0.55 ) * ( 0.4 + 0.6 * r() ) + 0.12 * Math.sin( y * 9 ); q.setFromAxisAngle( Z, Math.PI + ( r() - 0.5 ) * 2.4 ).premultiply( e.setFromAxisAngle( X, - 0.25 - r() * 0.6 ) ); ivy.setMatrixAt( i, M.compose( p.set( x, y + 0.05, - 0.13 + r() * 0.09 ), q, s.setScalar( 0.05 + r() * 0.06 ) ) ); }
      const grass = new InstancedMesh( grassTuft(), leaf, 90 ); for ( let i = 0; i < 90; i ++ ) grass.setMatrixAt( i, M.compose( p.set( ( r() - 0.5 ) * 3.2, 0, - 0.08 + r() ** 2 * 0.8 ), q.setFromAxisAngle( Y, r() * 6.28 ), s.setScalar( 0.18 + r() * 0.32 ) ) );
      for ( const m of [ ivy, grass ] ) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add( m ); } kit.set( { windStrength: 1 } );
    } },

  sky: { name: 'Sky and birds', eye: [ 0, 1.6, 9 ], look: [ 0.6, 4.6, 0 ], sun: [ 6, 7, - 12 ], code: `const sky = kit.sky( { cloud: 0.75 } );
scene.add( sky.mesh, kit.birds( { count: 14 } ).mesh );
scene.environment = sky.environment();      // the sky lights the scene`,
    build( kit, g ) { floor( kit, g ); g.add( kit.birds( { count: 14, center: [ 0, 5.4, - 1 ], spread: [ 2.5, 1, 2 ], radius: [ 1, 3 ], size: 1.6 } ).mesh ); for ( const x of [ - 3, - 1, 1, 3 ] ) { add( g, new CylinderGeometry( 0.12, 0.15, 4, 32 ), kit.metal( { part: 'column', paint: '#35503f', seed: x * 0.1 + 0.5 } ), x, 2, - 2 ); } add( g, new BoxGeometry( 7, 0.3, 0.14 ), kit.metal( { part: 'truss', paint: '#35503f' } ), 0, 4.1, - 2 ); } },

  dust: { name: 'Dust in sunlight', eye: [ 0.3, 1.5, 3.4 ], look: [ - 0.1, 1.3, - 1 ], sun: [ 3, 4.4, - 5 ], dark: true, code: `renderer.shadowMap.type = PCFShadowMap;      // dust reads the sun's shadow map
scene.add( kit.dust( { count: 14000, density: 3 } ).points );`,
    build( kit, g ) {
      floor( kit, g ); const wall = kit.masonry( { kind: 'plaster', decay: 0.7 } ); for ( const [ w, h, x, y ] of [ [ 2.4, 4, - 2.3, 2 ], [ 2.4, 4, 2.3, 2 ], [ 2.2, 0.8, 0, 0.4 ], [ 2.2, 0.9, 0, 3.55 ], [ 0.12, 2.4, 0, 1.95 ] ] ) add( g, new BoxGeometry( w, h, 0.3 ), wall, x, y, - 2 );
      add( g, new BoxGeometry( 0.3, 4, 7 ), wall, - 3.4, 2, 1.3 ); add( g, new BoxGeometry( 0.3, 4, 7 ), wall, 3.4, 2, 1.3 ); add( g, new BoxGeometry( 7.2, 0.3, 7 ), wall, 0, 4.1, 1.3 ); add( g, new BoxGeometry( 7.2, 4, 0.3 ), wall, 0, 2, 4.9 );
      g.add( kit.dust( { count: 14000, density: 3, size: 0.008, box: [ 8, 5, 8 ] } ).points );
    } }
};
