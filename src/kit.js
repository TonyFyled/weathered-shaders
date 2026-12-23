import { Color, Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { bakeMetalNoise } from './metalNoise.js';
import { METAL_PARTS, PART, partTable, writePart } from './metalParts.js';
import { loadAtlas, makeNoise3D } from './textures.js';
import { Settings } from './settings.js';
import { glassMaterial, glassShadowMaterial, WeatheredMaterial } from './surfaces.js';
import { PaintFlakes } from './flakes.js';
import { Puddle } from './water.js';
import { Sky } from './sky.js';
import { Dust } from './dust.js';
import { Flock } from './birds.js';

const _a = new Vector3(), _b = new Vector3();

/**
 * Everything the shaders share: noise, textures, the sun, the weather. Make one per renderer.
 *
 *   const kit = new WeatheredKit( renderer, { sun: directionalLight } );
 *   const door = new Mesh( geometry, kit.metal( { part: 'column', paint: '#5b6b52' } ) );
 *   // every frame, before rendering:
 *   kit.update( delta, camera, scene );
 */
export class WeatheredKit {

  constructor( renderer, { sun = null, skyColor = '#e6edf2', skyStrength = 1.5, windDirection = 37, ...settings } = {} ) {
    this.renderer = renderer; this.sun = sun; this.live = new Set();
    const v4 = () => ( { value: new Vector4() } );
    this.uniforms = {
      tAtlasA: { value: null }, tAtlasN: { value: null }, tNoise: { value: makeNoise3D() }, tRelief: { value: null }, tPits: { value: null }, tCells: { value: null },
      uTime: { value: 0 }, uFrame: { value: 0 }, uMirror: { value: 0 }, uEffects: { value: 0 }, uSunDirW: { value: new Vector3( 0, 1, 0 ) }, uSunCol: { value: new Color( 0, 0, 0 ) }, uSkyGlow: { value: new Color() },
      uPart: { value: partTable() }, uRustTint: { value: new Vector3( 1, 1, 1 ) }, uCorrosionA: v4(), uCorrosionB: v4(), uPaintK: v4(), uSurfaceK: v4(), uExposure: v4(),
      uDecay: { value: 0 }, uWetness: { value: 0 }, uWaterY: { value: - 1e3 }, uSlab: { value: new Vector2( 1.15, 0.78 ) }, uReflectStrength: { value: 1 }, uReflectOn: { value: 0 }, tReflect: { value: null }, uReflectMatrix: { value: new Matrix4() }, uRipple: { value: 0 },
      uGlassDirt: { value: 1 }, uSilt: { value: 0 }, uWindDir: { value: new Vector2() }, uWindStrength: { value: 0 }
    };
    this.settings = new Settings( this.uniforms ); this.set( settings ); this.setWind( windDirection ); this.setSky( skyColor, skyStrength );
  }

  // ---- Settings
  set( values ) { this.settings.set( values ); return this; }                                                       // names and defaults are in settings.js
  setWind( degrees ) { const a = degrees * Math.PI / 180; this.uniforms.uWindDir.value.set( Math.cos( a ), Math.sin( a ) ); return this; }
  setSky( color, strength = 1.5 ) { this.uniforms.uSkyGlow.value.set( color ).multiplyScalar( strength ); return this; }     // skylight seen in glass, puddles and dust
  setPart( name, values ) { writePart( this.uniforms.uPart.value, PART[ name ], Object.assign( METAL_PARTS[ name ], values ) ); this.settings.revision ++; return this; }

  // Photo-scanned layers for paving, masonry and gravel. The other shaders need no files.
  async loadTextures( folder = 'textures', { size = 1024 } = {} ) { const { albedo, normal } = await loadAtlas( this.renderer, folder, size ); this.uniforms.tAtlasA.value = albedo; this.uniforms.tAtlasN.value = normal; return this; }
  textured( what ) { if ( ! this.uniforms.tAtlasA.value ) console.warn( `weathered-shaders: ${ what } stays black until kit.loadTextures() has finished` ); }

  // ---- Surfaces
  metal( options ) {
    if ( ! this.uniforms.tRelief.value ) { const v = bakeMetalNoise( this.renderer ); this.uniforms.tRelief.value = v.relief; this.uniforms.tPits.value = v.pits; this.uniforms.tCells.value = v.cells; }
    return new WeatheredMaterial( this, 'metal', options );
  }
  paving( options ) { this.textured( 'paving' ); return new WeatheredMaterial( this, 'paving', options ); }
  masonry( options ) { this.textured( 'masonry' ); return new WeatheredMaterial( this, 'masonry', options ); }
  gravel( options ) { this.textured( 'gravel' ); return new WeatheredMaterial( this, 'gravel', options ); }
  leaf( options ) { return new WeatheredMaterial( this, 'leaf', options ); }
  glass( options ) { return glassMaterial( this, options ); }
  glassShadow( options ) { return glassShadowMaterial( this, options ); }                                          // use as mesh.customDepthMaterial, with the same options

  // ---- Things that move or need the camera; kit.update() looks after them
  keep( thing ) { this.live.add( thing ); return thing; }
  paintFlakes( mesh, options ) { return this.keep( new PaintFlakes( this, mesh, options ) ); }
  puddle( options ) { return this.keep( new Puddle( this, options ) ); }
  sky( options ) { return this.keep( new Sky( this, options ) ); }
  dust( options ) { return this.keep( new Dust( this, options ) ); }
  birds( options ) { return this.keep( new Flock( this, options ) ); }

  update( delta, camera, scene ) {
    const u = this.uniforms; u.uTime.value += delta; camera.updateMatrixWorld();
    if ( this.sun ) {
      const s = this.sun; s.updateMatrixWorld(); s.target.updateMatrixWorld(); u.uSunDirW.value.copy( _a.setFromMatrixPosition( s.matrixWorld ) ).sub( _b.setFromMatrixPosition( s.target.matrixWorld ) ).normalize();
      u.uSunCol.value.copy( s.color ).multiplyScalar( s.visible ? s.intensity : 0 );
    }
    for ( const t of this.live ) t.update( delta, camera, scene );
  }

  dispose() { for ( const t of this.live ) t.dispose?.(); for ( const k of [ 'tAtlasA', 'tAtlasN', 'tNoise', 'tRelief', 'tPits', 'tCells' ] ) this.uniforms[ k ].value?.dispose(); }
}
