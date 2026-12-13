// Google Identity Services gives us an ID token; the server checks it and opens a session.
const $=s=>document.querySelector(s);
const status=t=>{$("#status").textContent=t;};
const next=(()=>{const n=new URLSearchParams(location.search).get("next")||"";return /^\/(?:[a-z0-9-]+\.html|[bo]\/[^/\s?#]+)(?:\?[^\s#]*)?$/i.test(n)?n:"/my.html";})();
async function post(path,data){
 const r=await fetch("/api/book/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||"تعذّر تسجيل الدخول.");return v;
}
async function signedIn(){location.replace(next);}
async function start(){
 const me=await fetch("/api/book/me",{cache:"no-store"}).then(r=>r.json()).catch(()=>({}));
 if(me.user)return signedIn();
 const config=await fetch("/api/book/config",{cache:"no-store"}).then(r=>r.json()).catch(()=>({}));
 if(config.devLogin){
  const form=$("#dev-login");form.hidden=false;
  form.onsubmit=async e=>{e.preventDefault();try{await post("auth/dev",{email:form.elements.email.value});await signedIn();}catch(err){status(err.message);}};
 }
 if(!config.googleClientId){if(!config.devLogin)status("تسجيل الدخول بحساب Google لسّا مش مفعّل على هالموقع.");return;}
 await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=resolve;s.onerror=()=>reject(Error("ما قدرنا نوصل لـ Google. تأكد من الإنترنت."));document.head.append(s);});
 google.accounts.id.initialize({client_id:config.googleClientId,ux_mode:"popup",auto_select:false,itp_support:true,
  callback:async({credential})=>{status("جارٍ الدخول…");try{await post("auth/google",{credential});await signedIn();}catch(err){status(err.message);}}});
 google.accounts.id.renderButton($("#google-button"),{theme:"filled_black",size:"large",shape:"pill",text:"continue_with",locale:"ar",width:Math.min(320,$("#google-button").clientWidth||320)});
}
start().catch(e=>status(e.message));
