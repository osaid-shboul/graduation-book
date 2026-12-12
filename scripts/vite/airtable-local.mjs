import { readFile,writeFile,rename } from "node:fs/promises";
import { resolve } from "node:path";

// This endpoint exists only in the local Vite dev server. Production uses a Worker secret.
export function airtableLocal(){
 return {name:"graduation-airtable-local",apply:"serve",configureServer(server){
  // Local workerd does not dispatch scheduled events. Retry the durable
  // pending queue while this preview is running, even with the browser closed.
  let busy=false;
  const timer=setInterval(async()=>{
    const address=server.httpServer?.address();
    if(busy||!address||typeof address==="string")return;
    busy=true;
    try{
      const result=await fetch("http://127.0.0.1:"+address.port+"/api/book/airtable",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(85000)});
      await result.arrayBuffer();
    }catch{/* The next tick retries once the local server is ready. */}
    finally{busy=false;}
  },120000);
  timer.unref();server.httpServer?.once("close",()=>clearInterval(timer));
  server.middlewares.use("/local/airtable-token",async(req,res)=>{
   res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");
   const reply=(status,value)=>{res.statusCode=status;res.end(JSON.stringify(value));};
   const host=req.headers.host||"";
   if(req.method!=="POST" || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || req.headers.origin!=="http://"+host ||
     !["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress) || req.headers["content-type"]!=="application/json")return reply(403,{error:"إعداد محلي فقط."});
   try{
    let data="";for await(const chunk of req){data+=chunk;if(data.length>700)return reply(400,{error:"قيمة غير صالحة."});}
    const token=JSON.parse(data).token;
    if(typeof token!=="string"||!/^pat[A-Za-z0-9._-]{20,400}$/.test(token))return reply(400,{error:"صيغة مفتاح Airtable غير صحيحة."});
    const result=await fetch("https://api.airtable.com/v0/app1GKtwLvn6ArPBr/tblbP03mxdeWGZtFQ?maxRecords=1",{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(12000)});
    if(!result.ok)return reply(400,{error:"المفتاح لا يستطيع قراءة قاعدة دفتر التخرّج."});
    const path=resolve(server.config.root,".dev.vars");
    let existing="";try{existing=await readFile(path,"utf8");}catch(e){if(e.code!=="ENOENT")throw e;}
    const updated=existing.split(/\r?\n/).filter(line=>!/^\s*AIRTABLE_TOKEN\s*=/.test(line)).join("\n").trimEnd()+"\nAIRTABLE_TOKEN="+token+"\n";
    const temp=path+"."+crypto.randomUUID();await writeFile(temp,updated,{mode:0o600,flag:"wx"});await rename(temp,path);
    reply(200,{ok:true});setTimeout(()=>server.restart(),500);
   }catch{reply(502,{error:"تعذّر الاتصال بـ Airtable أو حفظ المفتاح محليًا."});}
  });
 }};
}
