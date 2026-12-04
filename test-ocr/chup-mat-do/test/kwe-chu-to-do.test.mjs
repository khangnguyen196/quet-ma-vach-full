// Test phần thuần của kwe-chu-to-do.mjs (đợt kwe-chu-to vòng 1): bộ chấm số đo RIÊNG (L2), đọc nhãn khoi_luong, chấm
// đạt đủ / sai, luật chọn L7, cổng thoát mã 3 (sha256 3 file luật, E4 chạy lại), --kiem. Không đọc chữ OCR thật ở
// D:\tmp, không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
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

describe("--kiem", () => {
  test("đạt (mã 0)", () => {
    const log = console.log;
    console.log = () => {};
    try { assert.equal(khung.kiem(), 0); } finally { console.log = log; }
  });
});
