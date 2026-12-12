import {$,api,esc,run} from "./book-ui.js";
export async function storagePanel(body,active) {
 const status=await api("airtable");if(!active())return;
 const link='<a href="'+esc(status.baseUrl)+'" target="_blank" rel="noreferrer">افتح قاعدة دفتر التخرّج في Airtable</a>';
 body.innerHTML="<h3>حفظ الدفتر في Airtable</h3><p>"+link+"</p>";
 if(!status.configured){
   body.insertAdjacentHTML("beforeend",'<p>الدفتر محفوظ على خادم الموقع. لتفعيل النسخة المتزامنة، استخدم مفتاحًا خاصًا بهذه القاعدة بصلاحيتي <bdi>data.records:read</bdi> و<bdi>data.records:write</bdi>.</p>'+
   (status.localSetup?'<label>مفتاح قاعدة الدفتر<input type="password" autocomplete="off" dir="ltr" id="air-token"></label><div class="dialog-actions"><button id="air-connect" class="primary">اربط القاعدة</button><a href="https://airtable.com/create/tokens" target="_blank" rel="noreferrer">إدارة مفاتيح Airtable</a></div>':'<p>أضف المفتاح إلى أسرار الخادم باسم <bdi>AIRTABLE_TOKEN</bdi>.</p>'));
   const button=$("#air-connect");if(button)button.onclick=run(async()=>{const secret=$("#air-token");const r=await fetch("/local/airtable-token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:secret.value.trim()})});const result=await r.json();if(!r.ok)throw Error(result.error);secret.value="";body.textContent="تم حفظ المفتاح. افتح تبويب Airtable بعد إعادة تحميل المعاينة واضغط مزامنة الدفتر.";});
   return;
 }
 const count=n=>Number(n).toLocaleString("ar-JO");
 body.insertAdjacentHTML("beforeend",'<p>التعديلات الجديدة تنحفظ في قاعدة الدفتر. صور الوصولات تبقى في جدول النقوط الخاص.</p><p id="air-status" role="status"></p><div class="dialog-actions"><button id="air-sync" class="primary">زامن الدفتر الآن</button><button id="air-pull" class="soft">اسحب تعديلات Airtable</button></div><p class="look-hint">لو غيّرت بـ Airtable حالة نقوط (approved / rejected / pending) أو المبلغ AmountFils، أو ظهور صفحة (Visibility: hidden / published)، الموقع بياخدها كل دقيقتين، أو هلّق من هالزر.</p>');
 const label=$("#air-status");
 const describe=s=>s.pending?"بانتظار المزامنة "+count(s.pending)+" سجل.":"كل سجلات الدفتر متزامنة.";
 label.textContent=describe(status);
 $("#air-pull").onclick=run(async()=>{const r=await api("airtable/pull",{});if(!active())return;label.textContent=(r.applied?"انسحب "+count(r.applied)+" تعديل من Airtable. ":"ما في تعديلات جديدة من Airtable. ")+(r.skipped?count(r.skipped)+" تعديل ما انطبق (مثلاً مبلغ ناقص أو رقم عملية مكرر).":"");});
 $("#air-sync").onclick=run(async()=>{let s;do{s=await api("airtable",{});if(!active())return;label.textContent=describe(s);if(s.pending&&!s.completed){label.textContent+=" في مزامنة جارية. جرّب بعد لحظات.";break;}}while(s.pending);});
}
