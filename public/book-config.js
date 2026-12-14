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
export const coverDesigns={full:"صورة كاملة",fullFrame:"صورة كاملة بإطار",linenMount:"كتان بنافذة غائرة",leather:"جلد فاخر محفور",quarterBound:"نصف جلد وكتان",printBoard:"إصدار فني بغلاف جزئي",velvet:"مخمل ملكي فاخر",linenFoil:"كتان بختم فاخر",jordanBand:"تراث الشماغ الأردني",palestineBand:"تراث الكوفية الفلسطينية",tatreez:"تطريز فلسطيني على كتان"};
export const legacyCoverDesignMap={frame:"linenMount",arch:"velvet",stripe:"quarterBound",silk:"quarterBound",jordan:"jordanBand",palestine:"palestineBand",palestineMat:"palestineBand"};
export function normalizeCoverDesign(design){
  if(typeof design==="string"){
    if(Object.hasOwn(coverDesigns,design))return design;
    if(Object.hasOwn(legacyCoverDesignMap,design))return legacyCoverDesignMap[design];
  }
  return defaults.design;
}
export const sceneMaterials={whiteCoat:"المعطف الأبيض",archBlueprint:"هندسة وإبداع",itTech:"حاسوب و IT",lawScales:"القانون والعدالة",businessExec:"إدارة وأعمال",pharmacyLab:"صيدلة وعلوم",artsLetters:"آداب وتربية",mediaDesign:"إعلام وفنون",jordan:"شماغ أردني",jordanCoffee:"شماغ ودلّة قهوة",palestine:"كوفية فلسطينية",palestineOlive:"كوفية وغصن زيتون",jordanFlag:"علم الأردن",palestineFlag:"علم فلسطين",twoFlags:"علم الأردن وفلسطين",ammanJasmine:"ياسمين عمّان",tatreezHeirloom:"وشاح تطريز",petraRose:"وردة البترا",gradCapDesk:"قبّعة وشهادة",damaskRose:"ورد جوري وحرير",emeraldGold:"زمرد وذهب",darkAcademia:"مكتبة الكلاسيك",neroOud:"رخام أسود وعود",royal:"مخمل كحلي",champagne:"حرير شامبين",tatreezBand:"شريط تطريز",marbleGold:"رخام وذهب",petra:"حجر البترا",oliveWood:"خشب طبيعي",gradNight:"ليلة التخرّج",plain:"تدرّج لوني"};
export const sceneGroups=[
  ["التخصّصات الجامعية",["whiteCoat","archBlueprint","itTech","lawScales","businessExec","pharmacyLab","artsLetters","mediaDesign"]],
  ["تراث وهويّة",["jordan","jordanCoffee","palestine","palestineOlive","jordanFlag","palestineFlag","twoFlags","ammanJasmine","tatreezHeirloom","petraRose"]],
  ["تخرّج وفخامة",["gradCapDesk","damaskRose","emeraldGold","darkAcademia","neroOud","royal","champagne"]],
  ["خامات وتدرّج لوني",["tatreezBand","marbleGold","petra","oliveWood","gradNight","plain"]]
];
export const darkScenes=new Set(["royal","gradNight","emeraldGold","itTech","darkAcademia","neroOud"]);
export const sceneFonts={jordanFlag:"naskh",palestineFlag:"classic",twoFlags:"naskh",ammanJasmine:"free",tatreezHeirloom:"naskh",petraRose:"classic",gradCapDesk:"classic",damaskRose:"free",emeraldGold:"royal",darkAcademia:"naskh",neroOud:"royal",whiteCoat:"modern",archBlueprint:"kufi",itTech:"modern",lawScales:"naskh",businessExec:"classic",pharmacyLab:"classic",artsLetters:"free",mediaDesign:"kufi",tatreezBand:"naskh",marbleGold:"classic",petra:"classic",oliveWood:"naskh",gradNight:"naskh"};
export const scenePalettes={
  jordanCoffee:[["بنّي القهوة","#482819"],["خمري","#632c38"],["زيتوني غامق","#37432b"]],
  palestineOlive:[["زيتوني","#344633"],["رمادي فحمي","#303741"],["عنّابي","#672c3d"]],
  jordan:[["عنّابي","#662431"],["بنّي","#4e3125"],["فحمي","#32333a"]],
  palestine:[["حبر","#292d34"],["زيتي","#354b42"],["بنفسجي غامق","#513246"]],
  royal:[["لؤلؤي","#fff7e9"],["ذهبي فاتح","#f1d99d"],["وردي فاتح","#ffdae2"]],
  champagne:[["بنّي داكن","#482e24"],["برقوقي","#52354a"],["أخضر صنوبر","#30463f"]],
  jordanFlag:[["قرمزي ملكي","#6b1826"],["أخضر أردني","#18472e"],["فحمي داكن","#232326"]],
  palestineFlag:[["زيتوني قدسي","#1f472e"],["قرمزي تراثي","#6a1928"],["حبر فحمي","#25272b"]],
  twoFlags:[["عنّابي ملكي","#631927"],["أخضر زيتوني","#1b4a30"],["فحمي داكن","#232529"]],
  ammanJasmine:[["أخضر زيتوني","#27402e"],["عنّابي","#632534"],["بنّي حجري","#4a3428"]],
  tatreezHeirloom:[["قرمزي التطريز","#721c29"],["زيتي غامق","#244734"],["فحمي دافئ","#31292a"]],
  petraRose:[["طوبي داكن","#5e241b"],["عنّابي","#632234"],["إسبريسو","#3c251c"]],
  gradCapDesk:[["عنّابي التخرّج","#611b2b"],["كحلي أكاديمي","#1c2d48"],["فحمي داكن","#222126"]],
  damaskRose:[["خمري جوري","#5e182c"],["أخضر أوكالبتوس","#2d483b"],["موكا وردي","#4e3034"]],
  emeraldGold:[["ذهبي ملكي","#f3d78a"],["عاجي لؤلؤي","#fff7e8"],["نعناعي ناعم","#d3e6da"]],
  darkAcademia:[["عاجي دافئ","#fff6e6"],["ذهبي معتّق","#edd291"],["رملي فاتح","#e6d8c3"]],
  neroOud:[["ذهبي شامبين","#f2d99b"],["عاجي نقي","#fffaf0"],["فضي دافئ","#e3e4e8"]],
  whiteCoat:[["كحلي طبي","#16304a"],["أخضر سريري","#1a4a3f"],["فحمي أنيق","#272b30"]],
  archBlueprint:[["غرافيت هندسي","#23272e"],["كحلي المخطّطات","#1b3352"],["برونز نحاسي","#63461a"]],
  itTech:[["بلاتيني مشرق","#f2f4f7"],["ذهبي تقني","#ebd08c"],["أزرق ثلجي","#cfe2f2"]],
  lawScales:[["خمري قانوني","#5d1927"],["كحلي قضائي","#1b2c44"],["برونز داكن","#583d19"]],
  businessExec:[["كحلي تنفيذي","#1a2c47"],["إسبريسو داكن","#3e291f"],["فحمي أنيق","#26282e"]],
  pharmacyLab:[["أخضر صيدلاني","#1c4b3c"],["عنبر داكن","#694218"],["كحلي علمي","#1c334d"]],
  artsLetters:[["حبر بنّي أدبي","#482b1c"],["عنّابي كلاسيكي","#611f30"],["زيتوني هادئ","#2f4534"]],
  mediaDesign:[["فحمي إبداعي","#23252a"],["طيني دافئ","#6e3222"],["بترولي غامق","#1b4450"]],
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
export const sceneImages={jordan:["jordan-scene.webp"],palestine:["palestine-scene.webp"],jordanCoffee:["shemagh-coffee.webp"],palestineOlive:["kufiya-olive.webp"],royal:["royal-velvet.webp"],champagne:["champagne-silk.webp"],jordanFlag:["jordan-flag.webp"],palestineFlag:["palestine-flag.webp"],twoFlags:["two-flags.webp"],ammanJasmine:["amman-jasmine.webp"],tatreezHeirloom:["tatreez-heirloom.webp"],petraRose:["petra-rose.webp"],gradCapDesk:["grad-cap-desk.webp"],damaskRose:["damask-rose.webp"],emeraldGold:["emerald-gold.webp"],darkAcademia:["dark-academia.webp"],neroOud:["nero-oud.webp"],whiteCoat:["white-coat.webp"],archBlueprint:["arch-blueprint.webp"],itTech:["it-tech.webp"],lawScales:["law-scales.webp"],businessExec:["business-exec.webp"],pharmacyLab:["pharmacy-lab.webp"],artsLetters:["arts-letters.webp"],mediaDesign:["media-design.webp"],tatreezBand:["tatreez-band.webp","tatreez-band-m.webp"],marbleGold:["marble-gold.webp"],petra:["petra-stone.webp"],oliveWood:["olive-wood.webp"],gradNight:["grad-night.webp"]};
export const designImages={leather:["leather-grain.webp"],quarterBound:["leather-grain.webp"],jordanBand:["jordan-weave.webp"],palestineBand:["palestine-weave.webp"],tatreez:["tatreez-linen.webp"]};
export const fontFiles={naskh:"amiri",modern:"cairo",classic:"el-messiri",free:"aref-ruqaa",kufi:"reem-kufi",bold:"lalezar",playful:"marhey",royal:"rakkas",nastaliq:"gulzar",vibes:"vibes"};
export const starterPrompts = [
  "ألف مبروك التخرّج! فخورين فيك وبتعبك، والجاي أجمل بإذن الله 🎓",
  "أكثر موقف بضحكني من أيام الجامعة لما… ",
  "دعوة من القلب: الله يفتحها بوجهك ويوفقك بكل خطوة جاية 🤍",
  "تذكّر هاليوم دايماً… بعد ٥ سنين رح نشوفك بأعلى المراتب!",
  "رفقة الجامعة معك كانت أحلى أيام العمر ✨"
];
