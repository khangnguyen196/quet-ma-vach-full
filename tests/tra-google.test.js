// Test trang "Tra Google" (đợt ocr-kwe-gg vòng 2 lượt B): phần thuần src/tra-google.js + các hàm render của
// src/render.js + luật đọc nguồn (không có khóa / tên SerpApi trong app). fetch giả (Response của node), không mạng.
// Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import * as t1 from "../public/chup-mat-do/t1.mjs";
import { buildRankIndex } from "../src/front-rank.js";
import * as kw from "../src/keywords.js";

// import động + catch: chưa có module / hàm thì từng test đỏ riêng (thử đỏ / xanh), không phải lỗi cả file
const tg = await import("../src/tra-google.js").catch(() => ({}));
const render = await import("../src/render.js");

const catalogPath = fileURLToPath(new URL("../public/chup-mat-do/danh-muc-vn.json", import.meta.url));
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
const rIndex = buildRankIndex(t1, catalog.products);

const BASE = "https://may-chu.example.test";
const TOKEN = "token-gia-cho-test";

/**
 * Đọc hằng số nguyên "NAME = <số>" (đầu dòng, sau số chỉ có dấu cách / tab rồi chú thích # hoặc hết dòng, trên CÙNG
 * dòng) trong mã Python; không có → ném.
 */
function readPyInt(py, name) {
  const m = py.match(new RegExp(`^${name} = (\\d+)[ \\t]*(#|$)`, "m"));
  assert.ok(m, `không tìm thấy dòng "${name} = <số nguyên>" trong server/tra_google.py`);
  return Number(m[1]);
}

/** fetch giả: ghi lại lời gọi, trả Response dựng từ (status, body, headers) hoặc ném lỗi. */
function fakeFetch(reply) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    const r = typeof reply === "function" ? await reply(url, init) : reply;
    if (r instanceof Error) throw r;
    const body = typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? {});
    return new Response(body, { status: r.status ?? 200, headers: { "Content-Type": "application/json", ...(r.headers || {}) } });
  };
  f.calls = calls;
  return f;
}

const ITEM = (i, extra = {}) => ({
  tieu_de: `Tiêu đề ${i}`, link: `https://vi.example.com/sp/${i}`, mo_ta: `Mô tả ${i}`,
  anh_nho: `https://encrypted-tbn${i}.gstatic.com/images?q=${i}`, nguon: `Nguồn ${i}`, ...extra,
});

describe("googleUrl + traGoogleUrl", () => {
  test("googleUrl mã hóa & # ? + dấu tiếng Việt và khoảng trắng", () => {
    assert.equal(tg.googleUrl("mì hảo hảo"), "https://www.google.com/search?q=m%C3%AC%20h%E1%BA%A3o%20h%E1%BA%A3o");
    assert.equal(tg.googleUrl("a&b#c?d=e"), "https://www.google.com/search?q=a%26b%23c%3Fd%3De");
    assert.equal(tg.googleUrl("1+1 /x"), "https://www.google.com/search?q=1%2B1%20%2Fx");
    const u = new URL(tg.googleUrl("bánh & kẹo #1?"));
    assert.equal(u.hostname, "www.google.com");
    assert.equal(u.searchParams.get("q"), "bánh & kẹo #1?");
    assert.deepEqual([...u.searchParams.keys()], ["q"]);
  });
  test("traGoogleUrl: cùng gốc máy chủ OCR, đường /tra-google; địa chỉ sai → rỗng", () => {
    assert.equal(tg.traGoogleUrl(BASE), BASE + "/tra-google");
    assert.equal(tg.traGoogleUrl(BASE + "/"), BASE + "/tra-google");
    assert.equal(tg.traGoogleUrl("http://127.0.0.1:8765"), "http://127.0.0.1:8765/tra-google");
    for (const bad of ["", "   ", null, undefined, 5, "ftp://x.example", "khong-phai-url", "javascript:alert(1)"]) {
      assert.equal(tg.traGoogleUrl(bad), "", String(bad));
    }
  });
});

describe("cleanUserQuery (ô truy vấn người dùng sửa)", () => {
  test("cắt khoảng trắng 2 đầu, gộp khoảng trắng, giữ dấu, không ép 8 từ, tối đa 200 ký tự", () => {
    assert.equal(tg.USER_QUERY_MAX, 200);
    assert.equal(tg.cleanUserQuery("  Mì   Hảo\tHảo  "), "Mì Hảo Hảo");
    const many = "a b c d e f g h i j k l";
    assert.equal(tg.cleanUserQuery(many), many);
    assert.equal(tg.cleanUserQuery("x".repeat(250)).length, 200);
    assert.equal(tg.cleanUserQuery("   "), "");
    assert.equal(tg.cleanUserQuery(null), "");
    assert.equal(tg.cleanUserQuery(42), "");
  });
  // đợt tra-gg-sau P2: chữ có dấu dạng tách rời (NFD, vd gõ từ macOS / dán từ trang khác) → dạng chuẩn NFC trước khi
  // gửi, để máy chủ không coi là câu khác (2 khóa bộ nhớ đệm, 2 lượt tra)
  const NFC_WORDS = ["Phở bò", "Bánh quế", "Bột ngọt ộ", "Sữa chua"];
  test("NFD → NFC (cùng chuỗi với bản NFC)", () => {
    for (const w of NFC_WORDS) {
      const nfc = w.normalize("NFC");
      const nfd = w.normalize("NFD");
      assert.notEqual(nfd, nfc, w);
      assert.equal(tg.cleanUserQuery(nfd), nfc, w);
      assert.equal(tg.cleanUserQuery(`  ${nfd}  `), nfc, w);
    }
  });
  test("đếm 200 ký tự SAU NFC: câu NFD dài hơn 200 code unit nhưng NFC ≤ 200 không bị cắt", () => {
    const nfc = "ộ".repeat(200).normalize("NFC");
    const nfd = nfc.normalize("NFD");
    assert.equal(nfc.length, 200);
    assert.ok(nfd.length > 200, String(nfd.length));
    assert.equal(tg.cleanUserQuery(nfd), nfc);
    const mixed = ("Phở bò ".repeat(30)).normalize("NFD"); // NFC 210 ký tự → cắt còn 200 (rồi bỏ khoảng trắng cuối)
    const want = ("Phở bò ".repeat(30)).normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 200).trim();
    assert.equal(tg.cleanUserQuery(mixed), want);
  });
});

describe("cleanItems (lọc lại kết quả máy chủ)", () => {
  test("đổi tên trường, giữ thứ tự, tối đa 10", () => {
    const out = tg.cleanItems(Array.from({ length: 13 }, (_, i) => ITEM(i)));
    assert.equal(out.length, 10);
    assert.deepEqual(out[0], {
      title: "Tiêu đề 0", link: "https://vi.example.com/sp/0", snippet: "Mô tả 0",
      thumb: "https://encrypted-tbn0.gstatic.com/images?q=0", source: "Nguồn 0", display: "vi.example.com › sp › 0",
    });
    assert.equal(out[9].title, "Tiêu đề 9");
  });
  test("bỏ mục có link không phải http(s) (javascript:, data:, tương đối, rỗng) hoặc không phải object", () => {
    const out = tg.cleanItems([
      ITEM(0, { link: "javascript:alert(1)" }), ITEM(1, { link: "JaVaScRiPt:alert(1)" }), ITEM(2, { link: "data:text/html,x" }),
      ITEM(3, { link: "/duong-dan" }), ITEM(4, { link: "" }), ITEM(5, { link: 7 }), null, "x", 3,
      ITEM(6, { link: "http://ok.example.com/a b" }), ITEM(7, { link: "http://ok.example.com/a" }),
    ]);
    assert.deepEqual(out.map((x) => x.link), ["http://ok.example.com/a"]);
  });
  test("link có ký tự \"\\\" bị bỏ (như _http_url của máy chủ, vòng 3)", () => {
    const out = tg.cleanItems([ITEM(0, { link: "https://evil.example\\.gstatic.com/a" }), ITEM(1, { link: "https://ok.example.com\\a" }),
      ITEM(2)]);
    assert.deepEqual(out.map((x) => x.link), ["https://vi.example.com/sp/2"]);
  });
  // Vòng 3 (ảnh nhỏ hướng (b)): app nhận thêm https://serpapi.com/searches/… như máy chủ (server/tra_google.py
  // clean_thumb), cùng bộ ca với test máy chủ test_anh_nho_serpapi_chi_duong_searches.
  test("ảnh nhỏ: https serpapi.com + đường /searches/, https *.gstatic.com (so tên máy) hoặc data:image ≤ 8 KB; còn lại rỗng", () => {
    const thumbs = [
      ["https://encrypted-tbn0.gstatic.com/images?q=1", true],
      ["https://serpapi.com/searches/x/images/y.jpeg", true],
      ["https://serpapi.com/searches/abc123/images/0.jpeg", true],
      ["https://SERPAPI.com/searches/a/images/2.png", true],
      ["https://serpapi.com/search.json", false],
      ["https://serpapi.com/search.json?api_key=x", false],
      ["https://serpapi.com/", false],
      ["https://serpapi.com", false],
      ["https://www.serpapi.com/searches/x/images/y.jpeg", false],
      ["http://serpapi.com/searches/x/images/y.jpeg", false],
      ["https://serpapi.com.evil/searches/x/images/y.jpeg", false],
      ["https://serpapi.com.evil.example/searches/x/images/y.jpeg", false],
      ["https://serpapi.com/searchesx/y.jpeg", false],
      ["https://serpapi.com/searches", false],
      ["https://serpapi.com/searches/../search.json", false],
      ["https://serpapi.com/searches/%2e%2e/search.json", false],
      ["https://serpapi.com/x/searches/y.jpeg", false],
      ["https://evil.example\\.gstatic.com/a", false],
      ["https://serpapi.com/x.jpg", false],
      ["http://serpapi.com/x.jpg", false],
      ["https://serpapi.com.evil.example/x.jpg", false],
      ["https://evilgstatic.com/x.jpg", false],
      ["https://gstatic.com.evil.example/x.jpg", false],
      ["https://evil.example/serpapi.com/x.jpg", false],
      ["https://evil.example/?u=.gstatic.com", false],
      ["javascript:alert(1)", false],
      ["data:image/png;base64,iVBORw0KGgo=", true],
      ["data:image/png;base64," + "A".repeat(9000), false],
      ["data:text/html;base64,PHNjcmlwdD4=", false],
      ["data:image/svg+xml;base64,PHN2Zz4=", false],
      [5, false],
    ];
    for (const [t, ok] of thumbs) {
      const [x] = tg.cleanItems([ITEM(0, { anh_nho: t })]);
      assert.equal(x.thumb, ok ? t : "", String(t).slice(0, 60));
    }
  });
  test("chuỗi cắt dài, không phải chuỗi → rỗng; nguồn trống → tên miền (bỏ www.)", () => {
    const [x] = tg.cleanItems([ITEM(0, { tieu_de: "t".repeat(500), mo_ta: "m".repeat(2000), nguon: "", link: "https://www.vd.example/a?b=1" })]);
    assert.equal(x.title.length, 300);
    assert.equal(x.snippet.length, 1000);
    assert.equal(x.source, "vd.example");
    const [y] = tg.cleanItems([ITEM(0, { tieu_de: null, mo_ta: { a: 1 }, nguon: 9 })]);
    assert.equal(y.title, "");
    assert.equal(y.snippet, "");
    assert.equal(y.source, "vi.example.com");
  });
  test("đầu vào lạ → mảng rỗng", () => {
    for (const v of [null, undefined, "x", 5, {}]) assert.deepEqual(tg.cleanItems(v), []);
  });
});

// Đợt kwe-chu-to vòng 2: app đổi từ E4 sang K2 (3 dòng chữ to nhất, giữ dấu + số đo; chọn theo luật L7 của
// test-ocr/chup-mat-do/kwe-chu-to-luat.md, PLAN.md mục đợt kwe-chu-to).
// Đợt kwe-sua-2 vòng 2: app đổi từ K2 sang M5 (luật L5 của test-ocr/chup-mat-do/kwe-sua-2-luat.md, --do chọn M5).
// Các đầu vào cũ dưới đây không có chữ rác bao bì / logo nên M5 ra ĐÚNG câu K2 (test giữ phép so K2, thêm phép so M5).
// Đợt kwe-sua-3 vòng 2: app đổi từ M5 sang N6 (lệch luật 1 của test-ocr/chup-mat-do/kwe-sua-3-luat.md, --do 1 lần chọn
// N6). Test M5 cũ giữ bằng tham số method "M5"; câu mặc định so với nMethods(...).N6.
// Đợt kwe-sua-4 vòng 4: KEYWORD_METHOD = N7b; KHÔNG truyền brandKeys (hoặc null: hang.json lỗi) thì N7b = N6 nên các
// test mặc định dưới đây giữ nguyên câu N6. Câu N7b có danh sách hãng: describe "pickKeywords N7b + hang.json" phía sau.
describe("pickKeywords (KEYWORD_METHOD = N7b, không có brandKeys → câu N6 của src/keywords.js; M5 qua tham số method)", () => {
  const items = [
    { text: "OMACHI", poly: [[10, 10], [410, 10], [410, 50], [10, 50]], score: 0.99 },
    { text: "Mì khoai tây xyzqw", poly: [[10, 70], [410, 70], [410, 110], [10, 110]], score: 0.98 },
    { text: "Khối lượng tịnh 80g", poly: [[10, 130], [410, 130], [410, 170], [10, 170]], score: 0.97 },
  ];
  const rowsOf = (it) => t1.rowLineInfo(t1.ocrItems([{ items: it }]));
  const m5 = (it) => kw.mMethods(t1, rIndex, kw.geoRows(it)).M5;
  const n6 = (it) => kw.nMethods(t1, rIndex, kw.geoRows(it)).N6;
  const fixture = (name) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
  test("hằng KEYWORD_METHOD = N7b (đợt kwe-sua-4 vòng 4; trước N6 (kwe-sua-3), M5)", () => {
    assert.equal(tg.KEYWORD_METHOD, "N7b");
  });
  test("3 ca thật (fixture): pickKeywords(…, \"M5\") ra đúng câu M5 (khác K2 ở Chorokwon / Co.op)", () => {
    const want = {
      "kwe-vifon.json": ["VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g", "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g"],
      "kwe-chorokwon.json": ["CHO LOC WON TEA", "RON TEA KOREA WON LOC CLOSE"],
      "kwe-coop.json": ["COOP Select Mui Bin Tinh IODIZES REFINED SEA", "Select Mui Bin Tinh COOP"],
    };
    for (const [file, [qM5, qK2]] of Object.entries(want)) {
      const it = fixture(file).items;
      const k = tg.pickKeywords(t1, rIndex, it, "M5");
      assert.equal(k.query, qM5, file);
      assert.equal(k.query, m5(it), file);
      assert.deepEqual(k.words, qM5.split(" "), file);
      assert.equal(k.text, tg.pickKeywords(t1, rIndex, it, "K2").text, file);
      // mẫu sai: còn dùng K2 (đường cũ) thì ra câu khác ở Chorokwon / Co.op
      assert.equal(tg.pickKeywords(t1, rIndex, it, "K2").query, qK2, file);
    }
  });
  test("ca thật (fixture): pickKeywords mặc định ra đúng câu N6, Vinamilk A / B có 'Vinamilk'", () => {
    const vin = fixture("kwe3-vinamilk.json").items;
    const cases = {
      vifon: [fixture("kwe-vifon.json").items, "VIFON Shiitake Mushroom Cháo Đông Cô Instant 70g"],
      chorokwon: [fixture("kwe-chorokwon.json").items, "CHO LOC WON TEA"],
      chorokwonPhone: [fixture("kwe3-chorokwon-phone-dung-tay.json").items, "CHO LOC WON TEA"],
      coop: [fixture("kwe-coop.json").items, "COOP Select Mui Bin Tinh IODIZES REFINED SEA"],
      coopPhone: [fixture("kwe3-coop-phone-dung-tay.json").items, "COOP Select Mui Bin Tinh Sãy IODIZES REFINED"],
      vinamilkA: [vin.A, "SUSU Vinamilk Viet Quát Chuói Tao Bao 80ml"],
      vinamilkB: [vin.B, "SUSU Vinamilk Viet Quát Chuói Tao Bao 80ml"],
    };
    for (const [name, [it, want]] of Object.entries(cases)) {
      const k = tg.pickKeywords(t1, rIndex, it);
      assert.equal(k.query, want, name);
      assert.equal(k.query, n6(it), name);
      assert.deepEqual(k.words, want.split(" "), name);
      assert.equal(k.text, tg.pickKeywords(t1, rIndex, it, "M5").text, name);
    }
    for (const it of [vin.A, vin.B]) assert.ok(kw.normalize(tg.pickKeywords(t1, rIndex, it).query).split(" ").includes("vinamilk"));
    // mẫu sai: còn dùng M5 thì Vinamilk mất tên hãng, Co.op điện thoại mất COOP (test bắt được)
    for (const it of [vin.A, vin.B]) assert.ok(!kw.normalize(tg.pickKeywords(t1, rIndex, it, "M5").query).split(" ").includes("vinamilk"));
    assert.notEqual(tg.pickKeywords(t1, rIndex, cases.coopPhone[0], "M5").query, cases.coopPhone[1]);
  });
  test("tham số thứ 5 { products } chuyển cho nMethods (N5 dùng danh mục; không có → N5 = N3)", () => {
    const vin = fixture("kwe3-vinamilk.json").items.A;
    const geo = kw.geoRows(vin);
    assert.equal(tg.pickKeywords(t1, rIndex, vin, "N5", { products: catalog.products }).query, kw.nMethods(t1, rIndex, geo, { products: catalog.products }).N5);
    assert.ok(tg.pickKeywords(t1, rIndex, vin, "N5", { products: catalog.products }).query.startsWith("Vinamilk "));
    assert.equal(tg.pickKeywords(t1, rIndex, vin, "N5").query, kw.nMethods(t1, rIndex, geo).N3);
    // N6 không dùng danh mục: có / không truyền ra cùng câu
    assert.equal(tg.pickKeywords(t1, rIndex, vin, "N6", { products: catalog.products }).query, tg.pickKeywords(t1, rIndex, vin).query);
  });
  test("chữ OCR theo hàng + từ khóa + câu tra = nMethods(...).N6; M5 = kMethods(...).K2 = mMethods(...).M5", () => {
    const k = tg.pickKeywords(t1, rIndex, items);
    assert.equal(k.query, n6(items));
    assert.equal(tg.pickKeywords(t1, rIndex, items, "M5").query, m5(items));
    assert.equal(m5(items), kw.kMethods(t1, rIndex, rowsOf(items)).K2);
    assert.equal(k.query, "OMACHI Mì khoai tây xyzqw 80g");
    assert.deepEqual(k.words, ["OMACHI", "Mì", "khoai", "tây", "xyzqw", "80g"]);
    assert.equal(k.text, "OMACHI\nMì khoai tây xyzqw\nKhối lượng tịnh 80g");
  });
  test("ca Vifon (fixture dựng tay, items dạng máy chủ): câu giữ dấu, có 70g, ≤ 8 từ", () => {
    const vifon = JSON.parse(fs.readFileSync(fileURLToPath(new URL("./fixtures/kwe-vifon.json", import.meta.url)), "utf8"));
    const k = tg.pickKeywords(t1, rIndex, vifon.items);
    assert.equal(k.query, n6(vifon.items));
    assert.equal(tg.pickKeywords(t1, rIndex, vifon.items, "M5").query, m5(vifon.items));
    assert.equal(k.query, kw.kMethods(t1, rIndex, rowsOf(vifon.items)).K2);
    assert.ok(k.words.includes("70g"), k.query);
    assert.ok(k.words.includes("Cháo") && k.words.includes("Đông"), k.query);
    assert.ok(kw.normalize(k.query).split(" ").length <= 8, k.query);
    assert.deepEqual(k.words, k.query.split(" "));
  });
  test("mẫu sai: pickKeywords trả câu E4 thì test đỏ (test bắt được)", () => {
    const e4 = (it) => kw.e4Simple(t1, rIndex, rowsOf(it));
    assert.notEqual(e4(items), kw.kMethods(t1, rIndex, rowsOf(items)).K2);
    const vifon = JSON.parse(fs.readFileSync(fileURLToPath(new URL("./fixtures/kwe-vifon.json", import.meta.url)), "utf8"));
    assert.ok(!e4(vifon.items).split(" ").includes("70g"));
  });
  test("chữ ngoài từ vựng vẫn vào câu (K2 không đòi từ vựng); rỗng / lạ → câu rỗng, words rỗng, không ném", () => {
    const one = [{ text: "Zzqxw", poly: [[0, 0], [9, 0], [9, 9], [0, 9]], score: 0.9 }];
    const k = tg.pickKeywords(t1, rIndex, one);
    assert.equal(k.query, n6(one));
    assert.equal(tg.pickKeywords(t1, rIndex, one, "M5").query, m5(one));
    assert.equal(k.query, kw.kMethods(t1, rIndex, rowsOf(one)).K2);
    assert.deepEqual([k.query, k.words, k.text], ["Zzqxw", ["Zzqxw"], "Zzqxw"]);
    for (const v of [[], null, "x", [null, { text: 5 }]]) {
      const e = tg.pickKeywords(t1, rIndex, v);
      assert.deepEqual([e.query, e.words, e.text], ["", [], ""]);
    }
  });
  // Lý do: K2 không đòi từ có trong từ vựng danh mục, nên ảnh đọc được chữ (kể cả chữ rác / hàng ngoại tên lạ)
  // đều ra câu tra và main.js tự gọi /tra-google; "Không rút được từ khóa" chỉ còn khi câu K2 rỗng. E4 cũ trả ""
  // với đúng đầu vào này (ca trước kia bị chặn). Hành vi CỐ Ý: đổi hành vi này cần chủ dự án quyết
  // (PLAN.md đợt kwe-chu-to vòng 3).
  describe("cố ý (đợt kwe-chu-to): chữ ngoài từ vựng danh mục vẫn ra câu tra khác rỗng → app tự tra Google", () => {
    const strange = [
      { text: "Hens Whozy", poly: [[10, 10], [410, 10], [410, 60], [10, 60]], score: 0.95 },
      { text: "Qwzrt Plomb", poly: [[10, 80], [410, 80], [410, 120], [10, 120]], score: 0.93 },
      { text: "Grubnik Vazzle", poly: [[10, 140], [300, 140], [300, 170], [10, 170]], score: 0.9 },
    ];
    const idf = rIndex.index.idf;
    const vocabWords = (it) => it.flatMap((x) => kw.normalize(x.text).split(" ")).filter((w) => idf.has(w));
    /** Phép so của test: câu khác rỗng và đúng K2 (= M5 = N6 với đầu vào này). */
    const check = (pick) => {
      const k = pick(strange);
      assert.notEqual(k.query, "");
      assert.equal(k.query, n6(strange));
      assert.equal(k.query, m5(strange));
      assert.equal(k.query, kw.kMethods(t1, rIndex, rowsOf(strange)).K2);
    };
    test("đầu vào: không từ nào có trong từ vựng T1; E4 ra câu rỗng", () => {
      assert.deepEqual(vocabWords(strange), []);
      assert.equal(kw.e4Simple(t1, rIndex, rowsOf(strange)), "");
    });
    test("pickKeywords: câu khác rỗng, = kMethods(...).K2", () => {
      check((it) => tg.pickKeywords(t1, rIndex, it));
    });
    test("mẫu sai: hàm chỉ trả câu khi có ≥ 1 từ trong từ vựng thì phép so đỏ (test bắt được)", () => {
      const gated = (it) => {
        const k = tg.pickKeywords(t1, rIndex, it);
        return vocabWords(it).length > 0 ? k : { ...k, query: "", words: [] };
      };
      assert.throws(() => check(gated), assert.AssertionError);
    });
  });
});

// ---- Đợt kwe-sua-4 vòng 4: nạp lười public/chup-mat-do/hang.json + pickKeywords N7b ----
// --do (1 lần, commit 924889a) chọn N7b theo luật chốt trước test-ocr/chup-mat-do/kwe-sua-4-luat.md (iv). App nạp
// hang.json lười ở màn Tra Google (main.js loadGoogleBrands); lỗi / hết giờ → brandKeys null → N7b = N6.
const readJson = (rel) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));
const HANG = readJson("../public/chup-mat-do/hang.json");
const HANG_KEYS = HANG.keys;

describe("hangUrl + parseBrandKeys + loadBrandKeys (hang.json, kwe-sua-4 vòng 4)", () => {
  const PATH = "chup-mat-do/hang.json";
  test("hangUrl: tính theo trang (bản build base \"./\"), có đường con; không có / sai base → đường tương đối", () => {
    assert.equal(tg.hangUrl("https://x.github.io/quet-ma-vach-full/"), `https://x.github.io/quet-ma-vach-full/${PATH}`);
    assert.equal(tg.hangUrl("https://x.github.io/quet-ma-vach-full/index.html?a=1#b"), `https://x.github.io/quet-ma-vach-full/${PATH}`);
    assert.equal(tg.hangUrl("https://x.example/a/b/c/"), `https://x.example/a/b/c/${PATH}`);
    assert.equal(tg.hangUrl("http://localhost:4173/"), `http://localhost:4173/${PATH}`);
    for (const bad of [undefined, null, "", 5, "khong-phai-url"]) assert.equal(tg.hangUrl(bad), `./${PATH}`, String(bad));
  });

  test("parseBrandKeys: hang.json thật → đúng mảng keys (1.703 khóa), trả bản sao", () => {
    const keys = tg.parseBrandKeys(HANG);
    assert.equal(keys.length, 1703);
    assert.deepEqual(keys, HANG_KEYS);
    assert.notEqual(keys, HANG_KEYS);
    assert.deepEqual(tg.parseBrandKeys({ keys: ["abc", "zeta9", "a".repeat(64)] }), ["abc", "zeta9", "a".repeat(64)]);
  });
  test("parseBrandKeys: sai dạng → null (không phải object, thiếu keys, keys không phải mảng, mảng rỗng)", () => {
    for (const v of [null, undefined, "x", 5, ["abc"], {}, { keys: "abc" }, { keys: { a: 1 } }, { keys: null }, { keys: [] }]) {
      assert.equal(tg.parseBrandKeys(v), null, JSON.stringify(v));
    }
  });
  test("parseBrandKeys: MỘT khóa sai là cả file bị bỏ (null, app dùng N6), không bỏ riêng mục sai", () => {
    for (const bad of ["Acme", "dương", "ab", "a".repeat(65), "acme foods", "acme-foods", "", 5, null, { k: 1 }]) {
      assert.equal(tg.parseBrandKeys({ keys: ["abc", bad, "zeta"] }), null, JSON.stringify(bad));
    }
  });
  test("parseBrandKeys: tối đa 5.000 khóa (5.001 → null)", () => {
    const many = (n) => Array.from({ length: n }, (_, i) => `key${i}`);
    assert.equal(tg.BRAND_KEYS_MAX, 5000);
    assert.equal(tg.parseBrandKeys({ keys: many(5000) }).length, 5000);
    assert.equal(tg.parseBrandKeys({ keys: many(5001) }), null);
  });

  const URL_HANG = `https://x.github.io/app/${PATH}`;
  test("loadBrandKeys: 200 đúng dạng → khóa; gọi fetch đúng 1 lần, đúng url", async () => {
    const fetch = fakeFetch({ body: HANG });
    const keys = await tg.loadBrandKeys({ url: URL_HANG, fetch });
    assert.deepEqual(keys, HANG_KEYS);
    assert.equal(fetch.calls.length, 1);
    assert.equal(fetch.calls[0].url, URL_HANG);
    assert.ok(fetch.calls[0].init?.signal, "có signal để hết giờ / hủy");
  });
  test("loadBrandKeys: 404 / 500 / fetch ném / JSON hỏng / sai dạng → null, không ném", async () => {
    for (const reply of [
      { status: 404, body: { detail: "x" } }, { status: 500, body: HANG }, { status: 203, body: HANG },
      new TypeError("Failed to fetch"), { body: "{khong-phai-json" }, { body: { keys: "abc" } }, { body: { keys: ["Acme"] } },
    ]) {
      const fetch = fakeFetch(reply);
      await assert.doesNotReject(async () => {
        assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch }), null, String(reply?.status ?? reply));
      });
      assert.equal(fetch.calls.length, 1);
    }
  });
  test("loadBrandKeys: hết giờ (fetch treo, kể cả fetch bỏ qua signal; đọc thân treo) → null", async () => {
    assert.equal(tg.HANG_TIMEOUT_MS, 7000);
    const hang = (url, init) => new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: fakeFetch(hang), timeoutMs: 30 }), null);
    const deaf = () => new Promise(() => {}); // không bao giờ trả, không nghe signal
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: deaf, timeoutMs: 30 }), null);
    const slowBody = async () => ({ status: 200, json: () => new Promise(() => {}) });
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: slowBody, timeoutMs: 30 }), null);
  });
  test("loadBrandKeys: signal hủy (trước / giữa chừng) → null; thiếu url / fetch không phải hàm → null, không gọi mạng", async () => {
    const pre = new AbortController();
    pre.abort();
    const f0 = fakeFetch({ body: HANG });
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: f0, signal: pre.signal }), null);
    assert.equal(f0.calls.length, 0);
    const ctrl = new AbortController();
    const deaf = () => new Promise(() => {});
    const p = tg.loadBrandKeys({ url: URL_HANG, fetch: deaf, signal: ctrl.signal, timeoutMs: 60000 });
    ctrl.abort();
    assert.equal(await p, null);
    const f1 = fakeFetch({ body: HANG });
    for (const url of [undefined, "", 5]) assert.equal(await tg.loadBrandKeys({ url, fetch: f1 }), null);
    assert.equal(f1.calls.length, 0);
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: null }), null);
    assert.equal(await tg.loadBrandKeys({ url: URL_HANG, fetch: () => { throw new Error("x"); } }), null);
    assert.equal(await tg.loadBrandKeys(), null);
  });
});

describe("pickKeywords N7b + hang.json (5 ca thật, câu của --do kwe-sua-4)", () => {
  const items = (name) => readJson(`./fixtures/${name}`).items;
  const n6 = (it) => kw.nMethods(t1, rIndex, kw.geoRows(it)).N6;
  /** [fixture, câu N7b của --do (PLAN.md kwe-sua-4 vòng 3), câu N6 (không có hãng)] */
  const REAL = {
    namduong: ["kwe4-namduong-phone-dung-tay.json", "NamDuong DÂM DÃC SAT OSUNG 500ml", "DÂM DÃC SAT OSUNG 500ml"],
    coop: ["kwe3-coop-phone-dung-tay.json", "COOP Select IODIZES REFINED SEA SALT", "COOP Select Mui Bin Tinh Sãy IODIZES REFINED"],
    vinamilk1l: ["kwe4-vinamilk-1l-phone-dung-tay.json", "Vinamilk SÜA TUOI DUONG TIÉT TRUNG 1l", "EST SÜA TUOI Vinamilk DUONG TIÉT TRUNG 1l"],
    vinamilkHop: ["kwe4-vinamilk-hop-cu-phone-dung-tay.json", "VINAMILK Tuoi Sña KHÓNG", "VINAMILK Tuoi Sña KHÓNG"],
    chorokwon: ["kwe3-chorokwon-phone-dung-tay.json", "CHO LOC WON TEA", "CHO LOC WON TEA"],
  };
  test("mặc định + { brandKeys: hang.json } → đúng câu N7b của --do (= n7Methods(...).N7b)", () => {
    for (const [name, [file, want]] of Object.entries(REAL)) {
      const it = items(file);
      for (const method of [undefined, tg.KEYWORD_METHOD, "N7b"]) {
        const k = tg.pickKeywords(t1, rIndex, it, method, { brandKeys: HANG_KEYS });
        assert.equal(k.query, want, `${name} ${method}`);
        assert.deepEqual(k.words, want.split(" "), name);
        assert.equal(k.text, tg.pickKeywords(t1, rIndex, it, "M5").text, name);
      }
      assert.equal(want, kw.n7Methods(t1, rIndex, kw.geoRows(it), { brandKeys: HANG_KEYS }).N7b, name);
    }
  });
  test("không có brandKeys / brandKeys null (hang.json lỗi) → câu N6 cũ", () => {
    for (const [name, [file, , wantN6]] of Object.entries(REAL)) {
      const it = items(file);
      for (const opts of [undefined, {}, { brandKeys: null }, { brandKeys: undefined }]) {
        assert.equal(tg.pickKeywords(t1, rIndex, it, undefined, opts).query, wantN6, name);
      }
      assert.equal(wantN6, n6(it), name);
    }
  });
  test("N7 / N7a đi qua n7Methods; N6 bỏ qua brandKeys (mẫu sai: còn dùng N6 thì 3 ca thật khác câu)", () => {
    const it = items(REAL.coop[0]);
    const all = kw.n7Methods(t1, rIndex, kw.geoRows(it), { brandKeys: HANG_KEYS });
    assert.equal(tg.pickKeywords(t1, rIndex, it, "N7", { brandKeys: HANG_KEYS }).query, all.N7);
    assert.equal(tg.pickKeywords(t1, rIndex, it, "N7a", { brandKeys: HANG_KEYS }).query, all.N7a);
    let diff = 0;
    for (const [file, want] of Object.values(REAL)) {
      const n6q = tg.pickKeywords(t1, rIndex, items(file), "N6", { brandKeys: HANG_KEYS }).query;
      assert.equal(n6q, n6(items(file)));
      if (n6q !== want) diff++;
    }
    assert.equal(diff, 3);
  });
});

describe("searchGoogle (fetch giả, không bao giờ ném)", () => {
  const call = (reply, extra = {}) => {
    const fetch = fakeFetch(reply);
    return tg.searchGoogle({ base: BASE, token: TOKEN, q: "mi hao hao", fetch, ...extra }).then((r) => ({ r, fetch }));
  };

  test("200: POST JSON {q} kèm Bearer tới <gốc>/tra-google, items đã lọc, cache", async () => {
    const { r, fetch } = await call({ body: { ket_qua: [ITEM(0), ITEM(1, { link: "javascript:x" })], cache: true } });
    assert.equal(r.ok, true);
    assert.equal(r.cache, true);
    assert.deepEqual(r.items.map((x) => x.link), ["https://vi.example.com/sp/0"]);
    assert.equal(fetch.calls.length, 1);
    const { url, init } = fetch.calls[0];
    assert.equal(url, BASE + "/tra-google");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer " + TOKEN);
    assert.equal(init.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(init.body), { q: "mi hao hao" });
    assert.ok(init.signal, "có signal để hủy / hết giờ");
  });
  test("q gửi đi là NFC (câu NFD, kể cả dài hơn 200 code unit ở NFD)", async () => {
    for (const w of ["Phở bò", "Bánh quế", "Bột ngọt ộ", "Sữa chua", "ộ".repeat(200)]) {
      const nfd = w.normalize("NFD");
      const fetch = fakeFetch({ body: { ket_qua: [] } });
      const r = await tg.searchGoogle({ base: BASE, token: TOKEN, q: nfd, fetch });
      assert.equal(r.ok, true);
      const sent = JSON.parse(fetch.calls[0].init.body).q;
      assert.equal(sent, w.normalize("NFC"));
      assert.equal(sent, sent.normalize("NFC"));
    }
  });
  test("200 không có kết quả → ok, items rỗng; cache không phải true → false", async () => {
    const { r } = await call({ body: { ket_qua: [], cache: false } });
    assert.deepEqual(r, { ok: true, items: [], cache: false });
    const { r: r2 } = await call({ body: { ket_qua: [], cache: "true" } });
    assert.equal(r2.cache, false);
  });
  test("200 thân sai dạng → other", async () => {
    for (const body of [{ x: 1 }, { ket_qua: "a" }, "khong-phai-json"]) {
      const { r } = await call({ body });
      assert.equal(r.ok, false);
      assert.equal(r.kind, "other");
      assert.ok(r.text);
    }
  });
  test("q rỗng / chỉ khoảng trắng / > 200 ký tự (sau khi cắt vẫn gửi ≤ 200) / không có token → không gọi mạng", async () => {
    for (const q of ["", "   ", null]) {
      const { r, fetch } = await call({ body: {} }, { q });
      assert.equal(r.kind, "badQuery");
      assert.equal(fetch.calls.length, 0);
    }
    const { r, fetch } = await call({ body: {} }, { token: "" });
    assert.equal(r.kind, "auth");
    assert.equal(fetch.calls.length, 0);
    const { fetch: f2 } = await call({ body: { ket_qua: [] } }, { q: "y".repeat(300) });
    assert.equal(JSON.parse(f2.calls[0].init.body).q.length, 200);
    const { r: r3, fetch: f3 } = await call({ body: {} }, { base: "khong-phai-url" });
    assert.equal(r3.kind, "other");
    assert.equal(f3.calls.length, 0);
  });

  const cases = [
    // [tên, reply, kind]  (có "ma" của máy chủ mới)
    ["400 bad_q", { status: 400, body: { loi: "x", ma: "bad_q" } }, "badQuery"],
    ["401 auth", { status: 401, body: { loi: "x", ma: "auth" } }, "auth"],
    ["404 máy chủ cũ", { status: 404, body: { detail: "Not Found" } }, "notFound"],
    ["429 ip_cap", { status: 429, body: { loi: "x", ma: "ip_cap" }, headers: { "Retry-After": "12" } }, "rate"],
    ["429 user_cap", { status: 429, body: { loi: "x", ma: "user_cap" }, headers: { "Retry-After": "1800" } }, "rate"],
    ["429 hour_cap", { status: 429, body: { loi: "x", ma: "hour_cap" }, headers: { "Retry-After": "60" } }, "rate"],
    ["429 day_cap", { status: 429, body: { loi: "x", ma: "day_cap" }, headers: { "Retry-After": "40000" } }, "rate"],
    ["429 month_cap", { status: 429, body: { loi: "x", ma: "month_cap" } }, "monthCap"],
    ["502 upstream", { status: 502, body: { loi: "x", ma: "upstream" } }, "upstream"],
    ["503 no_key", { status: 503, body: { loi: "x", ma: "no_key" } }, "noKey"],
    ["503 account_error", { status: 503, body: { loi: "x", ma: "account_error" } }, "upstream"],
    ["503 upstream_quota", { status: 503, body: { loi: "x", ma: "upstream_quota" }, headers: { "Retry-After": "3600" } }, "upstream"],
    ["503 upstream_timeout", { status: 503, body: { loi: "x", ma: "upstream_timeout" } }, "upstream"],
    ["503 auth_error", { status: 503, body: { loi: "x", ma: "auth_error" } }, "other"],
    ["500 server_error", { status: 500, body: { loi: "x", ma: "server_error" } }, "other"],
    // máy chủ không có "ma": đoán theo mã HTTP
    ["400 không ma", { status: 400, body: { loi: "x" } }, "badQuery"],
    ["401 không ma", { status: 401, body: { error: "x" } }, "auth"],
    ["429 có Retry-After không ma", { status: 429, body: { loi: "x" }, headers: { "Retry-After": "30" } }, "rate"],
    ["429 không Retry-After không ma", { status: 429, body: { loi: "x" } }, "monthCap"],
    ["502 không ma", { status: 502, body: { loi: "x" } }, "upstream"],
    ["503 không ma", { status: 503, body: { loi: "x" } }, "upstream"],
    ["418 lạ", { status: 418, body: {} }, "other"],
    ["ma lạ → theo mã HTTP", { status: 429, body: { loi: "x", ma: "khong-biet" } }, "monthCap"],
  ];
  for (const [name, reply, kind] of cases) {
    test(`lỗi ${name} → kind ${kind}, có câu, không ném`, async () => {
      const { r } = await call(reply);
      assert.equal(r.ok, false);
      assert.equal(r.kind, kind);
      assert.equal(typeof r.text, "string");
      assert.ok(r.text.length > 0);
    });
  }
  test("câu lỗi lấy từ giao diện (không chép câu loi của máy chủ); 404 = câu máy chủ cũ", async () => {
    const { r } = await call({ status: 502, body: { loi: "<script>alert(1)</script>", ma: "upstream" } });
    assert.ok(!r.text.includes("<script>"));
    const { r: r404 } = await call({ status: 404, body: {} });
    assert.equal(r404.text, "Máy chủ chưa có chức năng Tra Google (máy chủ cũ).");
  });
  test("rate: câu có số giờ / phút / giây chờ theo Retry-After", async () => {
    const { r } = await call({ status: 429, body: { ma: "ip_cap" }, headers: { "Retry-After": "12" } });
    assert.match(r.text, /12 giây/);
    assert.equal(r.retryAfter, 12);
    const { r: r2 } = await call({ status: 429, body: { ma: "user_cap" }, headers: { "Retry-After": "1800" } });
    assert.match(r2.text, /30 phút/);
    const { r: r3 } = await call({ status: 429, body: { ma: "day_cap" }, headers: { "Retry-After": "40000" } });
    assert.match(r3.text, /11 giờ 7 phút/);
  });
  test("lỗi mạng → network; người gọi hủy → aborted; hết giờ → timeout", async () => {
    const { r } = await call(new TypeError("Failed to fetch"));
    assert.equal(r.kind, "network");

    const ctrl = new AbortController();
    const hang = (url, init) => new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
    const p = tg.searchGoogle({ base: BASE, token: TOKEN, q: "a", fetch: fakeFetch(hang), signal: ctrl.signal });
    ctrl.abort();
    assert.equal((await p).kind, "aborted");

    const pre = new AbortController();
    pre.abort();
    const f0 = fakeFetch({ body: { ket_qua: [] } });
    assert.equal((await tg.searchGoogle({ base: BASE, token: TOKEN, q: "a", fetch: f0, signal: pre.signal })).kind, "aborted");
    assert.equal(f0.calls.length, 0);

    const t = await tg.searchGoogle({ base: BASE, token: TOKEN, q: "a", fetch: fakeFetch(hang), timeoutMs: 30 });
    assert.equal(t.kind, "timeout");
    // đợt tra-gg-sau: 30000 → 45000 (máy chủ: account 5 + chờ khóa 5 + tìm 25, + 10 dư); vòng 3 ocr-kwe-gg: 20000 → 30000
    assert.equal(tg.TRA_GOOGLE_TIMEOUT_MS, 45000);
  });
  test("app chờ lâu hơn máy chủ ≥ 10 giây (đọc hằng số của server/tra_google.py)", () => {
    const py = fs.readFileSync(new URL("../server/tra_google.py", import.meta.url), "utf8");
    const num = (name) => readPyInt(py, name);
    const serp = num("SERPAPI_TIMEOUT_S");
    const account = num("ACCOUNT_TIMEOUT_S");
    assert.equal(serp, 25);
    assert.equal(account, 5);
    // đọc account (5) + chờ khóa của một yêu cầu đứng trước đang đọc account (5) + tìm (25) + 10 giây dư
    assert.ok(tg.TRA_GOOGLE_TIMEOUT_MS >= (2 * account + serp + 10) * 1000, String(tg.TRA_GOOGLE_TIMEOUT_MS));
  });
  test("hàm đọc hằng máy chủ chỉ nhận số nguyên (\"= 25.5\" không lặng lẽ thành 25)", () => {
    assert.equal(readPyInt("SERPAPI_TIMEOUT_S = 25\n", "SERPAPI_TIMEOUT_S"), 25);
    assert.equal(readPyInt("ACCOUNT_TIMEOUT_S = 5                 # chú thích\n", "ACCOUNT_TIMEOUT_S"), 5);
    assert.throws(() => readPyInt("SERPAPI_TIMEOUT_S = 25.5\n", "SERPAPI_TIMEOUT_S"));
    assert.throws(() => readPyInt("SERPAPI_TIMEOUT_S = 25.5  # x\n", "SERPAPI_TIMEOUT_S"));
    assert.throws(() => readPyInt("SERPAPI_TIMEOUT_S = 25 * 2\n", "SERPAPI_TIMEOUT_S"));
  });
  test("hàm đọc hằng máy chủ: chú thích ở dòng SAU số vẫn đọc đúng (chỉ bỏ dấu cách / tab cùng dòng)", () => {
    // làm chặt (đợt tra-gg-sau vòng 3): regex cũ \s* cũng qua ca này; ca giữ hành vi khi đổi sang [ \t]*
    assert.equal(readPyInt("X = 25\n# y\n", "X"), 25);
    assert.equal(readPyInt("X = 25\t# y\n", "X"), 25);
    assert.throws(() => readPyInt("X = 25.5\n# y\n", "X"));
  });
  test("fetch ném lỗi lạ / không phải hàm → không ném", async () => {
    const r = await tg.searchGoogle({ base: BASE, token: TOKEN, q: "a", fetch: () => { throw new Error("x"); } });
    assert.equal(r.ok, false);
    const r2 = await tg.searchGoogle({ base: BASE, token: TOKEN, q: "a", fetch: null });
    assert.equal(r2.ok, false);
    const r3 = await tg.searchGoogle();
    assert.equal(r3.ok, false);
  });
});

describe("render: khung Tra Google (mọi dữ liệu qua esc())", () => {
  const BAD = '<script>alert(1)</script>"\'&';
  test("renderGoogleOcr escape, rỗng → câu không đọc được", () => {
    const h = render.renderGoogleOcr(`dòng 1\n${BAD}`);
    assert.ok(!h.includes("<script>"));
    assert.ok(h.includes("&lt;script&gt;"));
    assert.match(render.renderGoogleOcr(""), /Không đọc được chữ nào/);
  });
  test("renderGoogleKeywords: danh sách từ + ô input maxlength 200 + nút Tra lại, escape giá trị", () => {
    const h = render.renderGoogleKeywords(["omachi", BAD], `omachi ${BAD}`);
    assert.ok(!h.includes("<script>"));
    assert.match(h, /<input[^>]*maxlength="200"/);
    assert.match(h, /value="omachi &lt;script&gt;alert\(1\)&lt;\/script&gt;&quot;&#39;&amp;"/);
    assert.match(h, />Tra lại</);
    assert.equal((h.match(/<li\b/g) || []).length, 2);
    assert.match(render.renderGoogleKeywords([], ""), /Không rút được từ khóa/);
  });
  test("renderGoogleResults: tiêu đề là link tab mới rel noopener noreferrer, ảnh alt rỗng lazy no-referrer", () => {
    const items = tg.cleanItems([ITEM(0, { tieu_de: BAD, mo_ta: BAD, nguon: BAD }), ITEM(1, { anh_nho: "" })]);
    const h = render.renderGoogleResults(items, "mi");
    assert.ok(!h.includes("<script>"));
    const links = [...h.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(links.length, 2);
    for (const a of links) {
      assert.match(a, /target="_blank"/);
      assert.match(a, /rel="noopener noreferrer"/);
      assert.match(a, /href="https:\/\/vi\.example\.com\/sp\/\d"/);
    }
    const imgs = [...h.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(imgs.length, 1);
    assert.match(imgs[0], /alt=""/);
    assert.match(imgs[0], /loading="lazy"/);
    assert.match(imgs[0], /referrerpolicy="no-referrer"/);
  });
  test("renderGoogleResults 0 kết quả → câu + link Google tab mới", () => {
    const h = render.renderGoogleResults([], "zz & qq");
    assert.match(h, /Google không có kết quả cho câu này/);
    assert.ok(h.includes(`href="${render.esc(tg.googleUrl("zz & qq"))}"`));
    assert.match(h, /target="_blank" rel="noopener noreferrer"/);
  });
  test("renderGoogleError: câu (escape) + link Google mở tab mới với đúng câu tra", () => {
    const h = render.renderGoogleError(BAD, "mì & bánh");
    assert.ok(!h.includes("<script>"));
    assert.ok(h.includes(`href="${render.esc(tg.googleUrl("mì & bánh"))}"`));
    assert.match(h, /target="_blank" rel="noopener noreferrer"/);
  });
});

// Luật đọc nguồn (vòng 3): src/*.js + index.html CẤM api_key, SERPAPI_KEY, "search.json", "account.json"; chữ "serpapi"
// (không phân biệt hoa thường, tính cả comment) chỉ được xuất hiện ĐÚNG MỘT lần, ở dòng khai báo hằng số tên máy ảnh
// nhỏ trong src/tra-google.js (vd: const THUMB_HOST = "serpapi.com";).
// src/auth.js cố ý dùng regex /serp_?api/i (SERVER_ONLY_NAME_RE) để CHẶN khóa lọt vào biến VITE_*, không phải gọi dịch vụ.
const SOURCE_FORBIDDEN = [/api_key/i, /SERPAPI_KEY/, /search\.json/i, /account\.json/i];
const THUMB_HOST_DECL_RE = /^\s*(?:export\s+)?const\s+[A-Z][A-Z0-9_]*\s*=\s*["']serpapi\.com["'];?\s*(?:\/\/.*)?$/;

/** files = { "src/x.js": nội dung, … } → danh sách vi phạm (rỗng = đạt). */
function sourceRuleViolations(files) {
  const out = [];
  const hits = [];
  for (const [f, s] of Object.entries(files)) {
    for (const bad of SOURCE_FORBIDDEN) if (bad.test(s)) out.push(`${f} chứa ${bad}`);
    s.split("\n").forEach((line, i) => {
      for (const _ of line.matchAll(/serpapi/gi)) hits.push({ f, n: i + 1, line });
    });
  }
  if (hits.length !== 1) {
    out.push(`chữ "serpapi" phải xuất hiện đúng 1 lần, thấy ${hits.length} (${hits.map((h) => `${h.f}:${h.n}`).join(", ")})`);
  } else if (hits[0].f !== "src/tra-google.js") {
    out.push(`chữ "serpapi" chỉ được ở src/tra-google.js, đang ở ${hits[0].f}:${hits[0].n}`);
  } else if (!THUMB_HOST_DECL_RE.test(hits[0].line)) {
    out.push(`chữ "serpapi" phải nằm ở dòng khai báo hằng số tên máy (const X = "serpapi.com";), đang là: ${hits[0].line.trim()}`);
  }
  return out;
}

function appSources() {
  const names = fs.readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `src/${f}`);
  names.push("index.html");
  return Object.fromEntries(names.map((f) => [f, fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8")]));
}

describe("mã nguồn app không chứa khóa / địa chỉ gọi dịch vụ tìm kiếm", () => {
  test('src/*.js + index.html: không api_key / SERPAPI_KEY / search.json / account.json; "serpapi" đúng 1 lần ở hằng số tên máy ảnh của src/tra-google.js', () => {
    const files = appSources();
    assert.ok("src/tra-google.js" in files, "chưa có src/tra-google.js");
    assert.deepEqual(sourceRuleViolations(files), []);
  });
  test("luật bắt được chuỗi mẫu sai", () => {
    const real = appSources();
    const decl = 'const THUMB_HOST = "serpapi.com";';
    const ok = { "src/tra-google.js": `a\n${decl}\nb`, "src/x.js": "x", "index.html": "<p></p>" };
    assert.deepEqual(sourceRuleViolations(ok), []);
    for (const [label, files] of [
      ["gọi thẳng serpapi.com/search.json ở file khác", { ...real, "src/x.js": 'fetch("https://serpapi.com/search.json?q=a")' }],
      ["search.json trong tra-google.js", { ...ok, "src/tra-google.js": `${decl}\nconst U = "https://x.example/search.json";` }],
      ["account.json trong index.html", { ...ok, "index.html": '<a href="/account.json">x</a>' }],
      ["api_key", { ...ok, "src/x.js": "const p = { api_key: k };" }],
      ["SERPAPI_KEY (đếm cả chữ serpapi lần 2)", { ...ok, "src/x.js": "import.meta.env.VITE_SERPAPI_KEY" }],
      ["comment nhắc serpapi (2 lần)", { ...ok, "src/tra-google.js": `// ảnh của serpapi\n${decl}` }],
      ["hằng số ở file khác", { "src/tra-google.js": "x", "src/other.js": decl }],
      ["không phải dòng khai báo hằng số", { ...ok, "src/tra-google.js": 'if (h === "serpapi.com") ok();' }],
      ["không có lần nào", { ...ok, "src/tra-google.js": "x" }],
    ]) assert.notDeepEqual(sourceRuleViolations(files), [], label);
  });
});

// P2-4 (vòng 3): 401 của /tra-google (tra lần đầu và "Tra lại", cả hai qua runGoogleSearch) hiện googleLogin +
// btnGoogleLogin như nhánh err.showRelogin của lỗi ảnh; KHÔNG tự gửi lại (đúng 1 lời gọi searchGoogle(). DOM thật kiểm
// bằng Playwright ngoài repo.
// blockFrom: tìm thân hàm bằng dấu `{` đầu tiên từ vị trí `from`, chỉ bỏ qua chuỗi '…' "…" `…`; KHÔNG hiểu regex literal,
// template lồng `${…}` hay tham số destructuring. Khi lệch thì luật báo đỏ thừa, không cho qua sai.
function blockFrom(code, from) {
  const open = code.indexOf("{", from);
  let depth = 0, quote = null;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (quote) { if (c === "\\") { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === "`") { quote = c; continue; }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return code.slice(open, i + 1);
  }
  return "";
}

function googleAuthViolations(code) {
  const m = /\basync\s+function\s+runGoogleSearch\s*\(/.exec(code);
  if (!m) return ["main.js phải có async function runGoogleSearch(…)"];
  const body = blockFrom(code, m.index + m[0].length);
  const out = [];
  const branch = /\bif\s*\([^)]*\.kind\s*===\s*["']auth["'][^)]*\)\s*\{/.exec(body);
  if (!branch) out.push('runGoogleSearch phải có nhánh if (… <kết quả>.kind === "auth" …) { … }');
  else {
    const blk = blockFrom(body, branch.index + branch[0].length - 1);
    if (!/\bgoogleLogin\.hidden\s*=\s*false\b/.test(blk)) out.push("nhánh auth phải hiện googleLogin (googleLogin.hidden = false)");
    if (!/\bbtnGoogleLogin\.hidden\s*=\s*false\b/.test(blk)) out.push("nhánh auth phải hiện btnGoogleLogin (btnGoogleLogin.hidden = false)");
  }
  const calls = [...body.matchAll(/\bsearchGoogle\s*\(/g)].length;
  if (calls !== 1) out.push(`runGoogleSearch phải gọi searchGoogle( đúng 1 lần (không tự gửi lại), thấy ${calls}`);
  const runs = [...code.matchAll(/\bawait\s+runGoogleSearch\s*\(/g)].length;
  if (runs < 2) out.push(`tra lần đầu và "Tra lại" đều phải đi qua runGoogleSearch( (thấy ${runs} lời gọi)`);
  return out;
}

describe("main.js: 401 của Tra Google hiện nút đăng nhập (đọc nguồn)", () => {
  const MAIN = fs.readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  test("runGoogleSearch: kind auth → googleLogin + btnGoogleLogin hiện, không tự gửi lại", () => {
    assert.deepEqual(googleAuthViolations(MAIN), []);
  });
  test("luật bắt được chuỗi mẫu sai", () => {
    const fn = (inner) => `async function runGoogleSearch(id, signal, q) {\nconst res = await searchGoogle({ q });\n${inner}\n}\n` +
      "a.addEventListener('change', async () => { await runGoogleSearch(1, s, q); });\nb.addEventListener('submit', async () => { await runGoogleSearch(2, s, q); });";
    const good = 'if (res.kind === "auth") { googleLogin.hidden = false; btnGoogleLogin.hidden = false; }';
    assert.deepEqual(googleAuthViolations(fn(good)), []);
    for (const [label, code] of [
      ["không có nhánh auth", fn("")],
      ["nhánh auth không hiện nút", fn('if (res.kind === "auth") { googleLogin.hidden = false; }')],
      ["tự gửi lại khi 401", fn('if (res.kind === "auth") { googleLogin.hidden = false; btnGoogleLogin.hidden = false; await searchGoogle({ q }); }')],
      ["Tra lại không qua runGoogleSearch", fn(good).replace("await runGoogleSearch(2, s, q);", "await searchGoogle({ q });")],
    ]) assert.notDeepEqual(googleAuthViolations(code), [], label);
  });
});

// Đợt kwe-sua-4 vòng 4: hang.json chỉ nạp ở lượt chọn ảnh của màn Tra Google (không lúc mở app / onShow / "Tra lại" /
// luồng Chụp mặt trước), và câu tra dùng danh sách hãng đã nạp. Đọc nguồn main.js (đã bỏ comment).

/** Bỏ comment (khối và dòng) nhưng giữ độ dài + xuống dòng (cùng cách tests/front-wiring.test.js; không hiểu regex). */
function stripComments(src) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") { out += n ?? ""; i += 2; continue; }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
      continue;
    }
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      const stop = end < 0 ? src.length : end;
      out += " ".repeat(stop - i);
      i = stop;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") quote = c;
    out += c;
    i++;
  }
  return out;
}

/** Từ vị trí dấu "(" → chuỗi trong ngoặc (bỏ qua ngoặc trong chuỗi); không khớp → "". */
function parenArgs(code, open) {
  let depth = 0, quote = null;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (quote) { if (c === "\\") { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === "`") { quote = c; continue; }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return code.slice(open + 1, i);
  }
  return "";
}

function googleBrandsViolations(src) {
  const code = stripComments(src);
  const out = [];
  const isDecl = (idx) => /\bfunction\s+$/.test(code.slice(Math.max(0, idx - 40), idx));
  const all = [...code.matchAll(/\bloadGoogleBrands\b/g)];
  const decls = all.filter((m) => isDecl(m.index));
  if (decls.length !== 1) out.push(`main.js phải khai báo function loadGoogleBrands( đúng 1 lần, thấy ${decls.length}`);
  const uses = all.filter((m) => !isDecl(m.index));
  const refs = uses.filter((m) => !/^loadGoogleBrands\s*\(/.test(code.slice(m.index)));
  if (refs.length) out.push(`loadGoogleBrands chỉ được GỌI (loadGoogleBrands(…)), không truyền làm tham chiếu (${refs.length} chỗ)`);
  const calls = uses.filter((m) => /^loadGoogleBrands\s*\(/.test(code.slice(m.index)));
  if (calls.length !== 1) out.push(`loadGoogleBrands( phải được gọi đúng 1 lần (ngoài khai báo), thấy ${calls.length}`);
  const h = /\bgoogleFile\.addEventListener\(\s*["']change["']/.exec(code);
  let range = null; // [mở, đóng] của thân handler googleFile "change" + vị trí pickKeywords( đầu tiên trong thân (-1: không có)
  if (!h) out.push('main.js phải có googleFile.addEventListener("change", …)');
  else {
    const open = code.indexOf("{", h.index + h[0].length);
    const body = blockFrom(code, h.index + h[0].length);
    const end = open + body.length;
    const pk0 = body.search(/\bpickKeywords\s*\(/);
    range = { open, end, pick: pk0 < 0 ? -1 : open + pk0 };
    const inBody = calls.filter((m) => m.index > open && m.index < end);
    if (calls.length && inBody.length !== calls.length) out.push("loadGoogleBrands( chỉ được gọi trong handler googleFile \"change\"");
    if (inBody.length) {
      const at = inBody[0].index - open;
      const fs0 = body.search(/\bloadFrontSearch\s*\(/);
      const pk = body.search(/\bpickKeywords\s*\(/);
      if (fs0 < 0 || fs0 > at) out.push("loadGoogleBrands( phải đứng SAU loadFrontSearch( của handler googleFile \"change\"");
      if (pk < 0 || pk < at) out.push("loadGoogleBrands( phải đứng TRƯỚC pickKeywords( của handler googleFile \"change\"");
    }
  }
  // Vòng 5: ngay sau `await brandsP` (bỏ dòng trống / comment), câu lệnh kế tiếp phải là `if (stale()) return;`
  // để lượt cũ (đã chọn ảnh mới / đăng xuất trong lúc chờ hang.json) không vẽ đè kết quả.
  const waits = [...code.matchAll(/\bawait\s+brandsP\b[^;\n]*;/g)];
  if (!waits.length) out.push("main.js phải có `await brandsP;` (chờ danh sách hãng trước pickKeywords)");
  for (const m of waits) {
    const rest = code.slice(m.index + m[0].length).trimStart();
    if (!/^if\s*\(\s*stale\s*\(\s*\)\s*\)\s*return\s*;/.test(rest)) {
      out.push("ngay sau `await brandsP` phải là `if (stale()) return;` (lượt cũ không được vẽ đè)");
    }
    // Vòng 6: `await brandsP` phải nằm trong handler googleFile "change" (handler có pickKeywords) và đứng TRƯỚC
    // lời gọi pickKeywords đầu tiên của handler đó (câu tra phải dùng danh sách hãng đã chờ xong).
    if (range && (m.index < range.open || m.index > range.end)) {
      out.push("`await brandsP` phải nằm trong handler googleFile \"change\" (cùng handler có pickKeywords)");
    } else if (range && (range.pick < 0 || m.index > range.pick)) {
      out.push("`await brandsP` phải đứng TRƯỚC pickKeywords( của handler googleFile \"change\"");
    }
  }
  const picks = [...code.matchAll(/\bpickKeywords\s*\(/g)];
  if (!picks.length) out.push("main.js phải gọi pickKeywords(");
  for (const m of picks) {
    const args = parenArgs(code, m.index + m[0].length - 1);
    if (!/\bbrandKeys\b/.test(args)) out.push(`lời gọi pickKeywords(${args}) phải truyền brandKeys`);
  }
  return out;
}

describe("main.js: nạp hang.json (loadGoogleBrands) đúng 1 chỗ, pickKeywords có brandKeys (đọc nguồn)", () => {
  const MAIN = fs.readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  test("main.js đạt luật", () => {
    assert.deepEqual(googleBrandsViolations(MAIN), []);
  });
  test("luật bắt được chuỗi mẫu sai", () => {
    const decl = "function loadGoogleBrands() {\n  return p;\n}\n";
    const show = "const screens = { google: { onShow: () => updateGoogleView() } };\n";
    const handler = (inner) => `googleFile.addEventListener("change", async (ev) => {\n${inner}\n});\n`;
    const okInner = [
      "const searchReady = loadFrontSearch();",
      "const brandsP = loadGoogleBrands(); // hãng",
      "const brandKeys = await brandsP;",
      "if (stale()) return;",
      "const k = pickKeywords(s.t1, s.rIndex, r.items, KEYWORD_METHOD, { brandKeys });",
    ];
    const build = (lines, extra = "") => decl + show + handler(lines.join("\n")) + extra;
    assert.deepEqual(googleBrandsViolations(build(okInner)), []);
    const swap = (from, to) => okInner.map((l) => l.replace(from, to));
    for (const [label, code] of [
      ["pickKeywords không truyền brandKeys", build(swap("KEYWORD_METHOD, { brandKeys }", "KEYWORD_METHOD"))],
      ["pickKeywords chỉ 3 tham số", build(swap(", KEYWORD_METHOD, { brandKeys }", ""))],
      ["gọi thêm trong onShow", decl + show.replace("updateGoogleView()", "{ loadGoogleBrands(); updateGoogleView(); }") + handler(okInner.join("\n"))],
      ["gọi lúc mở app (ngoài handler)", build(okInner, "loadGoogleBrands();\n")],
      ["chỉ gọi ngoài handler", build(okInner.filter((l) => !l.includes("loadGoogleBrands")), "const bp = loadGoogleBrands();\n")],
      ["không gọi lần nào (chỉ trong comment)", build(swap("const brandsP = loadGoogleBrands(); // hãng", "// loadGoogleBrands();"))],
      ["truyền làm tham chiếu", build(okInner, "Promise.resolve().then(loadGoogleBrands);\n")],
      ["gọi TRƯỚC loadFrontSearch(", build([okInner[1], okInner[0], ...okInner.slice(2)])],
      ["gọi SAU pickKeywords(", build([okInner[0], okInner[4], okInner[1], okInner[2]])],
      ["không có khai báo", show + handler(okInner.join("\n"))],
      ["lời gọi pickKeywords thứ hai thiếu brandKeys", build(okInner, "const k2 = pickKeywords(a, b, c);\n")],
    ]) assert.notDeepEqual(googleBrandsViolations(code), [], label);
    // Mẫu sai của luật `await brandsP` (vòng 5 + 6): kiểm đúng CÂU LỖI, không chỉ "có lỗi".
    const STALE = "ngay sau `await brandsP` phải là `if (stale()) return;`";
    const noStale = okInner.filter((l) => l !== "if (stale()) return;" && !l.includes("await brandsP"));
    for (const [label, code, want] of [
      ["không kiểm stale() sau await brandsP", build(okInner.filter((l) => l !== "if (stale()) return;")), STALE],
      ["kiểm stale() đứng sau pickKeywords(", build([okInner[0], okInner[1], okInner[2], okInner[4], okInner[3]]), STALE],
      ["không có await brandsP", build(okInner.filter((l) => !l.includes("await brandsP"))), "main.js phải có `await brandsP;`"],
      ["câu kế tiếp sau await brandsP là câu khác", build([okInner[0], okInner[1], okInner[2], "sayGoogle(\"x\");", ...okInner.slice(3)]), STALE],
      ["await brandsP (kèm kiểm stale) đứng SAU pickKeywords(", build([okInner[0], okInner[1], okInner[4], okInner[2], okInner[3]]),
        "`await brandsP` phải đứng TRƯỚC pickKeywords( của handler googleFile"],
      ["await brandsP nằm ngoài handler googleFile \"change\"", build(noStale, "async function late() {\nconst brandKeys = await brandsP;\nif (stale()) return;\n}\n"),
        "`await brandsP` phải nằm trong handler googleFile \"change\""],
    ]) {
      const v = googleBrandsViolations(code);
      assert.ok(v.some((s) => s.includes(want)), `${label}: thiếu câu lỗi "${want}", thấy ${JSON.stringify(v)}`);
    }
    // Mẫu đúng: dòng trống + comment giữa `await brandsP` và dòng kiểm vẫn đạt.
    const okGap = [okInner[0], okInner[1], okInner[2], "", "// chờ xong hãng", okInner[3], okInner[4]];
    assert.deepEqual(googleBrandsViolations(build(okGap)), []);
  });
});
