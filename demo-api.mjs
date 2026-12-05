import { createDemoEngine } from './demo-engine.mjs';
let local, session;
try { local=window.localStorage;session=window.sessionStorage; } catch {}
const engine=createDemoEngine(local,session);
const originalFetch=window.fetch.bind(window);
window.fetch=async(input,options={})=>{
 const url=new URL(typeof input==='string'?input:input.url,location.href);
 if(url.origin===location.origin&&url.pathname.startsWith('/api/')){
  let payload={};try{payload=options.body?JSON.parse(options.body):{};}catch{return new Response(JSON.stringify({error:'JSON invalide.'}),{status:400});}
  const result=await engine.handle(options.method||'GET',url.pathname+url.search,payload);
  return new Response(typeof result.body==='string'?result.body:JSON.stringify(result.body),{status:result.status,headers:result.headers||{'Content-Type':'application/json'}});
 }
 return originalFetch(input,options);
};
await import('./app.js');
