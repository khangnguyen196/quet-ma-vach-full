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
} = khung;

const here = path.dirname(fileURLToPath(import.meta.url));
const noFile = path.join(here, "khong-co-file-nay.md");
const fake = (all, du, sai = 0) => ({ all, A: 0, B: 0, du: { all: du, A: 0, B: 0 }, sai: { all: sai, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 } });
const ALL6 = Object.keys(REAL_CASES);
const M5_REAL = ["vifon", "chorokwon", "chorokwonPhone", "coop"];

describe("chấm ca thật (L3) trên chuỗi mẫu", () => {
  test("6 ca, Vinamilk có 2 bộ A / B; ca bắt buộc = mọi bản Co.op + Chorokwon", () => {
    assert.deepEqual(ALL6, ["vifon", "chorokwon", "chorokwonPhone", "coop", "coopPhone", "vinamilk"]);
    assert.deepEqual(REAL_CASES.vinamilk.sets, ["A", "B"]);
    assert.deepEqual([...MUST_PASS], ["chorokwon", "chorokwonPhone", "coop", "coopPhone"]);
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

describe("luật chọn L5", () => {
  const M5 = fake(49, 18, 4);
  test("cổng: chính ≥ 49, đủ ≥ 18, sai ≤ 4, ca thật > M5, đạt mọi bản Co.op + Chorokwon", () => {
    assert.deepEqual(GATE, { all: 49, du: 18, saiMax: 4 });
    const R = fakeReal({ M5: M5_REAL, N1: ALL6 });
    assert.equal(chooseN({ M5, N1: fake(48, 30) }, R).chon, "M5");
    assert.equal(chooseN({ M5, N1: fake(49, 17) }, R).chon, "M5");
    assert.equal(chooseN({ M5, N1: fake(49, 18, 5) }, R).chon, "M5");
    assert.equal(chooseN({ M5, N1: fake(60, 36) }, fakeReal({ M5: M5_REAL, N1: M5_REAL })).chon, "M5");
    // 5 ca thật > 4 nhưng trượt Co.op điện thoại → không đạt
    assert.equal(chooseN({ M5, N1: fake(60, 36) }, fakeReal({ M5: M5_REAL, N1: ["vifon", "chorokwon", "chorokwonPhone", "coop", "vinamilk"] })).chon, "M5");
    assert.equal(chooseN({ M5, N1: fake(49, 18, 4) }, R).chon, "N1");
  });
  test("phá hòa: ca thật → đạt đủ → đạt chính → đơn giản hơn (N1 < N2 < N3 < N6 < N4 < N5)", () => {
    assert.deepEqual([...METHOD_ORDER], ["N1", "N2", "N3", "N4", "N5", "N6"]);
    assert.deepEqual([...SIMPLE_ORDER], ["N1", "N2", "N3", "N6", "N4", "N5"]);
    const five = [...M5_REAL, "coopPhone"];
    assert.equal(chooseN({ M5, N3: fake(60, 36), N5: fake(49, 18) }, fakeReal({ M5: M5_REAL, N3: five, N5: ALL6 })).chon, "N5");
    assert.equal(chooseN({ M5, N5: fake(49, 19), N6: fake(50, 18) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 })).chon, "N5");
    assert.equal(chooseN({ M5, N5: fake(50, 18), N6: fake(49, 18) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 })).chon, "N5");
    assert.equal(chooseN({ M5, N5: fake(49, 18), N6: fake(49, 18) }, fakeReal({ M5: M5_REAL, N5: ALL6, N6: ALL6 })).chon, "N6");
    assert.equal(chooseN({ M5, N4: fake(49, 18), N6: fake(49, 18) }, fakeReal({ M5: M5_REAL, N4: ALL6, N6: ALL6 })).chon, "N6");
    assert.equal(chooseN({ M5, N1: fake(49, 18), N3: fake(49, 18) }, fakeReal({ M5: M5_REAL, N1: ALL6, N3: ALL6 })).chon, "N1");
  });
  test("realCount đếm đạt + ca bắt buộc", () => {
    assert.deepEqual(realCount(fakeReal({ M5: M5_REAL }), "M5"), { dat: 4, batBuoc: false });
    assert.deepEqual(realCount(fakeReal({ N6: ALL6 }), "N6"), { dat: 6, batBuoc: true });
  });
});

describe("cổng thoát mã 3 (L7)", () => {
  test("RULE_SHA256 = sha256 file luật đã commit; 5 file luật + 6 fixture khớp", () => {
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
    assert.equal(ruleProblem(), null);
    assert.equal(fixtureProblem(), null);
    assert.deepEqual(Object.keys(FIXTURES), ["vifon", "chorokwon", "coop", "coopPhone", "chorokwonPhone", "vinamilk"]);
  });
  test("sha / file luật giả → mã 3", () => {
    for (const k of ["ruleSha", "ks2Sha", "kctSha", "tgSha", "lechSha"]) assert.equal(gateCode(ruleProblem({ [k]: "0".repeat(64) })), 3, k);
    for (const k of ["ruleFile", "ks2File", "kctFile", "tgFile", "lechFile"]) assert.equal(gateCode(ruleProblem({ [k]: noFile })), 3, k);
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
