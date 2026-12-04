// Test đợt kwe-chu-to: rút số đo (src/measure.js) + ghép câu "chữ to + số đo" (K1–K6 trong src/keywords.js).
// Luật chốt trước: test-ocr/chup-mat-do/kwe-chu-to-luat.md (L3 ghép câu, L4 số đo, L5 dòng to, L6 cách, L8 ca 61).
// Chỉ chữ giả + fixture dựng tay + danh mục thật, không mạng. Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import * as kw from "../src/keywords.js";
import * as ms from "../src/measure.js";

const catalogPath = fileURLToPath(new URL("../public/chup-mat-do/danh-muc-vn.json", import.meta.url));
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
const rIndex = buildRankIndex(t1, catalog.products);
const vifon = JSON.parse(fs.readFileSync(fileURLToPath(new URL("./fixtures/kwe-vifon.json", import.meta.url)), "utf8"));

/** Dòng giả: chuỗi → { text, h: 30, conf: 0,95 }; [chuỗi, h] → h riêng. */
const rows = (...xs) => xs.map((x) => (Array.isArray(x) ? { text: x[0], h: x[1], conf: 0.95 } : { text: x, h: 30, conf: 0.95 }));
const tokens = (q) => String(q).split(" ").filter(Boolean);

// ---------------------------------------------------------------------------
// Rút số đo (L4)
// ---------------------------------------------------------------------------

/** Bảng ca rút số đo: [dòng, kết quả mong đợi]. */
const MEASURE_CASES = [
  [rows("l00ml"), "100ml"],
  [rows("1O0g"), "100g"],
  [rows("80g"), "80g"],
  [rows("80 g"), "80g"],
  [rows("1,5 L"), "1,5l"],
  [rows("1 lít"), "1l"],
  [rows("320 ml"), "320ml"],
  [rows("1.000 ml"), "1000ml"],
  [rows("0.500 kg"), "0,5kg"],
  [rows("100 GR"), "100g"],
  [rows("5%"), ""],
  [rows("Đường 5 % g"), ""],
  [rows("250 kcal"), ""],
  [rows("per 100g"), ""],
  [rows("/100 ml"), ""],
  [rows("Năng lượng 250 kcal / 100 g"), ""],
  [rows("trong 100g"), ""],
  [rows("mỗi 100 ml"), ""],
  [rows("Sản xuất 1995"), ""],
  [rows("Không có số nào"), ""],
  [rows("lOOg"), ""], // không có chữ số thật
  [rows("Mol5g"), ""], // dính chữ cái phía trước
  [rows("100gx"), ""], // dính chữ cái phía sau
  [rows("1,500 l"), ""], // hàng nghìn → 1.500.000 ml > 10000
  [rows("0 g"), ""],
  // nhiều số: dòng net weight (và 1–2 dòng sau) thắng dòng chữ to hơn
  [rows(["Sữa tươi 500ml", 80], "Net weight", "Khi lung", ["180 ml", 20]), "180ml"],
  [rows(["Sữa tươi 500ml", 80], "Khối lượng tịnh: 180 ml"), "180ml"],
  // ra ngoài vùng 2 dòng sau cụm → chọn theo h
  [rows("Net weight", "a", "b", ["180 ml", 20], ["500ml", 80]), "500ml"],
  // ca Vifon: Net weight: / Khi lung / 70g / 1995 / 1963
  [rows("Luôn Vi Hôm Nay Tù 1963", "Chay mn đu dùng đư Net weight:", "Khi lung", "70g", "1995"), "70g"],
];

function measureFailures(pick) {
  const out = [];
  for (const [r, want] of MEASURE_CASES) {
    let got;
    try { got = pick(r); } catch (e) { got = `NÉM ${e.message}`; }
    if (got !== want) out.push(`${r.map((x) => x.text).join(" / ")}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
  }
  return out;
}

/** Bản rút số đo "ngây thơ" (mẫu sai): regex số + đơn vị, không sửa lỗi OCR, không bỏ % / per / năm, lấy cái đầu. */
function naivePick(r) {
  for (const row of r) {
    const m = /(\d+)\s*(g|ml|l|kg)\b/i.exec(row.text);
    if (m) return `${m[1]}${m[2].toLowerCase()}`;
  }
  return "";
}

describe("rút số đo (L4)", () => {
  test("bảng ca: sửa lỗi OCR, quy đổi, bỏ % / kcal / per / năm, ưu tiên dòng net weight", () => {
    assert.deepEqual(measureFailures(ms.pickMeasure), []);
  });
  test("mẫu sai: bản ngây thơ trượt bảng ca (test bắt được)", () => {
    const f = measureFailures(naivePick);
    assert.ok(f.length >= 5, f.join("\n"));
    assert.ok(f.some((x) => x.startsWith("l00ml")), "phải bắt ca l00ml");
    assert.ok(f.some((x) => x.startsWith("per 100g")), "phải bắt ca per 100g");
  });
  test("quy đổi: 1,5 L = 1500 ml; 1 lít = 1000 ml; 0,5 kg = 500 g; 33 cl = 330 ml", () => {
    assert.deepEqual(ms.toBase(1.5, "l"), { value: 1500, group: "ml" });
    assert.deepEqual(ms.toBase(1, "l"), { value: 1000, group: "ml" });
    assert.deepEqual(ms.toBase(0.5, "kg"), { value: 500, group: "g" });
    assert.deepEqual(ms.toBase(33, "cl"), { value: 330, group: "ml" });
    assert.deepEqual(ms.toBase(80, "g"), { value: 80, group: "g" });
    const [m] = ms.extractMeasures(rows("1,5 L"));
    assert.equal(m.text, "1,5l");
    assert.equal(m.base, 1500);
    assert.equal(m.group, "ml");
  });
  test("ca Vifon: chỉ 70g là ứng viên, không có 1995 / 1963", () => {
    const all = ms.extractMeasures(rows("Luôn Vi Hôm Nay Tù 1963", "Net weight:", "Khi lung", "70g", "1995"));
    assert.deepEqual(all.map((m) => m.text), ["70g"]);
    assert.equal(all[0].net, true);
  });
  // vòng 2 (GỢI Ý 3): ca biên của L4
  const EDGE_CASES = [
    [rows("1963g"), "1963g"], // số năm CÓ đơn vị vẫn là ứng viên (L4, mặc định đã ghi trong luật)
    [rows("Sản xuất 1963 g"), "1963g"],
    [rows("250 kJ"), ""], // kJ không phải đơn vị
    [rows("Năng lượng 250 kJ"), ""],
    [rows("500mg"), ""], // mg không phải đơn vị
    // giới hạn đã biết: "5x70g" (5 gói × 70 g) không ra 70g vì "70g" dính chữ "x" phía trước (ranh giới L4)
    [rows("5x70g"), ""],
  ];
  const edgeFailures = (pick) => EDGE_CASES
    .filter(([r, want]) => pick(r) !== want)
    .map(([r, want]) => `${r[0].text} ≠ ${want}`);
  test("ca biên: 1963g nhận; 250 kJ / 500mg / 5x70g → rỗng", () => {
    assert.deepEqual(edgeFailures(ms.pickMeasure), []);
  });
  test("mẫu sai: bỏ mọi số năm (kể cả có đơn vị) / nhận mọi đơn vị chữ cái / không xét ranh giới → bị bắt", () => {
    const noYear = (r) => { const m = ms.pickMeasure(r); return /^(19|20)\d\d/.test(m) ? "" : m; };
    assert.ok(edgeFailures(noYear).some((x) => x.startsWith("1963g")));
    const anyUnit = (r) => { const m = /(\d+)\s*([a-z]+)/i.exec(r[0].text); return m ? `${m[1]}${m[2].toLowerCase()}` : ""; };
    const f = edgeFailures(anyUnit);
    assert.ok(f.some((x) => x.startsWith("250 kJ")) && f.some((x) => x.startsWith("500mg")), f.join("\n"));
    const noBound = (r) => { const m = /(\d+)(g|ml)\b/i.exec(r[0].text); return m ? `${m[1]}${m[2]}` : ""; };
    assert.ok(edgeFailures(noBound).some((x) => x.startsWith("5x70g")));
  });
  test("rỗng / lạ → không ném", () => {
    assert.equal(ms.pickMeasure([]), "");
    assert.equal(ms.pickMeasure(null), "");
    assert.equal(ms.pickMeasure([null, { text: 5 }, "70g"]), "70g");
  });
});

// ---------------------------------------------------------------------------
// Dòng chữ to (L5)
// ---------------------------------------------------------------------------

describe("dòng chữ to (L5)", () => {
  const r = rows(["Mì tôm chua cay", 40], ["OMACHI", 90], ["xốt bò hầm", 40], ["12345", 200], ["Khoai tây", 60]);
  const order = (x) => kw.bigLines(t1, rIndex, x, 3).map((l) => l.row.text);
  test("xếp theo h giảm dần, hòa → dòng trên trước, bỏ dòng không còn từ", () => {
    assert.deepEqual(order(r), ["OMACHI", "Khoai tây", "Mì tôm chua cay"]);
    assert.deepEqual(kw.bigLines(t1, rIndex, r, 10).map((l) => l.row.text),
      ["OMACHI", "Khoai tây", "Mì tôm chua cay", "xốt bò hầm"]);
  });
  test("mẫu sai: xếp không giữ thứ tự khi hòa thì khác (test bắt được)", () => {
    const wrong = [...r].filter((x) => x.text !== "12345").sort((a, b) => b.h - a.h || r.indexOf(b) - r.indexOf(a)).map((x) => x.text).slice(0, 3);
    assert.notDeepEqual(wrong, order(r));
  });
});

// ---------------------------------------------------------------------------
// Ghép câu (L3)
// ---------------------------------------------------------------------------

describe("ghép câu giữ dấu (L3.3)", () => {
  test("giữ dấu, số đo ở cuối", () => {
    assert.equal(kw.buildAccentQuery(["Cháo", "Đông", "Cô"], "70g"), "Cháo Đông Cô 70g");
    assert.equal(kw.buildAccentQuery(["Cháo", "Đông", "Cô"], ""), "Cháo Đông Cô");
    assert.equal(kw.buildAccentQuery([], ""), "");
    assert.equal(kw.buildAccentQuery(null, "70g"), "70g");
  });
  test("≤ 8 từ đếm theo norm; số đo giữ chỗ cuối khi đã có 8 từ chữ", () => {
    const w = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8", "i9"];
    assert.equal(kw.buildAccentQuery(w, ""), "a1 b2 c3 d4 e5 f6 g7 h8");
    assert.equal(kw.buildAccentQuery(w, "70g"), "a1 b2 c3 d4 e5 f6 g7 70g");
    // "1,5l" có norm "1 5l" = 2 từ → còn 6 từ chữ
    assert.equal(kw.buildAccentQuery(w, "1,5l"), "a1 b2 c3 d4 e5 f6 1,5l");
    // từ ghép CHIN-SU tính 2 từ: vượt thì bỏ qua, xét từ sau
    assert.equal(kw.buildAccentQuery(["a", "b", "c", "d", "e", "f", "g", "CHIN-SU", "x"], ""), "a b c d e f g x");
    for (const q of [kw.buildAccentQuery(w, "70g"), kw.buildAccentQuery(["CHIN-SU", ...w], "1,5l")]) {
      assert.ok(kw.normalize(q).split(" ").length <= 8, q);
    }
  });
  test("bỏ trùng theo norm (giữ lần đầu)", () => {
    assert.equal(kw.buildAccentQuery(["VIFON", "Vifon", "vifon", "Cháo", "CHÁO", "chao"], "70g"), "VIFON Cháo 70g");
  });
  test("mẫu sai: đếm theo khoảng trắng thay vì norm thì CHIN-SU lọt quá 8 từ (test bắt được)", () => {
    const naive = (ws) => ws.slice(0, 8).join(" ");
    const w = ["CHIN-SU", "a", "b", "c", "d", "e", "f", "g"];
    assert.ok(kw.normalize(naive(w)).split(" ").length > 8);
    assert.ok(kw.normalize(kw.buildAccentQuery(w, "")).split(" ").length <= 8);
  });
});

describe("lọc từ (L3.1–L3.2) qua K1", () => {
  const k1 = (...xs) => kw.k1(t1, rIndex, rows(...xs));
  test("giữ dấu, bỏ 'Vi' / 'Nm' / 'ó1' / năm, bỏ từ dừng 'With'", () => {
    assert.equal(k1("Cháo Nm Đông Cô"), "Cháo Đông Cô");
    assert.equal(k1("Luôn Vi Hôm Nay Tù 1963"), "Luôn Hôm Nay Tù");
    assert.equal(k1("ó1 MMAUTO"), "MMAUTO");
    assert.equal(k1("VIFON With Shiitake Mushroom"), "VIFON Shiitake Mushroom");
  });
  test("từ dừng có dấu so theo bản có dấu: 'Có' bỏ, 'Cô' giữ", () => {
    assert.equal(k1("Mì Có Tôm Cô"), "Mì Tôm Cô");
    assert.ok(kw.STOP_WORDS_VI.includes("có") && !kw.STOP_WORDS_VI.includes("cô"));
  });
  test("từ ghép CHIN-SU / O'Star / Choco.Pie giữ nguyên", () => {
    assert.equal(k1("CHIN-SU Tương ớt"), "CHIN-SU Tương ớt");
    assert.equal(k1("O'Star Snack"), "O'Star Snack");
    assert.equal(k1("Choco.Pie Orion"), "Choco.Pie Orion");
  });
  test("'UP' là bí danh T1 (giữ), '7 UP' → '7UP'", () => {
    assert.equal(k1("UP"), "UP");
    assert.equal(k1("7 UP Chanh"), "7UP Chanh");
    // phần chữ là từ dừng → không ghép; số đứng riêng bị bỏ
    assert.equal(k1("2 in Sữa"), "Sữa");
  });
  test("bỏ cụm chung (Net weight, Khối lượng tịnh)", () => {
    assert.equal(k1("Khối lượng tịnh Mì"), "Mì");
    // "đu" / "đư" có đ nên tính là có dấu (L3.2 mục 5): giữ; "mn" bỏ; "đư" trùng norm "du" với "đu" nên bỏ (L3.3)
    assert.equal(k1("Chay mn đu dùng đư Net weight:"), "Chay đu dùng");
  });
  test("mẫu sai: chỉ bỏ dấu (như E4) thì mất dấu — test bắt được", () => {
    const naive = kw.buildQuery(["Cháo Nm Đông Cô"]);
    assert.notEqual(naive, k1("Cháo Nm Đông Cô"));
    assert.ok(tokens(naive).includes("nm"), "bản ngây thơ giữ 'nm'");
  });
});

describe("K3 / K4: từ E4 đổi về chữ gốc (L3.4)", () => {
  test("e4Words đổi về chữ gốc, ghép lại từ ghép", () => {
    const r = rows("CHIN-SU", "Tương ớt", "Khối lượng tịnh 250g");
    const e4 = kw.e4Simple(t1, rIndex, r);
    assert.ok(tokens(e4).includes("chin") && tokens(e4).includes("su"), e4);
    assert.ok(kw.e4Words(t1, rIndex, r).includes("CHIN-SU"));
    assert.ok(kw.k3(t1, rIndex, r).endsWith(" 250g"));
    assert.ok(tokens(kw.k3(t1, rIndex, r)).includes("CHIN-SU"));
  });
  // vòng 2 (GỢI Ý 3): bước 3 (phần của từ ghép) và bước 4 (không tìm thấy chữ gốc) của L3.4
  test("bước 3: từ E4 bằng một PHẦN của từ ghép → dùng phần đó, giữ dấu / hoa thường", () => {
    const a = rows("Zqxwv-Phở Bò");
    assert.equal(kw.e4Simple(t1, rIndex, a), "pho bo");
    assert.deepEqual(kw.e4Words(t1, rIndex, a), ["Phở", "Bò"]);
    const b = rows("QWZXV-Omachi Khoai tây");
    assert.deepEqual(kw.e4Words(t1, rIndex, b), ["Omachi", "Khoai", "tây"]);
  });
  test("bước 4: không tìm thấy chữ gốc ('7-UP' cho E4 '7up') → dùng từ E4, giữ vì qua 'giữ từ'", () => {
    const r = rows("7-UP Chanh");
    assert.equal(kw.e4Simple(t1, rIndex, r), "7up chanh");
    assert.deepEqual(kw.e4Words(t1, rIndex, r), ["7up", "Chanh"]);
  });
  test("mẫu sai: bỏ bước 3 (dùng thẳng từ E4) mất dấu; bỏ bước 4 mất '7up' (test bắt được)", () => {
    const got = kw.e4Words(t1, rIndex, rows("Zqxwv-Phở Bò"));
    const noStep3 = kw.e4Simple(t1, rIndex, rows("Zqxwv-Phở Bò")).split(" ").slice(0, 1);
    assert.notDeepEqual(got.slice(0, 1), noStep3);
    const noStep4 = kw.e4Words(t1, rIndex, rows("7-UP Chanh")).filter((w) => w !== "7up");
    assert.notDeepEqual(noStep4, kw.e4Words(t1, rIndex, rows("7-UP Chanh")));
  });
  test("K4 = K1 rồi E4 chưa có rồi số đo, ≤ 8", () => {
    const r = rows(["OMACHI", 90], ["Mì khoai tây xốt bò hầm", 40], ["Sườn", 20], "Khối lượng tịnh: 80g");
    const q4 = kw.k4(t1, rIndex, r);
    assert.ok(q4.startsWith("OMACHI Mì khoai tây"), q4);
    assert.ok(q4.endsWith(" 80g"), q4);
    assert.ok(kw.normalize(q4).split(" ").length <= 8);
  });
});

// ---------------------------------------------------------------------------
// Ca 61 Vifon (L8): khung dựng tay, chữ chủ dự án đưa
// ---------------------------------------------------------------------------

const vifonRows = t1.rowLineInfo(t1.ocrItems([{ items: vifon.items }]));

/** Kiểm tính chất câu ca 61: có VIFON + 70g, không 'vi' đứng riêng, không 1963 / 1995 / ó1, ≤ 8 từ. */
function vifonProblems(q) {
  const tk = tokens(q);
  const out = [];
  if (!tk.includes("VIFON")) out.push("thiếu VIFON");
  if (!tk.includes("70g")) out.push("thiếu 70g");
  if (tk.some((w) => w.toLowerCase() === "vi")) out.push("có 'vi' đứng riêng");
  for (const bad of ["1963", "1995", "ó1"]) if (tk.includes(bad)) out.push(`có ${bad}`);
  if (kw.normalize(q).split(" ").length > 8) out.push("> 8 từ");
  return out;
}

describe("ca 61 Vifon (fixture dựng tay)", () => {
  test("fixture: 10 dòng nguyên văn, ghi chú khung dựng tay", () => {
    assert.match(vifon.ghiChu, /khung dựng tay, không phải đầu ra OCR thật/);
    assert.match(vifon.ghiChu, /chữ đúng nguyên văn chủ dự án đưa/);
    assert.deepEqual(vifonRows.map((r) => r.text), [
      "Instant Porridge", "VIFON With Shiitake Mushroom", "Luôn Vi Hôm Nay Tù 1963", "Cháo Nm Đông Cô",
      "Chay mn đu dùng đư Net weight:", "Khi lung", "70g", "1995", "MMAUTO", "ó1",
    ]);
  });
  test("K2 / K4 có VIFON + 70g, không có 'vi' / 1963 / 1995 / ó1", (t) => {
    const q = {
      E4: kw.e4Simple(t1, rIndex, vifonRows),
      K1: kw.k1(t1, rIndex, vifonRows), K2: kw.k2(t1, rIndex, vifonRows), K3: kw.k3(t1, rIndex, vifonRows),
      K4: kw.k4(t1, rIndex, vifonRows), K5: kw.k5(t1, rIndex, vifonRows), K6: kw.k6(t1, rIndex, vifonRows),
    };
    for (const [m, v] of Object.entries(q)) t.diagnostic(`${m}: ${v}`);
    assert.deepEqual(vifonProblems(q.K2), [], q.K2);
    assert.deepEqual(vifonProblems(q.K4), [], q.K4);
    assert.ok(q.K2.endsWith(" 70g") && q.K4.endsWith(" 70g"));
    assert.equal(ms.pickMeasure(vifonRows), "70g");
  });
  test("mẫu sai: câu có 'vi' đứng riêng / năm thì bị bắt", () => {
    assert.ok(vifonProblems("vifon vi 1963 70g").length >= 2);
    assert.ok(vifonProblems("VIFON Cháo 1995").includes("thiếu 70g"));
  });
});

describe("mã nguồn", () => {
  test("không có ký tự dấu kết hợp viết thẳng trong measure.js / keywords.js", () => {
    for (const f of ["../src/measure.js", "../src/keywords.js"]) {
      const src = fs.readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8");
      assert.ok(!/[̀-ͯ]/.test(src), `${f} có ký tự dấu kết hợp`);
    }
  });
});
