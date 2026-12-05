// Test phần thuần của kwe-sua-3-do.mjs (đợt kwe-sua-3 vòng 1): chấm ca thật (L3), luật chọn L5, cổng thoát mã 3 (L7)
// bằng giá trị / gate giả, --kiem. Không đọc chữ OCR thật của 60 ca ở D:\tmp, không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as khung from "../kwe-sua-3-do.mjs";

const {
  judgeReal, chooseN, ruleProblem, fixtureProblem, oldProblem, vinamilkProblem, readOldKs2, gateCode, realCount, fakeReal,
  RULE_FILE, RULE_SHA256, METHOD_ORDER, SIMPLE_ORDER, OLD_EXPECT, GATE, FIXTURES, REAL_CASES, MUST_PASS,
  REAL_COUNTED, LECH1_FILE, LECH1_SHA256,
} = khung;

const here = path.dirname(fileURLToPath(import.meta.url));
const noFile = path.join(here, "khong-co-file-nay.md");
const fake = (all, du, sai = 0) => ({ all, A: 0, B: 0, du: { all: du, A: 0, B: 0 }, sai: { all: sai, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 } });
/** Lệch luật 1: thêm bản ẩn `${cách}-an` (mặc định = bản chính) cho mọi cách của totals. */
const withAn = (totals, an = {}) => {
  const out = { ...totals };
  for (const [m, t] of Object.entries(totals)) out[`${m}-an`] = an[m] ?? t;
  return out;
};
const ALL6 = Object.keys(REAL_CASES);
const M5_REAL = ["vifon", "chorokwon", "chorokwonPhone", "coop"];

describe("chấm ca thật (L3) trên chuỗi mẫu", () => {
  test("6 ca, Vinamilk có 2 bộ A / B; lệch luật 1: đếm 4 ca, bắt buộc Co.op + Chorokwon (cả dựng tay) + Vinamilk", () => {
    assert.deepEqual(ALL6, ["vifon", "chorokwon", "chorokwonPhone", "coop", "coopPhone", "vinamilk"]);
    assert.deepEqual(REAL_CASES.vinamilk.sets, ["A", "B"]);
    assert.deepEqual([...REAL_COUNTED], ["vifon", "chorokwon", "coop", "vinamilk"]);
    assert.deepEqual([...MUST_PASS], ["chorokwon", "chorokwonPhone", "coop", "coopPhone", "vinamilk"]);
  });
  test("Vinamilk: cần 'vinamilk' đứng riêng", () => {
    assert.equal(judgeReal("vinamilk", "SUSU Vinamilk 80ml").dat, true);
    assert.equal(judgeReal("vinamilk", "SUSU HUONG VIÉT QUÁT CHUOI SUÚA CHUA 80ml").dat, false);
    assert.equal(judgeReal("vinamilk", "Vina Milk").dat, false);
    assert.equal(judgeReal("vinamilk", "VINAMILKS").dat, false); // mẫu sai: chấm chuỗi con sẽ cho đạt
  });
  test("rác / won / > 8 từ", () => {
    assert.deepEqual(judgeReal("chorokwon", "RON TEA KOREA WON LOC CLOSE").rac, ["ron", "korea", "won", "close"]);
    assert.equal(judgeReal("chorokwon", "CHO LOC WON TEA").dat, true);
    assert.equal(judgeReal("coop", "COOP a b c d e f g h").dat, false);
    assert.equal(judgeReal("coop", "").dat, false);
    assert.throws(() => judgeReal("khac", "x"));
  });
});

describe("luật chọn (L5 đã thay bằng lệch luật 1)", () => {
  const M5 = fake(49, 18, 4);
  const pick = (totals, real, an) => chooseN(withAn(totals, an), real);
  test("cổng: chính ≥ 49, đủ ≥ 18, sai ≤ 4, ca đếm (4) > M5, đạt 5 ca bắt buộc, bản ẩn ≥ M5-ẩn", () => {
    assert.deepEqual(GATE, { all: 49, du: 18, saiMax: 4 });
    const R = fakeReal({ M5: M5_REAL, N1: ALL6 });
    assert.equal(pick({ M5, N1: fake(48, 30) }, R).chon, "M5");
    assert.equal(pick({ M5, N1: fake(49, 17) }, R).chon, "M5");
    assert.equal(pick({ M5, N1: fake(49, 18, 5) }, R).chon, "M5");
    assert.equal(pick({ M5, N1: fake(60, 36) }, fakeReal({ M5: M5_REAL, N1: M5_REAL })).chon, "M5");
    // 5 ca thật nhưng trượt Co.op điện thoại (bắt buộc) → không đạt
    assert.equal(pick({ M5, N1: fake(60, 36) }, fakeReal({ M5: M5_REAL, N1: ["vifon", "chorokwon", "chorokwonPhone", "coop", "vinamilk"] })).chon, "M5");
    assert.equal(pick({ M5, N1: fake(49, 18, 4) }, R).chon, "N1");
  });
  test("lệch luật 1: N3 60 / 30 / 0, đạt 4 bắt buộc cũ + Co.op điện thoại nhưng TRƯỢT Vinamilk → giữ M5", () => {
    const five = ["vifon", "chorokwon", "chorokwonPhone", "coop", "coopPhone"];
    const c = pick({ M5, N3: fake(60, 30, 0) }, fakeReal({ M5: M5_REAL, N3: five }));
    assert.equal(c.chon, "M5");
    const x = c.xet.find((v) => v.cach === "N3");
    assert.equal(x.dieuKien.batBuoc, false);
    assert.equal(x.dieuKien.caThat, false); // 4 ca đếm: vifon, chorokwon, coop = 3, bằng M5
    // ca chứng minh bắt được: cùng số mà đạt Vinamilk → chọn N3
    assert.equal(pick({ M5, N3: fake(60, 30, 0) }, fakeReal({ M5: M5_REAL, N3: [...five, "vinamilk"] })).chon, "N3");
  });
  test("lệch luật 1: N6 đạt 5 ca bắt buộc + 4 / 4 ca đếm nhưng bản ẩn thấp hơn M5-ẩn → giữ M5", () => {
    const R = fakeReal({ M5: M5_REAL, N6: ALL6 });
    const tot = { M5, N6: fake(55, 25, 0) };
    const anM5 = fake(47, 16, 4);
    assert.equal(pick(tot, R, { M5: anM5, N6: fake(46, 30, 0) }).chon, "M5", "ẩn đạt chính 46 < 47");
    assert.equal(pick(tot, R, { M5: anM5, N6: fake(60, 15, 0) }).chon, "M5", "ẩn đạt đủ 15 < 16");
    const c = pick(tot, R, { M5: anM5, N6: fake(46, 30, 0) });
    assert.equal(c.xet.find((v) => v.cach === "N6").dieuKien.banAn, false);
    // ca chứng minh bắt được: bản ẩn bằng M5-ẩn → N6
    assert.equal(pick(tot, R, { M5: anM5, N6: fake(47, 16, 0) }).chon, "N6");
    // thiếu bản ẩn → không đạt (không lặng lẽ bỏ điều kiện)
    assert.equal(chooseN(tot, R).chon, "M5");
  });
  test("phá hòa: ca đếm → đạt đủ → đạt chính → đơn giản hơn (N1 < N2 < N3 < N6 < N4 < N5)", () => {
    assert.deepEqual([...METHOD_ORDER], ["N1", "N2", "N3", "N4", "N5", "N6"]);
    assert.deepEqual([...SIMPLE_ORDER], ["N1", "N2", "N3", "N6", "N4", "N5"]);
    const five = [...M5_REAL, "coopPhone"];
    assert.equal(pick({ M5, N3: fake(60, 36), N5: fake(49, 18) }, fakeReal({ M5: M5_REAL, N3: five, N5: ALL6 })).chon, "N5");
    assert.equal(pick({ M5, N5: fake(49, 19), N6: fake(50, 18) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 })).chon, "N5");
    assert.equal(pick({ M5, N5: fake(50, 18), N6: fake(49, 18) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 })).chon, "N5");
    assert.equal(pick({ M5, N4: fake(49, 18), N6: fake(49, 18) }, fakeReal({ M5: M5_REAL, N4: ALL6, N6: ALL6 })).chon, "N6");
    assert.equal(pick({ M5, N1: fake(49, 18), N3: fake(49, 18) }, fakeReal({ M5: M5_REAL, N1: ALL6, N3: ALL6 })).chon, "N1");
    // ca đếm: N5 đạt vifon (4 / 4), N6 trượt vifon (3 / 4, chỉ hơn M5 nếu M5 trượt thêm) → N5 dù N6 đạt đủ cao hơn
    const noVifon = ALL6.filter((n) => n !== "vifon");
    const m5Two = ["vifon", "chorokwon", "chorokwonPhone"];
    assert.equal(pick({ M5, N5: fake(49, 18), N6: fake(60, 36) }, fakeReal({ M5: m5Two, N5: ALL6, N6: noVifon })).chon, "N5");
  });
  test("lệch luật 1: N5 và N6 cùng đạt mọi điều kiện, cùng số → N6 (đơn giản hơn)", () => {
    const R = fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 });
    assert.equal(pick({ M5, N5: fake(49, 18), N6: fake(49, 18) }, R).chon, "N6");
    // ca chứng minh bắt được: N6 kém 1 đạt đủ → N5; N6 trượt bản ẩn → N5
    assert.equal(pick({ M5, N5: fake(49, 18), N6: fake(49, 17) }, R).chon, "N5");
    assert.equal(pick({ M5, N5: fake(49, 18), N6: fake(49, 18) }, R, { N6: fake(48, 18) }).chon, "N5");
  });
  test("realCount: dat = 4 ca đếm, dat6 = 6 ca (chỉ báo), batBuoc = 5 ca bắt buộc", () => {
    assert.deepEqual(realCount(fakeReal({ M5: M5_REAL }), "M5"), { dat: 3, dat6: 4, batBuoc: false });
    assert.deepEqual(realCount(fakeReal({ N6: ALL6 }), "N6"), { dat: 4, dat6: 6, batBuoc: true });
    assert.deepEqual(realCount(fakeReal({ N1: ALL6.filter((n) => n !== "vinamilk") }), "N1"), { dat: 3, dat6: 5, batBuoc: false });
  });
});

describe("cổng thoát mã 3 (L7)", () => {
  test("RULE_SHA256 = sha256 file luật đã commit; 6 file luật (gồm lệch luật 1) + 6 fixture khớp", () => {
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
    assert.equal(ruleProblem(), null);
    assert.equal(fixtureProblem(), null);
    assert.deepEqual(Object.keys(FIXTURES), ["vifon", "chorokwon", "coop", "coopPhone", "chorokwonPhone", "vinamilk"]);
  });
  test("sha / file luật giả → mã 3", () => {
    for (const k of ["ruleSha", "ks2Sha", "kctSha", "tgSha", "lechSha"]) assert.equal(gateCode(ruleProblem({ [k]: "0".repeat(64) })), 3, k);
    for (const k of ["ruleFile", "ks2File", "kctFile", "tgFile", "lechFile"]) assert.equal(gateCode(ruleProblem({ [k]: noFile })), 3, k);
  });
  test("lệch luật 1: LECH1_SHA256 = sha256 file đã commit; file thiếu hoặc sha256 sai → mã 3", () => {
    assert.equal(path.basename(LECH1_FILE), "kwe-sua-3-luat-lech-1.md");
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(LECH1_FILE)).digest("hex"), LECH1_SHA256);
    assert.equal(gateCode(ruleProblem({ lech1Sha: "0".repeat(64) })), 3);
    assert.equal(gateCode(ruleProblem({ lech1File: noFile })), 3);
    assert.match(ruleProblem({ lech1File: noFile }), /kwe-sua-3-luat-lech-1\.md/);
  });
  test("fixture sha giả / thiếu file → mã 3", () => {
    assert.equal(gateCode(fixtureProblem({ ...FIXTURES, coopPhone: { ...FIXTURES.coopPhone, sha256: "1".repeat(64) } })), 3);
    assert.equal(gateCode(fixtureProblem({ x: { file: noFile, sha256: "0".repeat(64) } })), 3);
  });
  test("K2 + M5 chạy lại: đúng 49 / 18 / 4 + câu trùng → null; lệch → mã 3, không in câu", () => {
    assert.deepEqual(OLD_EXPECT, { all: 49, du: 18, sai: 4 });
    const now = { "A/1": { K2: "câu một", M5: "câu hai" }, "B/1": { K2: "câu ba", M5: "câu bốn" } };
    const T = { K2: fake(49, 18, 4), M5: fake(49, 18, 4) };
    assert.equal(oldProblem(T, now, JSON.parse(JSON.stringify(now))), null);
    assert.equal(gateCode(oldProblem({ ...T, M5: fake(50, 18, 4) }, now, now)), 3);
    assert.equal(gateCode(oldProblem({ ...T, K2: fake(49, 19, 4) }, now, now)), 3);
    assert.equal(gateCode(oldProblem({ K2: T.K2 }, now, now)), 3);
    const p = oldProblem(T, now, { ...now, "B/1": { K2: "câu ba", M5: "câu khác" } });
    assert.equal(gateCode(p), 3);
    assert.match(p, /M5.*B\/1/);
    assert.ok(!p.includes("câu khác") && !p.includes("câu bốn"));
    assert.equal(gateCode(oldProblem(T, now, { "A/1": now["A/1"] })), 3);
    assert.equal(gateCode(oldProblem(T, now, null)), 3);
  });
  test("readOldKs2: không có file / sha lệch → câu lỗi (mã 3)", () => {
    assert.equal(typeof readOldKs2(noFile), "string");
    assert.equal(typeof readOldKs2(RULE_FILE, "0".repeat(64)), "string");
  });
  test("fixture Vinamilk phải trùng chữ + khung OCR (bỏ trường thừa); lệch → mã 3", () => {
    const vin = JSON.parse(fs.readFileSync(FIXTURES.vinamilk.file, "utf8")).items;
    const withExtra = { A: vin.A.map((it) => ({ ...it, box: {} })), B: vin.B };
    assert.equal(vinamilkProblem(vin, withExtra), null);
    const bad = JSON.parse(JSON.stringify(vin));
    bad.A[1].poly[0][0] += 1;
    assert.equal(gateCode(vinamilkProblem(vin, bad)), 3);
    assert.equal(gateCode(vinamilkProblem(vin, { A: vin.A })), 3);
  });
});

describe("doMeasure: đường thoát mã 3 (gate giả)", () => {
  // KHÔNG gọi doMeasure khi chưa chắc tham số gate được dùng (bản thiếu tham số sẽ chạy gatePhase thật: đọc D:\tmp,
  // git, có thể đo thật). Mỗi test kiểm chữ ký trong nguồn TRƯỚC khi gọi; gate giả chỉ ném hoặc trả { code }.
  const src = fs.readFileSync(path.join(here, "..", "kwe-sua-3-do.mjs"), "utf8");
  const requireGateParam = () => {
    assert.match(src, /export async function doMeasure\(\{ overwrite = false, gate = gatePhase \} = \{\}\)/);
    assert.match(src, /\n {4}g = gate\(\{ overwrite \}\);\n/);
  };
  const quiet = async (fn) => {
    const err = console.error;
    const log = console.log;
    const lines = [];
    console.error = (...a) => lines.push(a.join(" "));
    console.log = () => {};
    try { return { code: await fn(), lines }; } finally { console.error = err; console.log = log; }
  };
  test("gate ném → 3, gọi đúng 1 lần với { overwrite }", async () => {
    requireGateParam();
    const calls = [];
    const { code, lines } = await quiet(() => khung.doMeasure({ overwrite: true, gate: (a) => { calls.push(a); throw new Error("thiếu file giả"); } }));
    assert.equal(code, 3);
    assert.deepEqual(calls, [{ overwrite: true }]);
    assert.ok(lines.some((l) => l.includes("thiếu file giả")));
    for (const v of ["chuỗi", 7, null, undefined]) {
      assert.equal((await quiet(() => khung.doMeasure({ gate: () => { throw v; } }))).code, 3, String(v));
    }
  });
  test("gate trả { code: 3 } → 3; { code: 1 } → 1; overwrite mặc định false", async () => {
    requireGateParam();
    const calls = [];
    assert.equal((await quiet(() => khung.doMeasure({ gate: (a) => { calls.push(a); return { code: 3 }; } }))).code, 3);
    assert.deepEqual(calls, [{ overwrite: false }]);
    assert.equal((await quiet(() => khung.doMeasure({ gate: () => ({ code: 1 }) }))).code, 1);
  });
  test("dòng chạy CLI không truyền gate; cổng đọc commit sau kiểm worktree sạch; file kết quả có commit", () => {
    requireGateParam();
    assert.match(src, /code = await doMeasure\(\{ overwrite: argv\.includes\("--ghi-de"\) \}\);/);
    const gate = src.slice(src.indexOf("function gatePhase"), src.indexOf("export async function doMeasure"));
    const clean = gate.indexOf("gitClean()");
    const head = gate.indexOf("const commit = gitHead();");
    assert.ok(clean >= 0 && head > clean);
    assert.ok(gate.includes("vinamilkProblem(") && gate.includes("oldProblem(") && gate.includes("ocrShaProblem("));
    assert.match(src, /\n {4}at: new Date\(\)\.toISOString\(\),\n {4}commit,\n/);
    assert.match(khung.gitHead(), /^[0-9a-f]{40}$/);
  });
  test("không gọi mạng / SerpApi / máy chủ OCR (đọc nguồn)", () => {
    assert.ok(!/fetch\(|https?:\/\/|serpapi|\/ocr\b/i.test(src.replace(/^\/\/.*$/gm, "")));
  });
});

describe("L8 (lệch luật 1): cụm hãng N5 từng ca, chỉ báo", () => {
  test("realCasesOf ghi cụm hãng N5 mỗi bộ = kw.nBrandWords (danh mục thật, chỉ fixture)", async () => {
    const { buildContext, CATALOG_FILE } = await import("../tra-google-do.mjs");
    const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
    const ctx = buildContext(products, [], null);
    const real = khung.realCasesOf(ctx.rIndex, products);
    assert.deepEqual(real.vinamilk.cumHang, { A: ["Vinamilk"], B: ["Vinamilk"] });
    assert.deepEqual(real.coop.cumHang, { "-": ["Select", "COOP"] });
    // N5 bắt đầu bằng đúng cụm hãng đã in
    for (const s of ["A", "B"]) assert.ok(real.vinamilk.truyVan[s].N5.startsWith("Vinamilk "));
  });
  test("--do in + ghi cụm hãng 60 ca (đọc nguồn)", () => {
    const src = fs.readFileSync(path.join(here, "..", "kwe-sua-3-do.mjs"), "utf8");
    const run = src.slice(src.indexOf("export async function doMeasure"));
    assert.ok(run.includes("kw.nBrandWords("), "doMeasure phải gọi kw.nBrandWords");
    assert.ok(run.includes("cumHang"), "doMeasure phải ghi cumHang");
  });
});

describe("--kiem", () => {
  test("đạt (mã 0); dòng 'Chọn giả' ghi rõ KHÔNG phải kết quả đo", () => {
    const log = console.log;
    const lines = [];
    console.log = (...a) => lines.push(a.join(" "));
    try { assert.equal(khung.kiem(), 0); } finally { console.log = log; }
    const pick = lines.filter((l) => l.includes("Chọn giả"));
    assert.equal(pick.length, 1);
    assert.match(pick[0], /Chọn giả \(KHÔNG phải kết quả đo\)/);
  });
});
