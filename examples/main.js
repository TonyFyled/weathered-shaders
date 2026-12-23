import { ACESFilmicToneMapping, DirectionalLight, Group, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraEffects, SETTINGS, WeatheredKit } from 'weathered-shaders';
import { EXHIBITS } from './exhibits.js';

const query = new URLSearchParams( location.search ), $ = s => document.querySelector( s ), status = $( '#status' );
const renderer = new WebGLRenderer( { antialias: true, powerPreference: 'high-performance' } );
renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; document.body.prepend( renderer.domElement );

const scene = new Scene(), camera = new PerspectiveCamera( 38, 1, 0.05, 200 ), controls = new OrbitControls( camera, renderer.domElement ); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.62;
const sun = new DirectionalLight( '#ffdcb0', 11 ); sun.castShadow = true; sun.shadow.mapSize.set( 2048, 2048 ); sun.shadow.bias = - 0.0004; sun.shadow.normalBias = 0.01; sun.shadow.radius = 2;
Object.assign( sun.shadow.camera, { left: - 7, right: 7, top: 7, bottom: - 7, near: 1, far: 40 } ); scene.add( sun, sun.target );

const kit = new WeatheredKit( renderer, { sun } ), sky = kit.sky( { strength: 0.62, zenith: '#8fb4d8', horizon: '#e9dcc4' } ), fx = new CameraEffects( renderer, scene, camera, kit, { bloom: 0.12 } ); scene.add( sky.mesh );
let stage = null, move = null, effects = true, last = 0, time = 0, current = '', frames = 0;

function show( id ) {
  const x = EXHIBITS[ id ]; current = id;
  if ( stage ) { for ( const t of [ ...kit.live ] ) if ( t !== sky ) t.dispose(); stage.traverse( o => { o.geometry?.dispose(); o.material?.options?.joints?.dispose(); o.material?.dispose(); } ); scene.remove( stage ); }
  kit.set( SETTINGS ); stage = new Group(); scene.add( stage );
  sun.position.set( ...( x.sun ?? [ - 5, 8, 7 ] ) ); sun.updateMatrixWorld(); kit.update( 0, camera, scene ); scene.environment = sky.environment(); scene.environmentIntensity = x.dark ? 0.3 : 1.1; fx.exposure = x.dark ? 1.7 : 1;
  move = x.build( kit, stage ); camera.position.set( ...x.eye ); controls.target.set( ...x.look ); controls.update();
  $( 'pre' ).textContent = x.code; for ( const b of document.querySelectorAll( 'nav button' ) ) b.setAttribute( 'aria-pressed', b.dataset.id === id ); fx.animated = !! move; frames = 0;
}

function resize() { renderer.setPixelRatio( Math.min( devicePixelRatio, + query.get( 'scale' ) || 1.5 ) ); renderer.setSize( innerWidth, innerHeight ); camera.aspect = innerWidth / innerHeight; camera.fov = 2 * Math.atan( Math.tan( 0.33 ) * Math.max( 1, 1.6 / camera.aspect ) ) * 180 / Math.PI; camera.updateProjectionMatrix(); }
function draw( delta ) { time += delta; controls.update(); move?.( time ); kit.update( delta, camera, scene ); if ( effects ) fx.render(); else renderer.render( scene, camera ); frames ++; }
function setEffects( on ) { effects = on; if ( ! on ) fx.release(); }

for ( const [ id, x ] of Object.entries( EXHIBITS ) ) { const b = document.createElement( 'button' ); b.textContent = x.name; b.dataset.id = id; b.onclick = () => show( id ); $( 'nav' ).append( b ); }
$( 'nav' ).insertAdjacentHTML( 'beforeend', '<label><input type="checkbox" checked> Camera effects</label>' ); $( 'nav input' ).onchange = e => setEffects( e.target.checked );
document.body.classList.toggle( 'bare', query.has( 'bare' ) ); addEventListener( 'resize', resize ); resize();

try {
  await kit.loadTextures( './textures' ); show( EXHIBITS[ query.get( 'show' ) ] ? query.get( 'show' ) : 'metal' ); status.hidden = true;
  if ( ! query.has( 'paused' ) ) renderer.setAnimationLoop( now => { draw( Math.min( 0.1, ( now - last ) / 1000 ) ); last = now; } );
} catch ( e ) { status.textContent = e.message; throw e; }

if ( import.meta.env.DEV ) window.demo = { renderer, scene, camera, controls, sun, kit, sky, fx, show, draw, setEffects, get frames() { return frames; }, get stage() { return stage; }, get current() { return current; } };
