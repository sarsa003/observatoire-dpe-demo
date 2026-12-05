// Public presentation data only. This is a browser simulation, not the production API.
const time=()=>new Date().toISOString();
const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const sentiments=['positive','negative','neutral','mixed','uncertain'];
const relevance=['yes','no','uncertain'];
const samples=[
 ['positive','Exemple fictif : appréciation favorable de Paul Eric Djomgoue après une rencontre publique.'],
 ['neutral','Exemple fictif : annonce factuelle d’une intervention de Paul Eric Djomgoue.'],
 ['negative','Exemple fictif : opinion critique envers Paul Eric Djomgoue, sans allégation factuelle.'],
 ['mixed','Exemple fictif : appréciations contrastées concernant Paul Eric Djomgoue.'],
 ['uncertain','Exemple fictif : mention de DPE sans contexte permettant de confirmer son identité.'],
 ['neutral','Exemple fictif : Paul Eric Djomgoue figure dans une liste d’intervenants.']
];
function seed(){
 const settings={candidate:'Paul Eric Djomgoue',country:'Cameroun',language:'fr',graphVersion:'v27.0',model:'demo-simulated',intervalMinutes:60,backfillDays:30,autoCollect:false,autoAnalyze:false,analysisLimit:25,dailyAnalysisLimit:100};
 const sources=Array.from({length:3},(_,i)=>({id:i+1,name:`Page de démonstration ${String.fromCharCode(65+i)} · fictive`,page_id:String(900000+i),url:'#',active:1,last_success:time(),last_error:null,created_at:time(),continuation:0}));
 const posts=[];
 for(const s of sources)for(let j=0;j<8;j++){
  const idx=(j+s.id-1)%samples.length,[tone,text]=samples[idx],id=posts.length+1,ambiguous=tone==='uncertain';
  const date=new Date(Date.now()-(j*86400000+(s.id-1)*7200000)).toISOString();
  posts.push({id,source_id:s.id,source_name:s.name,external_id:`${s.page_id}_${j+1}`,text:text+` [Démonstration ${s.id}.${j+1}]`,content_hash:`demo-version-${id}`,url:'#',published_at:date,first_seen:time(),last_seen:time(),matched_terms:[ambiguous?'DPE':'Paul Eric Djomgoue'],sentiment:id<=20?tone:'pending',relevance:ambiguous?'uncertain':'yes',confidence:id<=20?(ambiguous?.45:.85):null,explanation:'',sample:idx,review_id:null,reviewer:null,review_note:null,reviewed_at:null});
 }
 // Fill seeded analyses separately for easy reuse after a simulated job.
 for(const p of posts)if(p.sentiment!=='pending')Object.assign(p,analysis(p));
 return {version:1,created:time(),settings,sources,posts,keywords:[{id:1,term:'Paul Eric Djomgoue',mode:'include'},{id:2,term:'DPE',mode:'include'}],reviews:[],jobs:[],audit:[],attempts:[]};
}
function analysis(post){const [sentiment,evidence]=samples[post.sample];return {sentiment,relevance:sentiment==='uncertain'?'uncertain':'yes',confidence:sentiment==='uncertain'?.45:.85,explanation:'Étiquette illustrative prédéfinie pour la démonstration. Aucun modèle réel n’a analysé ce texte.',evidence,model:'demo-simulated',analyzed_at:time(),created_at:time(),prompt_version:'demo-v1',input_tokens:0,output_tokens:0};}
function error(status,message){const err=new Error(message);err.status=status;throw err;}
function required(value,max=200){if(typeof value!=='string'||!value.trim()||value.length>max)error(400,'Valeur manquante ou trop longue.');return value.trim();}
const nextId=items=>Math.max(0,...items.map(x=>x.id))+1;
const needsReview=p=>p.relevance==='uncertain'||!p.review_id&&(p.sentiment==='pending'||p.sentiment==='uncertain'||p.confidence<.7);
export function createDemoEngine(storage,sessionStorage){
 const key='observatoire-public-demo-v1';let state;
 try{const loaded=JSON.parse(storage?.getItem(key)||'null');if(loaded?.version===1&&Array.isArray(loaded.posts)&&Date.now()-Date.parse(loaded.created)<14*86400000)state=loaded;}catch{}
 state??=seed();
 let signedIn=false;try{signedIn=sessionStorage?.getItem(key)==='signed-in';}catch{}
 const user={id:1,username:'demo',role:'admin',active:1,created_at:state.created};
 function save(){try{storage?.setItem(key,JSON.stringify(state));}catch{}}
 function audit(action,detail=''){state.audit.unshift({id:nextId(state.audit),action,detail,username:'demo',created_at:time()});state.audit=state.audit.slice(0,100);}
 function selected(params){
  for(const field of ['from','to'])if(params.get(field)){const date=params.get(field),d=new Date(date+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)error(400,'Date invalide.');}
  if(params.get('from')&&params.get('to')&&params.get('from')>params.get('to'))error(400,'Période invalide.');
  return state.posts.filter(p=>{
   const day=new Date(Date.parse(p.published_at)+3600000).toISOString().slice(0,10);
   return (!params.get('from')||day>=params.get('from'))&&(!params.get('to')||day<=params.get('to'))&&(!params.get('q')||normalize(p.text+' '+p.source_name).includes(normalize(params.get('q'))))&&(!params.get('source')||p.source_id===Number(params.get('source')))&&(!params.get('sentiment')||p.sentiment===params.get('sentiment'))&&(!params.get('relevance')||p.relevance===params.get('relevance'))&&(params.get('review')!=='1'||needsReview(p));
  }).sort((a,b)=>b.published_at.localeCompare(a.published_at)||b.id-a.id);
 }
 function job(kind){
  const id=nextId(state.jobs),result=kind==='collect'?{sources:state.sources.filter(s=>s.active).length,postsRead:24,mentionsStored:0,partial:0,errors:[]}:{analyzed:0,failed:0,limitReached:false,inputTokens:0,outputTokens:0,errors:[]};
  if(kind==='collect'){
   const active=new Set(state.sources.filter(s=>s.active).map(s=>s.id));
   const match=(text,term)=>new RegExp(`(^|[^\\p{L}\\p{N}])${normalize(term).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}($|[^\\p{L}\\p{N}])`,'u').test(normalize(text));
   for(const p of state.posts)if(active.has(p.source_id)&&state.keywords.some(k=>k.mode==='include'&&match(p.text,k.term))&&!state.keywords.some(k=>k.mode==='exclude'&&match(p.text,k.term))){p.last_seen=time();result.mentionsStored++;}
   for(const s of state.sources)if(s.active){s.last_success=time();s.last_error=null;}
  }else{
   const used=state.attempts.filter(a=>a.created_at.slice(0,10)===time().slice(0,10)).length;
   const limit=Math.max(0,Math.min(state.settings.analysisLimit,state.settings.dailyAnalysisLimit-used));result.limitReached=limit===0;
   for(const p of state.posts.filter(p=>p.sentiment==='pending'&&!p.review_id).slice(0,limit)){Object.assign(p,analysis(p));state.attempts.push({post_id:p.id,created_at:time(),status:'completed'});result.analyzed++;}
  }
  state.jobs.unshift({id,kind,status:result.limitReached?'partial':'completed',created_at:time(),started_at:time(),finished_at:time(),result,error:null});state.jobs=state.jobs.slice(0,30);audit('demo.job',kind);save();return id;
 }
 if(!state.jobs.length)job('collect');
 async function handle(method,route,data={}){
  try{
   const url=new URL(route,'https://demo.invalid'),path=url.pathname.replace(/^\/api/,'')||'/',p=url.searchParams;
   if(path==='/session')return ok({demo:true,demoAccount:{username:'demo',password:'demo'},user:signedIn?user:null,csrf:'demo-browser-only',setupNeeded:false,setupAllowed:false});
   if(path==='/login'&&method==='POST'){if(data.username!=='demo'||data.password!=='demo')error(401,'Utilisez demo / demo pour cette démonstration.');signedIn=true;try{sessionStorage?.setItem(key,'signed-in');}catch{}return ok({user,csrf:'demo-browser-only'});}
   if(path==='/logout'&&method==='POST'){signedIn=false;try{sessionStorage?.removeItem(key);}catch{}return ok({ok:true});}
   if(!signedIn)error(401,'Connexion requise.');
   if(path==='/state')return ok({demo:true,user,settings:state.settings,providers:{meta:{configured:true,managedBy:'environment'},openai:{configured:true,managedBy:'environment'}},sources:state.sources,keywords:state.keywords,counts:{mentions:state.posts.length,needsReview:state.posts.filter(needsReview).length},dailyAnalysisUsed:state.attempts.filter(a=>a.created_at.slice(0,10)===time().slice(0,10)).length,jobs:state.jobs,database:{engine:'Browser demo',schemaVersion:1}});
   if(['/posts','/summary','/export'].includes(path)){
    const rows=selected(p);
    if(path==='/posts'){const page=Math.max(1,Number(p.get('page'))||1);return ok({items:rows.slice((page-1)*50,page*50),total:rows.length,page,pageSize:50});}
    if(path==='/summary'){
     const daily=new Map(),tones=new Map();for(const row of rows){const day=new Date(Date.parse(row.published_at)+3600000).toISOString().slice(0,10);daily.set(day,(daily.get(day)||0)+1);const key=row.sentiment+':'+row.relevance;tones.set(key,(tones.get(key)||0)+1);}
     return ok({stats:{total:rows.length,analyzed:rows.filter(r=>r.relevance==='yes'&&r.sentiment!=='pending').length,positive:rows.filter(r=>r.relevance==='yes'&&r.sentiment==='positive').length,needsReview:rows.filter(needsReview).length},daily:[...daily].sort().map(([day,count])=>({day,count})),tones:[...tones].map(([key,count])=>{const [sentiment,relevance]=key.split(':');return {sentiment,relevance,count};})});
    }
    const cell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const records=[['Type','Date','Source fictive','Texte fictif','Tonalité illustrative','Pertinence','Revu par'],...rows.map(r=>['DÉMONSTRATION FICTIVE',r.published_at,r.source_name,r.text,r.sentiment,r.relevance,r.reviewer])];return {status:200,body:'\ufeff'+records.map(r=>r.map(cell).join(';')).join('\r\n'),headers:{'Content-Type':'text/csv; charset=utf-8'}};
   }
   const detail=path.match(/^\/posts\/(\d+)\/(history|review)$/);
   if(detail){const post=state.posts.find(x=>x.id===Number(detail[1]));if(!post)error(404,'Mention introuvable.');if(detail[2]==='history')return ok({versions:[{text:post.text,observed_at:post.first_seen}],analyses:post.model?[{...analysis(post),created_at:post.analyzed_at}]:[],reviews:state.reviews.filter(r=>r.post_id===post.id),attempts:[]});
    if(!sentiments.includes(data.sentiment)||!relevance.includes(data.relevance))error(400,'Évaluation invalide.');if(data.contentHash!==post.content_hash)error(409,'Rechargez le contenu.');
    const review={id:nextId(state.reviews),post_id:post.id,username:'demo',sentiment:data.relevance==='yes'?data.sentiment:'uncertain',relevance:data.relevance,note:String(data.note||'').slice(0,2000),created_at:time()};state.reviews.push(review);Object.assign(post,{sentiment:review.sentiment,relevance:review.relevance,review_id:review.id,reviewer:'demo',review_note:review.note,reviewed_at:review.created_at});audit('demo.review',String(post.id));save();return ok({ok:true});
   }
   if(path==='/keywords'&&method==='POST'){const term=required(data.term,100);if(!['include','exclude'].includes(data.mode))error(400,'Règle invalide.');if(state.keywords.some(k=>normalize(k.term)===normalize(term)&&k.mode===data.mode))error(409,'Expression déjà présente.');state.keywords.push({id:nextId(state.keywords),term,mode:data.mode});audit('demo.keyword',term);save();return ok({ok:true});}
   if(/^\/keywords\/\d+$/.test(path)&&method==='DELETE'){state.keywords=state.keywords.filter(k=>k.id!==Number(path.split('/')[2]));save();return ok({ok:true});}
   if(path==='/sources'&&method==='POST'){const name=required(data.name,100),pageId=required(data.pageId,40);if(!/^\d{3,40}$/.test(pageId))error(400,'ID numérique requis.');const url=new URL(data.url);if(url.protocol!=='https:'||!['www.facebook.com','facebook.com','m.facebook.com'].includes(url.hostname)||url.username||url.password)error(400,'URL Facebook HTTPS requise.');if(state.sources.some(s=>s.page_id===pageId))error(409,'Page déjà présente.');state.sources.push({id:nextId(state.sources),name,page_id:pageId,url:url.href,active:1,last_success:null,last_error:null,created_at:time(),continuation:0});audit('demo.source',name);save();return ok({ok:true});}
   if(/^\/sources\/\d+$/.test(path)&&method==='PATCH'){const source=state.sources.find(s=>s.id===Number(path.split('/')[2]));if(!source)error(404,'Source introuvable.');if(typeof data.active==='boolean')source.active=Number(data.active);if(data.reset)source.last_success=null;save();return ok({ok:true});}
   if(path==='/settings'&&method==='PATCH'){if(data.autoCollect||data.autoAnalyze)error(400,'La démonstration publique propose uniquement des travaux simulés lancés manuellement.');for(const [name,min,max] of [['intervalMinutes',15,1440],['backfillDays',1,365],['analysisLimit',1,100],['dailyAnalysisLimit',1,1000]])if(data[name]!==undefined&&(!Number.isInteger(data[name])||data[name]<min||data[name]>max))error(400,'Paramètre numérique invalide.');for(const name of ['intervalMinutes','backfillDays','analysisLimit','dailyAnalysisLimit'])if(data[name]!==undefined)state.settings[name]=data[name];audit('demo.settings');save();return ok({ok:true});}
   if(path==='/jobs'&&method==='POST'){if(!['collect','analyze'].includes(data.kind))error(400,'Travail invalide.');return ok({id:job(data.kind)});}
   if(path==='/users'&&method==='GET')return ok({users:[user]});
   if(path==='/audit'&&method==='GET')return ok({events:state.audit});
   if(['/password','/credentials'].includes(path)||path.startsWith('/users'))error(403,'Les comptes et clés sont désactivés dans cette démonstration. Aucune donnée réelle à saisir.');
   error(404,'Fonction indisponible dans la démonstration.');
  }catch(err){return {status:err.status||400,body:{error:err.status?err.message:'Données invalides pour cette simulation.'}};}
 }
 return {handle};
}
function ok(body){return {status:200,body};}
