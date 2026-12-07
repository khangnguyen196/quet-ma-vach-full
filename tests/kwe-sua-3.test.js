// Test đợt kwe-sua-3: các cách N1–N6 (sửa M5 của "Tra Google" để không mất tên hãng) trong src/keywords.js.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-3-luat.md (commit 33bc7df; L3 chấm ca thật, L4 các cách).
// Ca thật: Vifon (khung dựng tay), Chorokwon + Co.op (OCR R1 thật trên máy), Chorokwon / Co.op điện thoại (DỰNG TAY),
// Vinamilk 8934673300759 bộ A / B (chữ OCR thật của 60 ca). Chữ giả + danh mục thật, không mạng. Chạy: npm test
// Câu mong đợi tính TAY theo luật L4 trước khi có code N*.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import * as kw from "../src/keywords.js";
import { KEYWORD_METHOD } from "../src/tra-google.js";

const catalog = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../public/chup-mat-do/danh-muc-vn.json", import.meta.url)), "utf8"));
const products = catalog.products;
const rIndex = buildRankIndex(t1, products);
const fixture = (name) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
const VIN = fixture("kwe3-vinamilk.json");
const FIX = {
  vifon: fixture("kwe-vifon.json").items,
  chorokwon: fixture("kwe-chorokwon.json").items,
  chorokwonPhone: fixture("kwe3-chorokwon-phone-dung-tay.json").items,
  coop: fixture("kwe-coop.json").items,
  coopPhone: fixture("kwe3-coop-phone-dung-tay.json").items,
  vinamilkA: VIN.items.A,
  vinamilkB: VIN.items.B,
};

/** Khung giả: chữ + hình chữ nhật thẳng (x0, y0) – (x1, y1), score 0,95. */
const box = (text, x0, y0, x1, y1, score = 0.95) => ({ text, score, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const geo = (items) => kw.geoRows(items);
const N = (items, prods = products) => kw.nMethods(t1, rIndex, geo(items), { products: prods });
const M = (items) => kw.mMethods(t1, rIndex, geo(items));
const tokens = (q) => kw.normalize(q).split(" ").filter(Boolean);
const NAMES = ["N1", "N2", "N3", "N4", "N5", "N6"];

/** L3 (chấm ca thật) viết lại trong test; khung đo có bộ chấm riêng (judgeReal). */
const BRAND = {
  vifon: (T) => T.includes("vifon"),
  chorokwon: (T) => (T.includes("cho") && T.includes("loc") && T.includes("won")) || T.includes("chorokwon"),
  coop: (T) => T.includes("coop"),
  vinamilk: (T) => T.includes("vinamilk"),
};
function realPass(brand, q) {
  const T = tokens(q);
  const trio = T.includes("cho") && T.includes("loc") && T.includes("won");
  const junk = T.some((w) => ["close", "korea", "ron", "open", "made"].includes(w)) || (T.includes("won") && !trio);
  return BRAND[brand](T) && !junk && T.length >= 1 && T.length <= 8;
}

// ---------------------------------------------------------------------------
// Ca thật (L1, L3): câu tính tay theo L4
// ---------------------------------------------------------------------------

const VIFON_Q = "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g";
const REAL = {
  vifon: { brand: "vifon", want: Object.fromEntries(NAMES.map((n) => [n, VIFON_Q])) },
  chorokwon: { brand: "chorokwon", want: Object.fromEntries(NAMES.map((n) => [n, "CHO LOC WON TEA"])) },
  chorokwonPhone: {
    brand: "chorokwon",
    // N1: ngưỡng 0,15 × 161 = 24,15 nên LOC (35) / WON (38) lại là mảnh logo; N2 giữ ngưỡng 0,25 như M5.
    want: { N1: "CHO LOC WON TEA", N2: "CHO TEA WON LOC", N3: "CHO LOC WON TEA", N4: "CHO LOC WON TEA", N5: "CHO LOC WON TEA", N6: "CHO LOC WON TEA" },
  },
  coop: {
    brand: "coop",
    want: {
      N1: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
      N2: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
      N3: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
      N4: "COOP Select IODIZES REFINED SEA SALT",
      // khóa danh mục "select" (hàng h 264) và "coop" (h 83): xếp theo h hàng giảm dần
      N5: "Select COOP Mui Bin Tinh IODIZES REFINED SEA",
      N6: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
    },
  },
  coopPhone: {
    brand: "coop",
    want: {
      N1: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
      N2: "Select Mui Bin Tinh Sãy IODIZES REFINED SEA",
      N3: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
      N4: "COOP Select IODIZES REFINED SEA SALT",
      N5: "Select COOP Mui Bin Tinh Sãy IODIZES REFINED",
      N6: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
    },
  },
  vinamilkA: {
    brand: "vinamilk",
    want: {
      N1: "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml",
      N2: "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml",
      N3: "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml",
      N4: "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml",
      N5: "Vinamilk SUSU HUONG VIÉT QUÁT CHUOI SUÚA 80ml",
      N6: "SUSU Vinamilk Viet Quát Chuói Tao Bao 80ml",
    },
  },
  vinamilkB: {
    brand: "vinamilk",
    want: {
      N1: "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml",
      N2: "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml",
      N3: "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml",
      N4: "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml",
      N5: "Vinamilk SUSU HUONG VIÉT QUÁT CHUOI SÚA 80ml",
      N6: "SUSU Vinamilk Viet Quát Chuói Tao Bao 80ml",
    },
  },
};

describe("ca thật (L1, L3)", () => {
  test("fixture mới: chỉ chữ + khung; 2 ca điện thoại ghi DỰNG TAY", () => {
    for (const name of ["kwe3-coop-phone-dung-tay.json", "kwe3-chorokwon-phone-dung-tay.json"]) {
      const f = fixture(name);
      assert.equal(f.dungTay, true);
      assert.match(f.ghiChu, /DỰNG TAY/);
      assert.match(f.ghiChu, /kiểm hồi quy/);
      for (const it of f.items) assert.deepEqual(Object.keys(it).sort(), ["poly", "score", "text"]);
    }
    for (const set of ["A", "B"]) for (const it of VIN.items[set]) assert.deepEqual(Object.keys(it).sort(), ["poly", "score", "text"]);
    assert.equal(VIN.code, "8934673300759");
  });
  test("Co.op điện thoại dựng tay: chỉ đổi 'Sãy' + khung COOP y 355–420 (h 65); M5 ra câu trên ảnh chụp màn hình", () => {
    const a = fixture("kwe-coop.json").items;
    const b = FIX.coopPhone;
    assert.deepEqual(b.map((i) => i.text), ["COOP", "Select", "Mui Bin Tinh Sãy l-t", "IODIZES REFINED SEA SALT"]);
    assert.deepEqual(b[0].poly, [[69, 355], [316, 355], [316, 420], [69, 420]]);
    assert.deepEqual(b.slice(1).map((i) => i.poly), a.slice(1).map((i) => i.poly));
    assert.equal(M(b).M5, "Select Mui Bin Tinh Sãy IODIZES REFINED SEA");
    // h 66 (= 0,25 × 264) vẫn là logo → 65 là giá trị lớn nhất làm M5 trượt
    const b66 = JSON.parse(JSON.stringify(b));
    b66[0].poly = [[69, 355], [316, 355], [316, 421], [69, 421]];
    assert.ok(tokens(M(b66).M5).includes("coop"));
  });
  test("M5 (app) trên 6 ca thật: đạt 4 / 6 (trượt Co.op điện thoại, Vinamilk)", () => {
    const m5 = Object.fromEntries(Object.entries(FIX).map(([k, it]) => [k, M(it).M5]));
    assert.equal(m5.vinamilkA, "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml");
    assert.equal(m5.vinamilkB, "SUSU HUONG VIÉT QUÁT CHUOI SÚA CHUA 80ml");
    const pass = Object.fromEntries(Object.entries(REAL).map(([k, c]) => [k, realPass(c.brand, m5[k])]));
    assert.deepEqual(pass, { vifon: true, chorokwon: true, chorokwonPhone: true, coop: true, coopPhone: false, vinamilkA: false, vinamilkB: false });
  });
  for (const [name, { brand, want }] of Object.entries(REAL)) {
    test(`${name}: N1…N6 ra câu tính tay`, (t) => {
      const got = N(FIX[name]);
      for (const [m, v] of Object.entries(got)) t.diagnostic(`${m}: ${v} (${realPass(brand, v) ? "đạt" : "trượt"})`);
      assert.deepEqual(got, want);
      for (const v of Object.values(got)) assert.ok(tokens(v).length <= 8, v);
    });
  }
  test("số ca thật đạt (Vinamilk = 1 ca, đạt khi cả A và B đạt): M5 4, N1 5, N2 4, N3 5, N4 5, N5 6, N6 6", () => {
    const count = (q) => {
      let n = 0;
      for (const k of ["vifon", "chorokwon", "chorokwonPhone", "coop", "coopPhone"]) if (realPass(REAL[k].brand, q(FIX[k]))) n++;
      if (realPass("vinamilk", q(FIX.vinamilkA)) && realPass("vinamilk", q(FIX.vinamilkB))) n++;
      return n;
    };
    const got = { M5: count((it) => M(it).M5) };
    for (const m of NAMES) got[m] = count((it) => N(it)[m]);
    assert.deepEqual(got, { M5: 4, N1: 5, N2: 4, N3: 5, N4: 5, N5: 6, N6: 6 });
  });
});

// ---------------------------------------------------------------------------
// N1: logo thấp hơn (0,15 × hmax), tỷ lệ chữ hoa ≥ 0,75
// ---------------------------------------------------------------------------

/** Ảnh giả: logo + 3 dòng (h 200 / 150 / 100); hmax 200 → M5 cần logo h ≥ 50, N1 cần ≥ 30. */
const logoItems = (logo) => [
  ...(logo ? [logo] : []),
  box("Bánh quy bơ", 50, 100, 700, 300),
  box("Butter Cookies", 50, 320, 700, 470),
  box("Hương vani", 50, 500, 700, 600),
];

describe("N1: giữ logo nhỏ ở nửa trên", () => {
  test("hằng số chốt trong luật", () => {
    assert.equal(kw.N_LOGO_H_MIN, 0.15);
    assert.equal(kw.N_UPPER_MIN, 0.75);
    assert.equal(kw.N_LOGO_WORDS_MAX, 3);
    assert.equal(kw.N_BRAND_WORDS_MAX, 4);
    assert.equal(kw.N_BRAND_ONE_WORD_LETTERS, 4);
  });
  test("logo h 40 (0,2 × hmax): M5 bỏ, N1 giữ ĐẦU câu", () => {
    const items = logoItems(box("ACME", 100, 20, 300, 60));
    assert.ok(!tokens(M(items).M5).includes("acme"), M(items).M5);
    assert.equal(N(items).N1, "ACME Bánh quy bơ Butter Cookies Hương vani");
  });
  test("sát ngưỡng: h 30 (= 0,15 × 200) giữ; h 29 bỏ", () => {
    assert.ok(N(logoItems(box("ACME", 100, 20, 300, 50))).N1.startsWith("ACME "));
    assert.ok(!tokens(N(logoItems(box("ACME", 100, 20, 300, 49))).N1).includes("acme"));
  });
  test("tỷ lệ chữ hoa: 'AcME' (0,75) giữ, 'AcmE' (0,5) bỏ; upperRatio", () => {
    assert.ok(N(logoItems(box("AcME", 100, 20, 300, 60))).N1.startsWith("AcME "));
    assert.ok(!tokens(N(logoItems(box("AcmE", 100, 20, 300, 60))).N1).includes("acme"));
    assert.equal(kw.upperRatio("COOP"), 1);
    assert.equal(kw.upperRatio("Vinamilk"), 0.125);
    assert.equal(kw.upperRatio("CoOP"), 0.75);
    assert.equal(kw.upperRatio("12 3"), 0);
  });
  test("KHÔNG giữ: nửa dưới / > 2 từ / từ dừng tiếng Anh", () => {
    for (const logo of [box("ACME", 100, 620, 300, 660), box("ACME BEST FOOD", 100, 20, 500, 60), box("NEW", 100, 20, 300, 60)]) {
      const q = N(logoItems(logo)).N1;
      assert.ok(!q.startsWith(logo.text.split(" ")[0] + " "), `${logo.text}: ${q}`);
    }
  });
});

// ---------------------------------------------------------------------------
// N2: logo tối đa 3 từ, cụm vượt trả khung về hàng
// ---------------------------------------------------------------------------

describe("N2: logo tối đa 3 từ", () => {
  // 2 cụm logo cùng hàng (cách xa nhau theo chiều ngang nên không ghép), mỗi cụm 2 từ; hmax 200 nên logo h 60 ≥ 50.
  const items = [
    box("ALPHA BETA", 100, 20, 400, 80),
    box("GAMMA DELTA", 600, 20, 900, 80),
    box("Bánh quy bơ", 50, 100, 700, 300),
    box("Hương vani", 50, 320, 700, 420),
  ];
  test("M5: cả 2 cụm đứng đầu (4 từ logo) đẩy 'vani' khỏi câu", () => {
    assert.equal(M(items).M5, "ALPHA BETA GAMMA DELTA Bánh quy bơ Hương");
  });
  test("N2: cụm 1 dùng (2 từ), cụm 2 (2 + 2 > 3) bỏ qua, khung trả về hàng → xếp như chữ thường", () => {
    const q = N(items).N2;
    assert.ok(q.startsWith("ALPHA BETA Bánh quy bơ Hương vani"), q);
    assert.ok(tokens(q).length <= 8);
    assert.ok(!q.startsWith("ALPHA BETA GAMMA"), q);
  });
  test("cụm 4 từ (> 3) bỏ qua nguyên cụm, không cắt giữa", () => {
    const tall = [
      box("TOP", 400, 100, 500, 180), box("MID", 405, 185, 495, 265), box("END", 400, 270, 500, 350), box("LAST", 400, 355, 500, 435),
      box("Trà xanh", 50, 500, 800, 800), box("Nước giải khát", 50, 820, 800, 900),
    ];
    assert.ok(M(tall).M5.startsWith("TOP MID END LAST "), M(tall).M5);
    const q = N(tall).N2;
    assert.ok(!q.startsWith("TOP "), q);
    assert.ok(q.startsWith("Trà xanh"), q);
  });
});

// ---------------------------------------------------------------------------
// N4: thay dòng mất dấu bằng dòng tiếng Anh
// ---------------------------------------------------------------------------

describe("N4: ưu tiên dòng tiếng Anh", () => {
  test("Co.op điện thoại: bỏ 'Mui Bin Tinh Sãy', lên 'IODIZES REFINED SEA SALT', COOP vẫn đầu câu", () => {
    assert.equal(N(FIX.coopPhone).N4, "COOP Select IODIZES REFINED SEA SALT");
    assert.equal(N(FIX.coopPhone).N3, "COOP Select Mui Bin Tinh Sãy IODIZES REFINED");
  });
  test("dòng Việt đủ dấu → N4 = N3", () => {
    const items = [box("Select", 50, 100, 800, 300), box("Muối Biển Tinh Sấy", 50, 320, 800, 420), box("IODIZES REFINED SEA SALT", 50, 440, 800, 500)];
    const n = N(items);
    assert.equal(n.N4, n.N3);
  });
});

// ---------------------------------------------------------------------------
// N5: bảo vệ hãng có trong danh mục (danh mục GIẢ nhỏ)
// ---------------------------------------------------------------------------

describe("N5: bảo vệ hãng danh mục", () => {
  const P = (...brands) => brands.map((brand, i) => ({ code: String(i), name: "x", brand }));
  const base = [box("Bánh quy bơ", 50, 100, 700, 300), box("Hương vani", 50, 320, 700, 420)];
  const small = (text) => box(text, 50, 600, 700, 630);
  test("hãng chữ nhỏ cuối ảnh lên ĐẦU câu, N3 không có", () => {
    const items = [...base, box("Butter Cookies", 50, 440, 700, 540), box("Cookies thêm chữ", 50, 550, 700, 590), small("sản xuất bởi Acme Foods")];
    const n = N(items, P("Acme Foods"));
    assert.ok(!tokens(n.N3).includes("acme"), n.N3);
    assert.ok(n.N5.startsWith("Acme Foods "), n.N5);
  });
  test("khớp NGUYÊN từ, không khớp mờ: 'Acme Food' / 'AcmeFoods' không được bảo vệ", () => {
    for (const t of ["Acme Food", "AcmeFoods"]) {
      const n = N([...base, small(`sản xuất bởi ${t}`)], P("Acme Foods"));
      assert.equal(n.N5, n.N3, t);
    }
  });
  test("khóa một từ < 4 chữ cái / từ rác không được bảo vệ; 4 chữ cái được", () => {
    assert.equal(N([...base, small("Teh Zeta")], P("Teh")).N5, N([...base, small("Teh Zeta")], P("Teh")).N3);
    assert.equal(N([...base, small("Teh halal")], P("halal")).N5, N([...base, small("Teh halal")], P("halal")).N3);
    assert.ok(N([...base, small("Teh Zeta")], P("Zeta")).N5.startsWith("Zeta "));
  });
  test("tối đa 4 từ hãng: cụm 3 từ (chữ to hơn) được, cụm 2 từ thêm vào vượt 4 → bỏ qua", () => {
    const items = [...base, box("Alpha Beta Gamma", 50, 440, 700, 500), small("Delta Epsilon")];
    const q = N(items, P("Alpha Beta Gamma", "Delta Epsilon")).N5;
    assert.ok(q.startsWith("Alpha Beta Gamma "), q);
    assert.ok(!q.startsWith("Alpha Beta Gamma Delta"), q);
    const q2 = N(items, P("Delta Epsilon", "Zzzz")).N5;
    assert.ok(q2.startsWith("Delta Epsilon "), q2);
  });
  test("không truyền danh mục → N5 = N3", () => {
    const n = kw.nMethods(t1, rIndex, geo([...base, small("Acme Foods")]));
    assert.equal(n.N5, n.N3);
  });
  test("hãng thật từ danh mục app (không ghi cứng): Vinamilk A / B có 'vinamilk' ở đầu", () => {
    assert.ok(N(FIX.vinamilkA).N5.startsWith("Vinamilk "));
    assert.ok(N(FIX.vinamilkB).N5.startsWith("Vinamilk "));
    // danh mục giả không có hãng này → không có
    assert.ok(!tokens(N(FIX.vinamilkA, P("Acme Foods")).N5).includes("vinamilk"));
  });
});

// ---------------------------------------------------------------------------
// N6: giữ chiều cao hàng khi bỏ khung logo
// ---------------------------------------------------------------------------

describe("N6: giữ h hàng sau khi bỏ khung logo", () => {
  test("logo to + chữ nhỏ cùng hàng: N3 dựng lại h (chữ nhỏ rơi khỏi 3 dòng), N6 giữ h 400", () => {
    const items = [
      box("ZORB", 50, 100, 300, 500),
      box("Acmemilk", 320, 420, 500, 480),
      box("Hương dâu tây", 50, 900, 700, 1000),
      box("Sữa chua uống", 50, 1020, 700, 1100),
      box("Tiệt trùng thơm", 50, 1120, 700, 1190),
    ];
    const n = N(items);
    assert.ok(!tokens(n.N3).includes("acmemilk"), n.N3);
    assert.ok(n.N6.startsWith("ZORB Acmemilk "), n.N6);
  });
});

// ---------------------------------------------------------------------------
// Không đổi hành vi cũ
// ---------------------------------------------------------------------------

/** Câu của code cũ (chụp lại trước khi thêm N*, commit 33bc7df) trên 3 fixture cũ. */
const OLD = {
  vifon: {
    E4: "instant porridge vifon shiitake mushroom vi chao dong",
    K1: "VIFON Shiitake Mushroom Cháo Đông Cô Instant Porridge",
    K2: VIFON_Q, K3: "Instant Porridge VIFON Shiitake Mushroom Cháo Đông 70g", K4: VIFON_Q,
    K5: "VIFON Shiitake Mushroom Cháo Đông Cô 70g", K6: VIFON_Q,
    M1: VIFON_Q, M2: VIFON_Q, M3: VIFON_Q, M4: VIFON_Q, M5: VIFON_Q, M6: VIFON_Q,
  },
  chorokwon: {
    E4: "loc tea", K1: "RON TEA KOREA WON LOC CLOSE", K2: "RON TEA KOREA WON LOC CLOSE", K3: "LOC TEA",
    K4: "RON TEA KOREA WON LOC CLOSE", K5: "RON TEA KOREA WON LOC", K6: "RON TEA KOREA WON LOC",
    M1: "RON TEA WON LOC", M2: "CHO WON LOC RON TEA", M3: "CHO LOC WON RON TEA", M4: "CHO LOC WON RON TEA",
    M5: "CHO LOC WON TEA", M6: "CHO LOC WON TEA",
  },
  coop: {
    E4: "coop select sea salt", K1: "Select Mui Bin Tinh COOP", K2: "Select Mui Bin Tinh COOP", K3: "COOP Select SEA SALT",
    K4: "Select Mui Bin Tinh COOP SEA SALT", K5: "Select Mui Bin Tinh", K6: "Select Mui Bin Tinh COOP SEA SALT",
    M1: "Select Mui Bin Tinh COOP", M2: "COOP Select Mui Bin Tinh IODIZES REFINED SEA",
    M3: "COOP Select Mui Bin Tinh IODIZES REFINED SEA", M4: "COOP Select IODIZES REFINED SEA SALT",
    M5: "COOP Select Mui Bin Tinh IODIZES REFINED SEA", M6: "COOP Select IODIZES REFINED SEA SALT",
  },
};

describe("không đổi M1–M6 / K* / E4; KEYWORD_METHOD", () => {
  for (const name of Object.keys(OLD)) {
    test(`${name}: E4 + K1–K6 + M1–M6 giữ nguyên câu`, () => {
      const items = FIX[name];
      const rows = t1.rowLineInfo(t1.ocrItems([{ items }]));
      assert.deepEqual({ E4: kw.e4Simple(t1, rIndex, rows), ...kw.kMethods(t1, rIndex, rows), ...M(items) }, OLD[name]);
    });
  }
  test("app dùng N7b từ kwe-sua-4 vòng 4 (trước N6 từ kwe-sua-3 vòng 2, M5)", () => {
    assert.equal(KEYWORD_METHOD, "N7b");
  });
  test("nMethods: đầu vào rỗng / thiếu khung", () => {
    assert.deepEqual(kw.nMethods(t1, rIndex, []), { N1: "", N2: "", N3: "", N4: "", N5: "", N6: "" });
    assert.throws(() => kw.nMethods(t1, rIndex, [{ text: "abc", h: 10, conf: 0.9 }]), /geoRows/);
  });
});

// ---------------------------------------------------------------------------
// Luật đọc nguồn: phần code N* nằm giữa dấu mốc, không ghi cứng tên hãng
// ---------------------------------------------------------------------------

const BEGIN = "// ==== kwe-sua-3: các cách N* (bắt đầu) ====";
const END = "// ==== kwe-sua-3: các cách N* (hết) ====";
const BANNED = /chorokwon|coop|co\.op|vifon|citron|honey|vinamilk|susu/i;

/**
 * Vòng 2 (GỢI Ý 3 của reviewer vòng 1): thêm hãng của 30 mã đo, đọc từ cột thuong_hieu của test-ocr/truth.csv (CHỈ
 * ĐỌC); chỉ tên có ≥ 4 chữ cái a-z sau normalize; so NGUYÊN từ (cụm từ) trên dòng đã normalize.
 */
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}
const TRUTH = fs.readFileSync(fileURLToPath(new URL("../test-ocr/truth.csv", import.meta.url)), "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
const HEAD = parseCsvLine(TRUTH[0]);
const TRUTH_BRANDS = TRUTH.slice(1).map(parseCsvLine).map((r) => ({ code: r[HEAD.indexOf("code")], brand: r[HEAD.indexOf("thuong_hieu")] }));
/** 30 mã đo (danh sách cứng như ALL_CODES của test-ocr/chup-mat-do/nang-t1-do.mjs; test dưới kiểm trùng). */
const MEASURED = [
  "8934572260543", "8934588022111", "8934614031322", "8934673300759", "8934803043891", "8934804025766",
  "8934840000130", "8934988020021", "8935001214274", "8935039511024", "8935049501503", "8935049511021",
  "8936012061321", "8936016140060", "8936017367107", "8936017368111", "8936025773181", "8936028641487",
  "8936036020977", "8936036023633", "8936036027099", "8936036029819", "8936045081310", "8936071070340",
  "8936079120276", "8936134361040", "8936221043071", "8936221044160", "8938501141040", "8938501141477",
];
const MEASURED_BRANDS = [...new Set(MEASURED
  .map((c) => TRUTH_BRANDS.find((r) => r.code === c)?.brand ?? "")
  .map((b) => kw.normalize(b))
  .filter((b) => b.replace(/[^a-z]/g, "").length >= 4))];

/** Dòng (đã normalize) chứa NGUYÊN cụm hãng nào của 30 mã đo: [] nếu không. */
const measuredBrandHits = (line) => {
  const n = ` ${kw.normalize(line)} `;
  return MEASURED_BRANDS.filter((b) => n.includes(` ${b} `));
};

/** Lỗi luật đọc nguồn của một chuỗi mã: [] nếu đạt. */
function sourceProblems(src) {
  const a = src.indexOf(BEGIN);
  const b = src.indexOf(END);
  if (a < 0 || b < 0 || b < a) return ["không thấy đủ 2 dấu mốc của phần N*"];
  if (src.indexOf(BEGIN, a + 1) >= 0 || src.indexOf(END, b + 1) >= 0) return ["dấu mốc phần N* bị lặp"];
  const out = [];
  src.slice(a, b).split("\n").forEach((line, i) => {
    if (BANNED.test(line)) out.push(`dòng ${i + 1} của phần N*: ${line.trim()}`);
    for (const h of measuredBrandHits(line)) out.push(`dòng ${i + 1} của phần N* có hãng đo "${h}": ${line.trim()}`);
  });
  // mọi export N* (nMethods, nBrandWords, upperRatio, N_*) phải nằm trong phần N*
  for (const name of ["nMethods", "nBrandWords", "upperRatio", "N_LOGO_H_MIN", "N_UPPER_MIN", "N_LOGO_WORDS_MAX", "N_BRAND_WORDS_MAX", "N_BRAND_ONE_WORD_LETTERS"]) {
    const at = src.search(new RegExp(`export (?:const|function) ${name}\\b`));
    if (at < 0 || at < a || at > b) out.push(`${name} không nằm trong phần N*`);
  }
  return out;
}

describe("luật đọc nguồn (L4)", () => {
  const src = fs.readFileSync(fileURLToPath(new URL("../src/keywords.js", import.meta.url)), "utf8");
  test("phần N* của src/keywords.js có dấu mốc, không ghi cứng tên hãng / sản phẩm", () => {
    assert.deepEqual(sourceProblems(src), []);
  });
  test("mẫu sai: tên hãng ghi cứng / thiếu dấu mốc / export ngoài phần N* → bắt được", () => {
    assert.ok(sourceProblems(src.replace(END, `const HINT = ["vina${"milk"}"];\n${END}`)).length >= 1);
    assert.ok(sourceProblems(src.replace(END, `const HINT = "Su${"Su"}";\n${END}`)).length >= 1);
    assert.equal(sourceProblems(src.replace(BEGIN, ""))[0], "không thấy đủ 2 dấu mốc của phần N*");
    assert.ok(sourceProblems(`${BEGIN}\nconst x = "co${"op"}";\n${END}`).length >= 1);
    assert.ok(sourceProblems(`${src}\nexport function nMethods2() {}\n`).length === 0, "tên khác không bị bắt nhầm");
    const moved = src.replace("export function upperRatio", "function upperRatio") + "\nexport function upperRatio() {}\n";
    assert.ok(sourceProblems(moved).some((p) => p.includes("upperRatio")));
  });
  test("hãng của 30 mã đo (truth.csv, ≥ 4 chữ cái): danh sách đọc đúng, so nguyên cụm từ", async () => {
    const { ALL_CODES } = await import("../test-ocr/chup-mat-do/nang-t1-do.mjs");
    assert.deepEqual(MEASURED, ALL_CODES);
    assert.equal(MEASURED_BRANDS.length, 25);
    for (const b of ["vinamilk", "wonderfarm", "moc chau milk", "coca cola", "chin su", "o star", "gold coin", "poca", "fami"]) {
      assert.ok(MEASURED_BRANDS.includes(b), b);
    }
    for (const b of ["7up", "kun", ""]) assert.ok(!MEASURED_BRANDS.includes(b), b); // < 4 chữ cái
    assert.deepEqual(measuredBrandHits("// ví dụ Wonderfarm 330ml"), ["wonderfarm"]);
    assert.deepEqual(measuredBrandHits("const x = 'Mộc Châu Milk';"), ["moc chau milk"]);
    assert.deepEqual(measuredBrandHits("// wonderfarms, pocas, simplyx"), []); // nguyên từ, không chuỗi con
    assert.deepEqual(measuredBrandHits("// Mộc Châu"), []); // thiếu một phần của cụm
  });
  test("mẫu sai: hãng đo ghi cứng trong phần N* → bắt được; ngoài phần N* → không", () => {
    assert.ok(sourceProblems(src.replace(END, `const HINT = "Wonder${"farm"}";\n${END}`)).some((p) => p.includes("wonderfarm")));
    assert.ok(sourceProblems(src.replace(END, `// ví dụ: Gold ${"Coin"} 1kg\n${END}`)).some((p) => p.includes("gold coin")));
    assert.ok(sourceProblems(src.replace(END, `const B = ["Om${"achi"}"];\n${END}`)).some((p) => p.includes("omachi")));
    assert.deepEqual(sourceProblems(src.replace(END, `const K = "kun";\n${END}`)), []); // 3 chữ cái không cấm
    assert.deepEqual(sourceProblems(`${src}\nconst OUTSIDE = "Wonder${"farm"}";\n`), []);
  });
  test("nBrandWords: hàm thuần trả cụm hãng N5; nMethods (N5) gọi chính hàm đó", () => {
    assert.deepEqual(kw.nBrandWords(t1, rIndex, geo(FIX.vinamilkA), { products }), ["Vinamilk"]);
    assert.deepEqual(kw.nBrandWords(t1, rIndex, geo(FIX.vinamilkB), { products }), ["Vinamilk"]);
    assert.deepEqual(kw.nBrandWords(t1, rIndex, geo(FIX.coop), { products }), ["Select", "COOP"]);
    assert.deepEqual(kw.nBrandWords(t1, rIndex, geo(FIX.coop)), []);
    assert.deepEqual(kw.nBrandWords(t1, rIndex, []), []);
    const a = src.indexOf("export function nMethods");
    const body = src.slice(a, src.indexOf(END));
    assert.ok(/nBrandWords\(t1, rIndex, rows, \{ products \}\)/.test(body), "nMethods phải gọi nBrandWords(t1, rIndex, rows, { products })");
    assert.ok(!body.includes("brandWordsOf("), "nMethods không gọi thẳng brandWordsOf");
    for (const [k, items] of Object.entries(FIX)) {
      const w = kw.nBrandWords(t1, rIndex, geo(items), { products });
      if (w.length) assert.ok(N(items).N5.startsWith(`${w.join(" ")} `), k);
    }
  });
  test("phần M* của đợt kwe-sua-2 vẫn còn nguyên dấu mốc", () => {
    assert.ok(src.includes("// ==== kwe-sua-2: các cách M* (bắt đầu) ===="));
    assert.ok(src.includes("// ==== kwe-sua-2: các cách M* (hết) ===="));
  });
});
