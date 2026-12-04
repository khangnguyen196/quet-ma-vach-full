// Test phần thuần của kwe-sua-2-do.mjs (đợt kwe-sua-2 vòng 1): chấm ca thật (L3) trên chuỗi mẫu, luật chọn L5, cổng
// thoát mã 3 (L7) bằng giá trị / gate giả, --kiem. Không đọc chữ OCR thật của 60 ca ở D:\tmp, không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as khung from "../kwe-sua-2-do.mjs";

const {
  judgeReal, chooseM, ruleProblem, fixtureProblem, k2Problem, geoRowsProblem, readOldK2, gateCode, realCount,
  RULE_FILE, RULE_SHA256, METHOD_ORDER, K2_EXPECT, GATE, REAL_FIXTURES, REAL_JUNK,
} = khung;

const here = path.dirname(fileURLToPath(import.meta.url));
const noFile = path.join(here, "khong-co-file-nay.md");
const fake = (all, du, sai = 0) => ({ all, A: 0, B: 0, du: { all: du, A: 0, B: 0 }, sai: { all: sai, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 } });
/** real giả: { cách: [số ca đạt, số ca có từ món] } → dạng realCasesOf (3 ca). */
const fakeReal = (spec) => Object.fromEntries(["vifon", "chorokwon", "coop"].map((n, i) => [n, {
  cham: Object.fromEntries(Object.entries(spec).map(([m, [d, mon]]) => [m, { dat: i < d, monAn: i < mon }])),
}]));

describe("chấm ca thật (L3) trên chuỗi mẫu", () => {
  test("Chorokwon: đủ bộ ba cho / loc / won hoặc 'chorokwon', không rác", () => {
    assert.equal(judgeReal("chorokwon", "CHO LOC WON TEA").dat, true);
    assert.equal(judgeReal("chorokwon", "cho-loc-won honey citron tea").dat, true); // norm tách theo '-'
    assert.equal(judgeReal("chorokwon", "Chorokwon citron tea").dat, true);
    assert.equal(judgeReal("chorokwon", "CHOLOCWON TEA").dat, false); // viết liền không phải 'chorokwon'
  });
  test("Chorokwon: câu K2 trên điện thoại trượt, nêu đủ rác", () => {
    const j = judgeReal("chorokwon", "RON TEA KOREA WON LOC CLOSE");
    assert.equal(j.dat, false);
    assert.deepEqual(j.rac, ["ron", "korea", "won", "close"]);
  });
  test("'won' là rác chỉ khi thiếu bộ ba; rác khác luôn trượt", () => {
    assert.deepEqual(judgeReal("chorokwon", "LOC WON TEA").rac, ["won"]);
    assert.deepEqual(judgeReal("chorokwon", "CHO LOC WON TEA").rac, []);
    for (const w of REAL_JUNK) assert.equal(judgeReal("chorokwon", `CHO LOC WON ${w}`).dat, false, w);
    assert.deepEqual([...REAL_JUNK], ["close", "korea", "ron", "open", "made"]);
  });
  test("Co.op: cần 'coop'; Vifon: cần 'vifon'; 1 ≤ số từ ≤ 8", () => {
    assert.equal(judgeReal("coop", "Select Mui Bin Tinh Sãy IODIZES REFINED SEA").dat, false);
    assert.equal(judgeReal("coop", "COOP Select Muối Biển Tinh Sấy").dat, true);
    assert.equal(judgeReal("coop", "COOP a b c d e f g h").dat, false);
    assert.equal(judgeReal("coop", "").dat, false);
    assert.equal(judgeReal("vifon", "VIFON Cháo 70g").dat, true);
    assert.equal(judgeReal("vifon", "Vi Fon Cháo").dat, false);
  });
  test("từ tên món chỉ là chỉ báo (không làm cổng)", () => {
    assert.equal(judgeReal("coop", "COOP").monAn, false);
    assert.equal(judgeReal("coop", "COOP").dat, true);
    assert.equal(judgeReal("coop", "COOP Biển").monAn, true);
    assert.equal(judgeReal("vifon", "VIFON Nấm").monAn, true);
  });
  test("mẫu sai chạy qua judgeReal thật: chấm theo chuỗi con sẽ sai ở các câu này (test bắt được)", () => {
    // chuỗi con thấy 'ron' trong 'citron' → bộ chấm chuỗi con cho trượt; judgeReal chấm theo từ đứng riêng → đạt
    assert.deepEqual(judgeReal("chorokwon", "CHO LOC WON citron").rac, []);
    assert.equal(judgeReal("chorokwon", "CHO LOC WON citron").dat, true);
    // chuỗi con thấy 'cho' / 'loc' / 'won' trong từ khác → bộ chấm chuỗi con cho có hãng; judgeReal → không có hãng
    assert.equal(judgeReal("chorokwon", "CHOCOLATE BLOCK WONDER").hang, false);
    assert.equal(judgeReal("coop", "COOPER Select").hang, false);
    assert.equal(judgeReal("chorokwon", "Chorokwon citron tea").dat, true);
    assert.throws(() => judgeReal("khac", "x"));
  });
});

describe("luật chọn L5", () => {
  const K2 = fake(49, 18, 4);
  test("cổng: đạt chính ≥ 49, đạt đủ ≥ 18, sai ≤ 4, ca thật > K2", () => {
    assert.deepEqual(GATE, { all: 49, du: 18, saiMax: 4 });
    assert.equal(chooseM({ K2, M1: fake(48, 30, 0) }, fakeReal({ K2: [2, 0], M1: [3, 0] })).chon, "K2");
    assert.equal(chooseM({ K2, M1: fake(49, 17, 0) }, fakeReal({ K2: [2, 0], M1: [3, 0] })).chon, "K2");
    assert.equal(chooseM({ K2, M1: fake(49, 18, 5) }, fakeReal({ K2: [2, 0], M1: [3, 0] })).chon, "K2");
    assert.equal(chooseM({ K2, M1: fake(60, 36, 0) }, fakeReal({ K2: [2, 0], M1: [2, 0] })).chon, "K2");
    assert.equal(chooseM({ K2, M1: fake(49, 18, 4) }, fakeReal({ K2: [2, 0], M1: [3, 0] })).chon, "M1");
  });
  test("phá hòa: ca thật → đạt đủ → đạt chính → từ tên món → số nhỏ hơn", () => {
    assert.deepEqual([...METHOD_ORDER], ["M1", "M2", "M3", "M4", "M5", "M6"]);
    const T = { K2, M5: fake(50, 18), M6: fake(49, 19) };
    assert.equal(chooseM(T, fakeReal({ K2: [1, 0], M5: [3, 0], M6: [2, 0] })).chon, "M5");
    assert.equal(chooseM(T, fakeReal({ K2: [1, 0], M5: [3, 0], M6: [3, 0] })).chon, "M6");
    assert.equal(chooseM({ K2, M5: fake(50, 18), M6: fake(49, 18) }, fakeReal({ K2: [1, 0], M5: [3, 0], M6: [3, 0] })).chon, "M5");
    assert.equal(chooseM({ K2, M5: fake(49, 18), M6: fake(49, 18) }, fakeReal({ K2: [1, 0], M5: [3, 1], M6: [3, 2] })).chon, "M6");
    assert.equal(chooseM({ K2, M5: fake(49, 18), M6: fake(49, 18) }, fakeReal({ K2: [1, 0], M5: [3, 1], M6: [3, 1] })).chon, "M5");
  });
  test("realCount đếm đạt / có từ món", () => {
    assert.deepEqual(realCount(fakeReal({ K2: [2, 1] }), "K2"), { dat: 2, monAn: 1 });
  });
});

describe("cổng thoát mã 3 (L7)", () => {
  test("RULE_SHA256 = sha256 file luật đã commit; 4 file luật + 3 fixture thật khớp", () => {
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
    assert.equal(ruleProblem(), null);
    assert.equal(fixtureProblem(), null);
  });
  test("sha / file luật giả → mã 3", () => {
    for (const k of ["ruleSha", "kctSha", "tgSha", "lechSha"]) assert.equal(gateCode(ruleProblem({ [k]: "0".repeat(64) })), 3, k);
    for (const k of ["ruleFile", "kctFile", "tgFile", "lechFile"]) assert.equal(gateCode(ruleProblem({ [k]: noFile })), 3, k);
  });
  test("fixture sha giả / thiếu file → mã 3", () => {
    assert.equal(gateCode(fixtureProblem({ ...REAL_FIXTURES, vifon: { ...REAL_FIXTURES.vifon, sha256: "1".repeat(64) } })), 3);
    assert.equal(gateCode(fixtureProblem({ x: { file: noFile, sha256: "0".repeat(64) } })), 3);
  });
  test("K2 chạy lại: đúng 49 / 18 / 4 + câu trùng → null; lệch → mã 3, không in câu", () => {
    assert.deepEqual(K2_EXPECT, { all: 49, du: 18, sai: 4 });
    const now = { "A/1": "câu một", "B/1": "câu hai" };
    assert.equal(k2Problem(fake(49, 18, 4), now, { ...now }), null);
    assert.equal(gateCode(k2Problem(fake(50, 18, 4), now, { ...now })), 3);
    assert.equal(gateCode(k2Problem(fake(49, 19, 4), now, { ...now })), 3);
    assert.equal(gateCode(k2Problem(fake(49, 18, 3), now, { ...now })), 3);
    const p = k2Problem(fake(49, 18, 4), now, { ...now, "B/1": "câu khác" });
    assert.equal(gateCode(p), 3);
    assert.match(p, /B\/1/);
    assert.ok(!p.includes("câu khác") && !p.includes("câu hai"));
    assert.equal(gateCode(k2Problem(fake(49, 18, 4), now, { "A/1": "câu một" })), 3);
    assert.equal(gateCode(k2Problem(fake(49, 18, 4), now, null)), 3);
    assert.equal(gateCode(k2Problem(null, now, now)), 3);
  });
  test("readOldK2: không có file / sha lệch → câu lỗi (mã 3)", () => {
    assert.equal(typeof readOldK2(noFile), "string");
    assert.equal(typeof readOldK2(RULE_FILE, "0".repeat(64)), "string");
  });
  test("geoRows khác rowsOf → mã 3", () => {
    const a = [{ text: "x", h: 10, conf: 0.9 }];
    assert.equal(geoRowsProblem("A/1", a, [{ ...a[0], minY: 0, maxY: 10, boxes: [] }]), null);
    assert.equal(gateCode(geoRowsProblem("A/1", a, [{ text: "x", h: 11, conf: 0.9 }])), 3);
    assert.equal(gateCode(geoRowsProblem("A/1", a, [])), 3);
  });
});

describe("doMeasure: đường thoát mã 3 (gate giả)", () => {
  // KHÔNG gọi doMeasure khi chưa chắc tham số gate được dùng (bản thiếu tham số sẽ chạy gatePhase thật: đọc D:\tmp,
  // git, có thể đo thật). Mỗi test kiểm chữ ký trong nguồn TRƯỚC khi gọi; gate giả chỉ ném hoặc trả { code }.
  const src = fs.readFileSync(path.join(here, "..", "kwe-sua-2-do.mjs"), "utf8");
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
  test("gate ném Error → 3, gọi đúng 1 lần với { overwrite }", async () => {
    requireGateParam();
    const calls = [];
    const { code, lines } = await quiet(() => khung.doMeasure({ overwrite: true, gate: (a) => { calls.push(a); throw new Error("thiếu file giả"); } }));
    assert.equal(code, 3);
    assert.deepEqual(calls, [{ overwrite: true }]);
    assert.ok(lines.some((l) => l.includes("thiếu file giả")));
  });
  test("gate ném giá trị không phải Error → 3", async () => {
    requireGateParam();
    for (const v of ["chuỗi", 7, null, undefined, { a: 1 }]) {
      const { code } = await quiet(() => khung.doMeasure({ gate: () => { throw v; } }));
      assert.equal(code, 3, String(v));
    }
  });
  test("gate trả { code: 3 } → 3; { code: 1 } → 1; overwrite mặc định false", async () => {
    requireGateParam();
    const calls = [];
    assert.equal((await quiet(() => khung.doMeasure({ gate: (a) => { calls.push(a); return { code: 3 }; } }))).code, 3);
    assert.deepEqual(calls, [{ overwrite: false }]);
    assert.equal((await quiet(() => khung.doMeasure({ gate: () => ({ code: 1 }) }))).code, 1);
  });
  test("dòng chạy CLI không truyền gate (mặc định gatePhase)", () => {
    requireGateParam();
    assert.match(src, /code = await doMeasure\(\{ overwrite: argv\.includes\("--ghi-de"\) \}\);/);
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

describe("vòng 2: trường commit, import thừa", () => {
  const src = fs.readFileSync(path.join(here, "..", "kwe-sua-2-do.mjs"), "utf8");
  test("gitHead ra mã commit 40 ký tự hex", () => {
    assert.match(khung.gitHead(), /^[0-9a-f]{40}$/);
  });
  test("cổng đọc commit sau kiểm worktree sạch (lỗi → mã 3), file kết quả có trường commit", () => {
    const gate = src.slice(src.indexOf("function gatePhase"), src.indexOf("export async function doMeasure"));
    const clean = gate.indexOf("gitClean()");
    const head = gate.indexOf("const commit = gitHead();");
    assert.ok(clean >= 0 && head > clean, "gitHead sau gitClean trong gatePhase");
    const bad = gate.split("\n").find((l) => l.includes("/^[0-9a-f]{40}$/.test(commit)"));
    assert.ok(bad && bad.includes("return { code: 3 };"), "commit lạ → mã 3");
    assert.match(src, /\n {4}at: new Date\(\)\.toISOString\(\),\n {4}commit,\n/);
  });
  test("không import parseLabelMeasure (không dùng)", () => {
    assert.ok(!src.includes("parseLabelMeasure"));
  });
});
