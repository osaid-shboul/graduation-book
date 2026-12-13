import {sceneImages,designImages,sceneFonts,fontFiles,moneyParts,photoSrc,normalizeCoverDesign} from "./book-config.js";
// Everything a saved copy needs to look exactly the same: stylesheets' pictures and fonts it really uses,
// the cover and memory photos, and the coins, notes and stickers placed on its pages.
export function neededAssets(data){
 const s=data.settings,urls=new Set();
 const used=new Set(["naskh","classic",s.coverFont||"naskh",s.nameFont||"nastaliq"]);
 if(sceneFonts[s.scene])used.add(sceneFonts[s.scene]);
 for(const m of s.memories||[])used.add(m.quoteFont||"naskh");
 const design=normalizeCoverDesign(s.design);
 const pictures=new Set([...(sceneImages[s.scene]||[]),...(designImages[design]||[])]);
 const optional=new Set([...Object.values(sceneImages).flat(),...Object.values(designImages).flat()]);
 const fonts=new Set();
 for(const p of data.pages)for(const i of p.items){
  if(i.type==="text")used.add(i.font||"naskh");
  if(i.type==="souvenir")urls.add(currencyFile(i.value));
  if(i.type==="sticker"&&i.value==="rose3d")urls.add("/assets/materials/taped-stem-rose.webp");
 }
 for(const k of used)if(fontFiles[k])fonts.add(fontFiles[k]);
 for(const p of data.pages)if(p.gift?.status==="approved")for(const {value} of moneyParts(p.gift.fils))urls.add(currencyFile(String(value)));
 // the page shows the screen-sized copies of the photos, so those are what a saved copy keeps
 if(s.photo)urls.add(photoSrc(s.photo));
 for(const m of s.memories||[])for(const ph of m.photos||[])urls.add(photoSrc(ph.url));
 return {urls,pictures,optional,fonts};
}
export const currencyFile=v=>"/assets/currency/"+v+".webp"+(Number(v)>=1000?"?v=circulated":"");
// Which url() inside the stylesheets a copy keeps.
export function keepsStyleURL(path,need){
 const file=path.split("?")[0].split("/").pop();
 if(path.includes("/assets/fonts/"))return [...need.fonts].some(f=>file.startsWith(f+"-"));
 if(need.optional.has(file))return need.pictures.has(file);
 return true;
}
