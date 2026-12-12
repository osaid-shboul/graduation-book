import {normRef} from "../public/cliq-parse.js";
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status});};
const unique=e=>/unique/i.test(e?.message||"");
// One place that changes a gift's state, used by the owner, the admin and edits pulled from Airtable.
// Approving needs an amount and a transfer reference; the reference is unique across every book.
export async function setGift(db,page,{status,fils,reference},book=null){
 const g=await db.prepare("SELECT g.*,p.book_key FROM gifts g JOIN pages p ON p.id=g.page WHERE g.page=? AND p.deleted=0").bind(page).first();
 if(!g||(book!==null&&g.book_key!==book))fail("تعذّر العثور على النقوط.",404);
 try{
  if(status==="approved"){
   const ref=normRef(reference)||g.confirmed||g.ref_key;
   if(!Number.isSafeInteger(fils)||fils<1||fils>100000000)fail("أدخل المبلغ الوارد.");
   if(!ref)fail("أدخل رقم العملية المرجعي.");
   return await db.prepare("UPDATE gifts SET status='approved',fils=?,confirmed=?,ref_key=? WHERE page=?").bind(fils,ref,ref,page).run();
  }
  if(status==="rejected")return await db.prepare("UPDATE gifts SET status='rejected',fils=NULL,confirmed=NULL,ref_key=NULL,auto=0 WHERE page=?").bind(page).run();
  if(status==="pending")return await db.prepare("UPDATE gifts SET status='pending',fils=NULL,confirmed=NULL,auto=0 WHERE page=?").bind(page).run();
 }catch(e){if(unique(e))fail("رقم العملية هذا معتمد لنقوط ثاني.",409);throw e;}
 fail("حالة غير صالحة.");
}
