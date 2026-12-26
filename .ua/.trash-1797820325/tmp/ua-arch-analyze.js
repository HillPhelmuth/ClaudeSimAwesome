const fs=require('fs');
try{
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const nodes=d.fileNodes, imp=d.importEdges||[], all=d.allEdges||[];
const ids=new Set(nodes.map(n=>n.id));
// group: game/second-segment(after src)
const grp={};const g2n={};
for(const n of nodes){const p=n.filePath.split('/');let g=p[0];if(p.length>2&&p[1]==='src'&&p.length>3)g+='/'+p[2];else if(p.length>2)g+='/'+p[1];else g+='/(root)';
 grp[n.id]=g;(g2n[g]=g2n[g]||[]).push(n.id);}
const typeG={};for(const n of nodes)(typeG[n.type]=typeG[n.type]||[]).push(n.id);
const fin={},fout={},inter={},dens={};
for(const e of imp){if(!ids.has(e.source)||!ids.has(e.target))continue;fout[e.source]=(fout[e.source]||0)+1;fin[e.target]=(fin[e.target]||0)+1;
 const a=grp[e.source],b=grp[e.target];dens[a]=dens[a]||{internalEdges:0,totalEdges:0};dens[b]=dens[b]||{internalEdges:0,totalEdges:0};
 if(a===b){dens[a].internalEdges++;dens[a].totalEdges++;}else{dens[a].totalEdges++;dens[b].totalEdges++;const k=a+'->'+b;inter[k]=(inter[k]||0)+1;}}
for(const k in dens)dens[k].density=+(dens[k].internalEdges/(dens[k].totalEdges||1)).toFixed(2);
const tmap={};const t={};for(const n of nodes)t[n.id]=n.type;
for(const e of all){if(!t[e.source]||!t[e.target]||t[e.source]===t[e.target]&&t[e.source]==='file')continue;const k=t[e.source]+'|'+t[e.target]+'|'+e.type;tmap[k]=(tmap[k]||0)+1;}
const pats={routes:'api',api:'api',services:'service',core:'service',lib:'service',models:'data',db:'data',components:'ui',views:'ui',pages:'ui',ui:'ui',utils:'utility',shared:'utility',common:'utility',tools:'utility',config:'config',tests:'test',test:'test',types:'types',docs:'documentation',scripts:'utility',render:'ui',audio:'ui',sim:'service',game:'service',protocol:'types',content:'data',levels:'data',worldgen:'service'};
const pm={};for(const g in g2n){const s=g.split('/')[1];pm[g]=pats[s]||null;}
const interArr=Object.entries(inter).map(([k,c])=>{const[f,to]=k.split('->');return{from:f,to,count:c}}).sort((a,b)=>b.count-a.count);
const dir=[];const seen=new Set();for(const x of interArr){const r=inter[x.to+'->'+x.from]||0;const key=[x.from,x.to].sort().join('|');if(seen.has(key))continue;seen.add(key);dir.push(x.count>=r?{dependent:x.from,dependsOn:x.to}:{dependent:x.to,dependsOn:x.from});}
const docGroups=new Set(nodes.filter(n=>n.type==='document').map(n=>n.filePath.split('/')[0]));
const games=[...new Set(nodes.map(n=>n.filePath.split('/')[0]))];
const out={scriptCompleted:true,directoryGroups:g2n,nodeTypeGroups:typeG,
 crossCategoryEdges:Object.entries(tmap).map(([k,c])=>{const[a,b,e]=k.split('|');return{fromType:a,toType:b,edgeType:e,count:c}}),
 interGroupImports:interArr,intraGroupDensity:dens,patternMatches:pm,
 deploymentTopology:{hasDockerfile:false,hasCompose:false,hasK8s:false,hasTerraform:false,hasCI:false,infraFiles:[]},
 dataPipeline:{schemaFiles:[],migrationFiles:[],dataModelFiles:nodes.filter(n=>/\/(content|levels)\//.test(n.filePath)).map(n=>n.filePath),apiHandlerFiles:[]},
 docCoverage:{groupsWithDocs:games.filter(g=>docGroups.has(g)).length,totalGroups:games.length,coverageRatio:+(games.filter(g=>docGroups.has(g)).length/games.length).toFixed(2),undocumentedGroups:games.filter(g=>!docGroups.has(g))},
 dependencyDirection:dir,
 fileStats:{totalFileNodes:nodes.length,filesPerGroup:Object.fromEntries(Object.entries(g2n).map(([k,v])=>[k,v.length])),nodeTypeCounts:Object.fromEntries(Object.entries(typeG).map(([k,v])=>[k,v.length]))},
 fileFanIn:fin,fileFanOut:fout};
fs.writeFileSync(process.argv[3],JSON.stringify(out,null,1));process.exit(0);
}catch(e){console.error(e.stack);process.exit(1);}
