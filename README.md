# Weathered shaders

Rust, peeling paint, wet stone, puddles, grimy glass, ivy, dust and a film-style camera for [three.js](https://threejs.org). The shaders were written for [Forgotten Terminal](https://github.com/TonyFyled/forgotten-terminal) ([see it live](https://forgotten-terminal.vercel.app)), then separated from it so that they work on any scene and any geometry.

![A riveted steel panel with peeling green paint, a red pipe, a valve wheel and an iron ball on wet paving](docs/metal.jpg)

## Install

```bash
npm install github:TonyFyled/weathered-shaders three
```

Paving, masonry and gravel also use photo-scanned textures (15 MB). Copy that folder to wherever your site serves files from, which is `public/` with Vite:

```bash
cp -R node_modules/weathered-shaders/textures public/textures
```

The other shaders need no files at all.

## Quick start

```js
import { BoxGeometry, DirectionalLight, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { CameraEffects, WeatheredKit } from 'weathered-shaders';

const renderer = new WebGLRenderer( { antialias: true } );
renderer.setSize( innerWidth, innerHeight );
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.append( renderer.domElement );

const scene = new Scene(), camera = new PerspectiveCamera( 40, innerWidth / innerHeight, 0.05, 200 );
camera.position.set( 2, 1.4, 3 );
camera.lookAt( 0, 0.5, 0 );

const sun = new DirectionalLight( '#ffdcb0', 11 );
sun.position.set( - 5, 8, 7 );
sun.castShadow = true;
sun.shadow.mapSize.set( 2048, 2048 );
sun.shadow.bias = - 0.0004;                               // these two stop surfaces shading themselves in stripes
sun.shadow.normalBias = 0.01;
scene.add( sun );

// One kit per renderer. It holds what the shaders share: noise, textures, sun, weather.
const kit = new WeatheredKit( renderer, { sun } );
await kit.loadTextures( 'textures' );

const sky = kit.sky( { strength: 0.6 } );
scene.add( sky.mesh );
scene.environment = sky.environment();

const box = new Mesh( new BoxGeometry(), kit.metal( { part: 'column', paint: '#4d5f50' } ) );
box.position.y = 0.5;
box.castShadow = box.receiveShadow = true;
const floor = new Mesh( new PlaneGeometry( 40, 40 ).rotateX( - Math.PI / 2 ), kit.paving() );
floor.receiveShadow = true;
scene.add( box, floor, kit.puddle( { level: 0.004, center: [ 0.6, 1.2 ] } ).mesh );

const effects = new CameraEffects( renderer, scene, camera, kit, { bloom: 0.12 } );

let last = performance.now();
renderer.setAnimationLoop( now => {
  kit.update( ( now - last ) / 1000, camera, scene );     // always before drawing
  effects.render();                                       // or renderer.render( scene, camera )
  last = now;
} );
```

Lengths are in metres. To see every shader in the demo page, clone this repository, then run `npm install` and `npm run dev`.

## The shaders

| | Shader | Make one with | Needs textures |
|---|---|---|---|
| [Metal](#metal) | `metal.frag`, `metalNoise.glsl` | `kit.metal()` | |
| [Paint flakes](#paint-flakes) | `flake.vert` | `kit.paintFlakes()` | |
| [Paving](#paving-and-puddles) | `wetGround.frag` | `kit.paving()` | yes |
| [Puddles](#paving-and-puddles) | `water.frag` | `kit.puddle()` | |
| [Masonry](#masonry) | `masonry.frag` | `kit.masonry()` | yes |
| [Gravel](#gravel) | `ballast.frag` | `kit.gravel()` | yes |
| [Glass](#glass) | `glass.frag` | `kit.glass()` | |
| [Leaves](#leaves-and-grass) | `vegetation.vert`, `vegetation.frag` | `kit.leaf()` | |
| [Sky](#sky-birds-and-dust) | `sky.frag` | `kit.sky()` | |
| [Birds](#sky-birds-and-dust) | `wings.vert` | `kit.birds()` | |
| [Dust](#sky-birds-and-dust) | `dust.vert`, `dust.frag` | `kit.dust()` | |
| [Camera](#camera-effects) | `gtao.frag`, `composite.frag`, `taa.frag`, `dof.frag`, `grade.frag` | `new CameraEffects()` | |

`common.glsl` and `surface.vert` are shared by all the surfaces.

### Metal

Paint, primer, rust, pits, scratches, dents, rain streaks and soot, worked out in 3D with real relief. There is no texture to stretch and no seam, and the pattern stays fixed to an object that moves or turns.

```js
kit.metal( { part: 'column', paint: '#7a2a1c', rustCoverage: 0.6, seed: 0.3 } );
```

![Thirteen spheres, one for each kind of metal part](docs/metal-parts.jpg)

`part` picks a starting point. From the top left: `bodyUpper`, `bodyLower`, `carRoof`, `undercarriage`, `interior`, `column`, `truss`; then `rail`, `casting`, `lamp`, `furniture` (which takes its colour from `tint`), `fastener`, `handled`.

| Option | |
|---|---|
| `paint` | colour of the original coat |
| `seed` | 0 to 1: a different pattern for each object |
| `weathering` | 0 to 1: how badly this object has fared, 0.5 is average |
| `cover`, `rust`, `streak`, `grime`, `gloss`, `scratch`, `dent`, `damp`, `brush`, `size`, `pits`, `polish`, `oil` | change the chosen part, see [metalParts.js](src/metalParts.js) |
| `joints` | a `JointMap`: rust starts at rivets and seams, and rain runs down from them |
| `detail` | 2 is full, 1 and 0 are cheaper, for things further away |
| `space` | `'object'` (default) or `'world'`, for walls made of several meshes |
| any [weather setting](#weather-settings) | for this material only |

`material.tune( { rustCoverage: 0.9 } )` changes a material later without a pause.

A `JointMap` is drawn in metres and laid over the mesh by its UVs:

```js
const joints = new JointMap( 2.4, 1.5 )
  .seam( 0, 0.52, 2.4, 0.52 )                    // from x, y to x, y
  .rivets( 0.1, 0.47, 2.3, 0.47, 17 )            // seventeen in a row
  .rubbed( 1.9, 0.95, 0.16 );                    // worn bright by hands
kit.metal( { part: 'bodyLower', joints } );
```

### Paint flakes

Curled flakes along the edge of the sound paint, as real geometry with real shadows. They follow the paint when its settings change.

```js
const door = new Mesh( geometry, kit.metal( { part: 'bodyLower', peeling: 0.9 } ) );
kit.paintFlakes( door, { density: 1400, reach: 6 } );       // tries per square metre, metres at which they appear
```

![Close view of green paint curling away from rust](docs/flakes.jpg)

### Paving and puddles

```js
const floor = new Mesh( plane, kit.paving( { slab: [ 1.15, 0.78 ] } ) );
scene.add( kit.puddle( { level: 0.004, size: [ 3.4, 2.6 ], center: [ 0, 1 ] } ).mesh );
```

![A puddle on stone slabs, mirroring two rusty columns](docs/paving.jpg)

Puddles mirror the scene, so they need it passed to `kit.update( delta, camera, scene )`. Set `userData.noReflect = true` on anything that need not appear in them. Pass `floor: ( x, z ) => height` to let the water find its own outline on uneven ground. All puddles of one kit share one water level, and one reflection.

### Masonry

```js
kit.masonry( { kind: 'plaster', decay: 0.8, tint: '#e8dcc4' } );
```

![Nine blocks, one for each kind](docs/masonry-kinds.jpg)

From the top left: `plaster`, `stone`, `timber`, `boards`, `leather`; then `plain`, `brass`, `timberTurned`, `brick`. Leather, plain and brass are meant for small objects. The patterns are fixed in the world, so use these on things that stay put, or pass `space: 'object'`. Damp and moss rise from height 0.

### Gravel

`kit.gravel()` for track beds and paths. It looks best on a slightly uneven mesh.

![Railway track on gravel](docs/gravel.jpg)

### Glass

```js
const look = { dirt: 0.5, damage: 0.6, aspect: 1.3, seed: 0.2 };       // aspect: height divided by width
const pane = new Mesh( plane, kit.glass( look ) );
pane.customDepthMaterial = kit.glassShadow( look );                    // grime dims its shadow, holes let light through
pane.castShadow = true;
```

![Eight panes with dirt, cracks and holes](docs/glass.jpg)

Cracks appear above a damage of 0.12 and holes above 0.35. Each pane is one plane with UVs from 0 to 1.

### Leaves and grass

```js
import { grassTuft, ivyLeaf } from 'weathered-shaders';

const ivy = new InstancedMesh( ivyLeaf(), kit.leaf(), 1500 );
const grass = new InstancedMesh( grassTuft( { dry: 0.3 } ), kit.leaf(), 90 );
kit.set( { windStrength: 1 } ).setWind( 37 );              // direction in degrees
```

Place the copies with `setMatrixAt()`, as with any `InstancedMesh`. A leaf is 1 unit long, so scale it to about 0.08.

![Ivy on a brick wall with grass below](docs/leaves.jpg)

Sunlight shines through the blades. For plants of your own, `tagGeometry( geometry, { flex: ( x, y, z ) => y } )` says which parts bend: 0 at the root, 1 at the tip.

### Sky, birds and dust

```js
const sky = kit.sky( { cloud: 0.75, strength: 0.6 } );
scene.add( sky.mesh );
scene.environment = sky.environment();                     // call again after moving the sun
scene.add( kit.birds( { count: 14, center: [ 0, 8, 0 ] } ).mesh );
scene.add( kit.dust( { count: 14000, density: 3 } ).points );
```

![Birds in front of a hazy sun](docs/sky.jpg)
![Dust catching the light from a window](docs/dust.jpg)

Dust reads the sun's shadow map to know which motes are lit. That needs `sun.castShadow = true` and `PCFShadowMap`.

## Weather settings

`kit.set( { ... } )` changes the whole scene at once. The same names work as options of a single material, which then keeps its own value.

| | Settings and defaults |
|---|---|
| Rust | `rustCoverage` 0.75, `rustVariation` 0.6, `corrosionDepth` 0.65, `rustScale` 1, `oxidation` 0.5, `pitting` 0.6, `rustColor` '#ffffff' |
| Paint | `paintCoverage` 0.45, `paintFading` 0.5, `peeling` 0.6, `cracks` 0.5 |
| Bare metal | `exposedMetal` 0.35, `metalRoughness` 0.85, `microDetail` 0.8, `scratches` 0.5, `dents` 0.5, `normalStrength` 1 |
| Weather on metal | `metalWetness` 0.3, `waterStreaks` 0.6, `dirt` 0.5, `moisture` 0.5 |
| Everything else | `decay` 0.55, `wetness` 0.55, `reflection` 1, `ripples` 0.35, `glassDirt` 1, `silt` 0, `windStrength` 0.6 |

## Camera effects

Contact shading, smoothing over time, glow, lens blur and a film grade with ACES tone mapping. Use it instead of `renderer.render()`, with or without the rest of this library: the kit can be `null`.

```js
const effects = new CameraEffects( renderer, scene, camera, kit, { bloom: 0.2 } );
effects.dof = true;                 // every option can be changed at any time
effects.focus = 4;                  // metres
```

| Option | Default | |
|---|---|---|
| `ao`, `aoRadius` | 1, 1.3 | contact shading, and its reach in metres |
| `taa` | true | smooth edges and noise over several frames |
| `animated` | false | set to true if large objects move while the camera rests |
| `bloom` | 0.25 | glow round bright things |
| `dof`, `focus`, `aperture` | false, 10, 0.3 | lens blur |
| `exposure`, `warmth`, `contrast`, `saturation`, `vignette`, `grain` | 1, 0.2, 0.25, 1, 0.35, 0.35 | film grade |
| `mirrorDepth` | 20 | how far above a puddle the things it reflects are, in metres |
| `scatter` | null | slot for a fog or light-shaft texture of your own, see [composite.frag](shaders/composite.frag) |

## Many parts in one mesh

With `perVertex: true`, one metal or masonry material draws parts of different kinds, so they can be merged into one mesh:

```js
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const post = tagGeometry( new CylinderGeometry( 0.1, 0.1, 3 ), { part: 'column', seed: 0.2 } );
const bolt = tagGeometry( new SphereGeometry( 0.03 ), { part: 'fastener', seed: 0.7 } );
new Mesh( mergeGeometries( [ post, bolt ] ), kit.metal( { perVertex: true } ) );
```

## Using the GLSL on its own

Every source file is in [`shaders/`](shaders), with a comment at the top saying what it expects. You can import one as a file, or take the text from the library without any loader:

```js
import grade from 'weathered-shaders/shaders/grade.frag?raw';     // with Vite
import { glsl } from 'weathered-shaders';                         // glsl.gradeFrag, glsl.metalFrag, …
```

The surface shaders are functions that fill in a `Surf` (colour, normal, roughness, metalness and so on). [surfaces.js](src/surfaces.js) shows how they are placed into three's own material, so lights, shadows and environment maps keep working. After changing a file in `shaders/`, run `npm run embed`.

## Good to know

- Made for `WebGLRenderer` and tested with three.js 0.188. The surfaces change three's built-in shader code, so other versions may need small adjustments. `WebGPURenderer` is not supported.
- Metal is the heaviest surface. Filling a 1920 × 1200 picture on an Apple M1 took about 20 ms a frame at `detail: 2`, 12 ms at 1 and 6 ms at 0, so give distant objects a lower one.
- The first directional light, given to the kit as `sun`, is the one that shades the relief and shines through leaves.
- The light-shaft shader from Forgotten Terminal is not part of this collection.

## Licence

The code is under the [MIT licence](LICENSE): use it for anything, including commercial work, and keep the copyright notice. The images in `textures/` are from [Poly Haven](https://polyhaven.com) and are CC0, free of any conditions.
