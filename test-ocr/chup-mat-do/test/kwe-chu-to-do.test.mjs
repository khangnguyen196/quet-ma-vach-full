// Test phần thuần của kwe-chu-to-do.mjs (đợt kwe-chu-to vòng 1): bộ chấm số đo RIÊNG (L2), đọc nhãn khoi_luong, chấm
// đạt đủ / sai, luật chọn L7, cổng thoát mã 3 (sha256 3 file luật, E4 chạy lại), --kiem. Không đọc chữ OCR thật ở
// D:\tmp, không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as khung from "../kwe-chu-to-do.mjs";

const {
  queryMeasures, parseLabelMeasure, judgeFull, chooseK, ruleProblem, e4Problem, gateCode, RULE_FILE, RULE_SHA256,
  METHOD_ORDER, E4_EXPECT, totalsFull, sameMeasure,
} = khung;

const pairs = (q) => queryMeasures(q).map(({ value, group }) => [value, group]);
const fake = (all, du) => ({ all, A: 0, B: 0, du: { all: du, A: 0, B: 0 }, sai: { all: 0, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 } });

describe("bộ chấm số đo trong câu (L2)", () => {
  test("phần khớp nguyên vẹn, quy đổi g / ml, ',' và '.' là thập phân", () => {
    assert.deepEqual(pairs("VIFON Cháo 70g"), [[70, "g"]]);
    assert.deepEqual(pairs("x 1,5l"), [[1500, "ml"]]);
    assert.deepEqual(pairs("x 1.5L"), [[1500, "ml"]]);
    assert.deepEqual(pairs("x 33cl 2kg"), [[330, "ml"], [2000, "g"]]);
    assert.deepEqual(pairs("x 70 g 70gr 70g. abc70g"), []);
  });
  test("mẫu sai: regex không neo hai đầu thì 'abc70g' lọt (test bắt được)", () => {
    const loose = (q) => q.split(/\s+/).filter((p) => /(\d+)(g|kg|ml|l|cl)/i.test(p)).length;
    assert.equal(loose("abc70g 70gr"), 2);
    assert.equal(queryMeasures("abc70g 70gr").length, 0);
  });
});

describe("nhãn khoi_luong", () => {
  test("đọc '320 ml', '1 lít', '80 g', '1,5 L'; trống → null; không đọc được → ném", () => {
    assert.deepEqual(parseLabelMeasure("320 ml"), { value: 320, group: "ml" });
    assert.deepEqual(parseLabelMeasure("1 lít"), { value: 1000, group: "ml" });
    assert.deepEqual(parseLabelMeasure("80 g"), { value: 80, group: "g" });
    assert.deepEqual(parseLabelMeasure("1,5 L"), { value: 1500, group: "ml" });
    assert.equal(parseLabelMeasure(""), null);
    assert.throws(() => parseLabelMeasure("khoảng 80 gam"));
  });
  test("khớp = cùng nhóm, sai số 1e-9", () => {
    assert.equal(sameMeasure({ value: 1000, group: "ml" }, { value: 1000, group: "ml" }), true);
    assert.equal(sameMeasure({ value: 1000, group: "g" }, { value: 1000, group: "ml" }), false);
    assert.equal(sameMeasure({ value: 70.0000000001, group: "g" }, { value: 70, group: "g" }), true);
  });
});

describe("chấm đạt đủ / sai", () => {
  const L = { ten: "Cháo Nấm Đông Cô", thuong_hieu: "VIFON" };
  const m70 = { value: 70, group: "g" };
  test("đủ = đạt chính + có số đo + mọi số khớp; số sai đếm riêng", () => {
    assert.equal(judgeFull("VIFON Cháo Đông Cô 70g", L, m70).datDu, true);
    const s = judgeFull("VIFON 80g", L, m70);
    assert.equal(s.datDu, false);
    assert.equal(s.sai, true);
    assert.equal(judgeFull("VIFON 70g 80g", L, m70).sai, true);
    assert.equal(judgeFull("VIFON", L, m70).datDu, false);
    assert.equal(judgeFull("Cháo 70g", L, m70).datDu, false); // trượt đạt chính
    const k = judgeFull("VIFON 70g", L, null);
    assert.deepEqual([k.datDu, k.sai, k.khongNhanCoSo], [false, false, true]);
  });
  test("tổng tách A / B", () => {
    const cases = [
      { set: "A", cham: { K2: judgeFull("VIFON 70g", L, m70) } },
      { set: "B", cham: { K2: judgeFull("VIFON 80g", L, m70) } },
    ];
    const t = totalsFull(cases, "K2");
    assert.deepEqual([t.all, t.du.all, t.du.A, t.sai.all, t.sai.B], [2, 1, 1, 1, 1]);
  });
});

describe("luật chọn L7", () => {
  const base = { E4: fake(48, 0), "E4-an": fake(46, 0) };
  test("thứ tự đơn giản K1 < K3 < K2 < K4 < K5 < K6", () => {
    assert.deepEqual([...METHOD_ORDER], ["K1", "K3", "K2", "K4", "K5", "K6"]);
  });
  test("ngưỡng: đạt chính ≥ E4 − 1 VÀ đạt đủ ≥ E4 + 5", () => {
    assert.equal(chooseK({ ...base, K2: fake(47, 4) }).chon, "E4");
    assert.equal(chooseK({ ...base, K2: fake(46, 30) }).chon, "E4");
    assert.equal(chooseK({ ...base, K2: fake(47, 5) }).chon, "K2");
  });
  test("đạt đủ lớn nhất, rồi đạt chính, rồi đơn giản hơn", () => {
    assert.equal(chooseK({ ...base, K2: fake(47, 12), K4: fake(50, 11) }).chon, "K2");
    assert.equal(chooseK({ ...base, K2: fake(47, 10), K4: fake(49, 10) }).chon, "K4");
    assert.equal(chooseK({ ...base, K4: fake(48, 10), K3: fake(48, 10) }).chon, "K3");
  });
  test("cảnh báo bản ẩn chỉ báo, không đổi lựa chọn", () => {
    const c = chooseK({ ...base, K5: fake(48, 9), "K5-an": fake(44, 0) });
    assert.equal(c.chon, "K5");
    assert.equal(c.canhBao, "phụ thuộc danh mục");
  });
});

describe("cổng thoát mã 3", () => {
  test("RULE_SHA256 = sha256 file luật đã commit; 3 file luật thật khớp", () => {
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
    assert.equal(ruleProblem(), null);
  });
  test("sha giả / E4 giả → mã 3", () => {
    assert.equal(gateCode(ruleProblem({ ruleSha: "0".repeat(64) })), 3);
    assert.equal(gateCode(ruleProblem({ oldSha: "0".repeat(64) })), 3);
    assert.equal(gateCode(ruleProblem({ lechSha: "0".repeat(64) })), 3);
    assert.deepEqual(E4_EXPECT, { all: 48, A: 24, B: 24, an: 46 });
    assert.equal(gateCode(e4Problem({ all: 48, A: 24, B: 24 }, { all: 46 })), 0);
    assert.equal(gateCode(e4Problem({ all: 49, A: 25, B: 24 }, { all: 46 })), 3);
    assert.equal(gateCode(e4Problem({ all: 48, A: 24, B: 24 }, { all: 47 })), 3);
    assert.equal(gateCode(e4Problem(null, null)), 3);
  });
});

describe("cổng mã 3 siết ở vòng 2", () => {
  const { ocrShaProblem, labelCountProblem, readOldOcrSha, MEASURE_LABEL_CODES, OLD_RESULT_FILE } = khung;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const noFile = path.join(here, "khong-co-file-nay.md");

  test("ruleProblem: thiếu file luật cũ / lệch luật / luật mới (đường dẫn giả) → mã 3", () => {
    assert.equal(fs.existsSync(noFile), false);
    const p = ruleProblem({ oldFile: noFile });
    assert.match(p, /tra-google-luat\.md thiếu/);
    assert.equal(gateCode(p), 3);
    assert.equal(gateCode(ruleProblem({ lechFile: noFile })), 3);
    assert.equal(gateCode(ruleProblem({ ruleFile: noFile })), 3);
    // file thật vẫn đạt
    assert.equal(gateCode(ruleProblem()), 0);
  });
  test("mẫu sai: bản cũ không kiểm existsSync file luật cũ thì ném thay vì trả câu lỗi (test bắt được)", () => {
    const oldStyle = (f) => (crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") !== "x" ? "lệch" : null);
    assert.throws(() => oldStyle(noFile));
  });

  const now = { "A/111": "a".repeat(64), "A/222": "b".repeat(64), "B/111": "c".repeat(64) };
  test("ocrShaProblem: đúng → null", () => {
    assert.equal(ocrShaProblem(now, { ...now }), null);
  });
  test("ocrShaProblem: lệch 1 khóa → mã 3, câu nêu khóa, không in sha", () => {
    const p = ocrShaProblem(now, { ...now, "A/222": "f".repeat(64) });
    assert.equal(gateCode(p), 3);
    assert.match(p, /A\/222/);
    assert.ok(!p.includes("f".repeat(64)) && !p.includes("b".repeat(64)));
  });
  test("ocrShaProblem: thiếu khóa / thừa khóa / file cũ null / now rỗng → mã 3", () => {
    const miss = { ...now };
    delete miss["B/111"];
    assert.match(ocrShaProblem(now, miss), /thiếu khóa.*B\/111/);
    assert.match(ocrShaProblem(now, { ...now, "B/999": "d".repeat(64) }), /thừa.*B\/999/);
    assert.equal(gateCode(ocrShaProblem(now, null)), 3);
    assert.equal(gateCode(ocrShaProblem(now, "chuỗi")), 3);
    assert.equal(gateCode(ocrShaProblem({}, { ...now })), 3);
  });
  test("mẫu sai: so chỉ khóa của file cũ thì bỏ lọt khóa thiếu (test bắt được)", () => {
    const loose = (n, o) => (Object.keys(o).some((k) => n[k] !== o[k]) ? "lệch" : null);
    const miss = { "A/111": now["A/111"] };
    assert.equal(loose(now, miss), null);
    assert.notEqual(ocrShaProblem(now, miss), null);
  });
  test("readOldOcrSha: không có file → null; đọc file cũ thật (nếu có) chỉ lấy khóa", () => {
    assert.equal(readOldOcrSha(noFile), null);
    const o = readOldOcrSha();
    if (o !== null) assert.equal(Object.keys(o).length, 60, OLD_RESULT_FILE);
  });
  test("kiểm 18 nhãn: đúng 18 → 0, khác 18 → mã 3", () => {
    assert.equal(MEASURE_LABEL_CODES, 18);
    const lab = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(i), i < 18 ? { value: 1, group: "g" } : null]));
    assert.equal(labelCountProblem(lab), null);
    const l17 = { ...lab, 0: null };
    assert.equal(gateCode(labelCountProblem(l17)), 3);
    const l19 = { ...lab, 20: { value: 2, group: "ml" } };
    assert.equal(gateCode(labelCountProblem(l19)), 3);
    assert.equal(gateCode(labelCountProblem(null)), 3);
  });
});

describe("doMeasure: đường thoát mã 3 (gate giả, đợt tra-gg-sau)", () => {
  // KHÔNG BAO GIỜ gọi doMeasure khi chưa chắc tham số gate được dùng: bản cũ bỏ qua gate và chạy gatePhase thật
  // (đọc D:\tmp, git, có thể chạy đo thật). Vì vậy mỗi test kiểm chữ ký trong nguồn TRƯỚC khi gọi; gate giả không
  // bao giờ trả object dữ liệu (chỉ ném hoặc trả { code }).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(here, "..", "kwe-chu-to-do.mjs"), "utf8");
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

  test("gate ném Error → 3, gate được gọi đúng 1 lần với { overwrite }", async () => {
    requireGateParam();
    const calls = [];
    const gate = (arg) => { calls.push(arg); throw new Error("thiếu ảnh giả"); };
    const { code, lines } = await quiet(() => khung.doMeasure({ overwrite: true, gate }));
    assert.equal(code, 3);
    assert.deepEqual(calls, [{ overwrite: true }]);
    assert.ok(lines.some((l) => l.includes("thiếu ảnh giả")));
  });
  test("gate ném chuỗi / số / null / object không phải Error → 3", async () => {
    requireGateParam();
    for (const v of ["chuỗi lỗi", 42, null, undefined, { a: 1 }]) {
      let n = 0;
      const gate = () => { n += 1; throw v; };
      const { code } = await quiet(() => khung.doMeasure({ gate }));
      assert.equal(code, 3, String(v));
      assert.equal(n, 1);
    }
  });
  test("gate trả { code: 3 } → 3; overwrite mặc định false", async () => {
    requireGateParam();
    const calls = [];
    const { code } = await quiet(() => khung.doMeasure({ gate: (a) => { calls.push(a); return { code: 3 }; } }));
    assert.equal(code, 3);
    assert.deepEqual(calls, [{ overwrite: false }]);
  });
  test("gate trả { code: 1 } (đã có file, thiếu --ghi-de) → 1, khác 3", async () => {
    requireGateParam();
    const { code } = await quiet(() => khung.doMeasure({ gate: () => ({ code: 1 }) }));
    assert.equal(code, 1);
    assert.notEqual(code, 3);
  });
  test("mặc định gate = gatePhase (dòng chạy CLI không truyền gate)", () => {
    requireGateParam();
    assert.match(src, /code = await doMeasure\(\{ overwrite: argv\.includes\("--ghi-de"\) \}\);/);
  });
});

describe("--kiem", () => {
  test("đạt (mã 0)", () => {
    const log = console.log;
    console.log = () => {};
    try { assert.equal(khung.kiem(), 0); } finally { console.log = log; }
  });
});
