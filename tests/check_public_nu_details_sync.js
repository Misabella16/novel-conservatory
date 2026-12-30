'use strict';
// Owner-only publication of Novel Updates details: allowlist, precedence, withdrawal.
const fs=require('fs'),assert=require('assert/strict');
const priv=fs.readFileSync('private/_worker.js','utf8'),pub=fs.readFileSync('public/_worker.js','utf8');
const html=fs.readFileSync('public/index.html','utf8'),admin=fs.readFileSync('private/admin/public-site.html','utf8');
const cut=(a,b)=>{const i=priv.indexOf(a),j=priv.indexOf(b,i);assert.ok(i>=0&&j>i,a);return priv.slice(i,j)};
const catalogue=[{id:1,title:'A',tags:[],genres:[],synopsis:''},{id:2,title:'B',tags:['Own'],genres:['Drama'],synopsis:'Own words',metadataReview:'source-reviewed'},{id:3,title:'C'}];
const nu={1:{synopsis:'S'.repeat(3000),tags:Array.from({length:60},(_,i)=>'Tag '+String.fromCharCode(65+i%26)+i),genres:['Fantasy','Smut'],nuChapterSourceText:'83 Chapters',nuOriginalSourceStatus:'Completed',nuTranslationSourceStatus:'Yes',cover:'https://cdn.novelupdates.com/x.jpg',privateCover:true,nuCoverUrl:'https://cdn.novelupdates.com/x.jpg',metadataOrigin:'nu',notes:'secret'},
 2:{synopsis:'Other',tags:['Extra'],genres:['Action'],nuChapterSourceText:'10 Chapters'}};
const live=new Map([[1,JSON.stringify({cover:'/api/community/image?id=kept',tags:['Public tag']})]]);
let writes=0,audits=0;
const db=(rows)=>({prepare:q=>({bind:(...a)=>({all:async()=>({results:rows(q,a)}),run:async()=>{writes++;
 if(/^UPDATE/.test(q)){const [after,id,old]=a;if(live.get(id)!==old)return {meta:{changes:0}};live.set(id,after)}else live.set(a[0],a[1]);return {meta:{changes:1}}}})})});
const env={ASSETS:{fetch:async()=>new Response(JSON.stringify(catalogue))},
 DB:db((q,a)=>q.includes('novel_edits')?[]:a.filter(k=>nu[k.split(':')[1]]).map(k=>({key:k,value:JSON.stringify(nu[k.split(':')[1]])}))),
 COMMUNITY_DB:db((q,a)=>a.filter(i=>live.has(i)).map(i=>({novel_id:i,patch_json:live.get(i)})))};
const epub=priv.match(/(?:const|function) epubSubjects[\s\S]*?\n(?:\};?|const |function )/)[0].replace(/\n(?:const |function )$/,'\n');
const sync=new Function('audit','respond',[
 "const textField=(v,max)=>String(v??'').trim().slice(0,max);","const textArray=v=>Array.isArray(v)?v.slice(0,24):[];","const safeLink=v=>v;","const translationStatuses=new Set(['completed']);",
 epub,cut('const mergeEpubTags=','async function privateEpubIngestRoute'),"const privateNuPageKey=id=>'private-nu-page:'+id;",
 cut('const PUBLIC_EDITOR_FIELDS=','async function syncPublicEditorialPatch'),'return publicNuDetailsSync;'].join('\n'))(async()=>{audits++},(x,status=200)=>({status,...x}));
const req={url:'https://private.example/api'};
(async()=>{
 const before=live.get(1);
 const look=await sync(req,env,'o@example.com',{});assert.equal(writes,0);assert.equal(look.readOnly,true);
 assert.deepEqual(look.results.map(x=>[x.id,x.status]),[[1,'ready'],[2,'ready']]);
 assert.equal((await sync(req,env,'o',{apply:true})).status,403);assert.equal(writes,0);
 await sync(req,env,'o',{apply:true,confirmation:'PUBLISH NU DETAILS'});assert.equal(audits,1);
 const a=JSON.parse(live.get(1)),b=JSON.parse(live.get(2));
 assert.equal(a.synopsis.length,3000);assert.equal(a.tags.length,61);assert.equal(a.tags[0],'Public tag');assert.equal(a.cover,'/api/community/image?id=kept');
 assert.equal(a.nuChapterSourceText,'83 Chapters');assert.equal(a.metadataOrigin,'nu');
 for(const k of ['notes','nuCoverUrl','privateCover'])assert.equal(k in a,false);
 assert.deepEqual(Object.keys(b).sort(),['nuChapterSourceText','publicNuAdded']);
 const n=writes;await sync(req,env,'o',{apply:true,confirmation:'PUBLISH NU DETAILS'});assert.equal(writes,n,'second run changes nothing');
 await sync(req,env,'o',{withdraw:true,apply:true,confirmation:'WITHDRAW NU DETAILS'});
 assert.deepEqual(JSON.parse(live.get(1)),JSON.parse(before));assert.deepEqual(JSON.parse(live.get(2)),{});
 assert.ok(priv.indexOf("if(role!=='owner'||!strictOrigin(request))return respond({error:'Owner access required'},403);")<priv.indexOf("if(body.source==='nu')return publicNuDetailsSync"));
 assert.doesNotMatch(cut('const PUBLIC_NU_STATUS=','async function syncPublicEditorialPatch'),/IMAGES|EPUB_|followersNotice/);
 assert.doesNotMatch(pub.match(/const allowed=new Set\(\[[^\]]*\]\);\n   const overrides/)[0],/publicNuAdded|private/);
 assert.match(html,/Details from Novel Updates/);assert.match(html,/const isReviewed=d=>!!\(d\.metadataReview/);
 assert.match(admin,/id="nu-sync-preview"/);assert.match(admin,/WITHDRAW NU DETAILS/);
 console.log('Owner-only Novel Updates details: preview, publish, precedence, withdrawal: PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
