// Test phần thuần của tra-google-do.mjs (đợt ocr-kwe-gg vòng 1): chấm đạt hãng / món / ca theo luật chốt trước
// (test-ocr/chup-mat-do/tra-google-luat.md), nhãn, luật chọn cách. Không đọc chữ OCR thật ở D:\tmp, không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import * as khung from "../tra-google-do.mjs";

const {
  norm, nos, brandOk, dishOk, judgeCase, parseCsv, labelsFor, chooseMethod, METHOD_ORDER, RULE_FILE, RULE_SHA256,
  FIX_8938501141040, sha256Of,
} = khung;

describe("chuẩn hóa", () => {
  test("norm = bỏ dấu, chữ thường, đ → d, ký tự lạ thành dấu cách; nos bỏ hết dấu cách", () => {
    assert.equal(norm("CHIN-SU Đậm Đặc"), "chin su dam dac");
    assert.equal(nos("7 Up"), "7up");
    assert.equal(norm(null), "");
  });
});

describe("đạt hãng", () => {
  test("ca biên 7 up / CHIN-SU / Coca-Cola", () => {
    assert.equal(brandOk("nuoc 7up chanh", "7UP"), true);
    assert.equal(brandOk("7 up chanh", "7UP"), true); // bản bỏ dấu cách
    assert.equal(brandOk("tuong ot chin su", "CHIN-SU"), true);
    assert.equal(brandOk("chinsu tuong ot", "CHIN-SU"), true);
    assert.equal(brandOk("coca cola vi nguyen ban", "Coca-Cola"), true);
    assert.equal(brandOk("cocacola", "Coca-Cola"), true);
    assert.equal(brandOk("cola coca", "Coca-Cola"), false); // sai thứ tự
    assert.equal(brandOk("coca vi cola", "Coca-Cola"), false); // không liền nhau
    assert.equal(brandOk("moc chau milk", "Mộc Châu Milk"), true);
    assert.equal(brandOk("moc chau", "Mộc Châu Milk"), false);
  });
  test("hãng trống / truy vấn trống → không đạt", () => {
    assert.equal(brandOk("abc", ""), false);
    assert.equal(brandOk("", "Omachi"), false);
    assert.equal(brandOk("abc", null), false);
  });
});

describe("LỆCH LUẬT 1, L3: bỏ dấu cách chỉ theo ranh giới từ", () => {
  test("hãng: 'fami' trong 'family' không đạt; 7 up / chinsu / chin su / CHIN-SU vẫn đạt", () => {
    assert.equal(brandOk("family milk", "Fami"), false);
    assert.equal(brandOk("sua familyx", "Fami"), false);
    assert.equal(brandOk("sua fami canxi", "Fami"), true);
    assert.equal(brandOk("7 up chanh", "7UP"), true);
    assert.equal(brandOk("nuoc 7up", "7 Up"), true);
    assert.equal(brandOk("chinsu tuong ot", "chin su"), true);
    assert.equal(brandOk("tuong chin su", "CHINSU"), true);
    assert.equal(brandOk("CHIN-SU tuong ot", "CHIN-SU"), true);
    assert.equal(brandOk("xchinsu tuong", "CHIN-SU"), false); // chuỗi con giữa từ
    assert.equal(brandOk("chinsux tuong", "CHIN-SU"), false);
    assert.equal(brandOk("coca colaz", "Coca-Cola"), false);
    assert.equal(brandOk("abc cocacola", "Coca-Cola"), true);
  });
  test("món: nối liền phải bằng đúng một đoạn từ liền nhau", () => {
    const ten = "Sữa tươi Family kem"; // N = sua tuoi family kem (hãng Fami không bỏ từ nào)
    assert.equal(dishOk("suatuoi", ten, "Fami"), true);
    assert.equal(dishOk("sua tuoi", ten, "Fami"), true);
    assert.equal(dishOk("xsuatuoi", ten, "Fami"), false);
    assert.equal(dishOk("suatuoix", ten, "Fami"), false);
    // "khoai" + "tay" = "khoaitay": đạt khi đoạn "khoai tay" hoặc "khoaitay", không đạt khi dính vào từ khác
    const omachi = "Mì khoai tây Omachi xốt Bò hầm";
    assert.equal(dishOk("mi khoaitay", omachi, "Omachi"), true);
    assert.equal(dishOk("mikhoaitay", omachi, "Omachi"), false); // "mi"+"khoai" = "mikhoai" ≠ "mikhoaitay"
    assert.equal(dishOk("mikhoai", omachi, "Omachi"), true); // N[0] + N[1] = "mi" + "khoai"
  });
  test("judgeCase dùng luật mới", () => {
    assert.equal(judgeCase("family milk", { ten: "Fami", thuong_hieu: "Fami" }).dat, false);
    assert.equal(judgeCase("7 up", { ten: "7UP", thuong_hieu: "7UP" }).dat, true);
  });
});

describe("đạt món", () => {
  test("tên bỏ từ của hãng, cần 2 từ liền nhau", () => {
    // N = vi nguyen ban
    assert.equal(dishOk("nguyen ban coca", "Coca-Cola vị nguyên bản", "Coca-Cola"), true);
    assert.equal(dishOk("vi ban", "Coca-Cola vị nguyên bản", "Coca-Cola"), false);
    // N = mi khoai tay xot bo ham (bỏ "omachi")
    assert.equal(dishOk("bo ham", "Mì khoai tây Omachi xốt Bò hầm", "Omachi"), true);
    assert.equal(dishOk("tay xot", "Mì khoai tây Omachi xốt Bò hầm", "Omachi"), true);
    assert.equal(dishOk("ham bo", "Mì khoai tây Omachi xốt Bò hầm", "Omachi"), false);
    // bản bỏ dấu cách: "khoaitay" chứa "khoai" + "tay"
    assert.equal(dishOk("mi khoaitay", "Mì khoai tây Omachi xốt Bò hầm", "Omachi"), true);
  });
  test("tên còn < 2 từ → chỉ xét hãng (món luôn không đạt)", () => {
    assert.equal(dishOk("kokomi", "Kokomi", "Kokomi"), false);
    assert.equal(dishOk("nuoc uong 7up", "Nước uống có gaz 7UP", "7UP"), true); // N = nuoc uong co gaz
    assert.equal(dishOk("nuoc 7up", "Nước uống có gaz 7UP", "7UP"), false);
    assert.equal(dishOk("x", "", ""), false);
  });
});

describe("một ca", () => {
  test("đạt = (hãng hoặc món) và 1–8 từ", () => {
    const lab = { ten: "Tam Thái Tử Nhất Ca", thuong_hieu: "CHIN-SU" };
    assert.deepEqual(judgeCase("chin su tuong", lab), { hang: true, mon: false, soTu: 3, dat: true });
    assert.deepEqual(judgeCase("nhat ca", lab), { hang: false, mon: true, soTu: 2, dat: true });
    assert.equal(judgeCase("a b c d e f g chinsu", lab).dat, true); // 8 từ
    assert.deepEqual(judgeCase("a b c d e f g h chinsu", lab), { hang: true, mon: false, soTu: 9, dat: false }); // 9 từ
    assert.deepEqual(judgeCase("", lab), { hang: false, mon: false, soTu: 0, dat: false });
  });
  test("nhãn trống → không đạt", () => {
    assert.equal(judgeCase("mackerel in tomato sauce", { ten: "", thuong_hieu: "" }).dat, false);
    assert.equal(judgeCase("abc", null).dat, false);
  });
});

describe("nhãn", () => {
  test("truth.csv, mã trống lấy từ danh mục và kiểm đúng chuỗi", () => {
    const rows = parseCsv('code,ten,thuong_hieu,x\n111,"Mì, tôm",Hảo Hảo,1\n8938501141040,,,\n');
    assert.deepEqual(rows[0], { code: "111", ten: "Mì, tôm", thuong_hieu: "Hảo Hảo", x: "1" });
    const products = [{ code: "8938501141040", name: "mackerel in tomato sauce", brand: "three lady cooks" }];
    const lab = labelsFor(["111", "8938501141040"], rows, products);
    assert.deepEqual(lab["111"], { ten: "Mì, tôm", thuong_hieu: "Hảo Hảo", nguon: "truth.csv" });
    assert.deepEqual(lab["8938501141040"], { ten: "mackerel in tomato sauce", thuong_hieu: "three lady cooks", nguon: "danh-muc-vn.json" });
    assert.deepEqual(FIX_8938501141040, { name: "mackerel in tomato sauce", brand: "three lady cooks" });
    // danh mục khác chuỗi đã chốt → báo lỗi
    assert.throws(() => labelsFor(["8938501141040"], rows, [{ code: "8938501141040", name: "x", brand: "y" }]), /8938501141040/);
    // mã thiếu nhãn (không phải mã ngoại lệ) → báo lỗi
    assert.throws(() => labelsFor(["222"], rows, products), /222/);
  });
});

describe("luật chọn (luật gốc + LỆCH LUẬT 1)", () => {
  const T = (all, A, B) => ({ all, A, B });
  // bản ẩn đủ cao để điều kiện L1 không chặn (các ca của luật gốc giữ nguyên kết quả)
  const AN = { "E4-an": T(10, 5, 5), "E2-an": T(20, 10, 10), "E5-an": T(20, 10, 10), "E6-an": T(20, 10, 10) };
  test("không cách nào ≥ E4 + 3 và không thua từng bộ → E4", () => {
    const r = chooseMethod({ ...AN, E4: T(30, 15, 15), E5: T(32, 16, 16), E1: T(40, 25, 14), E2: T(20, 10, 10) });
    assert.equal(r.chon, "E4");
    assert.deepEqual(r.ungVien, []);
  });
  test("cách đạt điều kiện, tổng lớn nhất thắng; bằng nhau → đơn giản hơn", () => {
    assert.equal(chooseMethod({ ...AN, E4: T(30, 15, 15), E5: T(33, 16, 17), E1: T(35, 18, 17) }).chon, "E1");
    assert.equal(chooseMethod({ ...AN, E4: T(30, 15, 15), E2: T(35, 18, 17), E1: T(35, 17, 18) }).chon, "E1");
    assert.equal(chooseMethod({ ...AN, E4: T(30, 15, 15), E5: T(33, 15, 18) }).chon, "E5");
  });
  test("E3 chỉ được chọn khi bản JS trùng 60/60; E2-rò / bản ẩn không bao giờ", () => {
    const tot = { E4: T(30, 15, 15), E3: T(50, 25, 25), "E2-ro": T(55, 28, 27), "E4-an": T(58, 29, 29) };
    // bản ẩn của E3 = E3 (50) < E4-ẩn (58) → L1 chặn kể cả khi có bản JS
    assert.equal(chooseMethod(tot).chon, "E4");
    assert.equal(chooseMethod(tot, { e3JsParity: 60 }).chon, "E4");
    const tot2 = { ...tot, "E4-an": T(20, 10, 10) };
    assert.equal(chooseMethod(tot2, { e3JsParity: 60 }).chon, "E3");
    assert.equal(chooseMethod(tot2, { e3JsParity: 59 }).chon, "E4");
  });
  test("L1: E2 thắng ở số chính nhưng E2-ẩn < E4-ẩn → E4", () => {
    const tot = { E4: T(30, 15, 15), E2: T(45, 23, 22), "E4-an": T(12, 6, 6), "E2-an": T(11, 6, 5) };
    const r = chooseMethod(tot);
    assert.equal(r.chon, "E4");
    assert.deepEqual(r.ungVien, []);
    const e2 = r.xet.find((x) => x.cach === "E2");
    assert.deepEqual(e2.dieuKien, { tong: true, boA: true, boB: true, banAn: false, chayDuoc: true });
    // E2-ẩn = E4-ẩn → qua
    assert.equal(chooseMethod({ ...tot, "E2-an": T(12, 6, 6) }).chon, "E2");
  });
  test("L1: bản ẩn của E1 = E1; thiếu số bản ẩn → không là ứng viên", () => {
    assert.equal(chooseMethod({ E4: T(30, 15, 15), E1: T(34, 17, 17), "E4-an": T(34, 17, 17) }).chon, "E1");
    assert.equal(chooseMethod({ E4: T(30, 15, 15), E1: T(34, 17, 17), "E4-an": T(35, 17, 18) }).chon, "E4");
    assert.equal(chooseMethod({ E4: T(30, 15, 15), E5: T(40, 20, 20), "E4-an": T(10, 5, 5) }).chon, "E4"); // thiếu E5-an
    assert.equal(khung.hiddenKey("E1"), "E1");
    assert.equal(khung.hiddenKey("E3"), "E3");
    assert.equal(khung.hiddenKey("E6"), "E6-an");
  });
  test("L2: E6 được chọn, thứ tự hòa E4 < E5 < E1 < E6 < E2 < E3", () => {
    assert.deepEqual(METHOD_ORDER, ["E4", "E5", "E1", "E6", "E2", "E3"]);
    const base = { E4: T(30, 15, 15), "E4-an": T(10, 5, 5), "E6-an": T(20, 10, 10), "E2-an": T(20, 10, 10) };
    assert.equal(chooseMethod({ ...base, E6: T(36, 18, 18) }).chon, "E6");
    assert.equal(chooseMethod({ ...base, E6: T(36, 18, 18), E2: T(36, 18, 18) }).chon, "E6");
    assert.equal(chooseMethod({ ...base, E6: T(36, 18, 18), E1: T(36, 18, 18) }).chon, "E1");
  });
});

describe("cảnh báo L4", () => {
  const T = (all, A, B) => ({ all, A, B });
  test("chọn E4 mà E4-ẩn < E4 − 10 → cảnh báo; không đổi lựa chọn", () => {
    assert.equal(khung.catalogWarning("E4", { E4: T(40, 20, 20), "E4-an": T(29, 15, 14) }), "phụ thuộc danh mục");
    assert.equal(khung.catalogWarning("E4", { E4: T(40, 20, 20), "E4-an": T(30, 15, 15) }), null);
    assert.equal(khung.catalogWarning("E1", { E4: T(40, 20, 20), "E4-an": T(0, 0, 0) }), null);
  });
  test("thống kê thời gian E2: trung bình, lớn nhất", () => {
    assert.deepEqual(khung.msStats([1, 2, 6]), { n: 3, tb: 3, max: 6 });
    assert.deepEqual(khung.msStats([]), { n: 0, tb: 0, max: 0 });
  });
});

describe("khóa luật", () => {
  test("sha256 file luật = số đã chốt", () => {
    assert.match(RULE_SHA256, /^[0-9a-f]{64}$/);
    assert.equal(sha256Of(RULE_FILE), RULE_SHA256);
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
  });
  test("luật gốc đúng số đã chốt ở 1263e6d; file LỆCH LUẬT 1 có sha256 riêng", () => {
    assert.equal(RULE_SHA256, "514dfabf0b53b2df23f8319c906144207379ff631a57feee003f0395d0ad002b");
    assert.match(khung.RULE_LECH_FILE, /tra-google-luat-lech-1\.md$/);
    assert.equal(khung.RULE_LECH_SHA256, "2330798066dd3a82ceddfcdaeb41d7c01d92bb46092d9a497d542bfd44f346b8");
    assert.equal(sha256Of(khung.RULE_LECH_FILE), khung.RULE_LECH_SHA256);
  });
  test("kiểm luật: cả 2 file đúng → null; lệch một file → câu lỗi nêu file đó", () => {
    assert.equal(khung.ruleProblem(), null);
    assert.match(khung.ruleProblem({ ruleSha: "0".repeat(64) }), /tra-google-luat\.md/);
    assert.match(khung.ruleProblem({ lechSha: "0".repeat(64) }), /tra-google-luat-lech-1\.md/);
  });
});
