import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = path.dirname( fileURLToPath( import.meta.url ) ), textures = path.join( here, '../textures' );

// Serves the library's textures folder at /textures, and copies it into the build. In a project of your own, simply
// copy the folder into the one your site serves files from (public/ with Vite).
const texturesFolder = {
  name: 'textures-folder',
  configureServer( server ) {
    server.middlewares.use( '/textures', ( req, res, next ) => { const f = path.join( textures, path.basename( req.url.split( '?' )[ 0 ] ) ); if ( ! f.endsWith( '.jpg' ) || ! fs.existsSync( f ) ) return next(); res.setHeader( 'content-type', 'image/jpeg' ); fs.createReadStream( f ).pipe( res ); } );
    // Pictures for the guide: ?shot in the address saves the canvas to docs/
    server.middlewares.use( '/__shot', ( req, res ) => { const name = path.basename( new URL( req.url, 'http://x' ).searchParams.get( 'name' ) || 'shot' ).replace( /[^\w-]/g, '_' ), parts = []; req.on( 'data', c => parts.push( c ) ); req.on( 'end', () => { fs.writeFileSync( path.join( here, '../docs', name + '.jpg' ), Buffer.concat( parts ) ); res.end( 'ok' ); } ); } );
  },
  writeBundle( o ) { fs.cpSync( textures, path.join( o.dir, 'textures' ), { recursive: true } ); }
};

export default defineConfig( { root: here, base: './', plugins: [ texturesFolder ], resolve: { alias: { 'weathered-shaders': path.join( here, '../src/index.js' ) } }, build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1500 }, server: { fs: { allow: [ path.join( here, '..' ) ] } } } );
