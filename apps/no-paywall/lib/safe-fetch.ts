import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { Agent, ProxyAgent, fetch } from 'undici';
export function isPublicAddress(address: string) {try {const ip = ipaddr.process(address); return ip.range() === 'unicast';} catch {return false;}}
export function validateUrl(value: string) {
 const url = new URL(value);
 if (!['https:','http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80','443'].includes(url.port))) throw new Error('Please use a public HTTP or HTTPS article URL.');
 const hostname=url.hostname.replace(/^\[|\]$/g,'');
 if(hostname === 'localhost' || hostname.endsWith('.local') || !hostname.includes('.') || (ipaddr.isValid(hostname) && !isPublicAddress(hostname))) throw new Error('Only public websites are supported.');
 return url;
}
export async function safeFetch(value: string, maxBytes=3_000_000) {
 let url = validateUrl(value);
 for(let hop=0;hop<5;hop++) {
  const addresses=await dns.lookup(url.hostname,{all:true});
  if (!addresses.length || addresses.some(a=>!isPublicAddress(a.address))) throw new Error('This address is not a public website.');
  const pinned=addresses[0];
  // Opt-in for a trusted egress proxy that independently blocks private destinations.
  const proxy=process.env.FOLIO_TRUSTED_PROXY === '1' ? process.env.HTTPS_PROXY : undefined;
  const agent=proxy ? new ProxyAgent(proxy) : new Agent({connect:{lookup:(_hostname,opts,callback)=>{ if(opts.all) callback(null,[pinned] as never); else callback(null,pinned.address,pinned.family); }}});
  try {
   const res=await fetch(url,{dispatcher:agent,redirect:'manual',signal:AbortSignal.timeout(12_000),headers:{'User-Agent':'NoPaywallReader/1.0 (public article reader)','Accept':'text/html,application/json'}});
   if([301,302,303,307,308].includes(res.status)) {const location=res.headers.get('location');await res.body?.cancel();if(!location)throw new Error('The publisher returned an invalid redirect.');url=validateUrl(new URL(location,url).href);continue;}
   if(!res.ok){await res.body?.cancel();throw new Error('The publisher has not made this page available to our reader.');}
   const type=res.headers.get('content-type')||'';
   if(!/text\/html|application\/(json|xhtml\+xml)/i.test(type)){await res.body?.cancel();throw new Error('This link is not a readable webpage. Open PDFs directly at their source.');}
   let size=0;const chunks:Uint8Array[]=[];
   if(res.body)for await(const chunk of res.body){size+=chunk.length;if(size>maxBytes)throw new Error('This page is too large to process.');chunks.push(chunk);}
   return {text:Buffer.concat(chunks).toString('utf8'),url:url.href,type};
  } finally {await agent.close();}
 }
 throw new Error('This page redirects too many times.');
}
