import test from "node:test";
import assert from "node:assert/strict";
import {parseReceipt, nameMatches, normRef, normName} from "../public/cliq-parse.js";

test("reads amount, reference, date and names from a CliQ receipt", () => {
  const r = parseReceipt("المبلغ\n20.000 JOD\nاسم المستفيد\nOSAID MOHAMMAD ALSHBOUL\nIBAN JO94CBJO0010000000000131000302\nالرقم المرجعي\nCLQ2026120812345678\nالتاريخ 08/12/2026");
  assert.equal(r.fils, 20000);
  assert.equal(r.ref, "CLQ2026120812345678");
  assert.equal(r.date, "2026-12-08");
  assert.ok(r.names.includes("OSAID MOHAMMAD ALSHBOUL"));
  assert.ok(!JSON.stringify(r).includes("JO94"), "IBAN never leaves the parser");
});

test("Arabic digits and thousands separators", () => {
  const r = parseReceipt("Amount JOD 1,250.500\nReference No: ٢٠٢٦١٢٠٨٩٩٨٨٧٧");
  assert.equal(r.fils, 1250500);
  assert.equal(r.ref, "20261208998877");
});

test("multi-line amounts, OCR digit typos, and fee/balance exclusion", () => {
  const r1 = parseReceipt("Fees: 0.500 JOD\nAvailable Balance\n1,850.000 JOD\nTransfer Amount\nJOD\n25.000\nRef No.\n2026 0412 8891");
  assert.equal(r1.fils, 25000);
  assert.equal(r1.ref, "202604128891");

  const r2 = parseReceipt("الرسوم\n0.250 د.أ\nالرصيد\n920.000 د.أ\nالمبلغ\nد.أ\n2O.OOO\nرقم التفويض\nAuth\n99887766");
  assert.equal(r2.fils, 20000);
  assert.equal(r2.ref, "99887766");

  const r3 = parseReceipt("Amount: I5.5OO JOD\nUETR: 550e8400-e29b-41d4-a716-446655440000");
  assert.equal(r3.fils, 15500);
  assert.equal(r3.ref, "550E8400E29B41D4A716446655440000");

  const r4 = parseReceipt("المبلغ S0.000 دينار أردني\nرقم التتبع: TRK-2026-1208");
  assert.equal(r4.fils, 50000);
  assert.equal(r4.ref, "TRK20261208");

  const r5 = parseReceipt("Amount: l0.250 JD\nPayment Ref: FT2612089988");
  assert.equal(r5.fils, 10250);
  assert.equal(r5.ref, "FT2612089988");
});

test("separates beneficiary from sender and strips multi-word/bank labels safely", () => {
  const sentByGrad = parseReceipt(
    "اسم المرسل\nأسيد محمد الشبول\nاسم المستفيد\nأحمد خالد العلي\nالمبلغ 20.000 د.أ\nالرقم المرجعي CLQ202612080011"
  );
  assert.ok(sentByGrad.names.includes("أحمد خالد العلي"));
  assert.ok(!sentByGrad.names.some(n => n.includes("أسيد")), "sender must never spoof beneficiary");

  const bilingualSender = parseReceipt(
    "من / From:\nOSAID MOHAMMAD ALSHBOUL\nإلى / To:\nSARA KHALED HADDAD\nAmount 15.000 JOD"
  );
  assert.deepEqual(bilingualSender.names, ["SARA KHALED HADDAD"]);

  const labeledWithCliqAndBank = parseReceipt(
    "Beneficiary CliQ Name: OSAID MOHAMMAD ALSHBOUL\nBeneficiary Bank: Arab Bank\nCliQ Alias: OSAIDSHB"
  );
  assert.ok(labeledWithCliqAndBank.names.includes("OSAID MOHAMMAD ALSHBOUL"));
  assert.ok(labeledWithCliqAndBank.names.includes("OSAIDSHB"));
  assert.ok(!labeledWithCliqAndBank.names.some(n => /arab bank/i.test(n)));

  const arabicWordBoundaries = parseReceipt(
    "اسم المستفيد (كليك): أيمن باسم الشبول\nالمرسل: خالد علي"
  );
  assert.deepEqual(arabicWordBoundaries.names, ["أيمن باسم الشبول"]);

  const zainNameAllowed = parseReceipt("اسم المستفيد\nزين محمد الشبول\nبنك الاتحاد\nZain Cash");
  assert.deepEqual(zainNameAllowed.names, ["زين محمد الشبول"]);
});

test("owner name matching: normalization, 1-char OCR typo, strict guardrails, and aliases", () => {
  assert.equal(nameMatches("أُسيد محمد الشبول", ["أسيد الشبول"]), "أسيد الشبول");
  assert.equal(nameMatches("أسيد محمد ال شبول", ["أسيد الشبول"]), "أسيد الشبول");
  assert.equal(nameMatches("Osaid Al-Shboul", ["Osaid Alshboul"]), "Osaid Alshboul");
  assert.equal(nameMatches("Osaid El Shboul", ["Osaid Alshboul"]), "Osaid Alshboul");
  assert.equal(nameMatches("Mohammed Youssef Saeed Alshboul", ["Mohammad Yousef Said Alshboul"]), "Mohammad Yousef Said Alshboul");
  assert.equal(nameMatches("Mustapha Alshboul", ["Mustafa Alshboul"]), "Mustafa Alshboul");
  assert.equal(normName("عبد ال رحمن ال شبول"), "عبدالرحمن الشبول");

  // 1-char OCR typo on 4..6 and >=7 tokens
  assert.equal(nameMatches("اسبد محمد الشبول", ["أسيد محمد الشبول"]), "أسيد محمد الشبول");
  assert.equal(nameMatches("أسيد محمد الشيول", ["أسيد محمد الشبول"]), "أسيد محمد الشبول");

  // Strict rejection cases
  assert.equal(nameMatches("OSAID", ["Osaid Alshboul"]), null);
  assert.equal(nameMatches("AHMAD ALI", ["Osaid Alshboul"]), null);
  assert.equal(nameMatches("أسيد محمد الخالدي", ["أسيد محمد الشبول"]), null, "surname must match");
  assert.equal(nameMatches("اسبد الشيول", ["أسيد الشبول"]), null, "at most 1 fuzzy token for 2-token name");
  assert.equal(nameMatches("اسبد محمد الشيول", ["أسيد محمد الشبول"]), null, "at most 1 fuzzy token for 3-token name");
  assert.equal(nameMatches("عمر الشبول", ["علي الشبول"]), null, "3-char token requires exact match");
  assert.equal(nameMatches("عليا الشبول", ["علي الشبول"]), null, "3-char vs 4-char requires exact match");

  // Explicit CliQ alias matching (3rd arg)
  assert.equal(nameMatches("OSAIDSHB", [], ["OSAIDSHB"]), "OSAIDSHB");
  assert.equal(nameMatches("OSAIDSH8", [], ["OSAIDSHB"]), "OSAIDSHB");
  assert.equal(nameMatches("XSAIDSHB", [], ["OSAIDSHB"]), null, "fuzzy alias requires first char match");
  assert.equal(nameMatches("OSA", [], ["OSA"]), null, "short alias (<4) never matches");
  assert.equal(nameMatches("AHMAD KHALED", ["Osaid Alshboul"], ["AHMAD"]), null, "alias never matches partial token of full name");
});

test("references are normalised and IBANs / Jordanian mobile numbers rejected", () => {
  assert.equal(normRef("clq 2026-1208"), "CLQ20261208");
  assert.equal(normRef("JO94CBJO0010"), "");
  assert.equal(normRef("ABCDEF"), "");
  assert.equal(normRef("0791234567"), "");
  assert.equal(normRef("0771234567"), "");
  assert.equal(normRef("0781234567"), "");
  assert.equal(normRef("+962 79 123 4567"), "");
  assert.equal(normRef("00962781234567"), "");
});
