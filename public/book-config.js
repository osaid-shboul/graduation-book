export const defaults = {
  title: "فرحتي بخط إيدكم", intro: "خلّيلي كلمة من القلب، أو ذكرى من أيام الجامعة نضحك عليها كل ما نفتح الدفتر.",
  coverTitle: "دفتر تخرّجي", graduateName: "", namePlace:"coverBottom", nameFont:"nastaliq", nameSize:6, foil:"gold", dedication:"", memories:[], memoriesEnabled:true, coverCaption:"", giftsEnabled:true, giftEnvelope:true, sceneTones:{}, coverFont:"naskh", coverSize:8, alias: "", design: "full", scene: "plain", background: "#f6efe3", cloth: "#692736", photo: "/assets/graduate.webp"
};
// Photos are kept once at full size. For showing them, ask for a copy sized for screens: the server makes it the
// first time and keeps it (an unknown "w" is simply ignored where no resizer runs, so the full photo comes back).
// Books that still name the old bundled PNG get its much lighter WebP.
export function photoSrc(url,w=960){
  if(typeof url!=="string"||!url)return url;
  if(url==="/assets/graduate.png")return defaults.photo;
  if(!url.startsWith("/api/book/image/cover/")||/[?&]w=/.test(url))return url;
  return url+(url.includes("?")?"&":"?")+"w="+w;
}
export const stickers = {bouquet:"باقة ورد",cap:"قبعة التخرّج",diploma:"شهادة التخرّج",olive:"غصن زيتون",camera:"كاميرا فورية",coffee:"فنجان قهوة",party:"بوق احتفال",heart:"رسالة محبّة",star:"نجمة ذهبية",flower:"زهرة",ribbon:"فيونكة",spark:"لمعة",rose3d:"وردة بساق ولزقة"};
// Every key is drawn in its own web font, so pickers show the letter shapes, not just the names.
export const fonts = {naskh:"نسخ", modern:"حديث", classic:"أنيق", free:"رقعة", kufi:"كوفي", bold:"عريض", playful:"مرح", royal:"فخم", nastaliq:"نستعليق", vibes:"زخرفي"};
export const namePlaces = {coverBottom:"على الغلاف تحت", coverTop:"على الغلاف فوق", landing:"جنب الدفتر فوق العنوان", plate:"تحت الدفتر كلوحة اسم"};
export const foils = {gold:"ذهبي", silver:"فضي", rose:"روز جولد", ivory:"عاجي"};
export const memoryStyles = {tape:"صورة بلزقة", frame:"صورة ببرواز", polaroid:"بولارويد", print:"مطبوعة على الورق"};
export const denominations = [50000,20000,10000,5000,1000,500,250,100,50,25,10,5,1];
export const currencyLabels = {50000:"خمسون دينارًا",20000:"عشرون دينارًا",10000:"عشرة دنانير",5000:"خمسة دنانير",1000:"دينار","1000-coin":"دينار معدني",500:"نصف دينار",250:"ربع دينار",100:"عشرة قروش",50:"خمسة قروش",25:"قرشان ونصف",10:"قرش",5:"نصف قرش",1:"فلس واحد"};
export const numberAR = n => Number(n).toLocaleString("ar-JO",{maximumFractionDigits:3});
export function moneyParts(amount) {
  let rest=amount;
  return denominations.flatMap(value=>{
    const count=Math.floor(rest/value);
    rest-=count*value;
    return count?[{value,count}]:[];
  });
}
export const coverDesigns={full:"صورة كاملة",fullFrame:"صورة كاملة بإطار",leather:"جلد ونافذة صورة",linenFoil:"كتان بختم ذهبي",linenMount:"صورة على كتان",printBoard:"طبعة الدفعة",tatreez:"كتان وتطريز فلسطيني",velvet:"مخمل ملكي",silk:"حرير اللؤلؤ",jordanBand:"وشاح الشماغ",palestineMat:"برواز الكوفية",arch:"قوس مذهّب",frame:"صورة بإطار",stripe:"شريط طولي",jordan:"تجليد أردني",palestine:"تجليد فلسطيني"};
export const sceneMaterials={royal:"مخمل كحلي",champagne:"حرير شامبين",jordan:"شماغ أردني",jordanCoffee:"شماغ ودلّة قهوة",palestine:"كوفية فلسطينية",palestineOlive:"كوفية وغصن زيتون",jordanFlag:"علم الأردن",palestineFlag:"علم فلسطين",twoFlags:"علم الأردن وفلسطين",gradCapDesk:"قبّعة وشهادة",damaskRose:"ورد جوري وحرير",emeraldGold:"زمرد وذهب",whiteCoat:"المعطف الأبيض",archBlueprint:"هندسة وإبداع",tatreezBand:"شريط تطريز",marbleGold:"رخام وذهب",petra:"حجر البترا",oliveWood:"خشب طبيعي",gradNight:"ليلة التخرّج",plain:"تدرّج لوني"};
export const scenePalettes={
  jordanCoffee:[["بنّي القهوة","#482819"],["خمري","#632c38"],["زيتوني غامق","#37432b"]],
  palestineOlive:[["زيتوني","#344633"],["رمادي فحمي","#303741"],["عنّابي","#672c3d"]],
  jordan:[["عنّابي","#662431"],["بنّي","#4e3125"],["فحمي","#32333a"]],
  palestine:[["حبر","#292d34"],["زيتي","#354b42"],["بنفسجي غامق","#513246"]],
  royal:[["لؤلؤي","#fff7e9"],["ذهبي فاتح","#f1d99d"],["وردي فاتح","#ffdae2"]],
  champagne:[["بنّي داكن","#482e24"],["برقوقي","#52354a"],["أخضر صنوبر","#30463f"]],
  jordanFlag:[["عنّابي","#5e1f2b"],["أخضر ملكي","#1d4a32"],["فحمي","#2a2a2e"]],
  palestineFlag:[["زيتوني قدسي","#234730"],["عنّابي","#5e1f2b"],["فحمي","#292b2e"]],
  twoFlags:[["عنّابي","#5e1f2b"],["أخضر زيتوني","#1f4830"],["فحمي","#2a2a2e"]],
  gradCapDesk:[["كحلي أكاديمي","#1f2d47"],["عنّابي","#632534"],["فحمي","#29262a"]],
  damaskRose:[["خمري وردي","#642235"],["زيتوني رمادي","#36473b"],["موكا داكن","#4b322c"]],
  emeraldGold:[["عاجي لؤلؤي","#fff8ea"],["ذهبي فاتح","#f2d78f"],["نعناعي شاحب","#dbe8df"]],
  whiteCoat:[["كحلي طبي","#1c334a"],["زمردي غامق","#1f4a3c"],["عنّابي","#632534"]],
  archBlueprint:[["فحمي هندسي","#262a30"],["نحاسي داكن","#5e3e1e"],["كحلي","#1f314a"]],
  tatreezBand:[["أحمر تطريز","#7d1626"],["أخضر","#24523d"],["فحمي","#2b2426"]],
  marbleGold:[["فحمي","#2d2b2e"],["ذهبي داكن","#6b4e1d"],["عنّابي","#5e2231"]],
  petra:[["بنّي محمر","#5a2618"],["بنّي داكن","#3d2419"],["عنّابي","#5f2233"]],
  oliveWood:[["بنّي قهوة","#3f2716"],["عنّابي","#5b2230"],["أخضر زيتي","#2f3c25"]],
  gradNight:[["عاجي","#fff7e9"],["ذهبي فاتح","#f1d99d"],["فضي","#e6e9ef"]],
  plain:[["عنّابي","#62263a"],["كحلي","#223751"],["أخضر داكن","#304b3d"]]
};
export function scenePalette(s){
 if(s.scene==="plain"&&/^#[a-f0-9]{6}$/i.test(s.background)){
   const [r,g,b]=s.background.slice(1).match(/../g).map(h=>parseInt(h,16));
   if(.299*r+.587*g+.114*b<132)return scenePalettes.royal;
 }
 return scenePalettes[s.scene]||scenePalettes.plain;
}

// Background photos per scene (phone versions included), so a saved copy stores only the one it uses.
export const sceneImages={jordan:["jordan-scene.webp"],palestine:["palestine-scene.webp"],jordanCoffee:["shemagh-coffee.webp"],palestineOlive:["kufiya-olive.webp"],royal:["royal-velvet.webp"],champagne:["champagne-silk.webp"],jordanFlag:["jordan-flag.webp"],palestineFlag:["palestine-flag.webp"],twoFlags:["two-flags.webp"],gradCapDesk:["grad-cap-desk.webp"],damaskRose:["damask-rose.webp"],emeraldGold:["emerald-gold.webp"],whiteCoat:["white-coat.webp"],archBlueprint:["arch-blueprint.webp"],tatreezBand:["tatreez-band.webp","tatreez-band-m.webp"],marbleGold:["marble-gold.webp"],petra:["petra-stone.webp"],oliveWood:["olive-wood.webp"],gradNight:["grad-night.webp"]};
export const designImages={velvet:["royal-velvet.webp"],silk:["champagne-silk.webp"],tatreez:["tatreez-linen.webp"],jordan:["jordan-weave.webp"],jordanBand:["jordan-weave.webp"],palestine:["palestine-weave.webp"],palestineMat:["palestine-weave.webp"]};
export const fontFiles={naskh:"amiri",modern:"cairo",classic:"el-messiri",free:"aref-ruqaa",kufi:"reem-kufi",bold:"lalezar",playful:"marhey",royal:"rakkas",nastaliq:"gulzar",vibes:"vibes"};
export const starterPrompts = [
  "ألف مبروك التخرّج! فخورين فيك وبتعبك، والجاي أجمل بإذن الله 🎓",
  "أكثر موقف بضحكني من أيام الجامعة لما… ",
  "دعوة من القلب: الله يفتحها بوجهك ويوفقك بكل خطوة جاية 🤍",
  "تذكّر هاليوم دايماً… بعد ٥ سنين رح نشوفك بأعلى المراتب!",
  "رفقة الجامعة معك كانت أحلى أيام العمر ✨"
];
