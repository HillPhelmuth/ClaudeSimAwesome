const fs=require('fs');const d=JSON.parse(fs.readFileSync('tmp/arch-input.json','utf8'));
const L=[
['layer:town-sim-core','Town Simulator: Deterministic Simulation','Fantasy town simulator deterministic engine that runs in a web worker: tick systems (citizens, economy, combat, magic, politics), world generation, seeded RNG/noise/hex helpers, static content tables, and the worker message protocol.'],
['layer:town-client','Town Simulator: Client, Rendering & UI','Fantasy town simulator main-thread client: the worker bridge, store and saves, the three.js scene (terrain, town, realm, sky, instancing), and the React HUD, menus and panels.'],
['layer:fighter-sim','Fighter: Combat Simulation & Netcode','2D fighting game core: frame-deterministic combat sim and mechanics, rollback netcode and transport, input devices, CPU AI, replays, fight controller, and the fighter roster, move data, lessons, trials and story content.'],
['layer:fighter-presentation','Fighter: Rendering, Audio & UI','2D fighting game presentation: three.js toon-shaded fight renderer, stages, models and HUD, audio, and the React screens for arcade, couch, online play, character select, options and the move lab.'],
['layer:shooter-gameplay','Shooter: Gameplay & Levels','First-person shooter gameplay: game loop, player movement, weapons, augments, enemies, bosses, projectiles, collision and nav grid, plus level definitions, the level builder and level validation.'],
['layer:shooter-presentation','Shooter: Rendering, Audio & UI','First-person shooter presentation: three.js level meshes, enemy models, viewmodel, textures, toon and post-processing effects, HUD, audio, and the React app shell with save handling.'],
['layer:rts-scaffold','RTS: Vite Starter Scaffold','Real-time strategy game entry point, which is still the default Vite + React starter app and styles.'],
['layer:test-tooling','Tests & Dev Tooling','Vitest suites (determinism, rollback, replay, collision, levels, movement, nav) and dev scripts such as the headless town runner, biome and GPU/scene screenshot tools, combo fuzzer, sync test and level validator.'],
['layer:build-config','Build Configuration','Per-game package manifests, TypeScript config, Vite configs and ESLint configs that define how each of the four games is built and linted.'],
['layer:documentation','Documentation','Per-game READMEs and the fighter and shooter design docs covering vision, combat, roster/enemies, levels, tech/netcode and roadmaps.'],
];
const a={};for(const l of L)a[l[0]]=[];
for(const n of d.fileNodes){const p=n.filePath;const g=p.split('/')[0];let k;
 if(n.type==='document')k='layer:documentation';
 else if(n.type==='config'||/(vite\.config|eslint\.config)\./.test(p))k='layer:build-config';
 else if(/\/(tests|tools|scripts)\//.test(p))k='layer:test-tooling';
 else if(g==='awesome-rts')k='layer:rts-scaffold';
 else if(g==='awesome-fantasy-town-simulator')k=/\/src\/(sim|content|protocol|shared|worldgen)\//.test(p)?'layer:town-sim-core':'layer:town-client';
 else if(g==='awesome-fighter')k=/\/src\/game\//.test(p)?'layer:fighter-sim':'layer:fighter-presentation';
 else if(g==='awesome-shooter')k=/\/src\/(game|levels)\//.test(p)?'layer:shooter-gameplay':'layer:shooter-presentation';
 a[k].push(n.id);}
const out=L.map(([id,name,description])=>({id,name,description,nodeIds:a[id]}));
let tot=0;for(const o of out){console.log(o.nodeIds.length,o.name);tot+=o.nodeIds.length;if(!o.nodeIds.length)throw 'empty '+o.id}
console.log('total',tot,new Set(out.flatMap(o=>o.nodeIds)).size);
fs.writeFileSync('intermediate/layers.json',JSON.stringify(out,null,2));
