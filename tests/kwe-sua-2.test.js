// Test đợt kwe-sua-2: các cách M1–M6 (sửa K2 của "Tra Google") trong src/keywords.js.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-2-luat.md (L1 dữ liệu, L3 chấm ca thật, L4 các cách).
// 3 ca thật: Vifon (khung dựng tay), Chorokwon + muối Co.op (OCR R1 thật trên máy, chỉ chữ + khung). Chữ giả + danh mục
// thật, không mạng. Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import * as kw from "../src/keywords.js";

const catalog = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../public/chup-mat-do/danh-muc-vn.json", import.meta.url)), "utf8"));
const rIndex = buildRankIndex(t1, catalog.products);
const fixture = (name) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
const FIX = { vifon: fixture("kwe-vifon.json"), chorokwon: fixture("kwe-chorokwon.json"), coop: fixture("kwe-coop.json") };

/** Khung giả: chữ + hình chữ nhật thẳng (x0, y0) – (x1, y1), score 0,95. */
const box = (text, x0, y0, x1, y1, score = 0.95) => ({ text, score, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const geo = (items) => kw.geoRows(items);
const M = (items) => kw.mMethods(t1, rIndex, geo(items));
const K2 = (items) => kw.k2(t1, rIndex, t1.rowLineInfo(t1.ocrItems([{ items }])));
const tokens = (q) => kw.normalize(q).split(" ").filter(Boolean);
const cleanTexts = (items, opts) => kw.cleanRows(geo(items), opts).map((r) => r.text);

// ---------------------------------------------------------------------------
// geoRows: cùng hàng / chữ / h / conf như rowLineInfo của T1
// ---------------------------------------------------------------------------

describe("geoRows (L1)", () => {
  test("3 fixture: text / h / conf trùng rowLineInfo, có thêm khung", () => {
    for (const fx of Object.values(FIX)) {
      const a = t1.rowLineInfo(t1.ocrItems([{ items: fx.items }]));
      const b = geo(fx.items);
      assert.deepEqual(b.map(({ text, h, conf }) => ({ text, h, conf })), a);
      for (const r of b) assert.ok(Array.isArray(r.boxes) && r.boxes.length && Number.isFinite(r.minY) && Number.isFinite(r.maxY));
    }
  });
  test("rỗng / lạ → []", () => {
    assert.deepEqual(kw.geoRows(null), []);
    assert.deepEqual(kw.geoRows([null, { text: "a" }, { text: " ", poly: [[0, 0]] }]), []);
  });
});

// ---------------------------------------------------------------------------
// 3 ca thật (L3 + L4)
// ---------------------------------------------------------------------------

/** Câu mong đợi từng cách trên 3 ca thật (fixture trên máy). */
const REAL = {
  vifon: {
    K2: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M1: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M2: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M3: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M4: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M5: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
    M6: "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g",
  },
  chorokwon: {
    K2: "RON TEA KOREA WON LOC CLOSE",
    M1: "RON TEA WON LOC",
    M2: "CHO WON LOC RON TEA",
    M3: "CHO LOC WON RON TEA",
    M4: "CHO LOC WON RON TEA",
    M5: "CHO LOC WON TEA",
    M6: "CHO LOC WON TEA",
  },
  coop: {
    K2: "Select Mui Bin Tinh COOP",
    M1: "Select Mui Bin Tinh COOP",
    M2: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
    M3: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
    M4: "COOP Select IODIZES REFINED SEA SALT",
    M5: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
    M6: "COOP Select IODIZES REFINED SEA SALT",
  },
};

describe("3 ca thật", () => {
  test("fixture Chorokwon / Co.op: OCR thật trên máy, chỉ chữ + khung", () => {
    for (const k of ["chorokwon", "coop"]) {
      assert.match(FIX[k].ghiChu, /OCR R1 rapidocr 3\.10\.0/);
      assert.match(FIX[k].ghiChu, /không có ảnh trong repo/);
      for (const it of FIX[k].items) assert.deepEqual(Object.keys(it).sort(), ["poly", "score", "text"]);
    }
    assert.deepEqual(FIX.chorokwon.items.map((i) => i.text), ["←CLOSE-", "CHO", "MADE IN KOREA", "LOC", "WON", "异", "RON TEA"]);
    assert.deepEqual(FIX.coop.items.map((i) => i.text), ["COOP", "Select", "Mui Bin Tinh Sy l-t", "IODIZES REFINED SEA SALT"]);
  });
  for (const [name, want] of Object.entries(REAL)) {
    test(`${name}: K2 cũ + từng cách M* ra câu cụ thể`, (t) => {
      const items = FIX[name].items;
      const got = { K2: K2(items), ...M(items) };
      for (const [m, v] of Object.entries(got)) t.diagnostic(`${m}: ${v}`);
      assert.deepEqual(got, want);
      for (const v of Object.values(got)) assert.ok(tokens(v).length <= 8, v);
    });
  }
  test("mMethods: K2 tính trên geoRows ra đúng K2 cũ (cùng hàng)", () => {
    for (const fx of Object.values(FIX)) {
      assert.equal(kw.kMethods(t1, rIndex, geo(fx.items)).K2, K2(fx.items));
    }
  });
  test("mMethods cần hàng của geoRows (có khung)", () => {
    assert.throws(() => kw.mMethods(t1, rIndex, [{ text: "abc", h: 10, conf: 0.9 }]), /geoRows/);
    assert.deepEqual(kw.mMethods(t1, rIndex, []), { M1: "", M2: "", M3: "", M4: "", M5: "", M6: "" });
  });
});

// ---------------------------------------------------------------------------
// M1: bỏ chữ rác bao bì
// ---------------------------------------------------------------------------

describe("M1: bỏ chữ rác bao bì", () => {
  test("CLOSE / OPEN (kể cả mũi tên, gạch đầu cuối) bị bỏ, hàng chỉ còn rác thì mất", () => {
    assert.deepEqual(cleanTexts([box("←CLOSE-", 0, 0, 200, 40), box("Trà xanh", 0, 100, 400, 200)]), ["Trà xanh"]);
    assert.deepEqual(cleanTexts([box("OPEN Bánh quy", 0, 0, 400, 60)]), ["Bánh quy"]);
    assert.deepEqual(cleanTexts([box("open here", 0, 0, 400, 60), box("Kẹo dẻo", 0, 100, 400, 200)]), ["Kẹo dẻo"]);
  });
  test("mũi tên dính chữ bị cắt khỏi từ: '→Trà←' → 'Trà'", () => {
    assert.deepEqual(cleanTexts([box("→Trà← xanh", 0, 0, 400, 60)]), ["Trà xanh"]);
  });
  test("'MADE IN KOREA' bỏ cả cụm (cả khi tách 2 khung cùng hàng); 'PRODUCT OF VIETNAM' bỏ cả cụm", () => {
    assert.deepEqual(cleanTexts([box("MADE IN KOREA Kimchi", 0, 0, 600, 60)]), ["Kimchi"]);
    assert.deepEqual(cleanTexts([box("MADE IN", 0, 0, 200, 60), box("KOREA", 210, 0, 400, 60), box("Kimchi", 410, 0, 600, 60)]), ["Kimchi"]);
    assert.deepEqual(cleanTexts([box("PRODUCT OF VIETNAM Gạo thơm", 0, 0, 600, 60)]), ["Gạo thơm"]);
    assert.deepEqual(cleanTexts([box("Made in South Korea Rong biển", 0, 0, 600, 60)]), ["Rong biển"]);
  });
  test("'MADE IN' + từ không phải tên nước: KHÔNG bỏ ở M1 (từ sau vẫn vào câu)", () => {
    assert.deepEqual(cleanTexts([box("MADE IN HEAVEN Bánh", 0, 0, 600, 60)]), ["MADE IN HEAVEN Bánh"]);
    assert.ok(tokens(M([box("MADE IN HEAVEN Bánh", 0, 0, 600, 60)]).M1).includes("heaven"));
  });
  test("chữ không La-tinh bị bỏ; khung chỉ có chữ không La-tinh mất, h hàng tính lại", () => {
    assert.deepEqual(cleanTexts([box("辣 Mì cay", 0, 0, 600, 60)]), ["Mì cay"]);
    const rows = kw.cleanRows(geo([box("꿀유자차", 0, 0, 300, 200), box("HONEY TEA", 310, 120, 600, 180)]));
    assert.deepEqual(rows.map((r) => [r.text, r.h]), [["HONEY TEA", 60]]);
    assert.ok(kw.isLatinWord("Muối") && kw.isLatinWord("CHIN-SU") && kw.isLatinWord("70g"));
    assert.ok(!kw.isLatinWord("异") && !kw.isLatinWord("꿀") && !kw.isLatinWord("½"));
  });
  test("mẫu sai chạy qua hàm thật: bỏ mọi từ sau 'MADE IN' / không tính lại h thì test bắt được", () => {
    // cách sai "bỏ 'MADE IN' + 1 từ bất kỳ" sẽ bỏ HEAVEN; cleanRows thật chỉ bỏ khi từ sau là tên nước
    const made = (w) => cleanTexts([box(`MADE IN ${w} Bánh`, 0, 0, 600, 60)])[0];
    assert.equal(made("KOREA"), "Bánh");
    assert.equal(made("HEAVEN"), "MADE IN HEAVEN Bánh");
    assert.equal(made("JAPANESE"), "MADE IN JAPANESE Bánh"); // tên nước là cụm từ trọn, không khớp tiền tố "japan"
    const g = geo([box("꿀유자차", 0, 0, 300, 200), box("HONEY TEA", 310, 120, 600, 180)]);
    assert.notEqual(g[0].h, kw.cleanRows(g)[0].h);
  });
});

// ---------------------------------------------------------------------------
// M2: dòng logo ngắn ở nửa trên
// ---------------------------------------------------------------------------

/** Ảnh giả: logo ACME (h 60) + 3 dòng to hơn; logo ngoài 3 dòng to nhất của K2. */
const logoItems = (logo) => [
  ...(logo ? [logo] : []),
  box("Bánh quy bơ", 50, 100, 700, 300),
  box("Butter Cookies", 50, 320, 700, 470),
  box("Hương vani", 50, 500, 700, 600),
];

describe("M2: luôn giữ dòng logo ngắn", () => {
  test("logo viết hoa ở nửa trên, đủ cao → đứng đầu câu (K2 không có)", () => {
    const items = logoItems(box("ACME", 100, 20, 300, 80));
    assert.ok(!tokens(K2(items)).includes("acme"), K2(items));
    const m = M(items);
    assert.equal(m.M2, "ACME Bánh quy bơ Butter Cookies Hương vani");
    assert.equal(m.M1, K2(items));
  });
  test("KHÔNG giữ: nửa dưới / không viết hoa / thấp hơn 0,25 × dòng to nhất / > 2 từ", () => {
    const cases = [
      [box("ACME", 100, 620, 300, 680)], // nửa dưới
      [box("Acme", 100, 20, 300, 80)], // không viết hoa hết
      [box("ACME", 100, 30, 300, 70)], // h 40 < 0,25 × 200
      [box("ACME BEST FOOD", 100, 20, 500, 80)], // 3 từ
    ];
    for (const [logo] of cases) {
      const items = logoItems(logo);
      assert.ok(!tokens(M(items).M2).includes("acme"), `${logo.text}: ${M(items).M2}`);
    }
    assert.equal(kw.LOGO_H_MIN, 0.25);
  });
  test("logo bỏ qua từ dừng tiếng Việt ('CHO') nhưng không nhận từ dừng tiếng Anh ('NEW')", () => {
    assert.ok(kw.isLogoWord("CHO") && kw.isLogoWord("COOP"));
    assert.ok(!kw.isLogoWord("NEW") && !kw.isLogoWord("UP") && !kw.isLogoWord("7UP") && !kw.isLogoWord("HALAL"));
  });
  test("mẫu sai: logo xét theo khung toàn ảnh TRƯỚC làm sạch thì Chorokwon mất CHO (test bắt được)", () => {
    const rows = geo(FIX.chorokwon.items);
    const minY = Math.min(...rows.map((r) => r.minY));
    const maxY = Math.max(...rows.map((r) => r.maxY));
    const cho = rows.find((r) => r.text === "CHO");
    assert.ok((cho.minY + cho.maxY) / 2 > (minY + maxY) / 2, "trước làm sạch CHO ở nửa dưới");
    assert.ok(M(FIX.chorokwon.items).M2.startsWith("CHO "));
  });
});

// ---------------------------------------------------------------------------
// M3: ghép mảnh logo dọc
// ---------------------------------------------------------------------------

const BIG = [box("Trà xanh", 50, 400, 800, 700), box("Nước giải khát", 50, 720, 800, 800)];

describe("M3: ghép mảnh logo dọc", () => {
  const clusters = (items) => kw.logoClusters(t1, rIndex, kw.cleanRows(geo(items))).map((c) => c.map((p) => p.text));
  test("trong ngưỡng: 3 mảnh sát nhau → 1 cụm, trên xuống", () => {
    const items = [box("TOP", 400, 100, 500, 180), box("MID", 405, 185, 495, 265), box("END", 400, 270, 500, 350), ...BIG];
    assert.deepEqual(clusters(items), [["TOP", "MID", "END"]]);
    assert.ok(M(items).M3.startsWith("TOP MID END "));
  });
  test("ngoài ngưỡng: hở dọc > 0,5 × h trung bình / lệch ngang > 0,3 × bề rộng → cụm riêng", () => {
    const gap = [box("TOP", 400, 100, 500, 180), box("MID", 400, 300, 500, 380), ...BIG];
    assert.deepEqual(clusters(gap), [["TOP"], ["MID"]]);
    const dx = [box("TOP", 400, 100, 500, 180), box("END", 700, 185, 800, 265), ...BIG];
    assert.deepEqual(clusters(dx), [["TOP"], ["END"]]);
    assert.equal(kw.LOGO_GAP_MAX, 0.5);
    assert.equal(kw.LOGO_DX_MAX, 0.3);
  });
  test("Chorokwon: LOC / WON chung hàng với MADE IN KOREA vẫn là mảnh logo, ghép CHO LOC WON (dấu cách)", () => {
    const cl = kw.logoClusters(t1, rIndex, kw.cleanRows(geo(FIX.chorokwon.items)));
    assert.deepEqual(cl.map((c) => c.map((p) => p.text)), [["CHO", "LOC", "WON"]]);
  });
});

// ---------------------------------------------------------------------------
// M4: ưu tiên dòng tiếng Anh khi dòng tiếng Việt mất dấu
// ---------------------------------------------------------------------------

describe("M4: ưu tiên dòng tiếng Anh", () => {
  const items = (viet) => [box("Select", 50, 100, 800, 300), box(viet, 50, 320, 800, 420), box("IODIZES REFINED SEA SALT", 50, 440, 800, 500)];
  const row = (text) => ({ text, h: 30, conf: 0.95 });
  test("dòng Việt mất dấu + có dòng tiếng Anh → bỏ dòng mất dấu", () => {
    const m = M(items("Mui Bin Tinh"));
    assert.equal(m.M3, "Select Mui Bin Tinh IODIZES REFINED SEA SALT");
    assert.equal(m.M4, "Select IODIZES REFINED SEA SALT");
    assert.ok(kw.lostAccentLine(t1, rIndex, row("Mui Bin Tinh")));
    assert.ok(kw.lostAccentLine(t1, rIndex, row("Mui Bin Tinh Sãy")), "3 / 4 ≥ 0,6");
    assert.ok(kw.englishLine(t1, rIndex, row("IODIZES REFINED SEA SALT")));
  });
  test("dòng Việt đủ dấu → không ưu tiên (M4 = M3)", () => {
    const m = M(items("Muối Biển Tinh Sấy"));
    assert.equal(m.M4, m.M3);
    assert.ok(tokens(m.M4).includes("muoi"));
    assert.ok(!kw.lostAccentLine(t1, rIndex, row("Muối Biển Tinh Sấy")));
  });
  test("không có dòng tiếng Anh → giữ dòng mất dấu", () => {
    const m = M([box("Select", 50, 100, 800, 300), box("Mui Bin Tinh", 50, 320, 800, 420)]);
    assert.equal(m.M4, m.M3);
    assert.ok(!kw.englishLine(t1, rIndex, row("Mui Bin Tinh")));
  });
});

// ---------------------------------------------------------------------------
// M5 / M6: mảnh từ ngắn cạnh chữ không La-tinh
// ---------------------------------------------------------------------------

describe("M5 / M6: mảnh ngắn cạnh chữ không La-tinh", () => {
  test("'异 RON TEA': RON (≤ 3 chữ cái, ngay sau chữ không La-tinh) bị bỏ ở M5, M1 giữ", () => {
    const items = [box("异", 0, 0, 100, 100), box("RON TEA", 110, 20, 400, 80)];
    assert.deepEqual(cleanTexts(items), ["RON TEA"]);
    assert.deepEqual(cleanTexts(items, { fragments: true }), ["TEA"]);
  });
  test("từ dài hơn 3 chữ cái cạnh chữ không La-tinh giữ nguyên", () => {
    assert.deepEqual(cleanTexts([box("꿀 HONEY TEA", 0, 0, 400, 80)], { fragments: true }), ["HONEY TEA"]);
  });
});

// ---------------------------------------------------------------------------
// Vòng 2: KIỂM THÊM, KHÔNG làm cổng (luật 794f7e9 không đổi; khung đo không đọc các test này).
// Expected tính tay theo luật L4 TRƯỚC khi chạy.
// ---------------------------------------------------------------------------

/** Chép sâu các khung của một fixture (không sửa fixture đã khóa sha). */
const copyItems = (items) => JSON.parse(JSON.stringify(items));

/**
 * Co.op "bản điện thoại" (DỰNG TAY từ fixture máy): dòng 3 đọc "Mui Bin Tinh Sãy l-t" như ảnh chụp màn hình điện
 * thoại, khung COOP hạ xuống h 70 (y 355–425) thấp hơn dòng IODIZES (78) như trên điện thoại.
 */
function coopPhoneItems() {
  const items = copyItems(FIX.coop.items);
  items[0].poly = [[69, 355], [316, 355], [316, 425], [69, 425]];
  items[2].text = "Mui Bin Tinh Sãy l-t";
  return items;
}

/**
 * Chorokwon "bản điện thoại" (DỰNG TAY): "异大 RON TEA" là MỘT khung; khung = hình chữ nhật bao 2 khung máy "异" và
 * "RON TEA" (x 192–463, y 750–911, h 161; cách dựng tự chọn, điện thoại không cho tọa độ), score 0,9.
 */
function chorokwonPhoneItems() {
  const items = copyItems(FIX.chorokwon.items).filter((it) => it.text !== "异" && it.text !== "RON TEA");
  items.push({ text: "异大 RON TEA", score: 0.9, poly: [[192, 750], [463, 750], [463, 911], [192, 911]] });
  return items;
}

/** L3 (chấm ca thật) viết lại trong test để ghi đạt / trượt; khung đo có bộ chấm riêng (judgeReal). */
function realPass(name, q) {
  const T = tokens(q);
  const has = (w) => T.includes(w);
  const trio = has("cho") && has("loc") && has("won");
  const brand = name === "coop" ? has("coop") : trio || has("chorokwon");
  const junk = T.some((w) => ["close", "korea", "ron", "open", "made"].includes(w)) || (has("won") && !trio);
  return brand && !junk && T.length >= 1 && T.length <= 8;
}

const PHONE = {
  coop: {
    items: coopPhoneItems,
    want: {
      K2: "Select Mui Bin Tinh Sãy IODIZES REFINED SEA",
      M1: "Select Mui Bin Tinh Sãy IODIZES REFINED SEA",
      M2: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
      M3: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
      M4: "COOP Select IODIZES REFINED SEA SALT",
      M5: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
      M6: "COOP Select IODIZES REFINED SEA SALT",
    },
    pass: { K2: false, M1: false, M2: true, M3: true, M4: true, M5: true, M6: true },
  },
  chorokwon: {
    items: chorokwonPhoneItems,
    // hmax = 161 (khung gộp) nên WON (38) / LOC (35) < 0,25 × 161 = 40,25: không còn là logo, chỉ CHO là logo.
    want: {
      K2: "RON TEA KOREA WON LOC CLOSE",
      M1: "RON TEA WON LOC",
      M2: "CHO RON TEA WON LOC",
      M3: "CHO RON TEA WON LOC",
      M4: "CHO RON TEA WON LOC",
      M5: "CHO TEA WON LOC",
      M6: "CHO TEA WON LOC",
    },
    pass: { K2: false, M1: false, M2: false, M3: false, M4: false, M5: true, M6: true },
  },
};

describe("bản điện thoại dựng tay (kiểm thêm, không làm cổng)", () => {
  test("Co.op điện thoại: COOP (h 70) thấp hơn IODIZES (h 78), dòng 3 có 'Sãy'", () => {
    const rows = geo(coopPhoneItems());
    assert.deepEqual(rows.map((r) => [r.text, r.h]), [
      ["COOP", 70], ["Select", 264], ["Mui Bin Tinh Sãy l-t", 106], ["IODIZES REFINED SEA SALT", 78],
    ]);
  });
  test("Chorokwon điện thoại: '异大 RON TEA' một khung, một hàng riêng", () => {
    const rows = geo(chorokwonPhoneItems());
    assert.deepEqual(rows.map((r) => r.text), ["←CLOSE-", "CHO", "MADE IN KOREA WON LOC", "异大 RON TEA"]);
  });
  for (const [name, { items, want, pass }] of Object.entries(PHONE)) {
    test(`${name} điện thoại: K2 + M1…M6 ra câu tính tay, đạt / trượt theo L3`, (t) => {
      const its = items();
      const got = { K2: K2(its), ...M(its) };
      for (const [m, v] of Object.entries(got)) t.diagnostic(`${m}: ${v} (${realPass(name, v) ? "đạt" : "trượt"})`);
      assert.deepEqual(got, want);
      assert.deepEqual(Object.fromEntries(Object.entries(got).map(([m, v]) => [m, realPass(name, v)])), pass);
    });
  }
  test("mẫu sai: bộ chấm L3 của test bắt câu thiếu hãng / có từ rác", () => {
    assert.ok(!realPass("coop", "Select Mui Bin Tinh"));
    assert.ok(!realPass("chorokwon", "CHO LOC WON RON TEA"));
    assert.ok(!realPass("chorokwon", "WON TEA"));
    assert.ok(realPass("chorokwon", "Chorokwon tea"));
  });
});

describe("rủi ro đã biết của luật mảnh (M5 / M6)", () => {
  // rủi ro đã biết: luật mảnh bỏ từ Việt ngắn cạnh chữ Hán / Hàn
  test("'辣 Mì cay': M1 giữ 'Mì cay', luật mảnh ra 'cay'", () => {
    const items = [box("辣 Mì cay", 0, 0, 600, 60)];
    assert.deepEqual(cleanTexts(items), ["Mì cay"]);
    assert.deepEqual(cleanTexts(items, { fragments: true }), ["cay"]);
  });
});

describe("sát ngưỡng (kiểm thêm)", () => {
  const clusters = (items) => kw.logoClusters(t1, rIndex, kw.cleanRows(geo(items))).map((c) => c.map((p) => p.text));
  // BIG: dòng to (h 300) để hmax = 300 → mảnh logo cần h ≥ 75; mảnh thử h 80, rộng 100.
  test("hở dọc đúng 0,5 × h trung bình (40) → nối; 41 → không nối", () => {
    assert.deepEqual(clusters([box("TOP", 400, 100, 500, 180), box("MID", 400, 220, 500, 300), ...BIG]), [["TOP", "MID"]]);
    assert.deepEqual(clusters([box("TOP", 400, 100, 500, 180), box("MID", 400, 221, 500, 301), ...BIG]), [["TOP"], ["MID"]]);
  });
  test("lệch tâm ngang đúng 0,3 × bề rộng (30) → nối; 31 → không nối", () => {
    assert.deepEqual(clusters([box("TOP", 400, 100, 500, 180), box("END", 430, 185, 530, 265), ...BIG]), [["TOP", "END"]]);
    assert.deepEqual(clusters([box("TOP", 400, 100, 500, 180), box("END", 431, 185, 531, 265), ...BIG]), [["TOP"], ["END"]]);
  });
  test("h logo đúng 0,25 × hmax (50 / 200) → là logo; 49 → không", () => {
    assert.equal(M(logoItems(box("ACME", 100, 20, 300, 70))).M2, "ACME Bánh quy bơ Butter Cookies Hương vani");
    assert.deepEqual(clusters(logoItems(box("ACME", 100, 20, 300, 70))), [["ACME"]]);
    assert.ok(!tokens(M(logoItems(box("ACME", 100, 20, 300, 69))).M2).includes("acme"));
    assert.deepEqual(clusters(logoItems(box("ACME", 100, 20, 300, 69))), []);
  });
  test("dòng logo (M2) so h của hàng (max chiều cao khung), không so maxY − minY của cả hàng", () => {
    // Vòng 2 sửa code cho khớp luật L4 (M1 bước 5 định nghĩa h hàng; M2 "h ≥ 0,25 × hmax"): hàng 2 khung lệch dọc
    // "AAA" + "BBB" có h 40, trải dọc 60; hmax 200 → cần ≥ 50 → KHÔNG là dòng logo (code cũ so 60 nên nhận nhầm).
    const rows = kw.cleanRows(geo([box("AAA", 100, 100, 200, 140), box("BBB", 220, 120, 320, 160), box("Bánh quy bơ", 50, 300, 700, 500)]));
    assert.deepEqual(rows.map((r) => [r.text, r.h, r.maxY - r.minY]), [["AAA BBB", 40, 60], ["Bánh quy bơ", 200, 200]]);
    assert.deepEqual(kw.logoLines(t1, rIndex, rows), []);
  });
  test("M4: dòng tiếng Anh NGOÀI 3 dòng to nhất vẫn lên chỗ khi bỏ dòng mất dấu (ghim cách hiểu hiện tại)", () => {
    // Luật L4 M4: "Xét trên các hàng của '3 dòng to nhất' của M3 … có ≥ 1 dòng tiếng Anh VÀ ≥ 1 dòng mất dấu → bỏ mọi
    // dòng mất dấu khỏi các hàng của '3 dòng to nhất' (dòng tiếng Anh nhờ vậy lên chỗ)". Code hiểu "các hàng" = MỌI
    // hàng ứng viên của 3 dòng to nhất (hàng còn lại sau bỏ mảnh logo), không chỉ 3 hàng đang đứng top: dòng tiếng
    // Anh đứng thứ 4 vẫn bật luật và lên chỗ.
    const items = [
      box("Select", 50, 100, 800, 300),
      box("Mui Bin Tinh", 50, 320, 800, 420),
      box("Hương vani", 50, 440, 800, 530),
      box("IODIZES REFINED SEA SALT", 50, 550, 800, 600),
    ];
    const m = M(items);
    assert.equal(m.M3, "Select Mui Bin Tinh Hương vani");
    assert.equal(m.M4, "Select Hương vani IODIZES REFINED SEA SALT");
  });
});

// ---------------------------------------------------------------------------
// Luật đọc nguồn: phần code M* không ghi cứng tên hãng / sản phẩm
// ---------------------------------------------------------------------------

const BEGIN = "// ==== kwe-sua-2: các cách M* (bắt đầu) ====";
const END = "// ==== kwe-sua-2: các cách M* (hết) ====";
const BANNED = /chorokwon|coop|co\.op|vifon|citron|honey/i;

/** Lỗi luật đọc nguồn của một chuỗi mã: [] nếu đạt. */
function sourceProblems(src) {
  const a = src.indexOf(BEGIN);
  const b = src.indexOf(END);
  if (a < 0 || b < 0 || b < a) return ["không thấy đủ 2 dấu mốc của phần M*"];
  if (src.indexOf(BEGIN, a + 1) >= 0 || src.indexOf(END, b + 1) >= 0) return ["dấu mốc phần M* bị lặp"];
  const part = src.slice(a, b);
  const out = [];
  part.split("\n").forEach((line, i) => { if (BANNED.test(line)) out.push(`dòng ${i + 1} của phần M*: ${line.trim()}`); });
  return out;
}

describe("luật đọc nguồn (L4)", () => {
  const src = fs.readFileSync(fileURLToPath(new URL("../src/keywords.js", import.meta.url)), "utf8");
  test("phần M* của src/keywords.js không chứa chorokwon / coop / vifon / citron / honey", () => {
    assert.deepEqual(sourceProblems(src), []);
  });
  test("mẫu sai: tên hãng ghi cứng trong phần M* / thiếu dấu mốc → bắt được", () => {
    const bad = src.replace(END, `const BRAND_HINT = ["co${"op"}", "Ch${"orokwon"}"];\n${END}`);
    assert.ok(sourceProblems(bad).length >= 1);
    assert.ok(sourceProblems(src.replace(BEGIN, "")).length === 1);
    assert.ok(sourceProblems(`${BEGIN}\nconst x = "vif${"on"}";\n${END}`).length === 1);
  });
  test("không có ký tự dấu kết hợp viết thẳng trong keywords.js", () => {
    // dải U+0300–U+036F dựng bằng mã số (không viết ký tự dấu kết hợp thẳng vào file test)
    const combining = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`);
    assert.ok(!combining.test(src));
    assert.ok(combining.test("a" + String.fromCharCode(0x301)), "mẫu sai: chữ có dấu kết hợp bị bắt");
  });
});
