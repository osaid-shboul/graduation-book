// Reads the parts of a CliQ receipt we need, from the text that OCR found on the picture.
// Only the amount, the reference, the date and name-like lines leave the browser:
// account numbers, phone numbers and IBANs on the receipt are never sent.
const AR = "٠١٢٣٤٥٦٧٨٩", FA = "۰۱۲۳۴۵۶۷۸۹";
export const latinDigits = s => String(s || "")
  .replace(/[٠-٩]/g, d => AR.indexOf(d))
  .replace(/[۰-۹]/g, d => FA.indexOf(d))
  .replace(/٫/g, ".").replace(/٬/g, ",");

const DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;
const stripDiacritics = s => String(s || "").replace(DIACRITICS, "");

function normLatinToken(t) {
  if (!/^[a-z]+$/.test(t)) return t;
  return t
    .replace(/ph/g, "f")
    .replace(/ee/g, "i")
    .replace(/ou/g, "u")
    .replace(/([a-z])\1+/g, "$1");
}

export function normName(s) {
  let t = latinDigits(s).toLowerCase()
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/\b(?:al|el)[-\s]+([a-z]{2,})/g, "al$1")
    .replace(/[^a-z\u0621-\u064A\s]/g, " ")
    .replace(/\s+/g, " ").trim();
  t = t
    .replace(/(^|\s)ال\s+([\u0621-\u064A]{2,})/g, "$1ال$2")
    .replace(/(^|\s)عبد\s+(ال[\u0621-\u064A]{2,})/g, "$1عبد$2")
    .replace(/\babd\s+(al[a-z]{2,})\b/g, "abd$1");
  return t.split(" ").filter(Boolean).map(normLatinToken).join(" ");
}

function normAlias(s) {
  return latinDigits(s).toLowerCase()
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^a-z0-9\u0621-\u064A]/g, "");
}

const tokens = s => normName(s).split(" ").filter(t => t.length > 1);

// Optimal String Alignment (restricted Damerau-Levenshtein) bounded at max edit distance 2.
function damerau(a, b) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 2) return 3;
  const d = Array.from({length: la + 1}, () => new Uint8Array(lb + 1));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;
  for (let i = 1; i <= la; i++) {
    let rowMin = 255;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > 2) return 3;
  }
  return d[la][lb];
}

// Per-token strict bounded distance:
// len <= 3: exact; 4..6: dist <= 1; >= 7: dist <= 1, or 2 only if dist/maxLen <= 0.20 and first char matches.
function tokenDist(a, b) {
  if (a === b) return 0;
  const minLen = Math.min(a.length, b.length), maxLen = Math.max(a.length, b.length);
  if (minLen <= 3) return -1;
  const dist = damerau(a, b);
  if (maxLen <= 6) return dist <= 1 ? dist : -1;
  if (dist <= 1) return dist;
  if (dist === 2 && dist / maxLen <= 0.20 && a[0] === b[0]) return dist;
  return -1;
}

// Finds minimum-edit 1-to-1 pairing of every token in shorter (S) into distinct tokens of longer (L).
function bestTokenPairing(S, L, maxFuzzy, initFuzzy, initDist, initMaxLen) {
  let best = null;
  const used = new Uint8Array(L.length);
  function dfs(idx, fuzzy, dist, maxLenSum) {
    if (fuzzy > maxFuzzy || dist > 2) return;
    if (best && (fuzzy > best.fuzzy || (fuzzy === best.fuzzy && dist >= best.dist))) return;
    if (idx === S.length) {
      best = {fuzzy, dist, maxLenSum};
      return;
    }
    const sTok = S[idx];
    for (let j = 0; j < L.length; j++) {
      if (used[j]) continue;
      const d = tokenDist(sTok, L[j]);
      if (d < 0) continue;
      used[j] = 1;
      dfs(idx + 1, fuzzy + (d > 0 ? 1 : 0), dist + d, maxLenSum + Math.max(sTok.length, L[j].length));
      used[j] = 0;
    }
  }
  dfs(0, initFuzzy, initDist, initMaxLen);
  return best;
}

const GENERIC_ALIASES = new Set([
  "cliq", "bank", "alias", "name", "user", "test", "admin", "payment", "transfer", "receipt",
  "كليك", "حواله", "تحويل", "مستفيد", "المستفيد", "حساب", "بنك", "اسم"
]);

// KYC-grade payee name matcher:
// 1. Full names (`names`): >= 2 matched tokens, every token of shorter side paired 1-to-1,
//    surname (last token) MUST match, at most 1 fuzzy token for 2-3 token names.
// 2. Explicit CliQ aliases (`aliases`): whole normalized alias match (exact, or 1-char edit if len >= 6
//    and first char matches) when alias itself has len >= 4 and is not generic.
export function nameMatches(candidate, names, aliases = []) {
  const cTokens = tokens(candidate);
  if (cTokens.length >= 2) {
    for (const name of names || []) {
      const nTokens = tokens(name);
      if (nTokens.length < 2) continue;
      const cLast = cTokens[cTokens.length - 1], nLast = nTokens[nTokens.length - 1];
      const lastDist = tokenDist(cLast, nLast);
      if (lastDist < 0) continue;
      const remC = cTokens.slice(0, -1), remN = nTokens.slice(0, -1);
      const S = remN.length <= remC.length ? remN : remC;
      const L = remN.length <= remC.length ? remC : remN;
      const matchedCount = 1 + S.length;
      if (matchedCount < 2) continue;
      const maxFuzzy = matchedCount <= 3 ? 1 : 2;
      const paired = bestTokenPairing(
        S, L, maxFuzzy,
        lastDist > 0 ? 1 : 0,
        lastDist,
        Math.max(cLast.length, nLast.length)
      );
      if (!paired) continue;
      if (paired.dist > 1 && 1 - paired.dist / paired.maxLenSum < 0.85) continue;
      return name;
    }
  }
  const cAlias = normAlias(candidate);
  if (cAlias.length >= 4 && !/^\d+$/.test(cAlias)) {
    for (const alias of aliases || []) {
      if (typeof alias !== "string") continue;
      const a = normAlias(alias);
      if (a.length < 4 || /^\d+$/.test(a) || GENERIC_ALIASES.has(a)) continue;
      if (cAlias === a) return alias;
      if (a.length >= 6 && cAlias.length >= 6 && a[0] === cAlias[0] && damerau(cAlias, a) <= 1) return alias;
    }
  }
  return null;
}

const JO_PHONE = /^(?:00962|962|0)?7[789]\d{7}$/;

export function normRef(s) {
  const r = latinDigits(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (r.length < 6 || r.length > 40) return "";
  if (!/\d/.test(r)) return "";
  if (/^JO\d\d/.test(r)) return "";
  if (JO_PHONE.test(r)) return "";
  return r;
}

function fixNumToken(raw) {
  if (!/\d/.test(raw)) return "";
  return raw.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/[Ss]/g, "5");
}

function toFils(raw) {
  const fixed = fixNumToken(raw);
  if (!fixed) return null;
  let s = fixed.replace(/\s/g, "");
  if (s.includes(",") && s.includes(".")) s = s.replace(/,/g, "");
  else if (/,\d{1,3}$/.test(s) && !/,\d{3},/.test(s) && s.split(",").length === 2 && !/^\d{1,3},\d{3}$/.test(s)) s = s.replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,3})?$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) && v > 0 && v <= 100000 ? Math.round(v * 1000) : null;
}

const CUR_SRC = "(?:JOD|JD|د\\.?\\s?أ\\.?|دينار(?:\\s*أردني|\\s*اردني)?)";
const NUM_CORE = "([0-9OoIlSs]{1,3}(?:,[0-9OoIlSs]{3})*(?:[.,][0-9OoIlSs]{1,3})?|[0-9OoIlSs]+(?:[.,][0-9OoIlSs]{1,3})?)";
const RX_CUR_BEFORE = new RegExp(CUR_SRC + "\\s*" + NUM_CORE + "(?=$|[^A-Za-z0-9\\u0621-\\u064A])", "gi");
const RX_CUR_AFTER = new RegExp("(?:^|[^A-Za-z0-9\\u0621-\\u064A])" + NUM_CORE + "\\s*" + CUR_SRC, "gi");
const RX_BARE_NUM = new RegExp("(?:^|[^A-Za-z0-9\\u0621-\\u064A])" + NUM_CORE + "(?=$|[^A-Za-z0-9\\u0621-\\u064A])", "g");
const RX_CUR_ONLY = new RegExp("^\\s*" + CUR_SRC + "\\s*$", "i");

const DATE_TIME_NOISE = /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b\d{1,2}:\d{2}(?::\d{2})?\b|\bJO\d{2}[A-Z0-9]{4,}\b|\b(?:00962|962|0)?7[789]\d{7}\b/gi;

const AMOUNT_WORDS_SRC =
  "\\b(?:transfer\\s+amount|payment\\s+amount|total\\s+amount|amount|value)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:مبلغ\\s+التحويل|مبلغ\\s+الحوال[ةه]|المبلغ\\s+المحول|المبلغ|القيم[ةه]|قيمة\\s+التحويل|مبلغ)(?=$|[^\\u0621-\\u064A])";
const AMOUNT_WORDS = new RegExp(AMOUNT_WORDS_SRC, "i");
const AMOUNT_WORDS_G = new RegExp(AMOUNT_WORDS_SRC, "gi");

const FEE_WORDS = /\b(?:fees?|commission|charges?|vat|tax)\b|(?:^|[^\u0621-\u064A])(?:رسوم|الرسوم|عمول[ةه]|العمول[ةه]|ضريب[ةه])(?=$|[^\u0621-\u064A])/i;
const BALANCE_WORDS = /\b(?:available\s+balance|current\s+balance|new\s+balance|remaining\s+balance|balance)\b|(?:^|[^\u0621-\u064A])(?:الرصيد|رصيد)(?=$|[^\u0621-\u064A])/i;

const REF_WORDS_SRC =
  "\\b(?:reference(?:\\s*(?:no|num|number|id|code))?|ref(?:\\s*(?:no|num|number|id|code))?\\.?|rrn|uetr|sequence(?:\\s*(?:no|num|number|id))?|seq(?:\\s*(?:no|num|number|id))?\\.?|transaction\\s*(?:id|no|num|number|ref)?|trx(?:\\s*(?:id|no|ref))?|transfer\\s*(?:id|ref|no|num|number)|payment\\s*(?:id|ref|no|num|number)|authorization(?:\\s*(?:code|no|id))?|auth\\s*(?:code|no|id)|tracking\\s*(?:id|no|number))\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:الرقم\\s*المرجعي|رقم\\s*المرجع|المرجع|مرجعي|رقم\\s*العملي[ةه]|رقم\\s*الحرك[ةه]|رقم\\s*المعامل[ةه]|رقم\\s*الحوال[ةه]|رقم\\s*التحويل|رقم\\s*التتبع|رقم\\s*التفويض|الرقم\\s*التسلسلي|رقم\\s*التسلسل)(?=$|[^\\u0621-\\u064A])";
const REF_WORDS = new RegExp(REF_WORDS_SRC, "i");
const REF_WORDS_G = new RegExp(REF_WORDS_SRC, "gi");

const ACCOUNT_NUMBER_WORDS = /\b(?:iban|account\s*(?:no|num|number|id)|acc\.?\s*(?:no|num|number)?|swift|bic|card\s*(?:no|num|number))\b|(?:^|[^\u0621-\u064A])(?:آيبان|ايبان|رقم\s+الحساب|حساب\s+رقم|رقم\s+البطاق[ةه])(?=$|[^\u0621-\u064A])/i;
const ACCOUNT_WORDS = /\b(?:iban|account|acc)\b|(?:^|[^\u0621-\u064A])(?:آيبان|ايبان|حساب|الحساب)(?=$|[^\u0621-\u064A])/i;

const SENDER_WORDS_SRC =
  "\\b(?:sender(?:\\s+(?:cliq|account|full)?\\s*name)?|payer(?:\\s+name)?|remitter(?:\\s+name)?|debtor(?:\\s+name)?|originator|from\\s+(?:account|name|sender|alias)|transferred\\s+from|sent\\s+from|paid\\s+from|from)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:اسم\\s+المرسل|اسم\\s+الدافع|اسم\\s+المحول|المرسل|الدافع|المودع|المحول\\s+منه|من\\s+حساب|حساب\\s+المرسل|من)(?=$|[^\\u0621-\\u064A])";
const SENDER_WORDS = new RegExp(SENDER_WORDS_SRC, "i");
const SENDER_WORDS_G = new RegExp(SENDER_WORDS_SRC, "gi");

const BENEFICIARY_BANK_LINE = /\b(?:beneficiary|receiver|recipient|creditor|payee|destination)\s+bank\b|(?:^|[^\u0621-\u064A])(?:بنك|مصرف)\s+(?:المستفيد|المستلم|المستقبل)(?=$|[^\u0621-\u064A])/i;

const ALIAS_WORDS_SRC =
  "\\b(?:cliq\\s*alias|beneficiary\\s*alias|recipient\\s*alias|receiver\\s*alias|to\\s*alias|alias(?:\\s*name)?)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:الاسم\\s+المستعار|اسم\\s+كليك|معرف\\s+كليك|كني[ةه]\\s+كليك|الكني[ةه]|اسم\\s+المستفيد\\s+المستعار)(?=$|[^\\u0621-\\u064A])";
const ALIAS_WORDS = new RegExp(ALIAS_WORDS_SRC, "i");

const BENEFICIARY_WORDS_SRC =
  "\\b(?:beneficiary(?:\\s+(?:cliq|account|full)?\\s*name)?|receiver(?:\\s+(?:cliq|account|full)?\\s*name)?|recipient(?:\\s+(?:cliq|account|full)?\\s*name)?|creditor(?:\\s+name)?|payee(?:\\s+name)?|account\\s+holder(?:\\s+name)?|transfer(?:red)?\\s+to|sent\\s+to|paid\\s+to|to\\s+(?:beneficiary|receiver|recipient|name|cliq|alias)|to)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:اسم\\s+المستفيد|اسم\\s+المستلم|اسم\\s+المحول\\s+[إا]ليه|اسم\\s+صاحب\\s+الحساب|صاحب\\s+الحساب|المستفيد|المستلم|المحول\\s+[إا]ليه|تحويل\\s+[إا]لى|تحويل\\s+[إا]لي|مرسل\\s+[إا]لى|حوال[ةه]\\s+[إا]لى|[إا]لى\\s+حساب|[إا]لى|[إا]لي)(?=$|[^\\u0621-\\u064A])";
const BENEFICIARY_WORDS = new RegExp(BENEFICIARY_WORDS_SRC, "i");

const BANK_BRANDS_SRC =
  "\\b(?:arab\\s+bank|arabi\\s*mobile|bank\\s+al\\s*etihad|al\\s*etihad|reflect|islami\\s*mobile|islamic\\s+bank|zain\\s*cash|zaincash|orange\\s*money|jopacc|housing\\s+bank|cairo\\s+amman|capital\\s+bank|safwa\\s+bank|jordan\\s+kuwait|jordan\\s+ahli|investbank|blom\\s+bank|bank\\s+audi|bank\\s+of\\s+jordan)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:البنك\\s+العربي|عربي\\s*موبايل|بنك\\s+الاتحاد|الاتحاد\\s+موبايل|ريفلكت|البنك\\s+ال[إا]سلامي|[إا]سلامي\\s*موبايل|زين\\s*كاش|[أا]ورانج\\s*موني|اورنج\\s*موني|جوباك|بنك\\s+ال[إا]سكان|بنك\\s+القاهر[ةه]|بنك\\s+ال[أا]ردن|البنك\\s+ال[أا]هلي|بنك\\s+صفو[ةه]|البنك\\s+التجاري)(?=$|[^\\u0621-\\u064A])";

const NAME_STRIP_G = new RegExp(
  BENEFICIARY_WORDS_SRC + "|" + ALIAS_WORDS_SRC + "|" + BANK_BRANDS_SRC +
  "|\\b(?:full\\s+name|name|cliq|instant\\s+payment|instant|bank|transfer|account|details|info)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:الاسم|اسم|كليك|بنك|مصرف|حساب|تحويل|فوري|بيانات|تفاصيل)(?=$|[^\\u0621-\\u064A])",
  "gi"
);

const NOT_NAME = new RegExp(
  BANK_BRANDS_SRC +
  "|\\b(?:cliq|bank|amount|date|time|status|success|successful|completed|complete|failed|rejected|pending|transfer|transferred|reference|ref|alias|jod|jd|iban|account|acc|instant|payment|fee|fees|commission|charge|balance|receipt|details|summary|purpose|reason|notes?|remarks?|mobile|phone|number|total|currency|welcome|hello)\\b" +
  "|(?:^|[^\\u0621-\\u064A])(?:بنك|مصرف|مبلغ|المبلغ|تاريخ|التاريخ|الوقت|وقت|حال[ةه]|الحال[ةه]|ناجح[ةه]|مكتمل[ةه]|مرفوض[ةه]|معلق[ةه]|بنجاح|تحويل|التحويل|حوال[ةه]|الحوال[ةه]|مرجع|المرجع|كليك|حساب|الحساب|دينار|خدم[ةه]|الدفع|فوري|رسوم|الرسوم|عمول[ةه]|العمول[ةه]|الرصيد|رصيد|تفاصيل|[إا]يصال|وصل|الغرض|السبب|ملاحظات|ملاحظ[ةه]|هاتف|موبايل|خلوي|رقم|الرقم|المجموع|ال[إا]جمالي|العمل[ةه]|مرحبا|[أا]هلا)(?=$|[^\\u0621-\\u064A])",
  "i"
);

const DATE_WORDS = /\b(?:date|time|value\s+date|transaction\s+date)\b|(?:^|[^\u0621-\u064A])(?:تاريخ|التاريخ|الوقت)(?=$|[^\u0621-\u064A])/i;

function stripPattern(s, rx) {
  return s.replace(rx, m => {
    const lead = m[0];
    return lead && !/[A-Za-z\u0621-\u064A]/.test(lead) ? lead + " " : " ";
  }).replace(/\s+/g, " ").trim();
}

function extractAmount(text, allowBare = false) {
  const cleaned = text.replace(DATE_TIME_NOISE, " ");
  for (const rx of [RX_CUR_BEFORE, RX_CUR_AFTER]) {
    rx.lastIndex = 0;
    let m;
    while ((m = rx.exec(cleaned))) {
      const f = toFils(m[1]);
      if (f !== null) return f;
    }
  }
  if (allowBare) {
    RX_BARE_NUM.lastIndex = 0;
    let m;
    while ((m = RX_BARE_NUM.exec(cleaned))) {
      const f = toFils(m[1]);
      if (f !== null) return f;
    }
  }
  return null;
}

function extractRefFromLine(rawLine) {
  const cleaned = stripPattern(stripDiacritics(rawLine), REF_WORDS_G)
    .replace(DATE_TIME_NOISE, " ")
    .replace(new RegExp(CUR_SRC, "gi"), " ")
    .replace(/[:：|#•·]/g, " ")
    .toUpperCase();
  const cands = [];
  // Single contiguous tokens (e.g. CLQ2026120812345678, 550E8400-E29B-41D4-A716-446655440000)
  for (const m of cleaned.match(/[A-Z0-9][A-Z0-9-]{5,}/g) || []) {
    const r = normRef(m);
    if (r) cands.push(r);
  }
  // Space-separated contiguous ref chunks (e.g. "2026 0412 8891" or "CLQ 2026 1208 9911")
  const parts = cleaned.split(/\s+/).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    let run = [];
    for (let j = i; j < Math.min(parts.length, i + 5); j++) {
      const p = parts[j];
      if (!/^[A-Z0-9-]+$/.test(p)) break;
      // Allow short alpha prefix (<= 4 chars like CLQ/FT/TX) or chunks containing a digit
      if (!/\d/.test(p) && (run.length > 0 || p.length > 4)) break;
      run.push(p);
      if (run.length >= 2) {
        const joined = normRef(run.join(""));
        if (joined) cands.push(joined);
      }
    }
  }
  return cands.sort((a, b) => b.length - a.length)[0] || "";
}

function isSensitiveId(v) {
  const compact = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /\bJO\d{2}/i.test(v) || /^JO\d{2}/.test(compact) || JO_PHONE.test(compact) || /\d{6,}/.test(compact);
}

export function parseReceipt(text) {
  const rawLines = latinDigits(text).split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const cleanLines = rawLines.map(stripDiacritics);

  let fils = null, ref = "", date = "";

  // Mark fee / balance / account lines (and their immediate value line if header-only) so amounts skip them.
  const skipAmountLines = new Set();
  for (let i = 0; i < cleanLines.length; i++) {
    const cl = cleanLines[i];
    if (FEE_WORDS.test(cl) || BALANCE_WORDS.test(cl) || ACCOUNT_NUMBER_WORDS.test(cl)) {
      skipAmountLines.add(i);
      if (extractAmount(cl, true) === null && i + 1 < cleanLines.length) {
        const nxt = cleanLines[i + 1];
        if (!AMOUNT_WORDS.test(nxt) && !REF_WORDS.test(nxt) && !BENEFICIARY_WORDS.test(nxt) && !SENDER_WORDS.test(nxt)) {
          skipAmountLines.add(i + 1);
          if (RX_CUR_ONLY.test(nxt) && i + 2 < cleanLines.length) skipAmountLines.add(i + 2);
        }
      }
    }
  }

  // Pass 1: prioritized AMOUNT_WORDS lines, scanning i..i+2 for multi-line Amount -> JOD -> 25.000
  for (let i = 0; i < cleanLines.length && fils === null; i++) {
    if (skipAmountLines.has(i) || !AMOUNT_WORDS.test(cleanLines[i])) continue;
    let combined = stripPattern(cleanLines[i], AMOUNT_WORDS_G);
    fils = extractAmount(combined, true);
    for (let k = 1; k <= 2 && fils === null && i + k < cleanLines.length; k++) {
      const nxt = cleanLines[i + k];
      if (skipAmountLines.has(i + k) || FEE_WORDS.test(nxt) || BALANCE_WORDS.test(nxt) ||
          REF_WORDS.test(nxt) || ACCOUNT_NUMBER_WORDS.test(nxt) || SENDER_WORDS.test(nxt) ||
          BENEFICIARY_WORDS.test(nxt) || DATE_WORDS.test(nxt)) break;
      combined += " " + nxt;
      fils = extractAmount(combined, true);
    }
  }

  // Pass 2: fallback bare currency matches (skipping fee/balance/account lines)
  for (let i = 0; i < cleanLines.length && fils === null; i++) {
    if (skipAmountLines.has(i)) continue;
    fils = extractAmount(cleanLines[i], false);
    if (fils === null && i + 1 < cleanLines.length && !skipAmountLines.has(i + 1)) {
      if (RX_CUR_ONLY.test(cleanLines[i]) || RX_CUR_ONLY.test(cleanLines[i + 1])) {
        fils = extractAmount(cleanLines[i] + " " + cleanLines[i + 1], false);
      }
    }
  }

  // Reference extraction: scan i..i+2 on REF_WORDS lines, skipping account/IBAN/phone lines
  for (let i = 0; i < cleanLines.length && !ref; i++) {
    if (!REF_WORDS.test(cleanLines[i]) || ACCOUNT_WORDS.test(cleanLines[i])) continue;
    for (let k = 0; k <= 2 && i + k < cleanLines.length; k++) {
      const cl = cleanLines[i + k];
      if (k > 0 && (ACCOUNT_WORDS.test(cl) || AMOUNT_WORDS.test(cl) || FEE_WORDS.test(cl) ||
          BALANCE_WORDS.test(cl) || BENEFICIARY_WORDS.test(cl) || SENDER_WORDS.test(cl))) break;
      const best = extractRefFromLine(rawLines[i + k]);
      if (best) { ref = best; break; }
    }
  }

  // Date extraction
  for (const l of cleanLines) {
    const d = l.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/) || l.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
    if (!d) continue;
    const [y, mo, da] = d[1].length === 4 ? [d[1], d[2], d[3]] : [d[3].length === 2 ? "20" + d[3] : d[3], d[2], d[1]];
    if (+mo >= 1 && +mo <= 12 && +da >= 1 && +da <= 31) {
      date = y + "-" + String(mo).padStart(2, "0") + "-" + String(da).padStart(2, "0");
      break;
    }
  }

  // Identify sender & bank-header lines so they can never spoof beneficiary
  const skipNameLines = new Set();
  for (let i = 0; i < cleanLines.length; i++) {
    const cl = cleanLines[i];
    if (ACCOUNT_NUMBER_WORDS.test(cl) || isSensitiveId(cl)) {
      skipNameLines.add(i);
      continue;
    }
    const isBenBank = BENEFICIARY_BANK_LINE.test(cl) && !/\bname\b|(?:^|[^\u0621-\u064A])اسم(?=$|[^\u0621-\u064A])/i.test(cl);
    if (isBenBank) {
      skipNameLines.add(i);
      const rest = stripPattern(cl, NAME_STRIP_G);
      if (!/[a-z\u0621-\u064A]/i.test(rest) && i + 1 < cleanLines.length && !BENEFICIARY_WORDS.test(cleanLines[i + 1]) && !ALIAS_WORDS.test(cleanLines[i + 1])) {
        skipNameLines.add(i + 1);
      }
      continue;
    }
    if (SENDER_WORDS.test(cl) && !BENEFICIARY_WORDS.test(cl) && !ALIAS_WORDS.test(cl)) {
      skipNameLines.add(i);
      const rest = stripPattern(cl, SENDER_WORDS_G)
        .replace(/\b(?:account|name|cliq|alias|bank|details)\b/gi, " ")
        .replace(/(?:^|[^\u0621-\u064A])(?:الحساب|حساب|الاسم|اسم|كليك|بنك)(?=$|[^\u0621-\u064A])/g, " ");
      if (!/[a-z\u0621-\u064A]/i.test(rest) && i + 1 < cleanLines.length) {
        const nxt = cleanLines[i + 1];
        if (!BENEFICIARY_WORDS.test(nxt) && !ALIAS_WORDS.test(nxt) && !AMOUNT_WORDS.test(nxt) && !REF_WORDS.test(nxt) && !DATE_WORDS.test(nxt)) {
          skipNameLines.add(i + 1);
        }
      }
    }
  }

  const beneficiaryNames = [];
  const unlabeledNames = [];

  const pushUnique = (arr, v) => {
    const clipped = v.slice(0, 80);
    if (clipped && !arr.includes(clipped)) arr.push(clipped);
  };

  const addBeneficiaryCandidate = (raw, isAliasField = false) => {
    if (!raw || isSensitiveId(raw)) return;
    const stripped = stripPattern(stripDiacritics(raw), NAME_STRIP_G)
      .replace(/[:：|()\[\]{}•·–—/\\]+/g, " ")
      .replace(/^[-_.\s]+|[-_.\s]+$/g, "")
      .replace(/\s+/g, " ").trim();
    if (!stripped || isSensitiveId(stripped)) return;
    const strippedClean = stripDiacritics(stripped);
    if (FEE_WORDS.test(strippedClean) || BALANCE_WORDS.test(strippedClean) ||
        AMOUNT_WORDS.test(strippedClean) || REF_WORDS.test(strippedClean) ||
        ACCOUNT_NUMBER_WORDS.test(strippedClean) || DATE_WORDS.test(strippedClean)) return;
    if (isAliasField) {
      const a = normAlias(strippedClean);
      if (a.length >= 4 && a.length <= 40 && /[a-z\u0621-\u064A]{2}/.test(a) && !GENERIC_ALIASES.has(a) && !NOT_NAME.test(strippedClean)) {
        pushUnique(beneficiaryNames, stripped);
      }
      return;
    }
    if (/\d/.test(stripped)) {
      // Allow alphanumeric single-token CliQ alias if explicitly under a beneficiary label
      const parts = stripped.split(/\s+/);
      const a = normAlias(strippedClean);
      if (parts.length === 1 && a.length >= 4 && a.length <= 40 && /[a-z\u0621-\u064A]{2}/.test(a) && !GENERIC_ALIASES.has(a) && !NOT_NAME.test(strippedClean)) {
        pushUnique(beneficiaryNames, stripped);
      }
      return;
    }
    if (NOT_NAME.test(strippedClean)) return;
    const w = tokens(strippedClean);
    if (w.length >= 2 && w.length <= 7) {
      pushUnique(beneficiaryNames, stripped);
    } else if (w.length === 1 && normAlias(strippedClean).length >= 4 && !GENERIC_ALIASES.has(normAlias(strippedClean))) {
      pushUnique(beneficiaryNames, stripped);
    }
  };

  const addUnlabeledCandidate = raw => {
    if (!raw || /\d/.test(raw) || isSensitiveId(raw)) return;
    const v = raw.replace(/[:：|()\[\]{}•·–—]+/g, " ").replace(/\s+/g, " ").trim();
    const vc = stripDiacritics(v);
    if (!vc || NOT_NAME.test(vc) || SENDER_WORDS.test(vc) || ACCOUNT_WORDS.test(vc) ||
        AMOUNT_WORDS.test(vc) || REF_WORDS.test(vc) || FEE_WORDS.test(vc) || BALANCE_WORDS.test(vc) || DATE_WORDS.test(vc)) return;
    const w = tokens(vc);
    if (w.length >= 2 && w.length <= 7) pushUnique(unlabeledNames, v);
  };

  for (let i = 0; i < rawLines.length; i++) {
    if (skipNameLines.has(i)) continue;
    const raw = rawLines[i], cl = cleanLines[i];
    const isAlias = ALIAS_WORDS.test(cl);
    const isBen = BENEFICIARY_WORDS.test(cl);
    if (isAlias || isBen) {
      if (ACCOUNT_NUMBER_WORDS.test(cl)) continue;
      addBeneficiaryCandidate(raw, isAlias);
      if (i + 1 < rawLines.length && !skipNameLines.has(i + 1)) {
        const nxtClean = cleanLines[i + 1];
        if (!SENDER_WORDS.test(nxtClean) && !AMOUNT_WORDS.test(nxtClean) && !REF_WORDS.test(nxtClean) &&
            !FEE_WORDS.test(nxtClean) && !BALANCE_WORDS.test(nxtClean) && !ACCOUNT_NUMBER_WORDS.test(nxtClean) &&
            !DATE_WORDS.test(nxtClean) && !BENEFICIARY_WORDS.test(nxtClean) && !ALIAS_WORDS.test(nxtClean)) {
          addBeneficiaryCandidate(rawLines[i + 1], isAlias);
        }
      }
    } else {
      if (ACCOUNT_WORDS.test(cl)) continue;
      addUnlabeledCandidate(raw);
    }
  }

  const names = (beneficiaryNames.length ? beneficiaryNames : unlabeledNames).slice(0, 8);
  return {fils, ref, date, names};
}
