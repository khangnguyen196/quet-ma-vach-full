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
  // Máy chủ còn nhận ảnh của máy ảnh SerpApi; app thì không (luật: src/*.js không chứa tên dịch vụ đó), nên ảnh đó
  // bị bỏ ở app (kết quả hiện không ảnh). Xem báo cáo vòng 2 lượt B.
  test("ảnh nhỏ: chỉ https *.gstatic.com (so tên máy) hoặc data:image ≤ 8 KB; còn lại (kể cả máy ảnh SerpApi) rỗng", () => {
    const thumbs = [
      ["https://encrypted-tbn0.gstatic.com/images?q=1", true],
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

describe("pickKeywords (đúng cách E4 của src/keywords.js)", () => {
  const items = [
    { text: "OMACHI", poly: [[10, 10], [410, 10], [410, 50], [10, 50]], score: 0.99 },
    { text: "Mì khoai tây xyzqw", poly: [[10, 70], [410, 70], [410, 110], [10, 110]], score: 0.98 },
    { text: "Khối lượng tịnh 80g", poly: [[10, 130], [410, 130], [410, 170], [10, 170]], score: 0.97 },
  ];
  test("chữ OCR theo hàng + từ khóa + câu tra = e4Simple", () => {
    const k = tg.pickKeywords(t1, rIndex, items);
    const rows = t1.rowLineInfo(t1.ocrItems([{ items }]));
    assert.equal(k.query, kw.e4Simple(t1, rIndex, rows));
    assert.equal(k.query, "omachi mi khoai tay");
    assert.deepEqual(k.words, ["omachi", "mi", "khoai", "tay"]);
    assert.equal(k.text, "OMACHI\nMì khoai tây xyzqw\nKhối lượng tịnh 80g");
  });
  test("không có từ trong từ vựng / rỗng / lạ → câu rỗng, words rỗng, không ném", () => {
    const k = tg.pickKeywords(t1, rIndex, [{ text: "Zzqxw", poly: [[0, 0], [9, 0], [9, 9], [0, 9]], score: 0.9 }]);
    assert.deepEqual([k.query, k.words, k.text], ["", [], "Zzqxw"]);
    for (const v of [[], null, "x", [null, { text: 5 }]]) {
      const e = tg.pickKeywords(t1, rIndex, v);
      assert.deepEqual([e.query, e.words, e.text], ["", [], ""]);
    }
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
    assert.equal(tg.TRA_GOOGLE_TIMEOUT_MS, 20000);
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

describe("mã nguồn app không chứa khóa / tên SerpApi", () => {
  test('src/*.js và index.html không có "serpapi" / "api_key" / "SERPAPI_KEY"', () => {
    const files = fs.readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `src/${f}`);
    files.push("index.html");
    assert.ok(files.includes("src/tra-google.js"), "chưa có src/tra-google.js");
    for (const f of files) {
      const s = fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
      for (const bad of [/serpapi/i, /api_key/i, /SERPAPI_KEY/]) assert.doesNotMatch(s, bad, `${f} chứa ${bad}`);
    }
  });
});
