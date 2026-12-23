// Copies the GLSL files in shaders/ into src/glsl.js, so the library needs no loader or bundler plugin.
// Run `npm run embed` after editing a shader (`npm run dev` and `npm run build` do it for you).
import fs from 'node:fs';
const dir = new URL( '../shaders/', import.meta.url ), out = new URL( '../src/glsl.js', import.meta.url );
const name = f => { const [ stem, ext ] = f.split( '.' ); return ext === 'glsl' ? stem : stem + ext[ 0 ].toUpperCase() + ext.slice( 1 ); };
const files = fs.readdirSync( dir ).filter( f => /\.(glsl|vert|frag)$/.test( f ) ).sort();
const text = '// Generated from shaders/ by scripts/embed.mjs. Edit the files there, not here.\n' + files.map( f => `\nexport const ${ name( f ) } = /* glsl */\`${ fs.readFileSync( new URL( f, dir ), 'utf8' ).replace( /\\/g, '\\\\' ).replace( /`/g, '\\`' ).replace( /\$\{/g, '\\${' ) }\`;\n` ).join( '' );
if ( ! fs.existsSync( out ) || fs.readFileSync( out, 'utf8' ) !== text ) fs.writeFileSync( out, text );
console.log( `${ files.length } shaders: ${ files.map( name ).join( ', ' ) }` );
