// Test phần thuần của kwe-sua-4-do.mjs (đợt kwe-sua-4 vòng 1): chấm 5 ca thật (luật (ii)), đếm câu có tên hãng (P0),
// luật chọn (iv), cổng thoát mã 3 ((i)) bằng giá trị / gate giả, --kiem. Không đọc chữ OCR thật của 60 ca ở D:\tmp,
// không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as khung from "../kwe-sua-4-do.mjs";

const {
  judgeReal, brandHit, brandCount, chooseN7, ruleProblem, fixtureProblem, hangProblem, oldProblem, phoneN6Problem, readOldKs3,
  gateCode, realCount, fakeReal, RULE_FILE, RULE_SHA256, METHOD_ORDER, SIMPLE_ORDER, OLD_EXPECT, GATE, FIXTURES, REAL_CASES,
  PHONE_N6, HANG_FILE, HANG_SHA256,
} = khung;

const here = path.dirname(fileURLToPath(import.meta.url));
const noFile = path.join(here, "khong-co-file-nay.md");
const fake = (all, du, sai = 0, hang = 37) => ({ all, A: 0, B: 0, du: { all: du, A: 0, B: 0 }, sai: { all: sai, A: 0, B: 0 }, khongNhanCoSo: { all: 0, A: 0, B: 0 }, hang });
/** Thêm bản ẩn `${cách}-an` (mặc định = bản chính) cho mọi cách. */
const withAn = (totals, an = {}) => {
  const out = { ...totals };
  for (const [m, t] of Object.entries(totals)) out[`${m}-an`] = an[m] ?? t;
  return out;
};
const ALL5 = Object.keys(REAL_CASES);

describe("chấm 5 ca thật (luật (ii)) trên chuỗi mẫu", () => {
  test("5 ca, fixture đúng file", () => {
    assert.deepEqual(ALL5, ["namduong", "coop", "vinamilk1l", "vinamilkHop", "chorokwon"]);
    assert.equal(path.basename(FIXTURES[REAL_CASES.coop.fixture].file), "kwe3-coop-phone-dung-tay.json");
    assert.equal(path.basename(FIXTURES[REAL_CASES.chorokwon.fixture].file), "kwe3-chorokwon-phone-dung-tay.json");
  });
  test("hãng ĐỨNG ĐẦU (Chorokwon thì không bắt đứng đầu)", () => {
    assert.equal(judgeReal("namduong", "NamDuong DÂM 500ml").dat, true);
    assert.equal(judgeReal("namduong", "Nam Dương DÂM 500ml").dat, true);
    assert.equal(judgeReal("namduong", "DÂM NamDuong 500ml").dat, false);
    assert.equal(judgeReal("namduong", "Nam DÂM Dương 500ml").dat, false);
    assert.equal(judgeReal("coop", "COOP Select SEA SALT").dat, true);
    assert.equal(judgeReal("coop", "Select COOP SEA SALT").dat, false);
    assert.equal(judgeReal("vinamilk1l", "Vinamilk SÜA 1l").dat, true);
    assert.equal(judgeReal("vinamilkHop", "VINAMILKS Tuoi").dat, false); // mẫu sai: chấm chuỗi con sẽ cho đạt
    assert.equal(judgeReal("chorokwon", "TEA CHO LOC WON").dat, true);
    assert.equal(judgeReal("chorokwon", "CHO LOC TEA").dat, false);
  });
  test("số đo khi OCR có; muối cần sea + salt; rác + năm; 1–8 từ", () => {
    assert.equal(judgeReal("namduong", "NamDuong DÂM").dat, false);
    assert.equal(judgeReal("vinamilk1l", "Vinamilk SÜA TUOI").dat, false);
    assert.equal(judgeReal("vinamilkHop", "VINAMILK Tuoi").dat, true); // ca không có số đo
    assert.equal(judgeReal("coop", "COOP Select REFINED SEA").dat, false);
    assert.deepEqual(judgeReal("vinamilk1l", "Vinamilk EST 1976 SÜA 1l").rac, ["est", "1976"]);
    assert.deepEqual(judgeReal("namduong", "NamDuong SINCE 1951 500ml").rac, ["since", "1951"]);
    assert.deepEqual(judgeReal("vinamilk1l", "Vinamilk 1799 2100 1l").rac, []); // ngoài 1800–2099
    for (const w of ["estd", "close", "open", "made", "korea", "ron"]) assert.equal(judgeReal("vinamilkHop", `VINAMILK ${w}`).dat, false, w);
    assert.equal(judgeReal("coop", "COOP a b c d e f SEA SALT").dat, false); // 9 từ
    assert.equal(judgeReal("coop", "").dat, false);
    assert.throws(() => judgeReal("khac", "x"));
  });
});

describe("đếm câu có tên hãng (công thức P0: chuỗi con trên squash)", () => {
  test("brandHit: bỏ dấu / hoa thường / khoảng trắng / gạch; chuỗi con (không so nguyên từ)", () => {
    assert.equal(brandHit("NUOC TUONG NamDuong 500ml", "Nam Dương"), true);
    assert.equal(brandHit("CHIN-U FOODS CHIN-SU Tam", "CHIN-SU"), true);
    assert.equal(brandHit("chinsu", "CHIN-SU"), true);
    assert.equal(brandHit("CHIN-U FOODS Tam Thái", "CHIN-SU"), false);
    assert.equal(brandHit("Mộc Châu Milk", "Mộc Châu Milk"), true);
    assert.equal(brandHit("Vinamilks", "Vinamilk"), true); // chuỗi con: đúng như cách đếm kwe-sua-3
    assert.equal(brandHit("x", ""), false);
  });
  test("brandCount: chỉ xét ca có thương hiệu", () => {
    const cases = [
      { code: "1", truyVan: { N6: "Acme Foods x" } }, { code: "2", truyVan: { N6: "y" } }, { code: "3", truyVan: { N6: "z" } },
    ];
    assert.deepEqual(brandCount(cases, "N6", { 1: "ACME FOODS", 2: "Zeta", 3: "" }), { co: 1, tong: 2 });
  });
});

describe("luật chọn (iv)", () => {
  const N6 = fake(49, 18, 4, 37);
  const pick = (totals, real, an) => chooseN7(withAn(totals, an), real);
  test("cổng: chính ≥ 49, đủ ≥ 18, sai ≤ 4, câu có hãng > 37, 5 / 5 ca thật", () => {
    assert.deepEqual(GATE, { all: 49, du: 18, saiMax: 4, hangMin: 38, real: 5 });
    const R = fakeReal({ N7: ALL5 });
    assert.equal(pick({ N6, N7: fake(49, 18, 4, 38) }, R).chon, "N7");
    assert.equal(pick({ N6, N7: fake(48, 30, 0, 50) }, R).chon, "N6");
    assert.equal(pick({ N6, N7: fake(49, 17, 0, 50) }, R).chon, "N6");
    assert.equal(pick({ N6, N7: fake(49, 18, 5, 50) }, R).chon, "N6");
    assert.equal(pick({ N6, N7: fake(60, 36, 0, 37) }, R).chon, "N6", "câu có hãng phải TĂNG");
    assert.equal(pick({ N6, N7: fake(60, 36, 0, 50) }, fakeReal({ N7: ALL5.slice(1) })).chon, "N6", "4 / 5 ca thật");
    const c = pick({ N6, N7: fake(60, 36, 0, 37) }, R);
    assert.equal(c.xet.find((x) => x.cach === "N7").dieuKien.hang, false);
  });
  test("phá hòa: bản ẩn đạt chính → ẩn đạt đủ → ẩn câu có hãng → đơn giản hơn (N7a < N7b < N7); bản ẩn không là cổng", () => {
    assert.deepEqual([...METHOD_ORDER], ["N7", "N7a", "N7b"]);
    assert.deepEqual([...SIMPLE_ORDER], ["N7a", "N7b", "N7"]);
    const R = fakeReal({ N7: ALL5, N7a: ALL5, N7b: ALL5 });
    const t = { N6, N7: fake(49, 18, 4, 40), N7a: fake(49, 18, 4, 40), N7b: fake(49, 18, 4, 40) };
    assert.equal(pick(t, R).chon, "N7a");
    assert.equal(pick(t, R, { N7: fake(50, 10, 0, 0) }).chon, "N7", "ẩn đạt chính cao hơn");
    assert.equal(pick(t, R, { N7b: fake(49, 19, 0, 0) }).chon, "N7b", "ẩn đạt đủ cao hơn");
    assert.equal(pick(t, R, { N7: fake(49, 18, 4, 45) }).chon, "N7", "ẩn câu có hãng cao hơn");
    // bản ẩn thấp hơn N6 vẫn chọn được (chỉ báo)
    assert.equal(pick({ N6, N7: fake(49, 18, 4, 40) }, fakeReal({ N7: ALL5 }), { N7: fake(10, 1, 9, 0) }).chon, "N7");
    // bản chính tốt hơn KHÔNG dùng để phá hòa
    assert.equal(pick({ ...t, N7: fake(60, 36, 0, 58) }, R, { N7: fake(49, 18, 4, 40) }).chon, "N7a");
  });
  test("không cách nào đạt → giữ N6", () => {
    const c = pick({ N6, N7: fake(48, 18, 4, 40), N7a: fake(49, 18, 4, 37), N7b: fake(49, 18, 4, 40) }, fakeReal({ N7: ALL5, N7a: ALL5, N7b: ALL5.slice(1) }));
    assert.equal(c.chon, "N6");
    assert.deepEqual(c.ungVien, []);
  });
  test("realCount = số ca đạt trong 5 ca", () => {
    assert.equal(realCount(fakeReal({ N6: ["vinamilkHop", "chorokwon"] }), "N6"), 2);
    assert.equal(realCount(fakeReal({ N7: ALL5 }), "N7"), 5);
  });
});

describe("cổng thoát mã 3 ((i))", () => {
  test("RULE_SHA256 = sha256 file luật đã commit; file luật + 9 fixture + hang.json khớp", () => {
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(RULE_FILE)).digest("hex"), RULE_SHA256);
    assert.equal(ruleProblem(), null);
    assert.equal(fixtureProblem(), null);
    assert.deepEqual(Object.keys(FIXTURES), ["vifon", "chorokwon", "coop", "coopPhone", "chorokwonPhone", "vinamilk", "namduong4", "vinamilk1l4", "vinamilkHop4"]);
    assert.equal(path.basename(HANG_FILE), "hang.json");
    // lệch luật 1 (vòng 2): hang.json lọc chặt hơn (f39505ea…4c11); lệch luật 2 (vòng 3): luật âm tiết chung về bản gốc
    assert.equal(HANG_SHA256, "e5ad8fb6f5ca3d7a9e3201c90c65b3bbb7672528e916b7ab5e6e3b990dd6e3f5");
    assert.equal(hangProblem(), null);
  });
  test("lệch luật 2: LECH2_SHA256 = sha256 kwe-sua-4-luat-lech-2.md; sha giả / file thiếu → mã 3", () => {
    assert.equal(path.basename(khung.LECH2_FILE), "kwe-sua-4-luat-lech-2.md");
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(khung.LECH2_FILE)).digest("hex"), khung.LECH2_SHA256);
    assert.equal(khung.LECH2_SHA256, "36c7e672c796aa47777dc8612b3387bc402dcc61ef4c4470135593188126959b");
    assert.equal(gateCode(ruleProblem({ ruleLech2Sha: "0".repeat(64) })), 3);
    assert.match(ruleProblem({ ruleLech2Sha: "0".repeat(64) }), /kwe-sua-4-luat-lech-2\.md/);
    assert.equal(gateCode(ruleProblem({ ruleLech2File: noFile })), 3);
    assert.match(ruleProblem({ ruleLech2File: noFile }), /kwe-sua-4-luat-lech-2\.md/);
    // lệch 1 vẫn được kiểm riêng
    assert.match(ruleProblem({ ruleLechSha: "0".repeat(64) }), /kwe-sua-4-luat-lech-1\.md/);
  });
  test("lệch luật 2 (a): luật gốc giữ sha cũ của fixture Vinamilk 1L; file lệch 2 có cả sha cũ và mới; FIXTURES dùng sha mới", () => {
    const { cu, moi } = khung.FIXTURE_LECH2;
    assert.equal(cu, "734b9c805fd9f5232a3e4cce12df9210b1f6a0d6dda2e2539b32fa32a40fab69");
    assert.equal(moi, "c15b596e250f58b71b9fa52d873945d48ee5139bd1b2f2a2766211857f67b67b");
    assert.ok(fs.readFileSync(RULE_FILE, "utf8").includes(cu), "luật gốc (dòng 99) không sửa");
    const lech2 = fs.readFileSync(khung.LECH2_FILE, "utf8");
    assert.ok(lech2.includes(cu) && lech2.includes(moi));
    assert.equal(FIXTURES.vinamilk1l4.sha256, moi);
    assert.equal(path.basename(FIXTURES.vinamilk1l4.file), path.basename(khung.FIXTURE_LECH2.file));
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(FIXTURES.vinamilk1l4.file)).digest("hex"), moi);
  });
  /** (b) bằng chứng fixture: dấu vân tay khung + chữ cũ (đổi ngược) + không còn ký tự \ trong chữ. → [lỗi]. */
  const BS = String.fromCharCode(92);
  const NEW_LINE = 'IT DUONG" 1lit';
  const OLD_LINE = `IT DUONG${BS}" 1lit`;
  const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
  function fixtureEvidence(f) {
    const errs = [];
    if (sha(JSON.stringify(f.items.map((i) => ({ poly: i.poly, score: i.score })))) !== khung.FIXTURE_LECH2.fpKhung) errs.push("FP_KHUNG");
    const back = (s) => (s === NEW_LINE ? OLD_LINE : s);
    if (sha(JSON.stringify({ items: f.items.map((i) => back(i.text)), chu: f.chuDienThoai.map(back) })) !== khung.FIXTURE_LECH2.fpChuCu) errs.push("FP_CHU_CU");
    if ([...f.chuDienThoai, ...f.items.map((i) => i.text)].some((s) => s.includes(BS))) errs.push("còn ký tự \\");
    return errs;
  }
  test("lệch luật 2 (b): fixture mới: FP_KHUNG trùng; đổi ngược dòng IT DUONG ra FP_CHU_CU cũ; không chuỗi nào chứa \\", () => {
    const f = JSON.parse(fs.readFileSync(FIXTURES.vinamilk1l4.file, "utf8"));
    assert.equal(f.chuDienThoai[4], NEW_LINE);
    assert.equal(f.items.filter((i) => i.text === NEW_LINE).length, 1);
    assert.deepEqual(fixtureEvidence(f), []);
  });
  test("lệch luật 2 (c, thử đỏ trong bộ nhớ): đổi một số trong poly / thêm \\ / đổi chữ của bản sao → (b) bắt được", () => {
    const f = JSON.parse(fs.readFileSync(FIXTURES.vinamilk1l4.file, "utf8"));
    const poly = structuredClone(f);
    poly.items[0].poly[0][0] += 1;
    assert.deepEqual(fixtureEvidence(poly), ["FP_KHUNG"]);
    const score = structuredClone(f);
    score.items[3].score = 0.9;
    assert.deepEqual(fixtureEvidence(score), ["FP_KHUNG"]);
    const slash = structuredClone(f);
    slash.chuDienThoai[4] = OLD_LINE;
    assert.deepEqual(fixtureEvidence(slash), ["còn ký tự \\"]);
    const text = structuredClone(f);
    text.items[0].text = "Vinamilk ZZZQ";
    assert.deepEqual(fixtureEvidence(text), ["FP_CHU_CU"]);
  });
  test("lệch luật 1: LECH1_SHA256 = sha256 kwe-sua-4-luat-lech-1.md; sha / file giả → mã 3; luật gốc giữ sha cũ", () => {
    assert.equal(path.basename(khung.LECH1_FILE), "kwe-sua-4-luat-lech-1.md");
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(khung.LECH1_FILE)).digest("hex"), khung.LECH1_SHA256);
    assert.equal(khung.LECH1_SHA256, "db8de446f5f62ae2335cb2c0aabf9c2ad61278162c9318afa1c1b94e2f326bb4");
    assert.equal(RULE_SHA256, "72a028364a8417d88b958c830ebab79b98d33058820215ca956b4982741e0641");
    assert.equal(gateCode(ruleProblem({ ruleLechSha: "0".repeat(64) })), 3);
    assert.equal(gateCode(ruleProblem({ ruleLechFile: noFile })), 3);
    assert.match(ruleProblem({ ruleLechSha: "0".repeat(64) }), /kwe-sua-4-luat-lech-1\.md/);
    // kwe-sua-3-luat-lech-1.md vẫn được kiểm riêng
    assert.match(ruleProblem({ lech1Sha: "0".repeat(64) }), /kwe-sua-3-luat-lech-1\.md/);
  });
  test("bản ẩn (lệch luật 1): bỏ cả khóa CHỨA khóa ẩn ≥ 4 chữ cái", () => {
    const rows = [{ code: "9", thuong_hieu: "Abcd, Xy1" }];
    // 'abcd' ẩn → bỏ 'abcd' + 'zabcdz'; 'xy1' (2 chữ cái) ẩn → chỉ bỏ đúng 'xy1', không bỏ 'qxy1'
    assert.deepEqual(khung.hiddenHangKeys(["abc", "abcd", "qxy1", "xy1", "zabcdz", "zzz"], { codes: ["9"], truthRows: rows }), ["abc", "qxy1", "zzz"]);
    const keys = khung.readHangKeys();
    const hidden = khung.hiddenHangKeys(keys);
    // mỗi khóa kiểm "bị bỏ ở bản ẩn" phải CÓ ở bản đầy đủ (không thì phép kiểm luôn đúng: reviewer vòng 2, NÊN SỬA 2)
    for (const k of ["chinsufoods", "chinsuphostory", "nestlemilo", "paldovina", "vinamilkgreenfarm", "famivinasoy", "suamocchau"]) {
      assert.ok(keys.includes(k), `bản đầy đủ có ${k}`);
      assert.ok(!hidden.includes(k), k);
    }
    assert.ok(keys.includes("chinsufoods") && keys.includes("vinamilkgreenfarm"), "bản đầy đủ vẫn có biến thể");
    // lệch 1: 1.605; lệch 2 (50 khóa nhiều từ quay lại ở bản đầy đủ): 1.653
    assert.equal(hidden.length, 1653);
  });
  test("sha / file luật giả → mã 3", () => {
    for (const k of ["ruleSha", "ruleLechSha", "ruleLech2Sha", "ks3Sha", "lech1Sha", "ks2Sha", "kctSha", "tgSha", "lechSha"]) assert.equal(gateCode(ruleProblem({ [k]: "0".repeat(64) })), 3, k);
    for (const k of ["ruleFile", "ruleLechFile", "ruleLech2File", "ks3File", "lech1File", "ks2File", "kctFile", "tgFile", "lechFile"]) assert.equal(gateCode(ruleProblem({ [k]: noFile })), 3, k);
  });
  test("fixture / hang.json giả → mã 3", () => {
    assert.equal(gateCode(fixtureProblem({ ...FIXTURES, namduong4: { ...FIXTURES.namduong4, sha256: "1".repeat(64) } })), 3);
    assert.equal(gateCode(fixtureProblem({ x: { file: noFile, sha256: "0".repeat(64) } })), 3);
    assert.equal(gateCode(hangProblem({ sha: "0".repeat(64) })), 3);
    assert.equal(gateCode(hangProblem({ file: noFile })), 3);
    // sha đúng nhưng buildHang chạy lại ra khác (giả) → mã 3
    assert.equal(gateCode(hangProblem({ rebuild: () => "khác" })), 3);
  });
  test("N6 chạy lại: 49 / 18 / 4, câu có hãng 37 + câu trùng → null; lệch → mã 3, không in câu", () => {
    assert.deepEqual(OLD_EXPECT, { all: 49, du: 18, sai: 4, hang: 37 });
    const now = { "A/1": "câu một", "B/1": "câu hai" };
    assert.equal(oldProblem(fake(49, 18, 4, 37), now, { ...now }), null);
    assert.equal(gateCode(oldProblem(fake(50, 18, 4, 37), now, now)), 3);
    assert.equal(gateCode(oldProblem(fake(49, 18, 4, 36), now, now)), 3);
    assert.equal(gateCode(oldProblem(fake(49, 18, 3, 37), now, now)), 3);
    const p = oldProblem(fake(49, 18, 4, 37), now, { ...now, "B/1": "câu khác" });
    assert.equal(gateCode(p), 3);
    assert.match(p, /B\/1/);
    assert.ok(!p.includes("câu khác") && !p.includes("câu hai"));
    assert.equal(gateCode(oldProblem(fake(49, 18, 4, 37), now, { "A/1": now["A/1"] })), 3);
    assert.equal(gateCode(oldProblem(fake(49, 18, 4, 37), now, "kết quả thiếu")), 3);
    assert.equal(gateCode(oldProblem(null, now, now)), 3);
  });
  test("readOldKs3: không có file / sha lệch → câu lỗi", () => {
    assert.equal(typeof readOldKs3(noFile), "string");
    assert.equal(typeof readOldKs3(RULE_FILE, "0".repeat(64)), "string");
  });
  test("câu N6 của 5 ca thật phải đúng bảng P0; lệch → mã 3", () => {
    assert.deepEqual(Object.keys(PHONE_N6), ALL5);
    const real = Object.fromEntries(ALL5.map((n) => [n, { truyVan: { "-": { N6: PHONE_N6[n] } } }]));
    assert.equal(phoneN6Problem(real), null);
    const bad = JSON.parse(JSON.stringify(real));
    bad.coop.truyVan["-"].N6 = "COOP Select";
    assert.equal(gateCode(phoneN6Problem(bad)), 3);
  });
});

describe("5 ca thật trên danh mục + hang.json thật (chỉ fixture)", () => {
  test("realCasesOf: N6 = bảng P0, có cụm hãng N7, bản ẩn của hang.json bỏ hãng của 30 mã", async () => {
    const { buildContext, CATALOG_FILE } = await import("../tra-google-do.mjs");
    const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
    const ctx = buildContext(products, [], null);
    const keys = khung.readHangKeys();
    const real = khung.realCasesOf(ctx.rIndex, keys);
    assert.equal(phoneN6Problem(real), null);
    // lệch luật 1: 'select' bị lọc (từ tiếng Anh thường) nên cụm hãng Co.op chỉ còn 'COOP' (trước: ["COOP", "Select"])
    assert.deepEqual(real.coop.cumHang["-"], ["COOP"]);
    assert.deepEqual(real.chorokwon.cumHang["-"], []);
    assert.equal(realCount(real, "N6"), 2);
    const hidden = khung.hiddenHangKeys(keys);
    assert.ok(hidden.length < keys.length);
    // 'namduong' mất ở lệch 1 (luật 7'), quay lại bản đầy đủ ở lệch 2: kiểm có ở bản đầy đủ rồi mới kiểm bị bỏ ở bản ẩn
    for (const k of ["vinamilk", "namduong"]) {
      assert.ok(keys.includes(k), `bản đầy đủ có ${k}`);
      assert.ok(!hidden.includes(k), k);
    }
    assert.ok(hidden.includes("coop"));
  });
});

describe("doMeasure: đường thoát mã 3 (gate giả)", () => {
  // KHÔNG gọi doMeasure khi chưa chắc tham số gate được dùng (bản thiếu tham số sẽ chạy gatePhase thật). Mỗi test kiểm
  // chữ ký trong nguồn TRƯỚC khi gọi; gate giả chỉ ném hoặc trả { code }.
  const src = fs.readFileSync(path.join(here, "..", "kwe-sua-4-do.mjs"), "utf8");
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
  test("dòng chạy CLI không truyền gate; cổng đọc commit sau kiểm worktree sạch; kiểm đủ; file kết quả có commit", () => {
    requireGateParam();
    assert.match(src, /code = await doMeasure\(\{ overwrite: argv\.includes\("--ghi-de"\) \}\);/);
    const gate = src.slice(src.indexOf("function gatePhase"), src.indexOf("export async function doMeasure"));
    const clean = gate.indexOf("gitClean()");
    const head = gate.indexOf("const commit = gitHead();");
    assert.ok(clean >= 0 && head > clean);
    for (const f of ["ruleProblem(", "fixtureProblem(", "hangProblem(", "readOldKs3(", "ocrShaProblem(", "labelCountProblem(", "oldProblem(", "phoneN6Problem("]) {
      assert.ok(gate.includes(f), f);
    }
    assert.ok(!gate.includes("kw.n7Methods(") && !gate.includes("queriesOf("), "cổng không chạy cách mới");
    assert.match(src, /\n {4}at: new Date\(\)\.toISOString\(\),\n {4}commit,\n/);
    assert.match(khung.gitHead(), /^[0-9a-f]{40}$/);
    assert.equal(khung.OUT_DIR, "D:\\tmp\\kwe-sua-4\\ket-qua");
  });
  test("không gọi mạng / SerpApi / máy chủ OCR (đọc nguồn)", () => {
    assert.ok(!/fetch\(|https?:\/\/|serpapi|\/ocr\b/i.test(src.replace(/^\/\/.*$/gm, "")));
  });
  test("--do in + ghi cụm hãng N7 (chính + ẩn) và ca đổi câu so với N6 (đọc nguồn)", () => {
    const run = src.slice(src.indexOf("export async function doMeasure"));
    assert.ok(run.includes("kw.n7BrandWords("));
    assert.ok(run.includes("cumHang"));
    assert.ok(run.includes("changedCases("));
  });
  test("--do in câu có hãng bản ẩn NGAY CẠNH bản chính + dòng cảnh báo rò dữ liệu với số mã TÍNH LÚC CHẠY (đọc nguồn)", () => {
    const run = src.slice(src.indexOf("export async function doMeasure"));
    assert.ok(run.includes("câu có hãng ${t.hang}/${tongHang} (ẩn ${an.hang})"));
    assert.ok(run.includes("const leakNote = hangLeakNote(hangLeak(keys, { truthRows: g.truthRows }));"));
    assert.ok(run.includes("console.log(`  (${leakNote})`);"));
    assert.ok(!/24\/30/.test(src.replace(/^\s*(\/\/|\*).*$/gm, "")), "không ghi cứng 24/30");
    assert.ok(run.includes("LECH1_SHA256") && run.includes("LECH2_SHA256"), "file kết quả ghi sha256 2 file lệch");
    assert.ok(run.includes("fixtureLech2: FIXTURE_LECH2"), "file kết quả ghi fixtureLech2");
  });
  test("hangLeak / hangLeakNote: đếm mã đo có hãng trong danh sách (giả + thật)", () => {
    const rows = [{ code: "1", thuong_hieu: "Acme, Zeta" }, { code: "2", thuong_hieu: "Nam Dương" }, { code: "3", thuong_hieu: "" }];
    const leak = khung.hangLeak(["acme", "namduong", "zeta"], { codes: ["1", "2", "3"], truthRows: rows });
    assert.deepEqual(leak, { ma: 2, tong: 3, hang: ["acme", "namduong", "zeta"] });
    assert.equal(khung.hangLeakNote(leak), "cổng câu có hãng tính trên bản chính, có rò dữ liệu (2/3 mã đo có hãng trong danh sách, 3 hãng), không chứng minh gì cho ảnh mới");
    const real = khung.hangLeak(khung.readHangKeys());
    assert.equal(real.tong, 30);
    assert.equal(real.ma, 23); // lệch 2: 23 / 30 mã (21 hãng); lệch 1: 21 / 30; luật gốc: 24 / 30
    assert.equal(real.hang.length, 21);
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
