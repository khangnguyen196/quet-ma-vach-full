// Test đợt kwe-sua-4: cách N7 / N7a / N7b (N6 + danh sách tên hãng hang.json) trong src/keywords.js.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-4-luat.md (commit e742bfd; (ii) chấm ca thật, (iii) các cách).
// 5 ca thật: Nam Dương / Vinamilk 1L / Vinamilk hộp cũ (tests/fixtures/kwe4-*.json, DỰNG TAY), Co.op điện thoại
// (kwe3-coop-phone-dung-tay.json), Chorokwon điện thoại (kwe3-chorokwon-phone-dung-tay.json). Danh mục + hang.json thật,
// chữ giả cho phần khớp hãng; không mạng. Câu mong đợi của 5 ca tính TAY theo luật (iii) trước khi có code N7*.
// Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import * as kw from "../src/keywords.js";
import { KEYWORD_METHOD } from "../src/tra-google.js";
import { buildHang, hangMeta, hangJson } from "../test-ocr/chup-mat-do/xuat-hang.mjs";

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const products = JSON.parse(read("../public/chup-mat-do/danh-muc-vn.json")).products;
const extra = JSON.parse(read("../public/chup-mat-do/kho-phu-893.json")).products;
const HANG_TEXT = read("../public/chup-mat-do/hang.json");
const HANG = JSON.parse(HANG_TEXT);
const KEYS = HANG.keys;
const rIndex = buildRankIndex(t1, products);
const fixture = (name) => JSON.parse(read(`./fixtures/${name}`));
const FX = {
  namduong: fixture("kwe4-namduong-phone-dung-tay.json"),
  coop: fixture("kwe3-coop-phone-dung-tay.json"),
  vinamilk1l: fixture("kwe4-vinamilk-1l-phone-dung-tay.json"),
  vinamilkHop: fixture("kwe4-vinamilk-hop-cu-phone-dung-tay.json"),
  chorokwon: fixture("kwe3-chorokwon-phone-dung-tay.json"),
};
const ITEMS = Object.fromEntries(Object.entries(FX).map(([k, f]) => [k, f.items]));

/** Khung giả: chữ + hình chữ nhật thẳng (x0, y0) – (x1, y1), score 0,95. */
const box = (text, x0, y0, x1, y1, score = 0.95) => ({ text, score, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const geo = (items) => kw.geoRows(items);
const N7 = (items, brandKeys = KEYS) => kw.n7Methods(t1, rIndex, geo(items), { brandKeys });
const N6 = (items) => kw.nMethods(t1, rIndex, geo(items)).N6;
const tokens = (q) => kw.normalize(q).split(" ").filter(Boolean);
const shownText = (items) => kw.ocrText(t1.rowLineInfo(t1.ocrItems([{ items }])));

// ---------------------------------------------------------------------------
// Chấm ca thật (luật (ii)), viết lại trong test; khung đo có bộ chấm riêng
// ---------------------------------------------------------------------------

const JUNK = ["est", "estd", "since", "close", "open", "made", "korea", "ron"];
const isYear = (w) => /^\d{4}$/.test(w) && Number(w) >= 1800 && Number(w) <= 2099;
const BRAND_OK = {
  namduong: (T) => T[0] === "namduong" || (T[0] === "nam" && T[1] === "duong"),
  coop: (T) => T[0] === "coop",
  vinamilk1l: (T) => T[0] === "vinamilk",
  vinamilkHop: (T) => T[0] === "vinamilk",
  chorokwon: (T) => ["cho", "loc", "won"].every((w) => T.includes(w)) || T.includes("chorokwon"),
};
const MEASURE = { namduong: "500ml", vinamilk1l: "1l" };
function realPass(name, q) {
  const T = tokens(q);
  if (!BRAND_OK[name](T)) return false;
  if (MEASURE[name] && !T.includes(MEASURE[name])) return false;
  if (name === "coop" && !(T.includes("sea") && T.includes("salt"))) return false;
  if (T.some((w) => JUNK.includes(w) || isYear(w))) return false;
  return T.length >= 1 && T.length <= 8;
}

// ---------------------------------------------------------------------------
// Fixture + hang.json (P0)
// ---------------------------------------------------------------------------

/** Câu N6 chủ dự án thấy trên điện thoại (yêu cầu kwe-sua-4). */
const PHONE_N6 = {
  namduong: "DÂM DÃC SAT OSUNG 500ml",
  coop: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
  vinamilk1l: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
  vinamilkHop: "VINAMILK Tuoi Sña KHÓNG",
  chorokwon: "CHO LOC WON TEA",
};
/** Chữ OCR trên điện thoại (chép từ yêu cầu, mỗi phần tử một dòng). */
const PHONE_TEXT = {
  namduong: ["SINCE 1951", "NamDuong", "NUC TUONG", "DÂM", "DÃC", "SAT OSUNG X", "CON MÉG DEN Chinh hilu", "500ml"],
  coop: ["COOP", "Select", "Mui Bin Tinh Sãy l-t", "IODIZES REFINED SEA SALT"],
  vinamilk1l: ["Vinamilk", "EST 100 % 1976", "SÜA TUOI", "SUA TUO1 TIÉT TRUNG", 'IT DUONG" 1lit'],
  vinamilkHop: ["VINAMILK", "100%", "Sña", "Tuoi", "Không Đung", "Thé Tich Thuc KHÓNG"],
};

describe("P0: fixture dựng tay + hang.json", () => {
  test("3 fixture kwe4: DỰNG TAY, chỉ chữ + khung, chữ hiện đúng từng dòng của yêu cầu, N6 ra đúng câu điện thoại", () => {
    for (const k of ["namduong", "vinamilk1l", "vinamilkHop"]) {
      const f = FX[k];
      assert.equal(f.dungTay, true, k);
      assert.match(f.ghiChu, /DỰNG TAY/);
      assert.match(f.ghiChu, /kiểm hồi quy/);
      assert.match(f.ghiChu, /không có tọa độ điện thoại thật/i);
      for (const it of f.items) assert.deepEqual(Object.keys(it).sort(), ["poly", "score", "text"]);
      assert.deepEqual(f.chuDienThoai, PHONE_TEXT[k], k);
      assert.equal(shownText(f.items), PHONE_TEXT[k].join("\n"), k);
      assert.equal(f.cauN6DienThoai, PHONE_N6[k], k);
    }
  });
  test("N6 (code hiện có) trên 5 ca ra đúng câu chủ dự án thấy; Co.op dùng lại fixture kwe3 (chữ = yêu cầu)", () => {
    for (const [k, q] of Object.entries(PHONE_N6)) assert.equal(N6(ITEMS[k]), q, k);
    assert.equal(shownText(ITEMS.coop), PHONE_TEXT.coop.join("\n"));
    assert.equal(N6(fixture("kwe-chorokwon.json").items), "CHO LOC WON TEA");
  });
  test("N6 theo luật (ii): đạt 2 / 5 (Vinamilk hộp cũ, Chorokwon); trượt Nam Dương, Co.op (thiếu SEA SALT), Vinamilk 1L ('EST')", () => {
    const pass = Object.fromEntries(Object.keys(PHONE_N6).map((k) => [k, realPass(k, N6(ITEMS[k]))]));
    assert.deepEqual(pass, { namduong: false, coop: false, vinamilk1l: false, vinamilkHop: true, chorokwon: true });
  });
  test("hang.json: khóa đã chuẩn hóa, bỏ trùng, sắp ổn định; meta ODbL; chạy lại buildHang ra đúng từng byte", () => {
    assert.ok(KEYS.length > 1000);
    assert.deepEqual(KEYS, [...new Set(KEYS)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    for (const k of KEYS) assert.match(k, /^[a-z0-9]{3,}$/, k);
    assert.equal(HANG.meta.soKhoa, KEYS.length);
    assert.match(HANG.meta.giayPhep, /ODbL/);
    const { keys, stats } = buildHang(products, extra);
    assert.equal(hangJson(hangMeta(stats), keys), HANG_TEXT);
  });
  test("hang.json: có các hãng của ca thật, không có từ thường / tên nước / chữ công ty", () => {
    const has = new Set(KEYS);
    for (const k of ["namduong", "coop", "coopselect", "vinamilk", "vifon"]) assert.ok(has.has(k), k);
    for (const k of ["vietnam", "tnhh", "congty", "cong", "null", "banh", "green", "tea", "kinh", "since", "est"]) assert.ok(!has.has(k), k);
  });
});

describe("xuat-hang: lọc khóa trên danh sách GIẢ nhỏ", () => {
  const P = (name, brand) => ({ code: "1", name, brand });
  const fake = [
    P("Gold milk", "Acme"), P("x", "Gold"), P("y", "Tea"), P("z", "Ab"), P("w", "TNHH"), P("v", "Viet Nam"),
    P("u", "Nam Dương"), P("t", "Co.op, Coop Select"), P("s", "Zeta-Foods"), P("r", "the"),
  ];
  test("chuẩn hóa: dấu / đ / chấm / gạch / dấu cách; luật lọc theo thứ tự", () => {
    const h = buildHang(fake, []);
    assert.deepEqual(h.keys, ["acme", "coop", "coopselect", "namduong", "zetafoods"]);
    assert.equal(h.status("Ab"), "ngan");
    // lệch luật 1 đổi tên luật 2 'motTuNgan' → 'itChuCai' (2': mọi khóa < 4 chữ cái)
    assert.equal(h.status("Tea"), "itChuCai");
    assert.equal(h.status("the"), "itChuCai");
    assert.equal(h.status("TNHH"), "khongPhaiHang");
    assert.equal(h.status("Viet Nam"), "tenNuoc");
    assert.equal(h.status("Gold"), "tuChung"); // có trong tên sp của hãng khác ('Gold milk' của Acme)
    assert.equal(h.status("Nam Dương"), "giữ");
    assert.equal(h.status("NamDuong"), "giữ");
  });
});

// ---------------------------------------------------------------------------
// 5 ca thật (luật (ii)): câu tính TAY theo luật (iii)
// ---------------------------------------------------------------------------

const WANT = {
  namduong: { N7: "NamDuong DÂM DÃC SAT OSUNG 500ml", N7a: "NamDuong DÂM DÃC SAT OSUNG 500ml", N7b: "NamDuong DÂM DÃC SAT OSUNG 500ml" },
  // N7 / N7b: dòng 'Mui Bin Tinh Sãy' mất dấu + dòng tiếng Anh → bỏ dòng mất dấu; N7a (không có (c)) cắt mất SEA SALT
  coop: {
    N7: "COOP Select IODIZES REFINED SEA SALT",
    N7a: "COOP Select Mui Bin Tinh Sãy IODIZES REFINED",
    N7b: "COOP Select IODIZES REFINED SEA SALT",
  },
  vinamilk1l: {
    N7: "Vinamilk SÜA TUOI DUONG TIÉT TRUNG 1l", N7a: "Vinamilk SÜA TUOI DUONG TIÉT TRUNG 1l", N7b: "Vinamilk SÜA TUOI DUONG TIÉT TRUNG 1l",
  },
  vinamilkHop: { N7: "VINAMILK Tuoi Sña KHÓNG", N7a: "VINAMILK Tuoi Sña KHÓNG", N7b: "VINAMILK Tuoi Sña KHÓNG" },
  chorokwon: { N7: "CHO LOC WON TEA", N7a: "CHO LOC WON TEA", N7b: "CHO LOC WON TEA" },
};

describe("5 ca thật qua N7* (hang.json thật)", () => {
  for (const [name, want] of Object.entries(WANT)) {
    test(`${name}: N7 / N7a / N7b ra câu tính tay`, (t) => {
      const got = N7(ITEMS[name]);
      for (const [m, v] of Object.entries(got)) t.diagnostic(`${m}: ${v} (${realPass(name, v) ? "đạt" : "trượt"})`);
      assert.deepEqual(got, want);
      for (const v of Object.values(got)) assert.ok(tokens(v).length <= 8, v);
    });
  }
  test("số ca thật đạt: N6 2 / 5, N7 5 / 5, N7a 4 / 5 (trượt Co.op), N7b 5 / 5", () => {
    const count = (f) => Object.keys(WANT).filter((k) => realPass(k, f(ITEMS[k]))).length;
    assert.deepEqual(
      { N6: count(N6), N7: count((it) => N7(it).N7), N7a: count((it) => N7(it).N7a), N7b: count((it) => N7(it).N7b) },
      { N6: 2, N7: 5, N7a: 4, N7b: 5 },
    );
  });
  test("cụm hãng (n7BrandWords): theo thứ tự đọc; N7b chỉ 1 cụm", () => {
    const bw = (items, opts = {}) => kw.n7BrandWords(t1, rIndex, geo(items), { brandKeys: KEYS, ...opts });
    assert.deepEqual(bw(ITEMS.namduong), ["NamDuong"]);
    // lệch luật 1: 'select' bị luật 8 (từ tiếng Anh thường) lọc nên cụm hãng Co.op chỉ còn 'COOP' (trước: ["COOP", "Select"])
    assert.deepEqual(bw(ITEMS.coop), ["COOP"]);
    assert.deepEqual(bw(ITEMS.coop, { maxClusters: 1 }), ["COOP"]);
    assert.deepEqual(bw(ITEMS.vinamilk1l), ["Vinamilk"]);
    assert.deepEqual(bw(ITEMS.vinamilkHop), ["VINAMILK"]);
    assert.deepEqual(bw(ITEMS.chorokwon), []);
    assert.deepEqual(kw.n7BrandWords(t1, rIndex, geo(ITEMS.coop)), []);
  });
});

describe("lệch luật 2: bỏ dấu \\ ở dòng IT DUONG không đổi câu (fixture Vinamilk 1L)", () => {
  const BS = String.fromCharCode(92);
  const NEW_LINE = 'IT DUONG" 1lit';
  /** Mọi cách K1–K6, M1–M6, N1–N6, N7, N7a, N7b của một bộ khung. */
  const allQueries = (items) => ({
    ...kw.kMethods(t1, rIndex, t1.rowLineInfo(t1.ocrItems([{ items }]))),
    ...kw.mMethods(t1, rIndex, geo(items)),
    ...kw.nMethods(t1, rIndex, geo(items), { products }),
    ...N7(items),
  });
  /** Bản sao đổi ngược dòng IT DUONG (chèn `ins` trước dấu nháy kép). */
  const withLine = (ins) => ITEMS.vinamilk1l.map((i) => (i.text === NEW_LINE ? { ...i, text: `IT DUONG${ins}" 1lit` } : i));
  test("mọi cách ra câu trùng nhau giữa fixture mới và bản sao có \\; N6 = câu điện thoại", () => {
    assert.equal(ITEMS.vinamilk1l.filter((i) => i.text === NEW_LINE).length, 1);
    const now = allQueries(ITEMS.vinamilk1l);
    const old = allQueries(withLine(BS));
    assert.deepEqual(Object.keys(now), [
      "K1", "K2", "K3", "K4", "K5", "K6", "M1", "M2", "M3", "M4", "M5", "M6", "N1", "N2", "N3", "N4", "N5", "N6", "N7", "N7a", "N7b",
    ]);
    assert.deepEqual(old, now);
    assert.equal(now.N6, "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l");
  });
});

// ---------------------------------------------------------------------------
// (a) khớp hãng (danh sách khóa GIẢ)
// ---------------------------------------------------------------------------

describe("(a) khớp hãng: chuẩn hóa, cụm 1–3 từ, viết dính, cụm dài trước, không lặp", () => {
  const base = [box("Bánh quy bơ", 50, 100, 700, 300), box("Hương vani", 50, 320, 700, 420)];
  const small = (text, y = 600) => box(text, 50, y, 700, y + 30);
  const q = (extraItems, keys) => N7([...base, ...extraItems], keys).N7;
  test("dấu / đ / gạch / viết dính / dấu chấm đều khớp NGUYÊN khóa và lên ĐẦU câu", () => {
    assert.ok(q([small("sản xuất bởi Acme Dương")], ["acmeduong"]).startsWith("Acme Dương "));
    assert.ok(q([small("ACME-DUONG")], ["acmeduong"]).startsWith("ACME-DUONG "));
    assert.ok(q([small("AcmeDuong")], ["acmeduong"]).startsWith("AcmeDuong "));
    assert.ok(q([small("Zê.ta")], ["zeta"]).startsWith("Zê.ta "));
    assert.ok(q([small("Đà Lạt Zeta")], ["dalatzeta"]).startsWith("Đà Lạt Zeta "));
  });
  test("cụm 3 từ khớp; cụm 4 từ không; không khớp chuỗi con / khớp mờ / qua 2 hàng", () => {
    assert.ok(q([small("Alpha Beta Gamma")], ["alphabetagamma"]).startsWith("Alpha Beta Gamma "));
    const n6four = N6([...base, small("Al Pha Be Ta")]);
    assert.equal(q([small("Al Pha Be Ta")], ["alphabeta"]), n6four);
    const sub = N6([...base, small("AcmeFoodsX")]);
    assert.equal(q([small("AcmeFoodsX")], ["acmefoods"]), sub);
    assert.equal(q([small("Acme Food")], ["acmefoods"]), N6([...base, small("Acme Food")]));
    const two = [small("Acme", 600), small("Foods", 640)];
    assert.equal(q(two, ["acmefoods"]), N6([...base, ...two]));
  });
  test("ưu tiên cụm dài nhất: 'Acme Foods' khớp 'acmefoods' trước 'acme'", () => {
    const keys = ["acme", "acmefoods"];
    assert.deepEqual(kw.n7BrandWords(t1, rIndex, geo([...base, small("Acme Foods")]), { brandKeys: keys }), ["Acme", "Foods"]);
    assert.ok(q([small("Acme Foods")], keys).startsWith("Acme Foods "));
  });
  test("hãng xuất hiện 2 lần → chỉ 1 lần trong câu (bỏ mọi chỗ có khóa đã lấy)", () => {
    const out = q([small("Acme Duong", 600), small("ACMEDUONG", 650)], ["acmeduong"]);
    assert.ok(out.startsWith("Acme Duong "), out);
    assert.ok(!tokens(out).includes("acmeduong"), out);
    assert.equal(tokens(out).filter((w) => w === "acme").length, 1);
  });
  test("tối đa 2 cụm (N7) / 1 cụm (N7b), theo thứ tự đọc; tối đa 4 từ hãng (cụm vượt bỏ qua)", () => {
    const items = [...base, small("Zeta", 600), small("Omega", 640), small("Kappa", 680)];
    const keys = ["zeta", "omega", "kappa"];
    const r = N7(items, keys);
    assert.ok(r.N7.startsWith("Zeta Omega "), r.N7);
    assert.ok(!r.N7.startsWith("Zeta Omega Kappa"), r.N7);
    assert.ok(r.N7b.startsWith("Zeta "), r.N7b);
    assert.ok(!r.N7b.startsWith("Zeta Omega"), r.N7b);
    const w = N7([...base, small("Alpha Beta Gamma", 600), small("Delta Epsilon", 640)], ["alphabetagamma", "deltaepsilon"]).N7;
    assert.ok(w.startsWith("Alpha Beta Gamma "), w);
    assert.ok(!w.startsWith("Alpha Beta Gamma Delta"), w);
  });
});

// ---------------------------------------------------------------------------
// (b) bỏ chữ rác năm thành lập
// ---------------------------------------------------------------------------

describe("(b) bỏ EST / ESTD / SINCE + số năm cùng hàng", () => {
  const rest = [box("Bánh quy bơ", 50, 240, 700, 340), box("Hương vani", 50, 360, 700, 420)];
  const big = (text) => box(text, 50, 20, 700, 220);
  for (const t of ["EST 1976", "ESTD 1890", "Est. 2001", "EST"]) {
    test(`'${t}': N6 có rác, N7 không`, () => {
      const items = [big(t), ...rest];
      assert.ok(tokens(N6(items)).includes(kw.normalize(t).split(" ")[0]), N6(items));
      const r = N7(items, ["zzzz"]);
      for (const m of ["N7", "N7a", "N7b"]) {
        assert.ok(!tokens(r[m]).some((w) => ["est", "estd"].includes(w) || /^(18|19|20)\d\d$/.test(w)), r[m]);
        assert.ok(r[m].startsWith("Bánh quy bơ"), r[m]);
      }
    });
  }
  test("'Testa Choco' không bị bỏ (chỉ bỏ từ đứng riêng)", () => {
    assert.ok(tokens(N7([big("Testa Choco"), ...rest], ["zzzz"]).N7).includes("testa"));
  });
});

// ---------------------------------------------------------------------------
// (c) dòng tiếng Anh thay dòng tiếng Việt mất dấu; (d) ≤ 8 từ + số đo
// ---------------------------------------------------------------------------

describe("(c) ưu tiên dòng tiếng Anh, (d) ≤ 8 từ + số đo", () => {
  test("có dòng mất dấu + dòng tiếng Anh: N7 bỏ dòng mất dấu, N7a giữ", () => {
    const items = [box("ACME", 100, 20, 300, 80), box("Mui Bin Tinh", 50, 100, 700, 300), box("REFINED SEA SALT", 50, 320, 700, 380)];
    const r = N7(items, ["acme"]);
    assert.equal(r.N7, "ACME REFINED SEA SALT");
    assert.equal(r.N7b, "ACME REFINED SEA SALT");
    assert.equal(r.N7a, "ACME Mui Bin Tinh REFINED SEA SALT");
  });
  test("câu dài: hãng đầu câu không bị cắt, ≤ 8 từ, số đo ở cuối", () => {
    const items = [
      box("Bánh quy bơ sữa dừa", 50, 100, 700, 300), box("Hương vani thơm ngon đặc biệt", 50, 320, 700, 420),
      box("Khối lượng tịnh 500g", 50, 440, 700, 500), box("Acme Foods", 50, 600, 700, 630),
    ];
    for (const v of Object.values(N7(items, ["acmefoods"]))) {
      assert.ok(v.startsWith("Acme Foods "), v);
      assert.ok(v.endsWith(" 500g"), v);
      assert.ok(tokens(v).length <= 8, v);
    }
  });
});

// ---------------------------------------------------------------------------
// Không có hang → N7* = N6; không đổi hành vi cũ
// ---------------------------------------------------------------------------

/** Câu của code cũ (chụp trước khi thêm N7*, sau commit luật e742bfd) trên 3 fixture kwe4. */
const OLD = {
  namduong: {
    E4: "tuong dam dac con den", K1: "DÂM DÃC SAT OSUNG", K2: "DÂM DÃC SAT OSUNG 500ml", K3: "TUONG DÂM DÃC CON DEN 500ml",
    K4: "DÂM DÃC SAT OSUNG TUONG CON DEN 500ml", K5: "DÂM DÃC 500ml", K6: "DÂM DÃC TUONG CON DEN 500ml",
    M1: "DÂM DÃC SAT OSUNG 500ml", M2: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml", M3: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml",
    M4: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml", M5: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml",
    M6: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml", N1: "NUC TUONG DÂM DÃC SAT OSUNG NamDuong 500ml",
    N2: "DÂM DÃC SAT OSUNG 500ml", N3: "DÂM DÃC SAT OSUNG 500ml", N4: "DÂM DÃC SAT OSUNG 500ml", N5: "DÂM DÃC SAT OSUNG 500ml",
    N6: "DÂM DÃC SAT OSUNG 500ml",
  },
  vinamilk1l: {
    E4: "vinamilk est sua tuoi tiet trung it duong", K1: "SÜA TUOI Vinamilk DUONG", K2: "SÜA TUOI Vinamilk DUONG 1l",
    K3: "Vinamilk EST SÜA TUOI TIÉT TRUNG DUONG 1l", K4: "SÜA TUOI Vinamilk DUONG EST TIÉT TRUNG 1l", K5: "SÜA TUOI Vinamilk 1l",
    K6: "SÜA TUOI Vinamilk EST TIÉT TRUNG DUONG 1l", M1: "SÜA TUOI Vinamilk DUONG 1l", M2: "SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
    M3: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l", M4: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
    M5: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l", M6: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
    N1: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l", N2: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
    N3: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l", N4: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
    N5: "Vinamilk EST SÜA TUOI DUONG TIÉT TRUNG 1l", N6: "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l",
  },
  vinamilkHop: {
    E4: "vinamilk tuoi dung", K1: "Tuoi Sña VINAMILK", K2: "Tuoi Sña VINAMILK", K3: "VINAMILK Tuoi Đung", K4: "Tuoi Sña VINAMILK Đung",
    K5: "Tuoi Sña", K6: "Tuoi Sña VINAMILK Đung", M1: "Tuoi Sña VINAMILK", M2: "VINAMILK Tuoi Sña KHÓNG", M3: "VINAMILK Tuoi Sña KHÓNG",
    M4: "VINAMILK Tuoi Sña KHÓNG", M5: "VINAMILK Tuoi Sña KHÓNG", M6: "VINAMILK Tuoi Sña KHÓNG", N1: "VINAMILK Tuoi Sña KHÓNG",
    N2: "VINAMILK Tuoi Sña KHÓNG", N3: "VINAMILK Tuoi Sña KHÓNG", N4: "VINAMILK Tuoi Sña KHÓNG", N5: "VINAMILK Tuoi Sña KHÓNG",
    N6: "VINAMILK Tuoi Sña KHÓNG",
  },
};

describe("không có hang → N7* = N6; hàm cũ không đổi; KEYWORD_METHOD", () => {
  test("brandKeys thiếu / rỗng / không phải mảng → N7 = N7a = N7b = N6 (kể cả có 'EST')", () => {
    const withEst = [box("EST 1976", 50, 20, 700, 220), box("Bánh quy bơ", 50, 240, 700, 340)];
    for (const items of [...Object.values(ITEMS), withEst]) {
      const n6 = N6(items);
      for (const bk of [undefined, null, [], "namduong-x"]) {
        assert.deepEqual(kw.n7Methods(t1, rIndex, geo(items), { brandKeys: bk }), { N7: n6, N7a: n6, N7b: n6 });
      }
      assert.deepEqual(kw.n7Methods(t1, rIndex, geo(items)), { N7: n6, N7a: n6, N7b: n6 });
    }
  });
  test("n7Methods: đầu vào rỗng / thiếu khung", () => {
    assert.deepEqual(kw.n7Methods(t1, rIndex, [], { brandKeys: KEYS }), { N7: "", N7a: "", N7b: "" });
    assert.throws(() => kw.n7Methods(t1, rIndex, [{ text: "abc", h: 10, conf: 0.9 }], { brandKeys: KEYS }), /geoRows/);
  });
  for (const name of Object.keys(OLD)) {
    test(`${name}: E4 + K1–K6 + M1–M6 + N1–N6 giữ nguyên câu`, () => {
      const items = ITEMS[name];
      const rows = t1.rowLineInfo(t1.ocrItems([{ items }]));
      const g = geo(items);
      assert.deepEqual({
        E4: kw.e4Simple(t1, rIndex, rows), ...kw.kMethods(t1, rIndex, rows), ...kw.mMethods(t1, rIndex, g),
        ...kw.nMethods(t1, rIndex, g, { products }),
      }, OLD[name]);
    });
  }
  test("app vẫn dùng N6 (vòng 1 không nối N7* vào app)", () => {
    assert.equal(KEYWORD_METHOD, "N6");
  });
});

// ---------------------------------------------------------------------------
// Luật đọc nguồn: phần N7* nằm giữa dấu mốc, không ghi cứng tên hãng
// ---------------------------------------------------------------------------

const BEGIN = "// ==== kwe-sua-4: các cách N7* (bắt đầu) ====";
const END = "// ==== kwe-sua-4: các cách N7* (hết) ====";
const BANNED = /namduong|nam\s*d[uư][oơ]ng|coop|co\.op|vinamilk|chorokwon|vifon|citron|honey|susu|osung|m[eè]o\s*[dđ]en/i;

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
const TRUTH = read("../test-ocr/truth.csv").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
const HEAD = parseCsvLine(TRUTH[0]);
const TRUTH_BRANDS = TRUTH.slice(1).map(parseCsvLine).map((r) => ({ code: r[HEAD.indexOf("code")], brand: r[HEAD.indexOf("thuong_hieu")] }));
/** 30 mã đo (như ALL_CODES của test-ocr/chup-mat-do/nang-t1-do.mjs; test dưới kiểm trùng). */
const MEASURED = [
  "8934572260543", "8934588022111", "8934614031322", "8934673300759", "8934803043891", "8934804025766",
  "8934840000130", "8934988020021", "8935001214274", "8935039511024", "8935049501503", "8935049511021",
  "8936012061321", "8936016140060", "8936017367107", "8936017368111", "8936025773181", "8936028641487",
  "8936036020977", "8936036023633", "8936036027099", "8936036029819", "8936045081310", "8936071070340",
  "8936079120276", "8936134361040", "8936221043071", "8936221044160", "8938501141040", "8938501141477",
];
/** Hãng của 30 mã đo (cột thuong_hieu, ≥ 4 chữ cái, dạng normalize) + dạng viết liền (bỏ dấu cách). */
const MEASURED_BRANDS = [...new Set(MEASURED
  .map((c) => TRUTH_BRANDS.find((r) => r.code === c)?.brand ?? "")
  .map((b) => kw.normalize(b))
  .filter((b) => b.replace(/[^a-z]/g, "").length >= 4))];
const MEASURED_JOINED = [...new Set(MEASURED_BRANDS.map((b) => b.replace(/ /g, "")))];

/** Dòng có NGUYÊN cụm hãng đo (normalize, từ đứng riêng) hoặc dạng viết liền của nó: [] nếu không. */
const measuredBrandHits = (line) => {
  const n = ` ${kw.normalize(line)} `;
  const joined = n.replace(/ /g, "");
  return [...new Set([
    ...MEASURED_BRANDS.filter((b) => n.includes(` ${b} `)),
    ...MEASURED_JOINED.filter((b) => b.length >= 6 && joined.includes(b)),
  ])];
};

function sourceProblems(src) {
  const a = src.indexOf(BEGIN);
  const b = src.indexOf(END);
  if (a < 0 || b < 0 || b < a) return ["không thấy đủ 2 dấu mốc của phần N7*"];
  if (src.indexOf(BEGIN, a + 1) >= 0 || src.indexOf(END, b + 1) >= 0) return ["dấu mốc phần N7* bị lặp"];
  const out = [];
  src.slice(a, b).split("\n").forEach((line, i) => {
    if (BANNED.test(line)) out.push(`dòng ${i + 1} của phần N7*: ${line.trim()}`);
    for (const h of measuredBrandHits(line)) out.push(`dòng ${i + 1} của phần N7* có hãng đo "${h}": ${line.trim()}`);
  });
  for (const name of ["n7Methods", "n7BrandWords", "N7_CLUSTER_WORDS_MAX", "N7_HANG_MAX", "N7_HANG_WORDS_MAX", "N7_JUNK_MARKERS", "N7_YEAR_MIN", "N7_YEAR_MAX"]) {
    const at = src.search(new RegExp(`export (?:const|function) ${name}\\b`));
    if (at < 0 || at < a || at > b) out.push(`${name} không nằm trong phần N7*`);
  }
  return out;
}

describe("luật đọc nguồn (phần N7*)", () => {
  const src = read("../src/keywords.js");
  test("phần N7* của src/keywords.js có dấu mốc, không ghi cứng tên hãng; hằng số đúng luật", () => {
    assert.deepEqual(sourceProblems(src), []);
    assert.equal(kw.N7_CLUSTER_WORDS_MAX, 3);
    assert.equal(kw.N7_HANG_MAX, 2);
    assert.equal(kw.N7_HANG_WORDS_MAX, 4);
    assert.deepEqual([...kw.N7_JUNK_MARKERS], ["since", "est", "estd"]);
    assert.equal(kw.N7_YEAR_MIN, 1800);
    assert.equal(kw.N7_YEAR_MAX, 2099);
  });
  test("hãng của 30 mã đo: 25 cụm (≥ 4 chữ cái), so nguyên cụm + dạng viết liền", async () => {
    const { ALL_CODES } = await import("../test-ocr/chup-mat-do/nang-t1-do.mjs");
    assert.deepEqual(MEASURED, ALL_CODES);
    assert.equal(MEASURED_BRANDS.length, 25);
    assert.deepEqual(measuredBrandHits("// ví dụ Wonderfarm 330ml"), ["wonderfarm"]);
    assert.deepEqual(measuredBrandHits("const k = 'mocchaumilk';"), ["mocchaumilk"]);
    assert.deepEqual(measuredBrandHits("// Mộc Châu"), []);
  });
  test("mẫu sai: tên hãng ghi cứng / thiếu dấu mốc / export ngoài phần N7* → bắt được", () => {
    const inject = (line) => src.replace(END, `${line}\n${END}`);
    assert.ok(sourceProblems(inject(`const K = ["nam${"duong"}"];`)).length >= 1);
    assert.ok(sourceProblems(inject(`// Nam Dư${"ơng"} 500ml`)).length >= 1);
    assert.ok(sourceProblems(inject(`const K = "co${"op"}";`)).length >= 1);
    assert.ok(sourceProblems(inject(`const K = "vina${"milk"}";`)).length >= 1);
    assert.ok(sourceProblems(inject(`const K = "Wonder${"farm"}";`)).some((p) => p.includes("wonderfarm")));
    assert.ok(sourceProblems(inject(`const K = "chin${"su"}";`)).some((p) => p.includes("chinsu")));
    assert.ok(sourceProblems(inject(`// Gold ${"Coin"}`)).some((p) => p.includes("gold coin")));
    assert.equal(sourceProblems(src.replace(BEGIN, ""))[0], "không thấy đủ 2 dấu mốc của phần N7*");
    const moved = src.replace("export function n7BrandWords", "function n7BrandWords") + "\nexport function n7BrandWords() {}\n";
    assert.ok(sourceProblems(moved).some((p) => p.includes("n7BrandWords")));
    assert.deepEqual(sourceProblems(`${src}\nconst OUTSIDE = "Wonder${"farm"}";\n`), []);
  });
  test("phần N* (kwe-sua-3) và M* (kwe-sua-2) vẫn còn nguyên dấu mốc", () => {
    for (const m of ["// ==== kwe-sua-3: các cách N* (bắt đầu) ====", "// ==== kwe-sua-3: các cách N* (hết) ====",
      "// ==== kwe-sua-2: các cách M* (bắt đầu) ====", "// ==== kwe-sua-2: các cách M* (hết) ===="]) assert.ok(src.includes(m), m);
  });
});
