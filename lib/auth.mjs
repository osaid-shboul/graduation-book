// Google sign-in for book owners and admins.
// The browser gets an ID token from Google Identity Services; the Worker checks its RS256
// signature against Google's published keys, its audience (our client id), issuer and expiry.
const enc=new TextEncoder();
let jwks={keys:null,expires:0};
function b64url(s){
 const b=s.replace(/-/g,"+").replace(/_/g,"/");
 return Uint8Array.from(atob(b+"=".repeat((4-b.length%4)%4)),c=>c.charCodeAt(0));
}
const json=part=>JSON.parse(new TextDecoder().decode(b64url(part)));
async function googleKeys(force=false){
 if(!force&&jwks.keys&&Date.now()<jwks.expires)return jwks.keys;
 const res=await fetch("https://www.googleapis.com/oauth2/v3/certs",{signal:AbortSignal.timeout(8000)});
 if(!res.ok)throw Error("google-keys");
 const age=Number((res.headers.get("cache-control")||"").match(/max-age=(\d+)/)?.[1]||3600);
 jwks={keys:(await res.json()).keys,expires:Date.now()+Math.min(age,86400)*1000};
 return jwks.keys;
}
export async function verifyGoogleToken(token,clientId){
 const bad=()=>{throw Object.assign(Error("تعذّر التحقق من حساب Google. جرّب مرة ثانية."),{status:401});};
 if(typeof token!=="string"||token.length>4096||!clientId)bad();
 const parts=token.split(".");if(parts.length!==3)bad();
 let header,claims;try{header=json(parts[0]);claims=json(parts[1]);}catch{bad();}
 if(header.alg!=="RS256"||!header.kid)bad();
 let jwk=(await googleKeys()).find(k=>k.kid===header.kid);
 if(!jwk)jwk=(await googleKeys(true)).find(k=>k.kid===header.kid);
 if(!jwk)bad();
 const key=await crypto.subtle.importKey("jwk",{kty:jwk.kty,n:jwk.n,e:jwk.e,alg:"RS256",ext:true},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64url(parts[2]),enc.encode(parts[0]+"."+parts[1]));
 const now=Math.floor(Date.now()/1000);
 if(!ok||!["accounts.google.com","https://accounts.google.com"].includes(claims.iss)||claims.aud!==clientId||!(claims.exp>now-30)||!(claims.iat<now+300))bad();
 if(!claims.email||claims.email_verified!==true)throw Object.assign(Error("إيميل حساب Google لازم يكون مؤكّد."),{status:401});
 return {email:String(claims.email).toLowerCase(),name:String(claims.name||"").slice(0,80),picture:/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(claims.picture||"")?String(claims.picture).slice(0,400):""};
}
export async function sha256(text){
 const d=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(text)));
 return [...d].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export function generateOwnerKey(){
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 let bin="";
 for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
 return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function timingSafeEqualHex(a,b){
 if(typeof a!=="string"||typeof b!=="string"||!a.length||a.length!==b.length)return false;
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
export const adminEmails=env=>new Set([...(env.ADMIN_EMAILS||"").split(","),env.OWNER_EMAIL||""].map(e=>e.trim().toLowerCase()).filter(Boolean));
export const SESSION_DAYS=30;
export function authCookie(token,secure,maxAge=SESSION_DAYS*86400){
 return "grad_auth="+token+"; HttpOnly; SameSite=Lax; Max-Age="+maxAge+"; Path=/"+(secure?"; Secure":"");
}
