// Test src/keywords.js (đợt ocr-kwe-gg): bộ rút từ khóa cho trang "Tra Google".
// Luật: test-ocr/chup-mat-do/tra-google-luat.md (chốt trước). Chỉ chữ giả + danh mục thật, không mạng. Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import * as rx from "../public/ocr-thu/regex.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import { cleanQuery } from "../src/off-search.js";

import * as kw from "../src/keywords.js"; // import lỗi thì cả file test đỏ (không nuốt lỗi)

const catalogPath = fileURLToPath(new URL("../public/chup-mat-do/danh-muc-vn.json", import.meta.url));
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
const rIndex = buildRankIndex(t1, catalog.products);
const rows = (...texts) => texts.map((text) => ({ text, conf: 0.95 }));

describe("buildQuery", () => {
  test("chuẩn hóa như t1.normalizeText, bỏ trùng, giữ thứ tự", () => {
    assert.equal(kw.buildQuery(["Mì Khoai-Tây", "mi tôm", "  Đậu   nành "]), "mi khoai tay tom dau nanh");
    for (const s of ["Mì Khoai-Tây", "Đậu nành ĐẶC", "Coca-Cola™ 7UP", "  a\tb\nc ", "Sữa  tươi!!"]) {
      assert.equal(kw.normalize(s), t1.normalizeText(s));
    }
  });
  test("tối đa 8 từ (đếm sau chuẩn hóa)", () => {
    assert.equal(kw.QUERY_WORDS_MAX, 8);
    assert.equal(kw.buildQuery(["a1 b2 c3 d4 e5", "f6 g7-h8 i9 j10"]), "a1 b2 c3 d4 e5 f6 g7 h8");
    assert.equal(kw.buildQuery(["Coca-Cola", "vị nguyên bản", "chai 390ml lon"]).split(" ").length, 8);
    // từ trùng không tính vào 8
    assert.equal(kw.buildQuery(["x y x y z", "y z w"]), "x y z w");
  });
  test("rỗng / lạ → chuỗi rỗng, không ném", () => {
    assert.equal(kw.buildQuery([]), "");
    assert.equal(kw.buildQuery(["", "   ", "!!! ---"]), "");
    assert.equal(kw.buildQuery([null, undefined, 5, {}, ["mi"]]), "");
    assert.equal(kw.buildQuery(null), "");
    assert.equal(kw.buildQuery("mi tom"), "");
  });
});

describe("E1 regex", () => {
  test("dòng tên của extractRegex, cắt 8 từ", () => {
    // "hao hao" → buildQuery bỏ từ trùng → "hao" (đúng luật: bỏ trùng giữ lần đầu)
    assert.equal(kw.e1Regex(rx, "Hảo Hảo\nMì tôm chua cay\n75g"), "hao");
    assert.equal(kw.e1Regex(rx, "Omachi xốt bò\nMì tôm chua cay\n75g"), "omachi xot bo");
    assert.equal(kw.e1Regex(rx, "12\n123456 abcd\nMì tôm chua cay tôm hùm vị đặc biệt mới ngon lắm\nx"),
      "mi tom chua cay hum vi dac biet");
  });
  test("chữ rỗng / không phải chuỗi → rỗng", () => {
    assert.equal(kw.e1Regex(rx, ""), "");
    assert.equal(kw.e1Regex(rx, null), "");
    assert.equal(kw.e1Regex(rx, "12\n3456"), "");
  });
});

describe("E2 dict", () => {
  const dict = kw.buildBrandDict(["Omachi", "Coca-Cola", "TH", "7 Up", "Mộc Châu", "Mộc Châu Milk"],
    kw.catalogBrands([{ brand: "Pacific, Pacific Foods™" }, { brand: "Omachi; Masan" }, { brand: null }]));
  test("từ điển: chuẩn hóa, tách , ; ở danh mục, bỏ khóa < 3 ký tự, bỏ trùng, giữ thứ tự", () => {
    assert.deepEqual(dict.keys, ["omachi", "coca cola", "7 up", "moc chau", "moc chau milk", "pacific", "pacific foods", "masan"]);
  });
  test("khớp đúng theo ranh giới từ, hãng trước rồi dòng tên", () => {
    assert.deepEqual(kw.findBrand(dict, "OMACHI\nMì khoai tây"), { key: "omachi", score: 100, pos: 0 });
    assert.equal(kw.e2Dict(dict, "OMACHI\nMì khoai tây\nKhối lượng: 80g"), "omachi mi khoai tay");
    // "omachix" không khớp đúng; dài 6 nên xét mờ: chuỗi con "omachi" khoảng cách 0 → điểm 100, vị trí 1.000.000
    assert.deepEqual(kw.findBrand(dict, "omachix"), { key: "omachi", score: 100, pos: 1000000 });
  });
  test("khớp mờ: khóa ≥ 6 ký tự, điểm = 100 × (1 − d / dài) ≥ 88", () => {
    const hit = kw.findBrand(dict, "COCA-COLE vị nguyên bản");
    assert.equal(hit.key, "coca cola");
    assert.equal(hit.pos, 1000000);
    assert.ok(Math.abs(hit.score - 100 * (1 - 1 / 9)) < 1e-9);
    // 2 lỗi trên 9 ký tự → 77,8 < 88: không khớp
    assert.equal(kw.findBrand(kw.buildBrandDict(["Coca-Cola"]), "cuca cole"), null);
    // khóa ngắn (< 6) không khớp mờ
    assert.equal(kw.findBrand(kw.buildBrandDict(["Masan"]), "masam"), null);
    assert.equal(kw.levenshteinInfix("abc", "xxabcxx"), 0);
    assert.equal(kw.levenshteinInfix("coca cola", "uong coca cole di"), 1);
  });
  test("bằng điểm + vị trí → khóa dài hơn", () => {
    assert.equal(kw.findBrand(dict, "Sữa tươi Mộc Châu Milk").key, "moc chau milk");
    assert.equal(kw.e2Dict(dict, "Sữa tươi tiệt trùng\nMộc Châu Milk"), "moc chau milk sua tuoi tiet trung");
  });
  test("dòng tên kiểu extract_dict: 6 dòng đầu, bỏ dòng có ':' / số / cong ty / tnhh, nhiều chữ cái nhất", () => {
    assert.equal(kw.nameLine("Công ty TNHH ABC dài dài dài\nKL: 80 g\nSnack khoai\nVị bít tết đặc biệt\n1\n2\nDòng thứ bảy rất rất dài"),
      "vi bit tet dac biet");
    assert.equal(kw.nameLine("123\n456"), "123");
    assert.equal(kw.nameLine(""), "");
  });
  test("không có hãng → chỉ dòng tên; chữ rỗng → rỗng", () => {
    assert.equal(kw.e2Dict(dict, "Snack khoai tây\nvị tự nhiên"), "snack khoai tay");
    assert.equal(kw.e2Dict(dict, ""), "");
    assert.equal(kw.e2Dict(dict, null), "");
    assert.equal(kw.e2Dict(kw.buildBrandDict(), "abc"), "abc");
  });
  test("stripAccents trùng bản regex.mjs", () => {
    for (const s of ["Thành phần", "ĐẬU nành", "Cà phê sữa đá", "Ơ ư ẫ"]) assert.equal(kw.stripAccents(s), rx.stripAccents(s));
  });
});

describe("E4 nền (từ trong từ vựng T1, bỏ rác)", () => {
  test("giữ thứ tự xuất hiện, bỏ trùng, bỏ từ không trong từ vựng và cụm chung", () => {
    const q = kw.e4Simple(t1, rIndex, rows("OMACHI", "Mì khoai tây xyzqw", "Khối lượng tịnh 80g", "omachi mì"));
    assert.equal(q, "omachi mi khoai tay");
  });
  test("dòng độ tin thấp bị bỏ (như T1)", () => {
    assert.equal(kw.e4Simple(t1, rIndex, [{ text: "OMACHI", conf: 0.2 }, { text: "Mì khoai tây", conf: 0.9 }]), "mi khoai tay");
  });
  test("ca 8 từ: nhiều từ hơn thì cắt còn 8", () => {
    const q = kw.e4Simple(t1, rIndex, rows("Sữa tươi tiệt trùng không đường", "Mộc Châu Milk chocolate snack bánh"));
    assert.equal(q.split(" ").length, 8);
    // ghi cứng (vòng 2): "khong" là từ nhiễu của T1; "chocolate snack banh" bị cắt vì đã đủ 8 từ
    assert.equal(q, "sua tuoi tiet trung duong moc chau milk");
  });
  test("ngưỡng idf + danh sách rác thêm", () => {
    assert.equal(kw.IDF_MIN, 2.5);
    assert.ok(kw.JUNK_EXTRA.includes("ingredients") && kw.JUNK_EXTRA.includes("barcode"));
    const mini = buildRankIndex(t1, [
      { code: "1", text: "omachi ingredients" }, { code: "2", text: "kokomi barcode" }, { code: "3", text: "vifon" },
    ]);
    // danh mục 3 sp: idf mỗi từ ≈ 0,98 < 2,5 → mặc định cắt hết
    assert.equal(kw.e4Simple(t1, mini, rows("omachi ingredients kokomi")), "");
    // hạ ngưỡng (chỉ để test): rác thêm vẫn bị bỏ
    assert.equal(kw.e4Simple(t1, mini, rows("omachi ingredients kokomi barcode vifon"), { idfMin: 0 }), "omachi kokomi vifon");
  });
  test("rỗng / lạ → rỗng", () => {
    assert.equal(kw.e4Simple(t1, rIndex, []), "");
    assert.equal(kw.e4Simple(t1, rIndex, null), "");
    assert.equal(kw.e4Simple(t1, rIndex, rows("12345", "!!!")), "");
  });
});

describe("E5 cleanQuery", () => {
  test("câu 1 + câu 2 của cleanQuery nối lại, bỏ trùng, ≤ 8 từ", () => {
    const r = rows("OMACHI", "Mì khoai tây xốt bò hầm", "Khối lượng tịnh 80g");
    // ghi cứng (vòng 2), không so hàm với chính cài đặt
    assert.equal(kw.e5Clean(rIndex, r), "khoai tay xot omachi");
    // cùng chuỗi với cleanQuery của off-search.js (câu 1 + câu 2) qua buildQuery
    assert.equal(kw.buildQuery(cleanQuery(r.map((x) => x.text), { idf: rIndex.index.idf })), "khoai tay xot omachi");
  });
  test("rỗng / lạ → rỗng", () => {
    assert.equal(kw.e5Clean(rIndex, []), "");
    assert.equal(kw.e5Clean(rIndex, null), "");
  });
});

describe("E6 (LỆCH LUẬT 1, L2): E4, rỗng thì E1", () => {
  test("E4 có từ → đúng truy vấn E4", () => {
    const r = rows("OMACHI", "Mì khoai tây xyzqw", "Khối lượng tịnh 80g", "omachi mì");
    assert.equal(kw.e6(t1, rIndex, rx, r), "omachi mi khoai tay");
  });
  test("E4 rỗng → truy vấn E1 (dòng tên của regex)", () => {
    // không từ nào trong từ vựng danh mục → E4 rỗng; E1 lấy dòng tên
    const r = rows("Zzqxw Vvkpt", "123 456");
    assert.equal(kw.e4Simple(t1, rIndex, r), "");
    assert.equal(kw.e1Regex(rx, kw.ocrText(r)), "zzqxw vvkpt");
    assert.equal(kw.e6(t1, rIndex, rx, r), "zzqxw vvkpt");
  });
  test("cả hai rỗng / lạ → rỗng", () => {
    assert.equal(kw.e6(t1, rIndex, rx, rows("12345", "!!!")), "");
    assert.equal(kw.e6(t1, rIndex, rx, []), "");
    assert.equal(kw.e6(t1, rIndex, rx, null), "");
  });
});

describe("mã nguồn keywords.js", () => {
  test("regex bỏ dấu viết bằng \\u0300-\\u036f, không có ký tự dấu kết hợp ẩn trong file", () => {
    const src = fs.readFileSync(fileURLToPath(new URL("../src/keywords.js", import.meta.url)), "utf8");
    assert.ok(!/[̀-ͯ]/.test(src), "src/keywords.js có ký tự dấu kết hợp (U+0300–U+036F) viết thẳng");
    assert.ok(src.includes("[\\u0300-\\u036f]"), "thiếu regex [\\u0300-\\u036f]");
  });
});

describe("chữ OCR từ dòng", () => {
  test("ocrText nối text các dòng bằng xuống dòng, bỏ phần tử lạ", () => {
    assert.equal(kw.ocrText(rows("a", "b c")), "a\nb c");
    assert.equal(kw.ocrText([{ text: "a" }, null, { text: 3 }, "x"]), "a\nx");
    assert.equal(kw.ocrText(null), "");
  });
});
