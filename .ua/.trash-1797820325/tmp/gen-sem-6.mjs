import fs from 'fs';
const P='awesome-fantasy-town-simulator/src/render/';
const N=[];const E=[];
const n=(id,summary,tags,complexity,languageNotes)=>N.push(Object.assign({id,summary,tags,complexity},languageNotes?{languageNotes}:{}));
const f=(file,name)=>`function:${P}${file}:${name}`, c=(file,name)=>`class:${P}${file}:${name}`, F=(file)=>`file:${P}${file}`;
const e=(source,target,type,weight)=>E.push({source,target,type,direction:'forward',weight});
// files
n(F('camera.ts'),'RTS-style orbit camera controller handling keyboard/mouse panning, rotation, zoom, drag, clamping to map limits, focus transitions and screen shake for the fantasy town simulator.',['camera','input-handling','three-js','rendering'],'moderate');
n(F('engine.ts'),'Core render engine that owns the WebGPU renderer (with WebGL2 fallback), scene, RTS camera, sky and TSL post-processing stack, and swaps between town and realm views each frame.',['entry-point','rendering','webgpu','post-processing','three-js'],'complex','Uses three.js TSL (three/tsl) node graphs for post-processing, with bloom and gaussian blur addons.');
n(F('env.ts'),'Declares the global shader uniforms (night, snow, autumn, wetness, wind, crop colour, camera basis, precipitation) shared by every TSL material.',['shader-uniforms','configuration','rendering','singleton'],'simple');
n(F('fx.ts'),'GPU particle effects system providing pooled billboard particles, weather precipitation, and spell, explosion, fireworks, meteor, fire, chimney smoke and ward effects for the town view.',['particles','visual-effects','weather','rendering','three-js'],'complex','Particles are rendered as instanced billboards whose positions are computed in TSL vertex nodes using camera-basis uniforms.');
n(F('geo.ts'),'Low-poly geometry builder (GB) that merges vertex-coloured primitives such as boxes, cylinders, cones, gables and pyramids, plus colour shading and hashing helpers.',['geometry','utility','factory','procedural-generation'],'moderate');
n(F('instances.ts'),'Generic keyed InstancePool that lazily creates and grows InstancedMesh batches per geometry key with optional custom instance attributes.',['instancing','rendering','performance','utility'],'moderate');
n(F('materials.ts'),'Factory functions for shared, cached TSL node materials (objects, foliage, people, units, glow) that react to season, snow, wind and night uniforms.',['materials','shaders','factory','rendering'],'moderate');
n(F('models.ts'),'Procedural low-poly model library producing geometry for every building type and level, scaffolds, trees, rocks, crystals, people, military units and realm sites, styled per people.',['procedural-generation','geometry','models','factory','content'],'complex');
n(F('palette.ts'),'Colour palette constants for biomes, terrain types, roads, owner colours and seasonal crop colours.',['palette','constants','configuration','rendering'],'simple');
n(F('realm.ts'),'RealmView renders the hex-based world map: hex terrain tiles, decorations, rivers, ley lines, settlement sites, town-site candidates, rival markers, hover/pick and labels.',['world-map','hex-grid','rendering','view','three-js'],'complex');
n(F('sky.ts'),'Procedural sky dome and lighting rig driving day/night cycle, seasons and weather, and publishing results to the shared env uniforms.',['sky','lighting','day-night-cycle','weather','rendering'],'moderate','Sky colour, stars and clouds are computed in a TSL fragment node using MaterialX noise functions.');
n(F('terrain.ts'),'Town terrain rendering: a Heightfield with flattened building pads and a TerrainLayer mesh with TSL ground and water materials, tile recolouring, skirt geometry and paint overlays.',['terrain','heightfield','rendering','shaders','three-js'],'complex');
n(F('town.ts'),'TownView renders a settlement: terrain, buildings, props, trees, citizens, units and birds via instance pools, plus selection rings, build ghosts, radius display, effects and picking queries.',['town-view','rendering','view','instancing','three-js'],'complex');
// classes
n(c('camera.ts','RTSCamera'),'Perspective RTS camera with smoothed target/yaw/distance, keyboard and mouse input, edge clamping, focusing and shake.',['camera','input-handling','controller'],'moderate');
n(c('engine.ts','Engine'),'Renderer owner that initialises WebGPU/WebGL, builds the post-processing pipeline by quality, switches between town and realm views, advances the clock and performs raycasts.',['rendering','engine','webgpu','lifecycle'],'complex');
n(c('fx.ts','ParticlePool'),'Fixed-capacity instanced billboard particle pool with spawn and per-frame integration.',['particles','pool','rendering'],'moderate');
n(c('fx.ts','FxSystem'),'High-level effects manager composing particle pools and meshes into rings, beams, sparks, explosions, fireballs, fireworks, spells, meteors, wards, weather and ambient emitters.',['visual-effects','particles','weather'],'complex');
n(c('geo.ts','GB'),'Geometry builder that accumulates transformed, vertex-coloured primitives and merges them into one BufferGeometry.',['geometry','builder','procedural-generation'],'moderate');
n(c('instances.ts','InstancePool'),'Manages per-key InstancedMesh batches with begin/add/end frame protocol, automatic capacity growth and extra instance attributes.',['instancing','pool','performance'],'moderate');
n(c('realm.ts','RealmView'),'Three.js view of the realm hex map handling hex meshes, decorations, rivers, ley lines, sites, candidates, rivals, picking, hover and labels.',['world-map','hex-grid','view'],'complex');
n(c('sky.ts','Sky'),'Sky dome, sun/moon lights and fog controller that interpolates colours by time, season and weather and updates env uniforms.',['sky','lighting','weather'],'moderate');
n(c('terrain.ts','Heightfield'),'Town height grid supporting flattened building pads and bilinear height/surface sampling.',['terrain','heightfield','data-model'],'moderate');
n(c('terrain.ts','TerrainLayer'),'Terrain and water mesh with TSL materials, per-tile colouring, skirt construction and paint overlay support.',['terrain','mesh','shaders'],'complex');
n(c('town.ts','TownView'),'Town renderer orchestrating terrain, building/prop/tree/citizen/unit/bird instance pools, selection and ghost visuals, effects and world picking.',['town-view','view','instancing'],'complex');
// functions
n(f('geo.ts','shade'),'Lightens or darkens a hex colour by a factor.',['utility','color'],'simple');
n(f('geo.ts','mixHex'),'Linearly blends two hex colours.',['utility','color'],'simple');
n(f('geo.ts','hashRand'),'Deterministic hash-based pseudo-random number generator from integer seeds.',['utility','random','hashing'],'simple');
for (const [k,s,t] of [['objectMaterial','Cached TSL material for vertex-coloured objects with snow caps and night-glowing windows.',['materials','shaders']],['foliageMaterial','Cached TSL foliage material with wind sway, autumn tint and snow cover.',['materials','shaders','foliage']],['personMaterial','Cached material for citizens with per-instance cloth colour.',['materials','shaders']],['unitMaterial','Cached material for military units with team tint and hit flash.',['materials','shaders']],['glowMaterial','Cached unlit emissive material for glowing elements.',['materials','shaders']],['resetMaterials','Clears cached materials so they are rebuilt for a new renderer.',['materials','cache']]]) n(f('materials.ts',k),s,t,'simple');
n(f('models.ts','roof'),'Adds a people-styled roof (gable, pyramid or cone) to a building geometry.',['geometry','building'],'simple');
n(f('models.ts','walls'),'Adds building walls styled by people and material.',['geometry','building'],'simple');
n(f('models.ts','buildingGeometry'),'Large switch producing procedural geometry for every building id and level, composed from walls, roofs, windows, doors, chimneys and banners.',['geometry','building','procedural-generation'],'complex');
n(f('models.ts','scaffoldGeometry'),'Builds construction scaffolding geometry sized to a building footprint.',['geometry','construction'],'simple');
for (const k of ['conifer','broadleaf','palm','feyTree']) n(f('models.ts',k),`Builds low-poly ${k} tree geometry.`,['geometry','foliage','tree'],'simple');
n(f('models.ts','rock'),'Builds low-poly rock geometry.',['geometry','prop'],'simple');
n(f('models.ts','crystal'),'Builds low-poly crystal geometry.',['geometry','prop'],'simple');
n(f('models.ts','personGeometry'),'Builds a simple citizen figure geometry.',['geometry','character'],'simple');
n(f('models.ts','unitGeometry'),'Builds military unit geometry per unit type and people, including weapons and mounts.',['geometry','units','procedural-generation'],'moderate');
n(f('models.ts','siteGeometry'),'Builds realm map site markers (towns, ruins, lairs etc.) per kind and people.',['geometry','world-map'],'moderate');
n(f('town.ts','treeKind'),'Chooses a tree species for a tile based on biome and hash.',['utility','foliage'],'simple');
// edges
const W={calls:0.8,depends_on:0.6};
for (const [s,t] of [[f('models.ts','roof'),f('geo.ts','shade')],[f('models.ts','walls'),f('geo.ts','shade')],[f('models.ts','buildingGeometry'),f('models.ts','roof')],[f('models.ts','buildingGeometry'),f('models.ts','walls')],[f('models.ts','buildingGeometry'),f('geo.ts','mixHex')],[f('models.ts','buildingGeometry'),f('geo.ts','shade')],[f('models.ts','siteGeometry'),f('geo.ts','hashRand')],
 [c('town.ts','TownView'),f('models.ts','buildingGeometry')],[c('town.ts','TownView'),f('models.ts','scaffoldGeometry')],[c('town.ts','TownView'),f('models.ts','personGeometry')],[c('town.ts','TownView'),f('models.ts','unitGeometry')],[c('town.ts','TownView'),f('town.ts','treeKind')],
 [c('town.ts','TownView'),f('materials.ts','objectMaterial')],[c('town.ts','TownView'),f('materials.ts','foliageMaterial')],[c('town.ts','TownView'),f('materials.ts','personMaterial')],[c('town.ts','TownView'),f('materials.ts','unitMaterial')],[c('town.ts','TownView'),f('materials.ts','glowMaterial')],
 [c('realm.ts','RealmView'),f('materials.ts','objectMaterial')],[c('realm.ts','RealmView'),f('materials.ts','foliageMaterial')],[c('realm.ts','RealmView'),f('models.ts','siteGeometry')],[c('realm.ts','RealmView'),f('models.ts','conifer')],[c('realm.ts','RealmView'),f('models.ts','crystal')],[c('realm.ts','RealmView'),f('models.ts','rock')],
 [c('realm.ts','RealmView'),'function:awesome-fantasy-town-simulator/src/shared/hex.ts:hexToWorld']]) e(s,t,'calls',0.8);
for (const [s,t] of [[c('engine.ts','Engine'),c('camera.ts','RTSCamera')],[c('engine.ts','Engine'),c('sky.ts','Sky')],[c('engine.ts','Engine'),c('town.ts','TownView')],[c('engine.ts','Engine'),c('realm.ts','RealmView')],
 [c('town.ts','TownView'),c('terrain.ts','Heightfield')],[c('town.ts','TownView'),c('terrain.ts','TerrainLayer')],[c('town.ts','TownView'),c('instances.ts','InstancePool')],[c('town.ts','TownView'),c('fx.ts','FxSystem')],
 [c('realm.ts','RealmView'),c('instances.ts','InstancePool')],[c('realm.ts','RealmView'),c('geo.ts','GB')],[c('fx.ts','FxSystem'),c('fx.ts','ParticlePool')],[c('fx.ts','FxSystem'),c('terrain.ts','Heightfield')],[c('terrain.ts','TerrainLayer'),c('terrain.ts','Heightfield')],
 [F('materials.ts'),F('env.ts')],[F('sky.ts'),F('env.ts')],[F('terrain.ts'),F('env.ts')],[F('fx.ts'),F('env.ts')],[F('engine.ts'),F('env.ts')]]) e(s,t,'depends_on',0.6);
fs.writeFileSync('.ua/intermediate/semantic-6.json',JSON.stringify({nodes:N,edges:E},null,1));
console.log(N.length,E.length);
