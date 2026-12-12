import {defaults} from "../public/book-config.js";

import {coverStorageKey} from "./book-cover.mjs";
import {setGift} from "./gift-rules.mjs";

export const baseId="app1GKtwLvn6ArPBr";
const tables={settings:"tblbP03mxdeWGZtFQ",pages:"tbl2Gtum2FJFZSNUs",gifts:"tblZlzeu94X3shjHd",users:"tblwlm88LBPlX9eQi"};
const attachmentFields={Cover:"fldzPus0bWQlxFSdn",Layout:"fldx03l7sZ4jWlknh",Receipt:"fldmnM300oUXeo1xJ"};
// A stamp is computed from the source of truth, including moderation and receipt
// replacement. Existing rows and interrupted writes automatically appear as pending.
const indexSQL=`SELECT 'settings' AS kind,slug AS key,revision||':'||COALESCE(owner_user,'') AS stamp FROM settings
 UNION ALL SELECT 'settings','book','0' WHERE NOT EXISTS(SELECT 1 FROM settings WHERE slug='book')
 UNION ALL SELECT 'pages',id,revision||':'||hidden||':'||deleted||':'||book_key FROM pages
 UNION ALL SELECT 'gifts',g.page,g.receipt||':'||g.status||':'||COALESCE(g.fils,0)||':'||COALESCE(g.confirmed,'')||':'||p.book_key||':'||COALESCE(g.receipt_fils,0)||':'||g.auto FROM gifts g JOIN pages p ON p.id=g.page
 UNION ALL SELECT 'users',u.id,u.role||':'||u.last_login||':'||COALESCE(u.name,'')||':'||COALESCE((SELECT group_concat(slug) FROM settings WHERE owner_user=u.id),'') FROM users u`;
const pendingSQL="SELECT i.* FROM ("+indexSQL+") i LEFT JOIN airtable_sync s ON s.id=i.kind||'/'||i.key WHERE COALESCE(s.stamp,'')<>i.stamp";
const q=(db,sql,...params)=>db.prepare(sql).bind(...params);
export async function syncStatus(env){
 const count=await q(env.DB,"SELECT COUNT(*) AS n FROM ("+pendingSQL+")").first();
 const last=await q(env.DB,"SELECT MAX(synced_at) AS synced FROM airtable_sync").first();
 return {configured:!!env.AIRTABLE_TOKEN,pending:count.n,lastSync:last.synced||null,baseUrl:"https://airtable.com/"+baseId};
}
async function airtable(env,url,method,body){
 const response=await fetch(url,{method,headers:{Authorization:"Bearer "+env.AIRTABLE_TOKEN,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error(response.status===429?"Airtable طلب مهلة. أعد المزامنة بعد دقيقة.":response.status===401||response.status===403?"تحقّق من صلاحيات مفتاح Airtable على قاعدة الدفتر.":"لم يكتمل الحفظ في Airtable ("+response.status+").");
 return response.json();
}
function toBase64(bytes){
 const a=new Uint8Array(bytes),chunks=[];
 for(let i=0;i<a.length;i+=16384)chunks.push(String.fromCharCode(...a.subarray(i,i+16384)));
 return btoa(chunks.join(""));
}
async function recordData(env,kind,key){
 const db=env.DB;
 if(kind==="settings"){
   const s=await q(db,"SELECT * FROM settings WHERE slug=?",key).first();
   const content={...defaults,...JSON.parse(s?.content||"{}"),deletedAt:s?.deleted_at??null};
   const image=content.photo.match(/^\/api\/book\/image\/cover\/([a-f0-9-]+)(?:\?|$)/);
   const ownerEmail=s?.owner_user?(await q(db,"SELECT email FROM users WHERE id=?",s.owner_user).first())?.email:null;
   return {fields:{Key:key,Title:content.title,Content:JSON.stringify(content),OwnerEmail:ownerEmail||null},slot:"Cover",
     file:image?{key:coverStorageKey(key,image[1]),name:image[1]+".jpg",type:"image/jpeg"}:{name:"graduation-portrait.webp",type:"image/webp",base64:env.DEFAULT_PORTRAIT}};
 }
 if(kind==="pages"){
   const p=await q(db,"SELECT id,name,published,hidden,deleted,book_key,content,created,revision FROM pages WHERE id=?",key).first();
   const content=JSON.stringify({created:p.created,revision:p.revision,items:JSON.parse(p.content)});
   return {fields:{Key:key,Book:p.book_key,Author:p.name,Visibility:p.deleted?"deleted":p.hidden?"hidden":p.published?"published":"draft",Content:content.length<85000?content:"Layout"},slot:"Layout",
     file:content.length<85000?null:{name:"layout-"+p.revision+".json",type:"application/json",bytes:new TextEncoder().encode(content)}};
 }
 if(kind==="users"){
   const u=await q(db,"SELECT * FROM users WHERE id=?",key).first();
   const books=(await q(db,"SELECT slug FROM settings WHERE owner_user=? ORDER BY id",key).all()).results.map(r=>r.slug).join("\n");
   return {fields:{Key:u.email,Name:u.name||"",Role:u.role,Books:books,Created:new Date(u.created).toISOString(),LastLogin:new Date(u.last_login).toISOString()},slot:null,file:null};
 }
 const g=await q(db,"SELECT g.*,p.book_key FROM gifts g JOIN pages p ON p.id=g.page WHERE g.page=?",key).first();
 return {fields:{Key:key,Book:g.book_key,Page:g.page,Recipient:g.recipient,Reference:g.reference,Status:g.status,AmountFils:g.fils,ConfirmedRef:g.confirmed,
   ReceiptName:g.receipt_name||"",ReceiptAmountFils:g.receipt_fils,ReceiptDate:g.receipt_date||"",AutoApproved:!!g.auto},slot:"Receipt",
   file:{name:g.receipt.split("/")[1]+".jpg",type:"image/jpeg",key:g.receipt}};
}
async function sendRecord(env,row){
 const data=await recordData(env,row.kind,row.key), table=tables[row.kind];
 const url="https://api.airtable.com/v0/"+baseId+"/"+table;
 const result=await airtable(env,url,"PATCH",{performUpsert:{fieldsToMergeOn:["Key"]},records:[{fields:data.fields}]});
 const remote=result.records[0], existing=(data.slot&&remote.fields[data.slot])||[];
 if(!data.file&&!existing.length)return;
 if(data.file&&existing.length===1&&existing[0].filename===data.file.name)return;
 if(existing.length)await airtable(env,url+"/"+remote.id,"PATCH",{fields:{[data.slot]:[]}});
 if(!data.file)return;
 const file=data.file;let encoded=file.base64;
 if(!encoded){const object=file.key?await env.BUCKET.get(file.key):null;const bytes=file.bytes||(object&&await object.arrayBuffer());if(!bytes)throw Error("ملف الصورة غير متاح للمزامنة.");encoded=toBase64(bytes);}
 await airtable(env,"https://content.airtable.com/v0/"+baseId+"/"+remote.id+"/"+attachmentFields[data.slot]+"/uploadAttachment","POST",{contentType:file.type,filename:file.name,file:encoded});
}
export async function syncPending(env,maximum=3,only=null){
 if(!env.AIRTABLE_TOKEN)return {configured:false};
 const db=env.DB;
 const query=pendingSQL+(only?" AND i.kind=? AND i.key=?":"")+" LIMIT ?";
 const rows=(await q(db,query,...(only||[]),maximum).all()).results;
 let completed=0;
 for(const row of rows){
   const id=row.kind+"/"+row.key,lease=crypto.randomUUID(),now=Date.now();
   const claim=await q(db,"INSERT INTO airtable_sync(id,lease,expires) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET lease=excluded.lease,expires=excluded.expires WHERE airtable_sync.expires<?",id,lease,now+90000,now).run();
   if(!claim.meta.changes)continue;
   try{
     await sendRecord(env,row);
     await q(db,"UPDATE airtable_sync SET stamp=?,synced_at=? WHERE id=? AND lease=?",row.stamp,Date.now(),id,lease).run();completed++;
   }finally{await q(db,"UPDATE airtable_sync SET lease=NULL,expires=0 WHERE id=? AND lease=?",id,lease).run();}
   if(rows.length>1)await new Promise(resolve=>setTimeout(resolve,300));
 }
 return {completed,...await syncStatus(env)};
}

// Edits made in Airtable come back to the site: a gift's status or amount, and whether a page is shown.
// Airtable stamps EditedAt on those fields; we read everything edited since the last pull.
async function editedSince(env,table,fields,since){
 const out=[];let offset="";
 do{
   const u=new URL("https://api.airtable.com/v0/"+baseId+"/"+table);
   u.searchParams.set("filterByFormula","IS_AFTER({EditedAt},'"+since+"')");
   for(const f of fields)u.searchParams.append("fields[]",f);
   u.searchParams.set("pageSize","100");if(offset)u.searchParams.set("offset",offset);
   const page=await airtable(env,u.href,"GET");
   out.push(...page.records);offset=page.offset||"";
 }while(offset&&out.length<1000);
 return out;
}
export async function pullChanges(env){
 if(!env.AIRTABLE_TOKEN)return {configured:false};
 const db=env.DB,since=(await q(db,"SELECT value FROM airtable_pull WHERE id='cursor'").first())?.value||"2000-01-01T00:00:00.000Z";
 const started=new Date(Date.now()-120000).toISOString();
 let applied=0,skipped=0;
 for(const r of await editedSince(env,tables.gifts,["Key","Status","AmountFils","ConfirmedRef"],since)){
   const f=r.fields,g=await q(db,"SELECT status,fils,confirmed FROM gifts WHERE page=?",f.Key||"").first();
   const status=String(f.Status||"").trim().toLowerCase(),fils=f.AmountFils==null?null:Math.round(Number(f.AmountFils));
   if(!g||!["approved","rejected","pending"].includes(status))continue;
   if(g.status===status&&(status!=="approved"||(g.fils===fils&&(!f.ConfirmedRef||f.ConfirmedRef===g.confirmed))))continue;
   try{await setGift(db,f.Key,{status,fils,reference:f.ConfirmedRef||""});applied++;}catch{skipped++;}
 }
 for(const r of await editedSince(env,tables.pages,["Key","Visibility"],since)){
   const f=r.fields,v=String(f.Visibility||"").trim().toLowerCase(),p=await q(db,"SELECT hidden,deleted,published FROM pages WHERE id=?",f.Key||"").first();
   if(!p||!["hidden","published","deleted"].includes(v))continue;
   const hidden=v==="hidden"?1:0,deleted=v==="deleted"?1:0;
   if(v==="published"&&!p.published){skipped++;continue;}
   if(p.hidden===hidden&&p.deleted===deleted)continue;
   await q(db,"UPDATE pages SET hidden=?,deleted=? WHERE id=?",hidden,deleted,f.Key).run();applied++;
 }
 await q(db,"INSERT INTO airtable_pull(id,value) VALUES('cursor',?) ON CONFLICT(id) DO UPDATE SET value=excluded.value",started).run();
 return {applied,skipped,...await syncStatus(env)};
}
