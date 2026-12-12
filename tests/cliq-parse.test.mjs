import test from "node:test";
import assert from "node:assert/strict";
import {parseReceipt,nameMatches,normRef} from "../public/cliq-parse.js";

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

test("owner name matching needs two words and ignores diacritics", () => {
  assert.equal(nameMatches("أُسيد محمد الشبول", ["أسيد الشبول"]), "أسيد الشبول");
  assert.equal(nameMatches("OSAID", ["Osaid Alshboul"]), null);
  assert.equal(nameMatches("AHMAD ALI", ["Osaid Alshboul"]), null);
});

test("references are normalised and IBANs rejected", () => {
  assert.equal(normRef("clq 2026-1208"), "CLQ20261208");
  assert.equal(normRef("JO94CBJO0010"), "");
  assert.equal(normRef("ABCDEF"), "");
});
