import {stickers} from "./book-config.js";
import {assetURL} from "./book-ui.js";

// Small paper-cut illustrations share the ink, cream and brass of the binding.
const drawings={
  diploma:'<g transform="rotate(-28 32 32)"><path fill="#fff0d2" d="M9 19q-5 11 0 24h46q-5-11 0-24Z"/><ellipse cx="55" cy="31" rx="4.5" ry="12" fill="#d5b589"/><path d="M55 24q-3 6 0 13M11 24h13m-12 4h8" fill="none"/><path fill="#a34f61" d="M28 19h7q-3 12 0 24h-7q-3-12 0-24Z"/><path fill="#ba6175" d="m31 35-7 15 5-2 2 5 2-13 5 12 2-4 4 1-9-15Z"/><circle cx="32" cy="34" r="3" fill="#e4bb74"/></g>',
  olive:'<path d="M12 56Q34 39 52 7" fill="none" stroke="#79684e" stroke-width="2.6"/><g fill="#7e906f"><path d="M24 45Q10 43 8 31q14 1 16 14Zm9-10Q20 30 21 16q13 6 12 19Zm10-14q-6-11 0-19 7 10 0 19Z"/></g><g fill="#a4af84"><path d="M25 44q12-13 25-10-5 11-25 10Zm11-15q9-13 22-13-3 12-22 13Z"/></g><g fill="#534a57"><ellipse cx="18" cy="45" rx="4" ry="5"/><ellipse cx="38" cy="32" rx="3.5" ry="5" transform="rotate(22 38 32)"/></g>',
  camera:'<path fill="#f7e8cd" d="M9 16h12l4-6h17l4 6h9a4 4 0 0 1 4 4v26H5V21q0-5 4-5Z"/><path fill="#566b70" d="M5 28h54v16H5Z"/><path fill="#d2b68f" d="m5 44 4 9h46l4-9Z"/><circle cx="32" cy="32" r="12" fill="#f5e4bc"/><circle cx="32" cy="32" r="8" fill="#465363"/><path d="M27 31q1-4 5-4" fill="none" stroke="#f3e9d6" stroke-width="2"/><rect x="45" y="19" width="9" height="5" rx="1" fill="#eac37e"/><circle cx="12" cy="21" r="2" fill="#b56069"/>',
  coffee:'<ellipse cx="31" cy="47" rx="24" ry="6" fill="#dbc4a0"/><path fill="#fcf1d8" d="M13 25h34l-4 13q-3 8-12 8T17 38Z"/><ellipse cx="30" cy="25" rx="17" ry="4" fill="#694533"/><path d="M16 31q14 6 28 0m-26 4q12 5 24 0" fill="none" stroke="#ab684c" stroke-width="2"/><path d="M26 17q-5-5 0-11m10 12q4-4 1-8" fill="none" stroke="#b58d66" stroke-width="2"/>',
  bouquet:'<path fill="#71866c" d="M33 49Q9 45 11 23q18 1 22 26Zm3 1q-1-24 19-30 3 21-19 30Z"/><path fill="#e6c59c" d="m14 35 21 25 14-30-17 8Z"/><g fill="#b95f69"><circle cx="22" cy="24" r="8"/><circle cx="34" cy="16" r="9"/><circle cx="45" cy="23" r="7"/></g><path d="M18 24q5-7 8 0m4-8q3-6 8-1m3 8q4-5 7-1M24 46l16-5" fill="none"/>',
  cap:'<path fill="#384250" d="m15 29 2 14q12 11 31-1l1-16Z"/><path fill="#536271" d="M3 22 32 9l29 13-28 14Z"/><path d="m33 22 19 5v14" fill="none" stroke="#c09750"/><path fill="#d8b168" d="m52 37-3 11q3 2 7 0l-2-11Z"/><circle cx="32" cy="22" r="2" fill="#d7bb7b"/>',
  party:'<path fill="#d6a562" d="M8 58 20 23l23 22Z"/><path d="m16 36 11 15m-15-4 6 8" stroke="#a85359" stroke-width="4"/><ellipse cx="32" cy="34" rx="6" ry="16" transform="rotate(-45 32 34)" fill="#9e6061"/><g fill="none"><path d="M32 24q-2-10 6-10t5-10" stroke="#b87966"/><path d="M39 33q3-11 10-6t10-4" stroke="#6e8778"/></g><path fill="#d2ad5f" d="m48 9 5 1-1 5-5-1Z"/><circle cx="55" cy="37" r="2" fill="#b76a70"/>',
  heart:'<path fill="#ead9b9" d="m6 23 26-15 26 15v27H6Z"/><path fill="#faf0da" d="m6 23 26 17 26-17v27H6Z"/><path d="m6 50 19-18m33 18L39 32" fill="none"/><path fill="#ab5462" d="M32 39c-17-9-5-17 0-9 7-8 16 0 0 9Z"/>',
  star:'<path fill="#ddba73" d="m32 5 8 17 19 3-14 14 3 19-16-9-17 9 3-19L4 25l20-3Z"/><path d="m32 13 1 22 18-8m-18 8L19 51" fill="none" stroke="#fbebbe"/>',
  flower:'<g fill="#e5ac9e">'+Array.from({length:8},(_,i)=>'<ellipse cx="32" cy="17" rx="7" ry="13" transform="rotate('+i*45+' 32 32)"/>').join("")+'</g><circle cx="32" cy="32" r="10" fill="#e3bb66"/><path d="m28 30 1 1m6-2 1 1m-5 5 1 1" stroke="#966c42"/>',
  ribbon:'<path fill="#bd7681" d="m29 32-17 23 10-2 5 6 8-26 9 24 4-7 10 1-20-23Z"/><path fill="#d5959d" d="M30 25C8 4 2 18 8 37q11 5 23-6 15 11 25 6 7-25-6-23-7 1-17 12Z"/><path fill="none" d="m15 23 12 6-12 3m34-10-11 7 10 2"/><rect x="28" y="23" width="10" height="12" rx="4" fill="#ae6172"/>',
  spark:'<path fill="#d4ad65" d="M29 6q2 23 21 25-19 4-21 26Q25 35 8 31 26 28 29 6Z"/><path fill="#e9ce8d" d="M51 3q1 10 9 12-8 2-9 11-2-9-9-11 8-3 9-12ZM12 43q1 7 7 8-6 2-7 9-1-7-7-9 6-1 7-8Z"/>'
};

export function stickerArt(key){
  if(key==="rose3d")return '<img class="rose-sticker" draggable="false" src="'+assetURL("/assets/materials/taped-stem-rose.webp")+'" alt="وردة وردية بساق مثبّتة بلزقة">';
  if(!Object.hasOwn(drawings,key))return "";
  return '<svg class="paper-sticker" viewBox="0 0 64 64" role="img" aria-label="'+stickers[key]+'"><g stroke="#654a41" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">'+drawings[key]+'</g></svg>';
}
