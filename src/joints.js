import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { makeRng } from './rng.js';

/**
 * Tells the metal shader where the joints are, so rust starts at rivets and seams and rainwater runs down from there.
 * It is drawn in metres on a panel `width` by `height`, with 0,0 at the bottom left, and laid over the mesh by its UVs.
 *
 *   const joints = new JointMap( 2, 1.2 ).seam( 0, 0.6, 2, 0.6 ).rivets( 0.1, 0.55, 1.9, 0.55, 12 );
 *   kit.metal( { part: 'bodyLower', joints } );
 *
 * red: joints and rivets · green: runs below them · blue: rubbed by hands and boots
 */
export class JointMap {
  constructor( width, height, { resolution = Math.min( 512, 2048 / Math.max( width, height ) ), seed = 1 } = {} ) {
    const c = this.canvas = document.createElement( 'canvas' ); c.width = Math.ceil( width * resolution ); c.height = Math.ceil( height * resolution ); this.k = resolution; this.height = height; this.r = makeRng( seed );
    this.c = c.getContext( '2d' ); this.c.fillRect( 0, 0, c.width, c.height ); this.c.globalCompositeOperation = 'lighter';
    this.texture = new CanvasTexture( c ); this.texture.colorSpace = NoColorSpace; this.texture.minFilter = LinearMipmapLinearFilter; this.texture.anisotropy = 4;
  }
  spot( channel, x, y, radius, strength ) {
    const c = this.c, rgb = [ '255,0,0', '0,255,0', '0,0,255' ][ channel ]; c.save(); c.translate( x * this.k, ( this.height - y ) * this.k ); c.scale( radius * this.k, radius * this.k );
    const g = c.createRadialGradient( 0, 0, 0, 0, 0, 1 ); g.addColorStop( 0, `rgba(${ rgb },${ strength })` ); g.addColorStop( 0.45, `rgba(${ rgb },${ strength * 0.55 })` ); g.addColorStop( 1, `rgba(${ rgb },0)` );
    c.fillStyle = g; c.fillRect( - 1, - 1, 2, 2 ); c.restore(); this.texture.needsUpdate = true; return this;
  }
  line( channel, x0, y0, x1, y1, width, strength ) { const n = Math.max( 1, Math.ceil( Math.hypot( x1 - x0, y1 - y0 ) / ( width * 0.8 ) ) ); for ( let i = 0; i <= n; i ++ ) this.spot( channel, x0 + ( x1 - x0 ) * i / n, y0 + ( y1 - y0 ) * i / n, width, strength * this.r.range( 0.45, 1 ) ); return this; }
  // Rainwater leaving a joint: a few threads that wander, thin out and stop at different heights
  run( x, y, length, width = 0.03, strength = 0.7 ) {
    const c = this.c, r = this.r, k = this.k;
    for ( let i = 0, n = r.int( 1, 3 ); i < n; i ++ ) {
      let px = x + r.range( - 0.5, 0.5 ) * width, py = y; const L = length * r.range( 0.35, 1 ), w = width * r.range( 0.25, 0.6 );
      for ( let j = 0; j < 14; j ++ ) {
        const t = j / 14, nx = px + r.range( - 1, 1 ) * 0.0035, ny = py - L / 14;
        c.strokeStyle = `rgba(0,255,0,${ strength * ( 1 - t ) ** 0.8 * r.range( 0.7, 1 ) })`; c.lineWidth = Math.max( 0.8, w * k * ( 1 - 0.55 * t ) ); c.beginPath(); c.moveTo( px * k, ( this.height - py ) * k ); c.lineTo( nx * k, ( this.height - ny ) * k ); c.stroke(); px = nx; py = ny;
      }
    }
    this.texture.needsUpdate = true; return this;
  }
  rivet( x, y, radius = 0.012, drip = 0.35 ) { this.spot( 0, x, y, radius * 4.2, 0.85 ); if ( this.r.chance( drip ) ) this.run( x, y, this.r.range( 0.06, 0.38 ), radius * 2.4, this.r.range( 0.35, 0.85 ) ); return this; }
  rivets( x0, y0, x1, y1, count, radius, drip ) { for ( let i = 0; i < count; i ++ ) { const t = count > 1 ? i / ( count - 1 ) : 0; this.rivet( x0 + ( x1 - x0 ) * t, y0 + ( y1 - y0 ) * t, radius, drip ); } return this; }
  seam( x0, y0, x1, y1, width = 0.03 ) { this.line( 0, x0, y0, x1, y1, width, 0.8 ); const n = Math.ceil( Math.abs( x1 - x0 ) / 0.22 ); for ( let i = 0; i < n; i ++ ) { const t = this.r(); this.run( x0 + ( x1 - x0 ) * t, y0 + ( y1 - y0 ) * t, this.r.range( 0.1, 0.6 ) ); } return this; }
  dispose() { this.texture.dispose(); }
  rubbed( x, y, radius = 0.1, strength = 0.8 ) { return this.spot( 2, x, y, radius, strength ); }
}
