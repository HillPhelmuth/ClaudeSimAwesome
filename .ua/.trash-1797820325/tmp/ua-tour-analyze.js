const fs=require('fs');
try{
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const nodes=d.nodes||[],edges=d.edges||[],layers=d.layers||[];
const ids=new Set(nodes.map(n=>n.id));const byId={};nodes.forEach(n=>byId[n.id]=n);
const fin={},fout={};nodes.forEach(n=>{fin[n.id]=new Set();fout[n.id]=new Set();});
for(const e of edges){if(!ids.has(e.source)||!ids.has(e.target)||e.source===e.target)continue;fin[e.target].add(e.source);fout[e.source].add(e.target);}
const fi=id=>fin[id].size,fo=id=>fout[id].size;
const fanInRanking=nodes.map(n=>({id:n.id,fanIn:fi(n.id),name:n.name})).sort((a,b)=>b.fanIn-a.fanIn).slice(0,20);
const fanOutRanking=nodes.map(n=>({id:n.id,fanOut:fo(n.id),name:n.name})).sort((a,b)=>b.fanOut-a.fanOut).slice(0,20);
const fos=nodes.map(n=>fo(n.id)).sort((a,b)=>b-a),fis=nodes.map(n=>fi(n.id)).sort((a,b)=>a-b);
const foT=fos[Math.floor(fos.length*0.1)]||0,fiT=fis[Math.floor(fis.length*0.25)]||0;
const EP=['index.ts','index.js','main.ts','main.js','main.tsx','main.jsx','app.ts','app.js','server.ts','server.js','mod.rs','main.go','main.py','main.rs','manage.py','app.py','wsgi.py','asgi.py','run.py','__main__.py','Application.java','Main.java','Program.cs','config.ru','index.php','App.swift','Application.kt','main.cpp','main.c'];
const cands=[];
for(const n of nodes){let s=0;const fp=n.filePath||'';const depth=fp.split('/').length-1;
 if(n.type==='document'){if(/^README\.md$/i.test(fp))s+=5;else if(depth===0&&fp.endsWith('.md'))s+=2;}
 else if(n.type==='file'){if(EP.includes(n.name))s+=3;if(depth<=1)s+=1;if(fo(n.id)>=foT&&fo(n.id)>0)s+=1;if(fi(n.id)<=fiT)s+=1;}
 if(s>0)cands.push({id:n.id,score:s,name:n.name,summary:n.summary});}
cands.sort((a,b)=>b.score-a.score);const entryPointCandidates=cands.slice(0,5);
const start=(cands.find(c=>byId[c.id].type==='file')||{}).id;
const order=[],depthMap={},byDepth={};
if(start){const q=[start];depthMap[start]=0;while(q.length){const c=q.shift();order.push(c);(byDepth[depthMap[c]]=byDepth[depthMap[c]]||[]).push(c);
 for(const e of edges){if(e.source===c&&(e.type==='imports'||e.type==='calls')&&ids.has(e.target)&&!(e.target in depthMap)){depthMap[e.target]=depthMap[c]+1;q.push(e.target);}}}}
const pick=n=>({id:n.id,name:n.name,type:n.type,summary:n.summary});
const nonCodeFiles={documentation:nodes.filter(n=>n.type==='document').map(pick),infrastructure:nodes.filter(n=>['service','pipeline','resource'].includes(n.type)).map(pick),data:nodes.filter(n=>['table','schema','endpoint'].includes(n.type)).map(pick),config:nodes.filter(n=>n.type==='config').map(pick)};
const rel=new Set(edges.filter(e=>e.type==='imports'||e.type==='calls').map(e=>e.type+'|'+e.source+'|'+e.target));
const adj={};edges.forEach(e=>{if(!ids.has(e.source)||!ids.has(e.target))return;(adj[e.source]=adj[e.source]||new Set()).add(e.target);(adj[e.target]=adj[e.target]||new Set()).add(e.source);});
let clusters=[];const used=new Set();
for(const k of rel){const[t,a,b]=k.split('|');if(a<b&&rel.has(t+'|'+b+'|'+a)){const key=a+'|'+b;if(used.has(key))continue;used.add(key);
 const cl=new Set([a,b]);let grew=true;while(grew&&cl.size<5){grew=false;for(const n of nodes){if(cl.has(n.id)||cl.size>=5)continue;let c=0;for(const m of cl)if(adj[n.id]&&adj[n.id].has(m))c++;if(c>=2){cl.add(n.id);grew=true;}}}
 const arr=[...cl];let ec=0;for(const e of edges)if(cl.has(e.source)&&cl.has(e.target))ec++;clusters.push({nodes:arr,edgeCount:ec});}}
// fallback: dense neighborhoods
if(clusters.length<5){for(const n of nodes){const nb=[...(fout[n.id]||[])].filter(m=>fout[m]&&[...fout[m]].some(x=>fout[n.id].has(x)));if(nb.length>=2){const cl=new Set([n.id,...nb.slice(0,4)]);let ec=0;for(const e of edges)if(cl.has(e.source)&&cl.has(e.target))ec++;clusters.push({nodes:[...cl],edgeCount:ec});}}}
clusters.sort((a,b)=>b.edgeCount-a.edgeCount);const seen=new Set();clusters=clusters.filter(c=>{const k=c.nodes.slice().sort().join();if(seen.has(k))return false;seen.add(k);return true;}).slice(0,10);
const nodeSummaryIndex={};nodes.forEach(n=>nodeSummaryIndex[n.id]={name:n.name,type:n.type,summary:n.summary});
fs.writeFileSync(process.argv[3],JSON.stringify({scriptCompleted:true,entryPointCandidates,fanInRanking,fanOutRanking,bfsTraversal:{startNode:start,order,depthMap,byDepth},nonCodeFiles,clusters,layers:{count:layers.length,list:layers},nodeSummaryIndex,totalNodes:nodes.length,totalEdges:edges.length},null,1));
process.exit(0);}catch(e){console.error(e.stack);process.exit(1);}
