import { NextRequest, NextResponse } from 'next/server';
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import { safeFetch, validateUrl } from '@/lib/safe-fetch';
import { createHash } from 'node:crypto';
export const runtime='nodejs';
export const maxDuration=60;
const requests=new Map<string,number[]>();
export async function POST(req:NextRequest){
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]||'local';const now=Date.now();
 const times=(requests.get(ip)||[]).filter(t=>now-t<60000);
 if(times.length>=10)return NextResponse.json({error:'A little breather. Please try again in a minute.'},{status:429});
 if(requests.size>5000)requests.clear();requests.set(ip,[...times,now]);
 try{
  const raw=await req.text();if(raw.length>4096)throw new Error('Please enter a shorter article URL.');
  const {url:input}=JSON.parse(raw);if(typeof input!=='string')throw new Error('Please enter an article URL.');
  const url=validateUrl(input);
  let page;let title='';let doi=url.hostname==='doi.org'?url.pathname.slice(1):'';
  try {page=await safeFetch(url.href);}catch {return NextResponse.json({restricted:true, title:'This article needs another way in',options:await alternatives(doi,url.href),message:'The publisher could not provide a public readable page. Try the original site or check your library access.'});}
  const dom=new JSDOM(page.text,{url:page.url});
  try {
   const doc=dom.window.document;title=doc.title;
   doi=doi||doc.querySelector('meta[name="citation_doi"]')?.getAttribute('content')||'';
   const restricted=Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).some(s=>/"isAccessibleForFree"\s*:\s*(false|"false")/i.test(s.textContent||''));
   const article=new Readability(doc).parse();
   if(restricted||!article?.content||(article.textContent?.trim().length||0)<350){return NextResponse.json({restricted:true,title:article?.title||title,options:await alternatives(doi,page.url),message:'A full public version is not available here. These reading options may help.'});}
   const purify=createDOMPurify(dom.window);
   const content=purify.sanitize(article.content,{ALLOWED_TAGS:['p','h2','h3','h4','blockquote','ul','ol','li','em','strong','a','br','pre','code','figure','figcaption'],ALLOWED_ATTR:['href','title'],ALLOW_DATA_ATTR:false});
   return NextResponse.json({article:{id:createHash('sha256').update(page.url).digest('hex').slice(0,16),title:article.title||title,content,excerpt:article.excerpt||'',author:article.byline||'',source:new URL(page.url).hostname.replace(/^www\./,''),url:page.url,minutes:Math.max(1,Math.ceil((article.textContent||'').split(/\s+/).length/220)),category:'From the web'}});
  }finally{dom.window.close();}
 }catch(err){return NextResponse.json({error:err instanceof Error?err.message:'We couldn’t read that link. Please try another article.'},{status:400});}
}
async function alternatives(doi:string,url:string){
 const options=[{label:'Read on the publisher’s website',url,detail:'Use your subscription or the publisher’s free access.'}];
 if(doi){try{const r=await safeFetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`);const data=JSON.parse(r.text);for(const location of (data.locations||[]).filter((l:{is_oa:boolean})=>l.is_oa).slice(0,4)){const target=location.landing_page_url||location.pdf_url;if(target){validateUrl(target);options.unshift({label:location.source?.display_name||'Open-access version',url:target,detail:'Public research version indexed by OpenAlex.'});}}}catch{/* Publisher link remains available. */}}
 options.push({label:'Find access through your library',url:'https://search.worldcat.org/search?q='+encodeURIComponent(doi||url),detail:'Check participating libraries and institutional access.'});
 return options;
}
