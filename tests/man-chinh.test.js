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
  for (const id of HEADER_IDS) {
    if (!openTag(html, id)) out.push(`thiếu #${id}`);
  }
  return out;
}
// Vòng 2: thêm các id main.js dùng ngay lúc nạp (addEventListener / textContent / focus trên phần tử): mất 1 id là app
// hỏng ngay khi mở (gọi hàm trên null).
const HEADER_IDS = ["btnGoogle", "btnPantry", "pantryCount", "btnCompare", "btnGoogleBack",
  "btnLookup", "btnMore", "moreMenu", "btnGoogleSignIn", "googleLoginErr", "lookupTitle"];

// (a2, vòng 2) Màn mặc định trong main.js (`let screenNow = "…"`) khớp màn KHÔNG hidden trong index.html: màn có id
// "screen" + tên khóa viết hoa chữ đầu (google → #screenGoogle) không hidden, 3 màn còn lại hidden.
const SCREEN_KEYS = ["lookup", "pantry", "compare", "google"];
const screenId = (k) => "screen" + k[0].toUpperCase() + k.slice(1);
function checkDefaultScreen(main, html) {
  const m = /^let screenNow = "(\w+)";/m.exec(main);
  if (!m) return ['main.js thiếu dòng `let screenNow = "…";`'];
  if (!SCREEN_KEYS.includes(m[1])) return [`screenNow = "${m[1]}" không phải màn có thật`];
  const out = [];
  for (const k of SCREEN_KEYS) {
    const t = openTag(html, screenId(k));
    if (!t) { out.push(`thiếu #${screenId(k)}`); continue; }
    if (k === m[1] && hasHidden(t)) out.push(`screenNow = "${k}" nhưng #${screenId(k)} có hidden`);
    if (k !== m[1] && !hasHidden(t)) out.push(`#${screenId(k)} không hidden nhưng màn mặc định là "${m[1]}"`);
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
  // Vòng 2 (G3): chỉ nhận định nghĩa hàm ĐẦU DÒNG (regex /^(async\s+)?function\s+NAME\b/m), không lấy nhầm chữ
  // "function NAME" trong comment đứng trước định nghĩa.
  let name = null;
  for (const f of main.slice(0, at).matchAll(/^(?:async\s+)?function\s+(\w+)\s*\(/gm)) name = f[1];
  const def = name ? new RegExp(`^(?:async\\s+)?function\\s+${name}\\b`, "m").exec(main) : null;
  if (!def || !blockFrom(main, def.index).includes("signInWithOAuth(")) {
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

// (e, vòng 3) Luật ghi "màn trước" đi qua hàm thuần shouldRecordBack (src/screen-back.js, test riêng
// tests/screen-back.test.js): main.js import hàm, showScreen gọi nó, và main.js gán `backInfo[…] =` đúng 1 chỗ, ngay
// sau lời gọi đó (`if (shouldRecordBack(…)) backInfo[key] = …`). Dòng comment (bắt đầu bằng //, khối /* */) bỏ qua.
// Vòng 4: cấm thêm `backInfo.<tên> =`, `Object.assign(backInfo`, `delete backInfo`; lời gọi shouldRecordBack( phải
// đứng trước `screenNow = key` trong thân showScreen.
// Vòng 5: phép đếm tính MỌI phép gán vào backInfo (cả `.tên` / `[…]` lồng nhau và `??=` `||=` `&&=`), phải đúng 1 chỗ.
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
function checkBackWiring(main) {
  const out = [];
  const code = stripComments(main);
  if (!/^import\s*\{[^}]*\bshouldRecordBack\b[^}]*\}\s*from\s*"\.\/screen-back\.js";/m.test(code)) {
    out.push('main.js phải import { shouldRecordBack } from "./screen-back.js"');
  }
  const def = /^async function showScreen\b/m.exec(code);
  // thân hàm = khối { … } sau dấu ")" đóng tham số (tham số có khối { opener, isBack } đứng trước)
  const paramsEnd = def ? code.slice(def.index).search(/\)\s*\{/) : -1;
  const body = paramsEnd >= 0 ? blockFrom(code, def.index + paramsEnd) : "";
  if (!def) out.push("thiếu async function showScreen");
  else if (!/\bshouldRecordBack\(\s*backInfo\s*,\s*screenNow\s*,\s*key\s*,\s*isBack\s*\)/.test(body)) {
    out.push("showScreen phải gọi shouldRecordBack(backInfo, screenNow, key, isBack)");
  }
  // vòng 5 (G2 reviewer vòng 4): đếm MỌI phép gán vào backInfo: `backInfo` + 1..n phần `.tên` / `[…]` (cho phép
  // khoảng trắng, nên bắt cả trường con `backInfo[k].key =`, `backInfo . compare . key =`) + toán tử `=` / `??=` /
  // `||=` / `&&=`; không tính `==`, `===`, `=>`, `<=`, `>=`, `!=` (đọc / so sánh). Thay phép đếm `backInfo[…] =` +
  // mục cấm `backInfo.<tên> =` của vòng 4.
  const assigns = [...code.matchAll(/\bbackInfo(?:\s*(?:\.\s*\w+|\[[^\]]*\]))+\s*(?:\?\?|\|\||&&)?=(?![=>])/g)];
  if (assigns.length !== 1) {
    out.push(`main.js phải gán vào backInfo (=, ??=, ||=, &&=, kể cả trường con) đúng 1 chỗ: backInfo[key] = sau if (shouldRecordBack(…)) (đang có ${assigns.length})`);
  } else if (!/if\s*\(\s*shouldRecordBack\(\s*backInfo\s*,\s*screenNow\s*,\s*key\s*,\s*isBack\s*\)\s*\)\s*backInfo\s*\[\s*key\s*\]\s*=/.test(body)) {
    out.push("phép gán backInfo[key] = phải đứng ngay sau if (shouldRecordBack(…)) trong showScreen");
  }
  // vòng 4 (G-a): không ghi / xóa backInfo bằng dạng khác (lách luật chống lặp mà phép đếm phép gán không thấy);
  // vòng 5: mục `backInfo.<tên> =` gộp vào phép đếm phép gán ở trên
  for (const [label, re] of [
    ["Object.assign(backInfo", /\bObject\s*\.\s*assign\s*\(\s*backInfo\b/],
    ["delete backInfo", /\bdelete\s+backInfo\b/]
  ]) {
    if (re.test(code)) out.push(`main.js không được có ${label} (chỉ ghi backInfo qua shouldRecordBack trong showScreen)`);
  }
  // vòng 4 (G-b): lời gọi shouldRecordBack( phải đứng TRƯỚC screenNow = key (đổi chỗ thì from === to, hàm luôn false)
  if (def) {
    const callAt = body.search(/\bshouldRecordBack\(/);
    const setAt = body.search(/\bscreenNow\s*=\s*key\s*;/);
    if (setAt < 0) out.push("showScreen thiếu screenNow = key");
    else if (callAt >= 0 && setAt < callAt) out.push("shouldRecordBack( phải được gọi TRƯỚC screenNow = key trong showScreen");
  }
  return out;
}

// (f, vòng 3) #lookupTitle có tabindex="-1" (nhận focus bằng code) và nằm TRONG #screenLookup.
/** Đoạn HTML của phần tử có id (từ thẻ mở tới thẻ đóng cùng tên, đếm lồng nhau), không có thì null. */
function elementHtml(html, id) {
  const open = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
  if (!open) return null;
  const tag = open[1].toLowerCase();
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = open.index + open[0].length;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open.index, m.index + m[0].length);
  }
  return null;
}
function checkLookupTitle(html) {
  const out = [];
  const t = openTag(html, "lookupTitle");
  if (!t) return ["thiếu #lookupTitle"];
  if (!/\stabindex="-1"/.test(t)) out.push('#lookupTitle phải có tabindex="-1"');
  const screen = elementHtml(html, "screenLookup");
  if (!screen) out.push("thiếu #screenLookup (hoặc không có thẻ đóng)");
  else if (!screen.includes('id="lookupTitle"')) out.push("#lookupTitle phải nằm trong #screenLookup");
  return out;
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

  test('(b) nút "Tính năng khác" có aria-expanded + aria-controls đúng; đủ id menu / đăng nhập / #lookupTitle', () => {
    assert.deepEqual(checkHeader(HTML), []);
  });
  test("(b) luật bắt được chuỗi mẫu sai", () => {
    const ids = '<button id="btnGoogle">G</button><ul id="moreMenu" hidden><li><button id="btnLookup">Quét mã vạch</button></li>'
      + '<li><button id="btnPantry">Tủ đồ (<span id="pantryCount">0</span>)</button></li>'
      + '<li><button id="btnCompare">So sánh</button></li></ul><button id="btnGoogleBack" hidden>x</button>'
      + '<p id="googleLoginErr"></p><button id="btnGoogleSignIn" hidden>Đăng nhập bằng Google</button>'
      + '<h2 id="lookupTitle" class="visually-hidden" tabindex="-1">Quét mã vạch</h2>';
    const good = '<button id="btnMore" type="button" aria-expanded="false" aria-controls="moreMenu">Tính năng khác</button>' + ids;
    assert.deepEqual(checkHeader(good), []);
    const bad = [
      ["không có nút menu (như trước đợt)", ids],
      ["thiếu aria-expanded", good.replace(' aria-expanded="false"', "")],
      ["thiếu aria-controls", good.replace(' aria-controls="moreMenu"', "")],
      ["aria-controls trỏ sai id", good.replace('aria-controls="moreMenu"', 'aria-controls="menuKhac"')],
      ["mất #pantryCount", good.replace('<span id="pantryCount">0</span>', "0")],
      ["mất #btnGoogleBack", good.replace('id="btnGoogleBack"', 'id="x"')],
      // vòng 2: mỗi id mới mất → đỏ
      ["mất #btnLookup", good.replace('id="btnLookup"', 'id="x"')],
      ["mất #btnMore", good.replace('id="btnMore" ', "")],
      ["mất #moreMenu (cả aria-controls trỏ vào)", good.replace('id="moreMenu" ', "")],
      ["mất #btnGoogleSignIn", good.replace('id="btnGoogleSignIn"', 'id="x"')],
      ["mất #googleLoginErr", good.replace('id="googleLoginErr"', 'id="x"')],
      ["mất #lookupTitle", good.replace('id="lookupTitle" ', "")]
    ];
    for (const [name, html] of bad) assert.notDeepEqual(checkHeader(html), [], name);
    // mỗi id mới mất thì câu lỗi nêu đúng id đó
    for (const id of ["btnLookup", "btnMore", "moreMenu", "btnGoogleSignIn", "googleLoginErr", "lookupTitle"]) {
      const html = good.replace(new RegExp(`id="${id}"`), 'id="x"');
      assert.ok(checkHeader(html).includes(`thiếu #${id}`), id);
    }
  });

  test('(a2) màn mặc định của main.js (`let screenNow`) khớp màn không hidden trong index.html', () => {
    assert.deepEqual(checkDefaultScreen(MAIN, HTML), []);
  });
  test("(a2) luật bắt được chuỗi mẫu sai", () => {
    const html = '<section id="screenGoogle"></section><div id="screenLookup" hidden></div>'
      + '<section id="screenPantry" hidden></section><section id="screenCompare" hidden></section>';
    const main = 'const a = 1;\nlet screenNow = "google";\nconst backInfo = {};\n';
    assert.deepEqual(checkDefaultScreen(main, html), []);
    const bad = [
      ["main.js còn màn mặc định cũ lookup", main.replace('"google"', '"lookup"'), html],
      ["thiếu dòng screenNow", main.replace("let screenNow", "let screenX"), html],
      ["screenNow tên lạ", main.replace('"google"', '"googl"'), html],
      ["HTML để Tra Google ẩn", main, html.replace('id="screenGoogle">', 'id="screenGoogle" hidden>')],
      ["HTML để Tủ đồ hiện", main, html.replace('id="screenPantry" hidden', 'id="screenPantry"')]
    ];
    for (const [name, m, h] of bad) assert.notDeepEqual(checkDefaultScreen(m, h), [], name);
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
    // Vòng 2 (G3): comment chứa "function startGoogleLogin" đứng TRƯỚC định nghĩa không làm luật lấy nhầm khối
    // (bản cũ dùng indexOf: lấy khối "{ bản cũ }" của comment → báo sai dù code đúng).
    const noisy = { "main.js": "// function startGoogleLogin { bản cũ }\n" + fn + box + main };
    assert.deepEqual(checkLogin(noisy), [], "comment trước định nghĩa");
    // ... và hàm chỉ có trong comment (định nghĩa thật là hằng mũi tên) thì đỏ
    const onlyComment = '// function startGoogleLogin() { bản cũ, nay là hằng\nconst startGoogleLogin = async () => {\n'
      + '  const { error } = await c.auth.signInWithOAuth({ provider: "google" });\n};\n';
    assert.notDeepEqual(checkLogin({ "main.js": onlyComment + box + main }), [], "hàm chỉ có trong comment");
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

  test("(e, vòng 3) showScreen ghi màn trước qua shouldRecordBack, backInfo[…] = đúng 1 chỗ ngay sau lời gọi", () => {
    assert.deepEqual(checkBackWiring(MAIN), []);
  });
  test("(e) luật bắt được chuỗi mẫu sai", () => {
    const imp = 'import { a } from "./a.js";\nimport { shouldRecordBack } from "./screen-back.js";\n';
    const fn = "async function showScreen(key, focusEl, { opener = null, isBack = false } = {}) {\n"
      + "  const target = SCREENS[key];\n"
      + "  if (shouldRecordBack(backInfo, screenNow, key, isBack)) backInfo[key] = { key: screenNow, opener };\n"
      + "  screenNow = key;\n}\n";
    const note = "// backInfo[key] = { key: màn trước, opener } ghi lúc vào màn key\n";
    const good = imp + note + "const backInfo = {};\n" + fn;
    assert.deepEqual(checkBackWiring(good), [], "comment có chữ backInfo[key] = không tính");
    const bad = [
      ["không import (như vòng 2)", good.replace('import { shouldRecordBack } from "./screen-back.js";\n', "")],
      ["import trong comment", good.replace("import { shouldRecordBack }", "// import { shouldRecordBack }")],
      ["còn điều kiện vòng 2",
        good.replace("if (shouldRecordBack(backInfo, screenNow, key, isBack))", "if (!isBack && backInfo[screenNow]?.key !== key)")],
      ["gán thêm 1 chỗ ngoài showScreen", good + "function goBack(k) { backInfo[k] = null; }\n"],
      ["gán tách khỏi lời gọi",
        good.replace("  if (shouldRecordBack(backInfo, screenNow, key, isBack)) backInfo[key] = { key: screenNow, opener };\n",
          "  const rec = shouldRecordBack(backInfo, screenNow, key, isBack);\n  if (rec || isBack) backInfo[key] = { key: screenNow, opener };\n")],
      ["gọi với tham số khác",
        good.replace("shouldRecordBack(backInfo, screenNow, key, isBack))", "shouldRecordBack(backInfo, screenNow, key, false))")],
      // vòng 4 (G-a): ghi backInfo bằng dạng khác `backInfo[…] =` (vd trong handler "So sánh với sản phẩm khác")
      ["gán backInfo.<tên> = ngoài showScreen", good + 'function openCmp() { backInfo.compare = { key: "lookup" }; }\n'],
      ["gán backInfo . <tên> = có khoảng trắng", good + "function f() { backInfo . pantry = null; }\n"],
      ["Object.assign(backInfo …)", good + 'function f() { Object.assign(backInfo, { compare: { key: "lookup" } }); }\n'],
      ["Object.assign( backInfo …) có khoảng trắng", good + "function f() { Object . assign ( backInfo, {} ); }\n"],
      ["delete backInfo[…]", good + "function f(k) { delete backInfo[k]; }\n"],
      ["delete backInfo.<tên>", good + "function f() { delete backInfo.compare; }\n"],
      // vòng 4 (G-b): screenNow = key đứng TRƯỚC lời gọi → from === to, hàm luôn trả false
      ["đổi chỗ screenNow = key lên trước lời gọi",
        good.replace("  if (shouldRecordBack(backInfo, screenNow, key, isBack)) backInfo[key] = { key: screenNow, opener };\n  screenNow = key;\n",
          "  screenNow = key;\n  if (shouldRecordBack(backInfo, screenNow, key, isBack)) backInfo[key] = { key: screenNow, opener };\n")],
      ["thiếu screenNow = key trong showScreen", good.replace("  screenNow = key;\n", "")],
      // vòng 5 (G2 reviewer vòng 4): gán logic (??= ||= &&=) và gán vào trường con (backInfo[k].key =,
      // backInfo.compare.key =) lọt luật vòng 4; dạng trường con tạo lại được cặp Tủ đồ / So sánh trỏ về nhau
      ["backInfo[k] ??= x", good + "function f(k, x) { backInfo[k] ??= x; }\n"],
      ["backInfo.compare ||= x", good + "function f(x) { backInfo.compare ||= x; }\n"],
      ["backInfo[k] &&= x", good + "function f(k, x) { backInfo[k] &&= x; }\n"],
      ['backInfo[k].key = "pantry"', good + 'function f(k) { backInfo[k].key = "pantry"; }\n'],
      ['backInfo.compare.key = "pantry"', good + 'function f() { backInfo.compare.key = "pantry"; }\n'],
      ["backInfo . compare . key = 1", good + "function f() { backInfo . compare . key = 1; }\n"]
    ];
    // các mẫu sai trên phải là mẫu khác bản good (tránh replace không khớp thành mẫu "sai" bằng chính good)
    for (const [name, src] of bad) assert.notEqual(src, good, `mẫu sai "${name}" trùng bản good`);
    // liệt kê đủ mọi mẫu sai lọt (không dừng ở mẫu đầu)
    assert.deepEqual(bad.filter(([, src]) => checkBackWiring(src).length === 0).map(([name]) => name), [], "mẫu sai lọt luật");
    // so sánh / đọc backInfo (không phải gán) vẫn được: ===, =>, ?.key
    const reads = good + "function g(k) { return backInfo.compare?.key === k || backInfo.pantry == null; }\n"
      + "const h = () => backInfo[screenNow];\n"
      // vòng 5: các dạng đọc / so sánh dễ nhầm với toán tử gán mới (||, ?., ==, <=, >=, !=)
      + 'function i(key, k, a, b, x, y) { const r = backInfo[key] || { key: "google" };\n'
      + "  return [r, backInfo.compare?.key === k, backInfo.pantry == null, backInfo[a] <= b, backInfo[a] >= b, backInfo.x != y]; }\n";
    assert.deepEqual(checkBackWiring(reads), [], "đọc / so sánh backInfo không tính là gán");
    for (const [name, src] of bad) assert.notDeepEqual(checkBackWiring(src), [], name);
  });

  test('(f, vòng 3) #lookupTitle có tabindex="-1" và nằm trong #screenLookup', () => {
    assert.deepEqual(checkLookupTitle(HTML), []);
  });
  test("(f) luật bắt được chuỗi mẫu sai", () => {
    const good = '<div id="screenLookup" role="region" aria-labelledby="lookupTitle" hidden>\n'
      + '<h2 id="lookupTitle" class="visually-hidden" tabindex="-1">Quét mã vạch</h2>\n'
      + '<section><div id="reader"></div><div class="actions"><button>x</button></div></section>\n'
      + "<section id=\"history\"><h2>Đã quét</h2></section>\n</div>\n<section id=\"screenPantry\" hidden></section>";
    assert.deepEqual(checkLookupTitle(good), []);
    const outside = good.replace('<h2 id="lookupTitle" class="visually-hidden" tabindex="-1">Quét mã vạch</h2>\n', "")
      .replace('<section id="screenPantry"', '<h2 id="lookupTitle" class="visually-hidden" tabindex="-1">Quét mã vạch</h2><section id="screenPantry"');
    const bad = [
      ["thiếu tabindex", good.replace(' tabindex="-1"', "")],
      ['tabindex="0" (vào thứ tự Tab)', good.replace('tabindex="-1"', 'tabindex="0"')],
      ["nằm ngoài #screenLookup", outside],
      ["mất #lookupTitle", good.replace('id="lookupTitle" ', "")]
    ];
    for (const [name, html] of bad) assert.notDeepEqual(checkLookupTitle(html), [], name);
  });
});
