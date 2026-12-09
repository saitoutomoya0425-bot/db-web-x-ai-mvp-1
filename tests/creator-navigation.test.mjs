import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as jsx from 'react/jsx-runtime';
import * as directory from '../src/lib/myfans/creator-directory.ts';
import * as ui from '../src/lib/myfans/public-ui.ts';
import * as feature from '../src/lib/myfans/public-feature.ts';
import * as compose from '../src/lib/public-catalog/source-aware.ts';
import * as cursor from '../src/lib/public-catalog/source-aware-cursor.ts';

function row(n=1, slug='creator-a', name='Creator A') {
 const id=`${String(n).padStart(8,'0')}-0000-4000-8000-000000000000`;
 return {external_post_id:id,title:`公開作品 ${n}`,canonical_outbound_url:`https://myfans.jp/posts/${id}`,price:1980,currency:'JPY',media_type:'video',affiliate_link_status:'active',affiliate_url:`https://mfco.link/r/TestTokenAa${n}`,show_affiliate_cta:true,external_creator_id:`profile_slug:${slug}`,creator_profile_slug:slug,creator_display_name:name,creator_canonical_url:`https://myfans.jp/${slug}`,source_badge:'MyFans'};
}
const works=rows=>rows.map(ui.toMyFansPublicWork);
async function moduleAt(file, stubs) {
 const code=ts.transpileModule(await fs.readFile(new URL(`../${file}`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const context=vm.createContext({console,process,URL,URLSearchParams,Buffer});
 const m=new vm.SourceTextModule(code,{context,identifier:file});
 await m.link(specifier=>{
  assert.ok(Object.hasOwn(stubs,specifier),`Unexpected dependency ${specifier}`);
  const object=stubs[specifier];
  return new vm.SyntheticModule(Object.keys(object),function(){for(const [k,v]of Object.entries(object))this.setExport(k,v);},{context});
 });
 await m.evaluate(); return m.namespace;
}
function database(rows, error=null) {
 const calls=[];
 return {calls, createAdminClient:()=>({from(table){
  assert.equal(table,'myfans_approved_publication_projection');
  const call={table,ops:[]}; calls.push(call); let filtered=rows.slice(), max=Infinity;
  const q={
   select(...a){call.ops.push(['select',...a]);return q;},
   order(...a){call.ops.push(['order',...a]);return q;},
   eq(k,v){call.ops.push(['eq',k,v]);filtered=filtered.filter(r=>r[k]===v);return q;},
   gt(k,v){call.ops.push(['gt',k,v]);filtered=filtered.filter(r=>r[k]>v);return q;},
   ilike(k,v){call.ops.push(['ilike',k,v]);filtered=filtered.filter(r=>r[k].toLowerCase().includes(v.slice(1,-1).toLowerCase()));return q;},
   limit(n){max=n;call.ops.push(['limit',n]);return q;},
   then(resolve,reject){return Promise.resolve({data:filtered.slice(0,max),error}).then(resolve,reject);}
  }; return q;
 }})};
}
function creatorStubs(db, enabled=true) {return {'server-only':{},react:{cache:fn=>fn},'@/lib/supabase/admin':db,'@/lib/myfans/public-feature':{isMyFansPublicEnabled:()=>enabled},'@/lib/myfans/creator-directory':directory,'@/lib/myfans/public-ui':ui};}

test('creator links encode one path segment and reject unsafe or empty slugs',()=>{
 assert.equal(directory.creatorHref('sample.creator'),'/creators/myfans/sample.creator');
 assert.equal(directory.creatorHref('作品A'),'/creators/myfans/%E4%BD%9C%E5%93%81A');
 for(const slug of ['', '.', '..', 'a/b', 'a\\b', 'a?b', ' a', 'a\n'])assert.throws(()=>directory.creatorHref(slug));
});
test('directory groups by stable slug, never merges two creators with the same name',()=>{
 const result=directory.creatorDirectoryPage(works([row(1,'a','Same'),row(2,'a','Same'),row(3,'b','Same')]),24,false);
 assert.equal(result.creators.length,2); assert.equal(result.nextAfter,null);
 assert.ok(result.creators.every(c=>!Object.hasOwn(c,'workCount')));
});
test('directory cursor cannot duplicate a prolific creator at the scan boundary',async()=>{
 const rows=[...Array.from({length:1001},(_,n)=>row(n+1,'a')),row(2000,'b')];
 const db=database(rows); const m=await moduleAt('src/lib/queries/myfans-creators.ts',creatorStubs(db));
 const first=await m.getPublicCreators(); assert.deepEqual(first.creators.map(c=>c.slug),['a']); assert.equal(first.nextAfter,'a');
 const next=await m.getPublicCreators({after:first.nextAfter}); assert.deepEqual(next.creators.map(c=>c.slug),['b']); assert.equal(next.nextAfter,null);
 assert.ok(db.calls.every(c=>c.ops.some(o=>o[0]==='limit'&&o[1]===1000)));
});
test('directory page size preserves overflow creators for next page',()=>{
 const r=directory.creatorDirectoryPage(works(Array.from({length:25},(_,i)=>row(i+1,`creator-${String(i).padStart(2,'0')}`))),24,false);
 assert.equal(r.creators.length,24); assert.equal(r.nextAfter,'creator-23');
});
test('disabled creator feature performs zero reads and exposes no profile',async()=>{
 const db=database([row()]);const m=await moduleAt('src/lib/queries/myfans-creators.ts',creatorStubs(db,false));
 assert.equal((await m.getPublicCreators()).creators.length,0);assert.equal(await m.getPublicCreator('creator-a'),null);assert.equal((await m.getPublicCreatorWorks('creator-a')).works.length,0);assert.equal(db.calls.length,0);
});
test('profile works are scoped, paginated without duplicates, and retain exact URLs',async()=>{
 const rows=[...Array.from({length:27},(_,i)=>row(i+1)),row(99,'other')];const db=database(rows);const m=await moduleAt('src/lib/queries/myfans-creators.ts',creatorStubs(db));
 const first=await m.getPublicCreatorWorks('creator-a');const next=await m.getPublicCreatorWorks('creator-a',first.nextAfter);
 assert.equal(first.works.length,24);assert.equal(next.works.length,3);assert.equal(new Set([...first.works,...next.works].map(w=>w.externalPostId)).size,27);
 assert.ok([...first.works,...next.works].every(w=>w.creatorProfileSlug==='creator-a'));
 assert.equal(first.works[0].affiliateUrl,rows[0].affiliate_url);
});
test('invalid cursor and unavailable database do not fall back to raw/private tables',async()=>{
 const db=database([row()],{message:'unavailable'});const m=await moduleAt('src/lib/queries/myfans-creators.ts',creatorStubs(db));
 await assert.rejects(()=>m.getPublicCreators({after:'../bad'}),/INVALID_CREATOR_CURSOR/);assert.equal(db.calls.length,1);
 await assert.rejects(()=>m.getPublicCreators(),/PUBLIC_CREATORS_QUERY_FAILED/);
 await assert.rejects(()=>m.getPublicCreator('creator-a'),/PUBLIC_CREATOR_QUERY_FAILED/);
 await assert.rejects(()=>m.getPublicCreatorWorks('creator-a'),/PUBLIC_CREATOR_WORKS_QUERY_FAILED/);
});
test('creator name search is bounded and does not interpret wildcard input',async()=>{
 const db=database([row(1,'a','Alice'),row(2,'b','Bob')]);const m=await moduleAt('src/lib/queries/myfans-creators.ts',creatorStubs(db));
 const r=await m.getPublicCreators({q:'%Alice*'});assert.deepEqual(r.creators.map(c=>c.name),['Alice']);
 assert.equal(directory.cleanCreatorQuery('x'.repeat(300)).length,100);
});
test('AV catalog and search never load MyFans and bind cursors to their source',async()=>{
 process.env.SOURCE_AWARE_CURSOR_SECRET='synthetic-navigation-test';let myFansCalls=0;
 const fanza=Array.from({length:6},(_,i)=>({id:`f${i}`,product_code:`TEST${i}`,title:`AV ${i}`}));
 const m=await moduleAt('src/lib/queries/source-aware-public.ts',{'server-only':{},'@/lib/myfans/public-feature':{isMyFansPublicEnabled:()=>true},'@/lib/public-catalog/source-aware':compose,'@/lib/public-catalog/source-aware-cursor':cursor,'@/lib/queries/catalog':{getCatalogWorks:async({limit,offset})=>fanza.slice(offset,offset+limit)},'@/lib/queries/public-works':{searchVideos:async(q,limit,offset)=>fanza.slice(offset,offset+limit)},'@/lib/queries/myfans-public':{getMyFansPublicCatalogPage:async()=>{myFansCalls++;return works([row()]);},searchMyFansPublicWorksPage:async()=>{myFansCalls++;return works([row()]);}}});
 const first=await m.getSourceAwareCatalogWorks({source:'fanza',limit:4});assert.equal(first.works.length,4);assert.ok(first.works.every(w=>w.source==='fanza'));
 const second=await m.getSourceAwareCatalogWorks({source:'fanza',limit:4,cursor:first.nextCursor});assert.equal(second.works.length,2);assert.equal(second.hasMore,false);
 assert.equal((await m.getSourceAwareCatalogWorks({source:'all',cursor:first.nextCursor})).invalidCursor,true);
 const search=await m.searchSourceAwarePublicWorks('TEST',{source:'fanza',limit:4});assert.ok(search.works.every(w=>w.source==='fanza'));assert.equal(myFansCalls,0);
});
test('all 17 staged-style URL mappings survive the presentation model without normalization',()=>{
 for(let i=1;i<=17;i++){const r=row(i);const w=ui.toMyFansPublicWork(r);const cta=ui.resolveMyFansPublicCta(w);assert.equal(cta.href,r.affiliate_url);assert.equal(cta.rel,'sponsored noreferrer');assert.equal(cta.showPrDisclosure,true);assert.equal(w.detailHref,`/work/myfans/${r.external_post_id}`);}
});
test('missing, inactive and invalid affiliate links retain canonical fallback',()=>{
 for(const patch of [{affiliate_link_status:'missing'},{affiliate_link_status:'revoked'},{affiliate_url:'https://mfco.link.evil.example/r/a'},{affiliate_url:'http://mfco.link/r/a'}]){const r={...row(),...patch};const cta=ui.resolveMyFansPublicCta(ui.toMyFansPublicWork(r));assert.equal(cta.href,r.canonical_outbound_url);assert.equal(cta.showPrDisclosure,false);assert.equal(cta.rel,'noreferrer');}
});
test('work detail renders one outbound CTA and return links to the creator',async()=>{
 const artwork=await moduleAt('src/components/myfans-work-artwork.tsx',{'react/jsx-runtime':jsx,react:React,'next/image':{default:()=>null},'lucide-react':{ImageOff:()=>null}});
 const m=await moduleAt('src/components/myfans-public-work-detail.tsx',{'react/jsx-runtime':jsx,'next/link':{default:({children,...props})=>React.createElement('a',props,children)},'lucide-react':{ExternalLink:()=>null,ImageOff:()=>null},'@/components/breadcrumbs':{Breadcrumbs:()=>null},'@/components/myfans-work-artwork':artwork,'@/lib/myfans/creator-directory':directory,'@/lib/myfans/public-ui':ui});
 const w=ui.toMyFansPublicWork(row()); const html=renderToStaticMarkup(React.createElement(m.MyFansPublicWorkDetail,{work:w}));
 assert.equal((html.match(/target="_blank"/g)||[]).length,1);assert.ok(html.includes(`href="${w.affiliateUrl}"`));assert.ok(html.includes('rel="sponsored noreferrer"'));assert.ok(html.includes('PR / アフィリエイトリンクを含みます'));assert.ok(html.includes('href="/creators/myfans/creator-a"'));assert.ok(!html.includes('<img'));
});
