import qrcode from "qrcode-generator";
import {defaults,stickers,currencyLabels,fonts,coverDesigns,legacyCoverDesignMap,normalizeCoverDesign,sceneMaterials,namePlaces,foils,memoryStyles} from "../public/book-config.js";
import {coverStorageKey,coverPhotoURL} from "./book-cover.mjs";
import {syncPending,syncStatus,pullChanges} from "./airtable-book.mjs";
import {verifyGoogleToken,sha256,adminEmails,authCookie,SESSION_DAYS,generateOwnerKey,timingSafeEqualHex} from "./auth.mjs";
import {setGift} from "./gift-rules.mjs";
import {normRef,nameMatches} from "../public/cliq-parse.js";
const fail = (msg, status=400) => { throw Object.assign(new Error(msg), {status}); };
const str=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const uid=v=>typeof v==="string" && /^[a-f0-9-]{36}$/.test(v);
const hex=v=>typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v);
const clamp=(v,lo,hi,def)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):def;
function cleanItem(i) {
  if (!i || !uid(i.id)) fail("عنصر غير صالح.");
  const o={id:i.id,type:i.type,x:clamp(i.x,4,96,50),y:clamp(i.y,4,96,50),size:clamp(i.size,.5,2.5,1),angle:clamp(i.angle,-180,180,0)};
  if(i.type==="text") return {...o,value:str(i.value,450),font:Object.hasOwn(fonts,i.font)?i.font:"naskh",color:hex(i.color)?i.color:"#4b2630"};
  if(i.type==="sticker" && Object.hasOwn(stickers,i.value))return {...o,value:i.value};
  if(i.type==="souvenir"){
    if(i.value==="amount" && Number.isSafeInteger(i.fils) && i.fils>=1 && i.fils<=100000000)return {...o,value:"amount",fils:i.fils};
    if(typeof i.value==="string" && Object.hasOwn(currencyLabels,i.value))return {...o,value:i.value};
  }
  if(i.type==="gift")return o;
  if(i.type==="ink" && Array.isArray(i.lines) && i.lines.length<=100){
    let count=0;
    return {...o,lines:i.lines.map(line=>{
      if(!Array.isArray(line)||line.length>1000||(count+=line.length)>5000) fail("التوقيع طويل جدًا.");
      return line.map(p=>{if(!Array.isArray(p)||p.length!==2)fail("توقيع غير صالح.");return [clamp(p[0],0,400,0),clamp(p[1],0,180,0)];});
    })};
  }
  fail("نوع العنصر غير مدعوم.");
}
async function imageBytes(request) {
  if(request.headers.get("content-type")!=="image/jpeg"||Number(request.headers.get("content-length"))>1800000) fail("اختر صورة أصغر.");
  const buf=await request.arrayBuffer(), b=new Uint8Array(buf);
  if(!b.length||b.length>1800000||b[0]!==255||b[1]!==216||b[2]!==255)fail("تعذّر قراءة الصورة.");
  return buf;
}
const validSlug = value => typeof value === "string" && /^[a-z0-9\u0621-\u063a\u0641-\u064a\u0660-\u0669]+(?:-[a-z0-9\u0621-\u063a\u0641-\u064a\u0660-\u0669]+)*$/.test(value) && value.length<=60;
const unpackSettings = row => {
  const merged = {...defaults,...JSON.parse(row?.content||"{}"),revision:row?.revision??0};
  merged.design = normalizeCoverDesign(merged.design);
  return merged;
};
async function readBody(req){
  const text=await req.text();
  if(text.length>230000)fail("المحتوى كبير جدًا.");
  try{const b=JSON.parse(text);if(b && typeof b==="object" && !Array.isArray(b))return b;}catch{}
  fail("بيانات غير صالحة.");
}
export async function handleBook(req,env,localAdmin=false){
  const url=new URL(req.url), path=url.pathname.replace(/^\/api\/book\/?/,"").split("/");
  const verb=req.method, db=env.DB, bucket=env.BUCKET;
  const headers=new Headers({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"SAMEORIGIN"});
  const cookies=req.headers.get("cookie")||"", secure=url.protocol==="https:";
  let session=cookies.match(/(?:^|;\s*)grad_session=([\da-f]{64})(?:;|$)/)?.[1];
  if(!session){session=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
    headers.append("Set-Cookie","grad_session="+session+"; HttpOnly; SameSite=Lax; Max-Age=31536000; Path=/"+(secure?"; Secure":""));}
  const q=(sql,...args)=>db.prepare(sql).bind(...args);
  // Signed-in owner or admin (Google). Only a hash of the session token is stored.
  const authToken=cookies.match(/(?:^|;\s*)grad_auth=([\da-f]{64})(?:;|$)/)?.[1];
  const authUser=authToken?await q("SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?",await sha256(authToken),Date.now()).first():null;
  const admins=adminEmails(env);
  const trustOai=env.TRUST_OAI_HEADERS===true;
  const user=trustOai?req.headers.get("oai-authenticated-user-id"):null, email=trustOai?req.headers.get("oai-authenticated-user-email"):null;
  const ownerLink=req.headers.get("X-Book-Owner");
  const admin=ownerLink===null && ((localAdmin&&!authToken)||Boolean(user && email && admins.has(email.toLowerCase()))||Boolean(authUser&&(authUser.role==="admin"||admins.has(authUser.email))));
  const owner=user?"user:"+user:"guest:"+session;
  const send=(data,status=200)=>Response.json(data,{headers,status});
  const requireAdmin=()=>{if(!admin) fail("هذه المساحة لصاحب الدفتر.",403);};
  const synced=async(data,kind,key)=>{if(env.AIRTABLE_TOKEN){try{await syncPending(env,1,[kind,key]);}catch{return send({...data,airtablePending:true});}}return send(data);};
  const book=url.searchParams.get("book")??"book";
  let current;
  const settings=()=>unpackSettings(current);
  const owned=async(id)=>{const p=await q("SELECT * FROM pages WHERE id=? AND owner=? AND book_key=? AND deleted=0",id,owner,book).first();if(!p)fail("تعذّر العثور على صفحتك.",404);return p;};
  try {
    if(verb==="POST" && req.headers.get("origin") && req.headers.get("origin")!==url.origin) fail("الطلب من مصدر مختلف.",403);
    if(ownerLink!==null&&!["owner","cover","settings","archives","claim"].includes(path[0])&&!(verb==="GET"&&path[0]==="state"))fail("رابط صاحب الدفتر مخصّص للقراءة والإعدادات.",403);
    if(path[0]==="airtable"){
      // Airtable automation calls this when a gift or page is edited there, so the change shows on the site straight away.
      if(path[1]==="hook"){if(verb!=="POST"||!env.AIRTABLE_HOOK_SECRET||req.headers.get("X-Hook-Secret")!==env.AIRTABLE_HOOK_SECRET)fail("غير مصرّح.",403);return send(await pullChanges(env));}
      requireAdmin();
      if(verb==="GET")return send({...await syncStatus(env),localSetup:localAdmin});
      if(verb==="POST"){try{return send(path[1]==="pull"?await pullChanges(env):await syncPending(env));}catch(e){fail(e.message,502);}}
    }
    if(path[0]==="config"&&verb==="GET")return send({googleClientId:env.GOOGLE_CLIENT_ID||"",devLogin:env.DEV_LOGIN===true});
    if(path[0]==="auth"&&verb==="POST"){
      if(path[1]==="logout"){
        if(authToken)await q("DELETE FROM auth_sessions WHERE token_hash=?",await sha256(authToken)).run();
        headers.append("Set-Cookie",authCookie("",secure,0));return send({ok:true});
      }
      const b=await readBody(req);
      let profile;
      if(path[1]==="google")profile=await verifyGoogleToken(b.credential,env.GOOGLE_CLIENT_ID);
      else if(path[1]==="dev"&&env.DEV_LOGIN===true&&/^[^@\s]+@[^@\s]+$/.test(b.email||""))profile={email:b.email.toLowerCase(),name:str(b.name,80)||b.email.split("@")[0],picture:""};
      else fail("مسار غير موجود.",404);
      const now=Date.now(),role=admins.has(profile.email)?"admin":"owner";
      await q("INSERT INTO users(id,email,name,picture,role,created,last_login) VALUES(?,?,?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,picture=excluded.picture,role=CASE WHEN users.role='admin' THEN 'admin' ELSE excluded.role END,last_login=excluded.last_login",crypto.randomUUID(),profile.email,profile.name,profile.picture,role,now,now).run();
      const u=await q("SELECT * FROM users WHERE email=?",profile.email).first();
      const token=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
      await q("INSERT INTO auth_sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)",await sha256(token),u.id,now,now+SESSION_DAYS*86400000).run();
      await q("DELETE FROM auth_sessions WHERE expires<?",now).run();
      headers.append("Set-Cookie",authCookie(token,secure));
      return synced({user:{email:u.email,name:u.name,picture:u.picture,admin:u.role==="admin"||admins.has(u.email)}},"users",u.id);
    }
    if(path[0]==="me"&&verb==="GET"){
      if(!authUser)return send({user:null});
      const rows=(await q(`SELECT s.slug,s.content,s.revision,s.deleted_at,
        (SELECT count(*) FROM pages p WHERE p.book_key=s.slug AND p.published=1 AND p.deleted=0) AS pageCount,
        (SELECT count(*) FROM gifts g JOIN pages p ON p.id=g.page WHERE p.book_key=s.slug AND p.deleted=0 AND g.status='pending') AS pendingGifts
        FROM settings s WHERE s.owner_user=? ORDER BY s.deleted_at IS NOT NULL,s.id DESC`,authUser.id).all()).results;
      return send({user:{email:authUser.email,name:authUser.name,picture:authUser.picture,admin},books:rows.map(r=>({slug:r.slug,deletedAt:r.deleted_at,settings:unpackSettings(r),pageCount:r.pageCount,pendingGifts:r.pendingGifts}))});
    }
    if(path[0]==="books"){
      if(!(admin||(authUser&&verb==="POST")))fail(authUser?"هذه المساحة للأدمن.":"سجّل دخول أول.",authUser?403:401);
      if(verb==="GET"){
        const result=await q(`WITH library AS (
          SELECT slug,content,revision,deleted_at FROM settings UNION ALL SELECT 'book','{}',0,NULL WHERE NOT EXISTS(SELECT 1 FROM settings WHERE slug='book')
        ) SELECT l.*, (SELECT count(*) FROM pages p WHERE p.book_key=l.slug AND p.published=1 AND p.deleted=0) AS pageCount,
          (SELECT u.email FROM settings s JOIN users u ON u.id=s.owner_user WHERE s.slug=l.slug) AS ownerEmail
          FROM library l ORDER BY l.slug='book' DESC,l.slug`).all();
        return send({books:result.results.map(r=>({slug:r.slug,deletedAt:r.deleted_at,settings:unpackSettings(r),pageCount:r.pageCount,ownerEmail:r.ownerEmail}))});
      }
      if(verb!=="POST")fail("مسار غير موجود.",404);
      const b=await readBody(req), name=str(b.name,35);
      if(!name)fail("أدخل اسم الدفتر.");
      const slug=str(b.slug,250).normalize("NFKC").toLowerCase().replace(/\s+/g,"-")||"book-"+crypto.randomUUID().slice(0,8);
      if(!validSlug(slug))fail("استخدم حروف عربية أو إنجليزية وأرقام وشرطات في الرابط، لحدّ ٦٠ حرف.");
      if(slug==="book")fail("الرابط مستخدم لدفتر آخر.",409);
      if(authUser&&!admin&&(await q("SELECT count(*) AS n FROM settings WHERE owner_user=?",authUser.id).first()).n>=10)fail("وصلت لحد ١٠ دفاتر بحسابك.",409);
      const forCustomer=Boolean(admin&&b.forCustomer===true);
      const assignedUser=forCustomer?null:(authUser?.id??null);
      const ownerKey=assignedUser===null?generateOwnerKey():null;
      const ownerKeyHash=ownerKey?await sha256(ownerKey):null;
      const r=await q("INSERT INTO settings(slug,content,revision,owner_key,owner_key_hash,owner_user) VALUES(?,?,1,NULL,?,?) ON CONFLICT(slug) DO NOTHING",slug,JSON.stringify({...defaults,coverTitle:name,graduateName:str(b.graduateName,50)}),ownerKeyHash,assignedUser).run();
      if(!r.meta.changes)fail("الرابط مستخدم لدفتر آخر.",409);
      return synced({slug,ownerKey},"settings",slug);
    }
    if(!validSlug(book))fail("رابط الدفتر غير صالح.",404);
    // A saved copy is a frozen snapshot: it stays readable even if the book is later changed or deleted.
    if(verb==="GET"&&path[0]==="archive"&&uid(path[1])){
      const object=await bucket.get("archive/"+book+"/"+path[1]+".json");
      if(!object)fail("ما لقينا هالنسخة.",404);
      return new Response(object.body,{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff"}});
    }
    if(verb==="GET"&&path[0]==="image"&&path[1]==="cover"&&uid(path[2])){
      const image=await bucket.get(coverStorageKey(book,path[2]));if(!image)fail("صورة غير موجودة.",404);
      return new Response(image.body,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff"}});
    }
    current=await q("SELECT content,revision,owner_key,owner_key_hash,owner_user,deleted_at FROM settings WHERE slug=?",book).first();
    // The signed-in owner of this book manages it like the admin does, but only this book.
    const bookOwner=Boolean(authUser&&current?.owner_user&&current.owner_user===authUser.id);
    const requireManage=()=>{if(!admin&&!bookOwner)fail("هذه المساحة لصاحب الدفتر.",403);};
    if(!current && book!=="book")fail("ما لقينا دفتر بهالرابط.",404);
    if(verb==="POST" && ["delete-book","restore-book"].includes(path[0])){
      requireManage();
      const {revision}=await readBody(req);
      if(!Number.isSafeInteger(revision)||revision<0)fail("حدّث قائمة الدفاتر وجرّب مرة ثانية.",409);
      const deleting=path[0]==="delete-book";
      if(!current && deleting && book==="book" && revision===0){
        const result=await q("INSERT INTO settings(slug,content,revision,deleted_at) VALUES('book','{}',1,?) ON CONFLICT(slug) DO NOTHING",Date.now()).run();
        if(!result.meta.changes)fail("تغيّر الدفتر. حدّث القائمة.",409);
      }else{
        const predicate=deleting?"deleted_at IS NULL":"deleted_at IS NOT NULL";
        const result=await q("UPDATE settings SET deleted_at=?,revision=revision+1 WHERE slug=? AND revision=? AND "+predicate,deleting?Date.now():null,book,revision).run();
        if(!result.meta.changes)fail("تغيّر الدفتر. حدّث القائمة.",409);
      }
      return synced({ok:true},"settings",book);
    }
    if(current?.deleted_at)fail("هذا الدفتر غير متاح.",404);
    async function hasValidOwnerLink(row,link){
      if(!link||!row||row.deleted_at||row.owner_user)return false;
      if(row.owner_key_hash)return timingSafeEqualHex(await sha256(link),row.owner_key_hash);
      if(row.owner_key){
        const h=await sha256(link),expected=await sha256(row.owner_key);
        if(timingSafeEqualHex(h,expected)){
          await q("UPDATE settings SET owner_key_hash=?,owner_key=NULL WHERE slug=?",h,book).run();
          row.owner_key_hash=h;row.owner_key=null;
          return true;
        }
      }
      return false;
    }
    const requireStyle=async()=>{
      if(admin||bookOwner||await hasValidOwnerLink(current,ownerLink))return;
      if(ownerLink&&current?.owner_user)fail("تم ربط الدفتر بحساب صاحبه — سجّل دخولك من «دفاتري».",403);
      fail("رابط التخصيص غير صالح لهذا الدفتر.",403);
    };
    if(verb==="GET"&&path[0]==="owner"){
      await requireStyle();
      const canManageGifts=Boolean(admin||bookOwner),out=settings();
      if(!canManageGifts){out.alias="";out.receiptNames=[];}
      return send({settings:out,slug:book,signedIn:!!authUser,mine:bookOwner,claimable:!!authUser&&!current?.owner_user,canManageGifts});
    }
    // An owner who still uses the private owner link can attach the book to their Google account.
    if(verb==="POST"&&path[0]==="claim"){
      if(!authUser)fail("سجّل دخول بحساب Google أول.",401);
      if(!(await hasValidOwnerLink(current,ownerLink)))fail(ownerLink&&current?.owner_user?"تم ربط الدفتر بحساب صاحبه — سجّل دخولك من «دفاتري».":"رابط التخصيص غير صالح لهذا الدفتر.",403);
      const r=await q("UPDATE settings SET owner_user=?,owner_key=NULL,owner_key_hash=NULL WHERE slug=? AND owner_user IS NULL",authUser.id,book).run();
      if(!r.meta.changes)fail("هالدفتر مربوط بحساب ثاني.",409);
      return synced({ok:true},"settings",book);
    }
    if(path[0]==="archives"){
      await requireStyle();
      const download=verb==="GET"&&path[1]==="current";
      if(!download){
        if(path[1])fail("مسار غير موجود.",404);
        const listed=(await bucket.list({prefix:"archive/"+book+"/"})).objects.map(o=>({id:o.key.split("/").pop().replace(/\.json$/,""),created:new Date(o.uploaded).getTime(),size:o.size})).sort((a,b)=>b.created-a.created);
        if(verb==="GET")return send({copies:listed});
        if(verb!=="POST")fail("مسار غير موجود.",404);
        if(listed.length>=20)fail("وصلت لحد ٢٠ نسخة محفوظة لهالدفتر.",409);
      }
      const s=settings();delete s.alias;delete s.revision;delete s.receiptNames;delete s.autoApprove;
      const rows=(await q("SELECT p.id,p.name,p.content,p.created,g.status,g.fils FROM pages p LEFT JOIN gifts g ON g.page=p.id WHERE p.book_key=? AND p.deleted=0 AND p.published=1 AND p.hidden=0 ORDER BY COALESCE(p.publish_seq,2147483647),p.created,p.id",book).all()).results;
      const pages=rows.map(p=>({id:p.id,name:p.name,published:true,hidden:false,revision:0,
        items:JSON.parse(p.content).filter(i=>s.giftsEnabled===false||i.type!=="souvenir"),
        gift:p.status==="approved"?{status:"approved",fils:p.fils}:null}));
      const id=crypto.randomUUID(),created=Date.now();
      const copy={version:1,id,book,created,settings:s,pages};
      if(download)return send(copy);
      await bucket.put("archive/"+book+"/"+id+".json",JSON.stringify(copy),{httpMetadata:{contentType:"application/json"}});
      return send({id,created,pageCount:pages.length});
    }
    if(verb==="POST"&&path[0]==="links"){
      requireManage();
      let action="status";
      try{const body=await readBody(req);if(body?.action!==undefined)action=body.action;}catch{}
      if(!["status","rotate","revoke"].includes(action))fail("إجراء غير صالح.");
      const claimed=Boolean(current?.owner_user);
      if(action==="revoke"){
        await q("UPDATE settings SET owner_key=NULL,owner_key_hash=NULL WHERE slug=?",book).run();
        return send({slug:book,claimed,hasOwnerLink:false,ownerKey:null});
      }
      if(action==="rotate"){
        if(claimed)fail("الدفتر مربوط بحساب صاحبه بالفعل — لا يحتاج رابط مؤقت.",409);
        const fresh=generateOwnerKey(),hash=await sha256(fresh);
        const r=await q("INSERT INTO settings(slug,content,revision,owner_key,owner_key_hash) VALUES(?,'{}',0,NULL,?) ON CONFLICT(slug) DO UPDATE SET owner_key=NULL,owner_key_hash=excluded.owner_key_hash WHERE settings.owner_user IS NULL",book,hash).run();
        if(!r.meta.changes)fail("الدفتر مربوط بحساب صاحبه بالفعل — لا يحتاج رابط مؤقت.",409);
        return send({slug:book,claimed:false,hasOwnerLink:true,ownerKey:fresh});
      }
      const hasOwnerLink=Boolean(!claimed&&(current?.owner_key_hash||current?.owner_key));
      return send({slug:book,claimed,hasOwnerLink,ownerKey:null});
    }
    if(verb==="GET"&&path[0]==="qr"){
      const guest=new URL("/b/"+encodeURIComponent(book),url.origin);
      const code=qrcode(0,"M");code.addData(guest.href);code.make();
      headers.set("Content-Type","image/svg+xml");
      return new Response(code.createSvgTag({cellSize:6,margin:24,scalable:true}),{headers});
    }
    if(verb==="GET"&&path[0]==="state"){
      const ownerReader=ownerLink!==null;
      if(ownerReader)await requireStyle();
      const rows=(await q("SELECT p.*,g.status,g.fils FROM pages p LEFT JOIN gifts g ON g.page=p.id WHERE p.book_key=? AND p.deleted=0 AND ((p.published=1 AND p.hidden=0) OR p.owner=?) ORDER BY COALESCE(p.publish_seq,2147483647),p.created,p.id",book,ownerReader?null:owner).all()).results;
      const publicSettings=settings();
      if(!publicSettings.giftsEnabled)publicSettings.alias="";
      delete publicSettings.receiptNames;delete publicSettings.autoApprove;
      return send({settings:publicSettings,admin,canManage:Boolean(admin||bookOwner),pages:rows.map(p=>({id:p.id,name:p.name,items:JSON.parse(p.content).filter(i=>!publicSettings.giftsEnabled||i.type!=="souvenir"),mine:!ownerReader&&p.owner===owner,revision:p.revision,published:!!p.published,hidden:!!p.hidden,gift:p.status==="approved"?{status:p.status,fils:p.fils}:!ownerReader&&p.owner===owner&&p.status?{status:p.status}:null}))});
    }
    if(verb==="GET"&&path[0]==="admin"){
      requireManage();
      return send({canEdit:admin,giftsEnabled:settings().giftsEnabled!==false,settingsRevision:current?.revision??0,gifts:(await q("SELECT g.page,g.reference,g.recipient,g.status,g.fils,g.confirmed,g.ref_key AS refKey,g.receipt_name AS receiptName,g.receipt_fils AS receiptFils,g.receipt_date AS receiptDate,g.auto,p.name FROM gifts g JOIN pages p ON p.id=g.page WHERE p.book_key=? AND p.deleted=0 ORDER BY p.created DESC",book).all()).results,pages:(await q("SELECT id,name,hidden,published,deleted,content FROM pages WHERE book_key=? ORDER BY created DESC,id",book).all()).results.map(({content,...p})=>({...p,excerpt:JSON.parse(content).find(i=>i.type==="text")?.value?.slice(0,80)||""}))});
    }
    if(path[0]==="image"&&verb==="GET"){
      if(!uid(path[2]))fail("صورة غير موجودة.",404);
      let key;
      if(path[1]==="cover")key=coverStorageKey(book,path[2]);
      else if(path[1]==="receipt"){requireManage();key=(await q("SELECT g.receipt FROM gifts g JOIN pages p ON p.id=g.page WHERE g.page=? AND p.book_key=?",path[2],book).first())?.receipt;}
      if(!key)fail("صورة غير موجودة.",404);
      const image=await bucket.get(key);if(!image)fail("صورة غير موجودة.",404);
      headers.set("Content-Type","image/jpeg");
      return new Response(image.body,{headers});
    }
    if (verb!=="POST") fail("مسار غير موجود.",404);
    if(path[0]==="cover"){await requireStyle();const id=crypto.randomUUID();await bucket.put(coverStorageKey(book,id),await imageBytes(req));return send({url:coverPhotoURL(book,id)});}
    if(path[0]==="receipt"&&uid(path[1])){
      await owned(path[1]);
      const s=settings(), {alias,giftsEnabled}=s;
      if(!giftsEnabled)fail("صاحب الدفتر عطّل استقبال النقوط.",409);
      if(!alias) fail("اسم كليك غير محدد بعد.");
      // What the guest's browser read from the receipt (no account numbers are sent).
      const ref=str(url.searchParams.get("ref"),80), refKey=normRef(ref)||null;
      const receiptFils=Number(url.searchParams.get("fils")), filsOk=Number.isSafeInteger(receiptFils)&&receiptFils>=1&&receiptFils<=100000000;
      const date=/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("date")||"")?url.searchParams.get("date"):null;
      let names=[];try{names=JSON.parse(url.searchParams.get("names")||"[]");}catch{}
      names=(Array.isArray(names)?names:[]).filter(n=>typeof n==="string").slice(0,8).map(n=>n.slice(0,80));
      const configuredNames=(Array.isArray(s.receiptNames)?s.receiptNames:[]).map(n=>typeof n==="string"?n.trim():"").filter(Boolean);
      const expectedNames=configuredNames.length?configuredNames:(s.graduateName&&s.graduateName.trim()?[s.graduateName.trim()]:[]);
      const expectedAliases=alias?[alias]:[];
      const matched=names.map(n=>nameMatches(n,expectedNames,expectedAliases)).find(Boolean)||null;
      if(!matched)fail(names.length?"الاسم على الوصل لا يطابق اسم صاحب الدفتر، لم يتم قبول الوصل.":"ما قدرنا نطابق اسم صاحب الدفتر على الوصل. تأكّد من التحويل لنفس الاسم وارفع صورة أوضح.",422);
      if(refKey&&await q("SELECT 1 AS hit FROM gifts WHERE (ref_key=? OR confirmed=?) AND page<>?",refKey,refKey,path[1]).first())fail("هالحوالة مستخدمة قبل لنقوط ثاني. إذا في غلط احكي مع صاحب الدفتر.",409);
      // Approved straight away only when the receipt shows the owner's name, an amount and a new reference.
      const auto=s.autoApprove!==false&&!!matched&&filsOk&&!!refKey;
      const key="receipt/"+crypto.randomUUID();
      await bucket.put(key,await imageBytes(req));
      try{
        const previous=await q("SELECT receipt FROM gifts WHERE page=?",path[1]).first();
        const r=await q(`INSERT INTO gifts(page,recipient,reference,receipt,status,fils,confirmed,ref_key,receipt_name,receipt_fils,receipt_date,auto)
          SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT json_extract(content,'$.giftsEnabled') FROM settings WHERE slug=?),1)=1
          ON CONFLICT(page) DO UPDATE SET reference=excluded.reference,recipient=excluded.recipient,receipt=excluded.receipt,status=excluded.status,fils=excluded.fils,confirmed=excluded.confirmed,
          ref_key=excluded.ref_key,receipt_name=excluded.receipt_name,receipt_fils=excluded.receipt_fils,receipt_date=excluded.receipt_date,auto=excluded.auto WHERE gifts.status='rejected'`,
          path[1],alias,refKey||ref,key,auto?"approved":"pending",auto?receiptFils:null,auto?refKey:null,refKey,matched,filsOk?receiptFils:null,date,auto?1:0,book).run();
        if(!r.meta.changes){
          const latest=await q("SELECT content FROM settings WHERE slug=?",book).first();
          if(unpackSettings(latest).giftsEnabled===false)fail("توقّف استقبال النقوط أثناء الرفع. ما تم إرسال الوصل.",409);
          fail("في وصل مرسَل على هالصفحة. لكل صفحة وصل واحد.",409);
        }
        if(previous?.receipt)await bucket.delete(previous.receipt);
      }catch(e){const live=await q("SELECT receipt FROM gifts WHERE page=?",path[1]).first();if(live?.receipt!==key)await bucket.delete(key);if(/unique/i.test(e.message))fail("هالحوالة مستخدمة قبل لنقوط ثاني.",409);throw e;}
      return synced({ok:true,status:auto?"approved":"pending",fils:auto?receiptFils:null},"gifts",path[1]);
    }
    const b=await readBody(req);
    if(path[0]==="gift-intake"){
      requireManage();
      if(typeof b.enabled!=="boolean"||!Number.isSafeInteger(b.revision)||b.revision<0)fail("حدّث قائمة الوصولات وجرّب مرة ثانية.");
      if(b.revision!==(current?.revision??0))fail("تغيّرت إعدادات الدفتر. حدّث قائمة الوصولات وجرّب مرة ثانية.",409);
      const r=await q(`INSERT INTO settings(slug,content,revision) VALUES(?,json_object('giftsEnabled',json(?)),1)
        ON CONFLICT(slug) DO UPDATE SET content=json_set(settings.content,'$.giftsEnabled',json(?)),revision=settings.revision+1
        WHERE settings.revision=? AND settings.deleted_at IS NULL`,book,JSON.stringify(b.enabled),JSON.stringify(b.enabled),b.revision).run();
      if(!r.meta.changes)fail("تغيّرت إعدادات الدفتر. حدّث قائمة الوصولات وجرّب مرة ثانية.",409);
      return synced({enabled:b.enabled,revision:b.revision+1},"settings",book);
    }
    if(path[0]==="settings"){
      await requireStyle();
      const canManageGifts=Boolean(admin||bookOwner),prev=settings();
      if(!canManageGifts){
        const lockMsg="تعديل إعدادات كليك والنقوط يحتاج تسجيل دخول بحساب Google.";
        if(b.alias!==undefined&&str(b.alias,70)!==""&&str(b.alias,70)!==prev.alias)fail(lockMsg,403);
        if(b.giftsEnabled!==undefined&&b.giftsEnabled!==(prev.giftsEnabled!==false))fail(lockMsg,403);
        if(b.autoApprove!==undefined&&b.autoApprove!==(prev.autoApprove!==false))fail(lockMsg,403);
        if(Array.isArray(b.receiptNames)&&b.receiptNames.length>0){
          const nextNames=b.receiptNames.map(n=>str(n,60)).filter(Boolean).slice(0,4);
          const prevNames=(Array.isArray(prev.receiptNames)?prev.receiptNames:[]).map(n=>str(n,60)).filter(Boolean).slice(0,4);
          if(nextNames.length!==prevNames.length||nextNames.some((v,i)=>v!==prevNames[i]))fail(lockMsg,403);
        }
      }
      const s={...defaults};
      for(const [k,n] of [["title",64],["intro",350],["dedication",350],["coverTitle",35],["graduateName",50],["coverCaption",50],["alias",70]])s[k]=str(b[k],n);
      const tones=b.sceneTones??prev.sceneTones;
      s.sceneTones=Object.fromEntries(Object.keys(sceneMaterials).filter(k=>Number.isInteger(tones?.[k])&&tones[k]>=0&&tones[k]<3).map(k=>[k,tones[k]]));
      s.giftsEnabled=b.giftsEnabled===undefined?prev.giftsEnabled:b.giftsEnabled;
      if(typeof s.giftsEnabled!=="boolean")fail("اختَر حالة استقبال النقوط.");
      s.giftEnvelope=b.giftEnvelope===undefined?prev.giftEnvelope!==false:b.giftEnvelope!==false;
      if(!s.title||!s.coverTitle)fail("أدخل عنوان الرئيسية واسم الدفتر.");
      const validDesign = typeof b.design==="string" && (Object.hasOwn(coverDesigns,b.design) || Object.hasOwn(legacyCoverDesignMap,b.design));
      if(!validDesign||!hex(b.background)||!hex(b.cloth))fail("اختيار التصميم غير صالح.");
      const canonicalDesign = normalizeCoverDesign(b.design);
      // Books saved before the default picture became a WebP still name the old PNG: treat it as the default.
      if(b.photo==="/assets/graduate.png")b.photo=defaults.photo;
      const photoId=typeof b.photo==="string" && b.photo.match(/^\/api\/book\/image\/cover\/([a-f0-9-]{36})/)?.[1];
      if(b.photo!==defaults.photo&&(!photoId||b.photo!==coverPhotoURL(book,photoId)))fail("صورة غير صالحة.");
      if(!Object.hasOwn(sceneMaterials,b.scene??"plain"))fail("خلفية غير صالحة.");
      s.coverFont=Object.hasOwn(fonts,b.coverFont)?b.coverFont:defaults.coverFont;
      s.coverSize=clamp(b.coverSize,5,11,defaults.coverSize);
      s.nameFont=Object.hasOwn(fonts,b.nameFont)?b.nameFont:defaults.nameFont;
      s.namePlace=Object.hasOwn(namePlaces,b.namePlace)?b.namePlace:defaults.namePlace;
      s.nameSize=clamp(b.nameSize,4,11,defaults.nameSize);
      s.foil=Object.hasOwn(foils,b.foil)?b.foil:defaults.foil;
      const ownPhoto=u=>{const id=typeof u==="string"&&u.match(/^\/api\/book\/image\/cover\/([a-f0-9-]{36})/)?.[1];return !!id&&u===coverPhotoURL(book,id);};
      if(b.memories!==undefined&&!Array.isArray(b.memories))fail("صفحات الذكريات غير صالحة.");
      s.memories=(b.memories??prev.memories??[]).slice(0,12).map(m=>({
        id:uid(m?.id)?m.id:crypto.randomUUID(),quote:str(m?.quote,300),quoteFont:Object.hasOwn(fonts,m?.quoteFont)?m.quoteFont:"naskh",
        photos:(Array.isArray(m?.photos)?m.photos:[]).filter(p=>ownPhoto(p?.url)).slice(0,4).map(p=>({url:p.url,style:Object.hasOwn(memoryStyles,p.style)?p.style:"tape",caption:str(p.caption,40)}))
      })).filter(m=>m.quote||m.photos.length);
      s.memoriesEnabled=b.memoriesEnabled===undefined?prev.memoriesEnabled!==false:b.memoriesEnabled!==false;
      const receiptNames=b.receiptNames??prev.receiptNames??[];
      if(!Array.isArray(receiptNames))fail("أسماء الوصل غير صالحة.");
      s.receiptNames=receiptNames.map(n=>str(n,60)).filter(Boolean).slice(0,4);
      s.autoApprove=b.autoApprove===undefined?prev.autoApprove!==false:b.autoApprove!==false;
      if(!canManageGifts){
        s.alias=prev.alias;
        s.receiptNames=Array.isArray(prev.receiptNames)?prev.receiptNames:[];
        s.giftsEnabled=prev.giftsEnabled!==false;
        s.autoApprove=prev.autoApprove!==false;
      }
      Object.assign(s,{scene:b.scene??"plain",design:canonicalDesign,background:b.background,cloth:b.cloth,photo:b.photo});
      const r=await q("INSERT INTO settings(slug,content,revision) VALUES(?,?,1) ON CONFLICT(slug) DO UPDATE SET content=excluded.content,revision=settings.revision+1 WHERE settings.revision=?",book,JSON.stringify(s),b.revision??0).run();
      if(!r.meta.changes) fail("تغيّرت الإعدادات في نافذة ثانية. حدّث الصفحة.",409);return synced({ok:true},"settings",book);
    }
    if(path[0]==="page"&&uid(b.id)){
      if(!Array.isArray(b.items)||b.items.length>45)fail("الحد ٤٥ عنصر بالصفحة.");
      const items=b.items.map(cleanItem), name=str(b.name,50)||"ضيف الدفتر";
      if(settings().giftsEnabled){
        if(items.some(i=>i.type==="souvenir"))fail("العملات للزينة متاحة لما يكون استقبال النقوط مطفّى.",409);
        const previous=await q("SELECT content FROM pages WHERE id=? AND owner=? AND book_key=?",b.id,owner,book).first();
        if(previous)items.push(...JSON.parse(previous.content).filter(i=>i.type==="souvenir"));
        if(items.length>45)fail("الحد ٤٥ عنصر بالصفحة، بما فيها عملات الزينة المحفوظة.");
      }
      if(items.filter(i=>i.type==="gift").length>1)fail("كل صفحة فيها نقوط واحد.");
      if(items.some(i=>i.type==="gift")&&!(await q("SELECT 1 AS ok FROM gifts WHERE page=? AND status IN ('pending','approved')",b.id).first()))fail("النقوط بانتظار التأكيد.");
      const publish=b.published?1:0;
      if(publish&&!items.length)fail("أضف ذكرى قبل حفظ الصفحة.");
      const runPageUpsert=()=>{
        const now=Date.now();
        return q(`INSERT INTO pages(id,owner,name,content,published,hidden,revision,created,book_key,publish_seq,published_at)
          VALUES(?,?,?,?,?,0,1,?,?,
            CASE WHEN ?=1 THEN (SELECT COALESCE(MAX(p2.publish_seq),0)+1 FROM pages p2 WHERE p2.book_key=?) ELSE NULL END,
            CASE WHEN ?=1 THEN ? ELSE NULL END)
          ON CONFLICT(id) DO UPDATE SET
            name=excluded.name,
            content=excluded.content,
            published=MAX(pages.published,excluded.published),
            revision=pages.revision+1,
            publish_seq=CASE WHEN pages.published=0 AND excluded.published=1 AND pages.publish_seq IS NULL
              THEN (SELECT COALESCE(MAX(p2.publish_seq),0)+1 FROM pages p2 WHERE p2.book_key=pages.book_key)
              ELSE pages.publish_seq END,
            published_at=CASE WHEN pages.published=0 AND excluded.published=1 AND pages.published_at IS NULL
              THEN excluded.published_at
              ELSE pages.published_at END
          WHERE pages.owner=excluded.owner AND pages.revision=? AND pages.book_key=excluded.book_key AND pages.deleted=0`,
          b.id,owner,name,JSON.stringify(items),publish,now,book,publish,book,publish,now,b.revision??0).run();
      };
      let r;
      try{r=await runPageUpsert();}
      catch(e){
        if(/unique|busy|locked/i.test(e?.message||"")){
          await new Promise(res=>setTimeout(res,25+Math.floor(Math.random()*50)));
          r=await runPageUpsert();
        }else throw e;
      }
      if(!r.meta.changes)fail("صار في تعديل ثاني على الصفحة. افتحها من جديد.",409);return synced({revision:(b.revision||0)+1},"pages",b.id);
    }
    if(path[0]==="delete"&&uid(b.id)){
      const r=await q("UPDATE pages SET deleted=1,revision=revision+1 WHERE id=? AND book_key=? AND deleted=0 AND (owner=? OR ?=1)",b.id,book,owner,admin?1:0).run();
      if(!r.meta.changes)fail("تعذّر العثور على الصفحة.",404);
      return synced({ok:true},"pages",b.id);
    }
    requireManage();
    if(path[0]==="restore"&&uid(b.id)){
      const r=await q("UPDATE pages SET deleted=0,revision=revision+1 WHERE id=? AND book_key=? AND deleted=1",b.id,book).run();
      if(!r.meta.changes)fail("تعذّر العثور على الصفحة المحذوفة.",404);
      return synced({ok:true},"pages",b.id);
    }
    if(path[0]==="moderate"&&uid(b.id)){const r=await q("UPDATE pages SET hidden=? WHERE id=? AND book_key=? AND deleted=0",b.hidden?1:0,b.id,book).run();if(!r.meta.changes)fail("تعذّر العثور على الصفحة.",404);return synced({ok:true},"pages",b.id);}
    if(path[0]==="review"&&uid(b.id)){
      if(!["approved","rejected"].includes(b.status))fail("قرار غير صالح.");
      const g=await q("SELECT status FROM gifts WHERE page=?",b.id).first();
      if(g?.status!=="pending")fail("تمت مراجعة هذا الوصل مسبقًا.",409);
      await setGift(db,b.id,{status:b.status,fils:b.fils,reference:b.reference},book);
      return synced({ok:true},"gifts",b.id);
    }
    // The admin can change any gift afterwards: its amount, or take an approval back.
    if(path[0]==="gift-edit"&&uid(b.id)){
      requireAdmin();
      await setGift(db,b.id,{status:b.status,fils:b.fils,reference:b.reference},book);
      return synced({ok:true},"gifts",b.id);
    }
    fail("مسار غير موجود.",404);
  }catch(e){if(!e.status)console.error("Book API",e.message);return send({error:e.status?e.message:"تعذّر إكمال الطلب. جرّب مرة ثانية."},e.status||500);}
}
