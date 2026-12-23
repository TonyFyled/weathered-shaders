import { Color } from 'three';

// name: [ uniform, component, default ]. Every one can be set for everything with kit.set(), or for one material.
const TABLE = {
  // Rust
  rustCoverage: [ 'uCorrosionA', 'x', 0.75 ], rustVariation: [ 'uCorrosionA', 'y', 0.6 ], corrosionDepth: [ 'uCorrosionA', 'z', 0.65 ], rustScale: [ 'uCorrosionA', 'w', 1 ],
  oxidation: [ 'uCorrosionB', 'x', 0.5 ], pitting: [ 'uCorrosionB', 'y', 0.6 ], rustColor: [ 'uRustTint', 'color', '#ffffff' ],
  // Paint
  paintCoverage: [ 'uCorrosionB', 'z', 0.45 ], paintFading: [ 'uCorrosionB', 'w', 0.5 ], peeling: [ 'uPaintK', 'x', 0.6 ], cracks: [ 'uPaintK', 'y', 0.5 ],
  // Bare metal and relief
  exposedMetal: [ 'uPaintK', 'z', 0.35 ], metalRoughness: [ 'uPaintK', 'w', 0.85 ], microDetail: [ 'uSurfaceK', 'x', 0.8 ], scratches: [ 'uSurfaceK', 'y', 0.5 ], dents: [ 'uSurfaceK', 'z', 0.5 ], normalStrength: [ 'uSurfaceK', 'w', 1 ],
  // Weather on metal
  metalWetness: [ 'uExposure', 'x', 0.3 ], waterStreaks: [ 'uExposure', 'y', 0.6 ], dirt: [ 'uExposure', 'z', 0.5 ], moisture: [ 'uExposure', 'w', 0.5 ],
  // Walls, ground, water, glass, plants
  decay: [ 'uDecay', null, 0.55 ], wetness: [ 'uWetness', null, 0.55 ], reflection: [ 'uReflectStrength', null, 1 ], ripples: [ 'uRipple', null, 0.35 ],
  glassDirt: [ 'uGlassDirt', null, 1 ], silt: [ 'uSilt', null, 0 ], windStrength: [ 'uWindStrength', null, 0.6 ]
};
export const DEFAULTS = Object.fromEntries( Object.entries( TABLE ).map( ( [ k, v ] ) => [ k, v[ 2 ] ] ) );
const KEYS = Object.keys( TABLE ), SHARED = [ 'uReflectStrength', 'uRipple', 'uWindStrength' ], color = new Color();

function write( uniforms, values ) {
  for ( const [ key, value ] of Object.entries( values ) ) {
    const [ name, part ] = TABLE[ key ], u = uniforms[ name ]; if ( ! u ) continue;
    if ( part === 'color' ) { color.set( value ); u.value.set( color.r, color.g, color.b ); } else if ( part ) u.value[ part ] = value; else u.value = value;
  }
}

// Shared values, plus the materials that override some of them
export class Settings {
  constructor( uniforms ) { this.uniforms = uniforms; this.values = { ...DEFAULTS }; this.owners = new Set(); this.revision = 0; write( uniforms, this.values ); }
  set( values ) {
    for ( const k of Object.keys( values ) ) if ( ! TABLE[ k ] ) throw new Error( `weathered-shaders: no setting called "${ k }". Choose from ${ KEYS.join( ', ' ) }.` );
    Object.assign( this.values, values ); write( this.uniforms, values ); for ( const o of this.owners ) write( o.uniforms, { ...this.values, ...o.overrides } ); this.revision ++;
  }
  own( target ) {
    for ( const [ name ] of Object.values( TABLE ) ) if ( ! SHARED.includes( name ) && ! target[ name ] ) { const v = this.uniforms[ name ].value; target[ name ] = { value: v.clone ? v.clone() : v }; }
    const owner = { uniforms: target, overrides: {}, keys: KEYS, set: v => { Object.assign( owner.overrides, v ); write( target, v ); }, release: () => this.owners.delete( owner ) };
    this.owners.add( owner ); return owner;
  }
}
