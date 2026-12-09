// Đợt tra-gg-chinh: màn chính của app = Tra Google. Kiểm bằng cách ĐỌC NGUỒN index.html + src/*.js (main.js cần DOM
// thật nên không import được trong node; không thêm jsdom). Mỗi luật có chuỗi mẫu sai chứng minh luật bắt được.
// Hành vi DOM thật (menu, quay lại, đăng nhập) kiểm bằng Playwright ngoài repo (PLAN.md, đợt tra-gg-chinh).
// Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const MAIN = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const SRC_DIR = new URL("../src/", import.meta.url);
const SRC_FILES = Object.fromEntries(readdirSync(SRC_DIR).filter((n) => n.endsWith(".js"))
  .map((n) => [n, readFileSync(new URL(n, SRC_DIR), "utf8")]));

/** Thẻ mở của phần tử có id (chuỗi "<tag …>"), không có thì null. */
function openTag(html, id) {
  const m = new RegExp(`<[a-zA-Z][\\w-]*\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
  return m ? m[0] : null;
}
/** Thẻ có thuộc tính hidden (đứng riêng, không phải chữ trong class như "visually-hidden"). */
const hasHidden = (tag) => /\shidden(?=[\s>=/])/.test(tag);

/** Từ vị trí i, lấy khối { … } đầu tiên (đếm ngoặc, bỏ qua chuỗi "…" '…' `…`). */
function blockFrom(src, i) {
  const start = src.indexOf("{", i);
  if (start < 0) return "";
  let depth = 0, quote = null;
  for (let j = start; j < src.length; j++) {
    const c = src[j];
    if (quote) {
      if (c === "\\") { j++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return src.slice(start, j + 1);
  }
  return src.slice(start);
}

// (a) Màn mặc định trong HTML: Tra Google hiện sẵn, các màn khác ẩn sẵn (không nháy sai màn lúc tải).
function checkScreens(html) {
  const out = [];
  const g = openTag(html, "screenGoogle");
  if (!g) out.push("thiếu #screenGoogle");
  else if (hasHidden(g)) out.push("#screenGoogle không được có hidden (màn mặc định)");
  for (const id of ["screenLookup", "screenPantry", "screenCompare"]) {
    const t = openTag(html, id);
    if (!t) out.push(`thiếu #${id}`);
    else if (!hasHidden(t)) out.push(`#${id} phải có hidden`);
  }
  return out;
}

// (b) Header: nút "Tính năng khác" có aria-expanded + aria-controls trỏ tới id có thật; giữ các id cũ.
function checkHeader(html) {
  const out = [];
  const m = /<button\b([^>]*)>\s*Tính năng khác\s*<\/button>/.exec(html);
  if (!m) out.push('thiếu nút "Tính năng khác"');
  else {
    if (!/\saria-expanded="(true|false)"/.test(m[1])) out.push('nút "Tính năng khác" thiếu aria-expanded');
    const c = /\saria-controls="([^"]+)"/.exec(m[1]);
    if (!c) out.push('nút "Tính năng khác" thiếu aria-controls');
    else if (!openTag(html, c[1])) out.push(`aria-controls trỏ tới #${c[1]} không có trong trang`);
  }
  for (const id of ["btnGoogle", "btnPantry", "pantryCount", "btnCompare", "btnGoogleBack"]) {
    if (!openTag(html, id)) out.push(`thiếu #${id}`);
  }
  return out;
}

// (c) Đúng 1 lời gọi signInWithOAuth( trong src/*.js, nằm trong một hàm có tên; listener của #authBox và nút
// "Đăng nhập bằng Google" trên màn chính (#btnGoogleSignIn) đều gọi hàm đó.
function checkLogin(files) {
  const out = [];
  let total = 0;
  for (const [, s] of Object.entries(files)) total += (s.match(/signInWithOAuth\(/g) || []).length;
  if (total !== 1) { out.push(`src/*.js phải có đúng 1 signInWithOAuth( (đang có ${total})`); return out; }
  const main = files["main.js"] || "";
  const at = main.indexOf("signInWithOAuth(");
  if (at < 0) { out.push("signInWithOAuth( phải nằm trong main.js"); return out; }
  let name = null;
  for (const f of main.slice(0, at).matchAll(/(?:async\s+)?function\s+(\w+)\s*\(/g)) name = f[1];
  if (!name || !blockFrom(main, main.indexOf(`function ${name}`)).includes("signInWithOAuth(")) {
    out.push("signInWithOAuth( phải nằm trong một hàm có tên (hàm đăng nhập dùng chung)");
    return out;
  }
  const call = new RegExp(`\\b${name}\\(`);
  for (const [label, re] of [["#authBox", /authBox\.addEventListener\(\s*"click"/], ["#btnGoogleSignIn", /btnGoogleSignIn\.addEventListener\(\s*"click"/]]) {
    const m = re.exec(main);
    if (!m) { out.push(`thiếu listener click của ${label}`); continue; }
    const body = blockFrom(main, m.index);
    if (!call.test(body)) out.push(`listener của ${label} phải gọi ${name}(`);
    if (body.includes("signInWithOAuth(")) out.push(`listener của ${label} không được tự gọi signInWithOAuth(`);
  }
  return out;
}

// (d) SCREENS vẫn đủ 4 màn.
function checkScreensMap(main) {
  const i = main.indexOf("const SCREENS");
  if (i < 0) return ["thiếu const SCREENS"];
  const body = blockFrom(main, i);
  return ["lookup", "pantry", "compare", "google"]
    .filter((k) => !new RegExp(`(^|[\\s{,])${k}\\s*:`).test(body))
    .map((k) => `SCREENS thiếu khóa ${k}`);
}

describe("index.html: màn mặc định = Tra Google (đọc nguồn)", () => {
  test("(a) #screenGoogle hiện sẵn, #screenLookup / #screenPantry / #screenCompare có hidden", () => {
    assert.deepEqual(checkScreens(HTML), []);
  });
  test("(a) luật bắt được chuỗi mẫu sai", () => {
    const good = '<div id="screenLookup" hidden></div><section id="screenPantry" hidden></section>'
      + '<section id="screenCompare" aria-x="1" hidden></section><section id="screenGoogle" class="visually-hidden"></section>';
    assert.deepEqual(checkScreens(good), []);
    const bad = [
      ["Tra Google còn hidden (như trước đợt)", good.replace('class="visually-hidden">', 'class="visually-hidden" hidden>')],
      ["màn Tra cứu không ẩn", good.replace('id="screenLookup" hidden', 'id="screenLookup"')],
      ["màn So sánh không ẩn", good.replace('aria-x="1" hidden', 'aria-x="1"')],
      ["thiếu màn Tủ đồ", good.replace('id="screenPantry"', 'id="screenX"')]
    ];
    for (const [name, html] of bad) assert.notDeepEqual(checkScreens(html), [], name);
  });

  test('(b) nút "Tính năng khác" có aria-expanded + aria-controls đúng; đủ #btnGoogle #btnPantry #pantryCount #btnCompare #btnGoogleBack', () => {
    assert.deepEqual(checkHeader(HTML), []);
  });
  test("(b) luật bắt được chuỗi mẫu sai", () => {
    const ids = '<button id="btnGoogle">G</button><ul id="moreMenu" hidden><li><button id="btnPantry">Tủ đồ (<span id="pantryCount">0</span>)</button></li>'
      + '<li><button id="btnCompare">So sánh</button></li></ul><button id="btnGoogleBack" hidden>x</button>';
    const good = '<button id="btnMore" type="button" aria-expanded="false" aria-controls="moreMenu">Tính năng khác</button>' + ids;
    assert.deepEqual(checkHeader(good), []);
    const bad = [
      ["không có nút menu (như trước đợt)", ids],
      ["thiếu aria-expanded", good.replace(' aria-expanded="false"', "")],
      ["thiếu aria-controls", good.replace(' aria-controls="moreMenu"', "")],
      ["aria-controls trỏ sai id", good.replace('aria-controls="moreMenu"', 'aria-controls="menuKhac"')],
      ["mất #pantryCount", good.replace('<span id="pantryCount">0</span>', "0")],
      ["mất #btnGoogleBack", good.replace('id="btnGoogleBack"', 'id="x"')]
    ];
    for (const [name, html] of bad) assert.notDeepEqual(checkHeader(html), [], name);
  });
});

describe("main.js: đăng nhập dùng chung + 4 màn (đọc nguồn)", () => {
  test("(c) đúng 1 signInWithOAuth( trong src/*.js; #authBox và nút đăng nhập màn chính cùng gọi hàm dùng chung", () => {
    assert.deepEqual(checkLogin(SRC_FILES), []);
  });
  test("(c) luật bắt được chuỗi mẫu sai", () => {
    const fn = 'async function startGoogleLogin() {\n  const { error } = await c.auth.signInWithOAuth({ provider: "google" });\n}\n';
    const box = 'authBox.addEventListener("click", async (ev) => {\n  if (a) { await startGoogleLogin(); return; }\n  await c.auth.signOut();\n});\n';
    const main = 'btnGoogleSignIn.addEventListener("click", () => { startGoogleLogin(); });\n';
    const good = { "main.js": fn + box + main, "x.js": "x" };
    assert.deepEqual(checkLogin(good), []);
    const oldBox = 'authBox.addEventListener("click", async (ev) => {\n  const { error } = await c.auth.signInWithOAuth({ provider: "google" });\n});\n';
    const bad = [
      ["chưa tách hàm (như trước đợt, không có nút màn chính)", { "main.js": oldBox }],
      ["2 lời gọi signInWithOAuth(", { "main.js": fn + oldBox + main }],
      ["lời gọi thứ 2 ở file khác", { ...good, "x.js": "a.auth.signInWithOAuth({})" }],
      ["nút màn chính không gọi hàm dùng chung", { "main.js": fn + box + 'btnGoogleSignIn.addEventListener("click", goToLogin);\n' }],
      ["thiếu listener nút màn chính", { "main.js": fn + box }],
      ["#authBox không gọi hàm dùng chung", { "main.js": fn + box.replace("startGoogleLogin()", "goToLogin()") + main }]
    ];
    for (const [name, files] of bad) assert.notDeepEqual(checkLogin(files), [], name);
  });

  test("(d) SCREENS có đủ lookup / pantry / compare / google", () => {
    assert.deepEqual(checkScreensMap(MAIN), []);
  });
  test("(d) luật bắt được chuỗi mẫu sai", () => {
    const good = "const SCREENS = {\n  lookup: { el: a },\n  pantry: { el: b, onShow: () => { x(); } },\n  compare: { el: c },\n  google: { el: d }\n};";
    assert.deepEqual(checkScreensMap(good), []);
    assert.notDeepEqual(checkScreensMap(good.replace("  compare: { el: c },\n", "")), [], "thiếu compare");
    assert.notDeepEqual(checkScreensMap(good.replace("google:", "googleX:")), [], "đổi tên google");
    assert.notDeepEqual(checkScreensMap("const X = {};"), [], "không có SCREENS");
  });
});
