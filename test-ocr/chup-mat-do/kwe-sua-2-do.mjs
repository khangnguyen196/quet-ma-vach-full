// Đợt kwe-sua-2: khung đo các cách M1–M6 (sửa K2 của trang "Tra Google") so với K2. Không thuộc app.
// Luật chốt trước: test-ocr/chup-mat-do/kwe-sua-2-luat.md (sha256 = RULE_SHA256 bên dưới, commit 794f7e9) + 3 file luật
// cũ (kwe-chu-to-luat.md, tra-google-luat.md, tra-google-luat-lech-1.md).
//
//   node test-ocr/chup-mat-do/kwe-sua-2-do.mjs --kiem            dữ liệu giả + 3 fixture ca thật (KHÔNG đọc chữ OCR thật
//                                                               của 60 ca; đọc cột khoi_luong của truth.csv)
//   node test-ocr/chup-mat-do/kwe-sua-2-do.mjs --do [--ghi-de]   60 ca thật + 3 ca thật (chạy ĐÚNG 1 lần, L7)
//
// --do: cổng mã 3 (L7) trước khi chạy cách mới: sha256 4 file luật, worktree sạch, sha256 3 fixture, file kết quả đợt
// kwe-chu-to (sha256 + câu K2 từng ca), 18 nhãn số đo, sha256 60 file chữ OCR, geoRows = rowsOf, K2 chạy lại 49 / 18 / 4;
// lệch hoặc lỗi bất kỳ trước khi chạy cách mới → mã 3. Lỗi sau khi đã chạy M* trên ca thật → mã 1. Ghi
// D:\tmp\kwe-sua-2\ket-qua\kwe-sua-2-do.json (đã có thì dừng, trừ --ghi-de).
// Không gọi SerpApi, máy chủ OCR, Open Food Facts; không mạng.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as t1 from "../../public/chup-mat-do/t1.mjs";
import * as kw from "../../src/keywords.js";
import {
  parseCsv, labelsFor, rowsOf, buildContext, sha256Of, CATALOG_FILE, TRUTH_FILE,
  RULE_FILE as TG_RULE_FILE, RULE_SHA256 as TG_RULE_SHA256, RULE_LECH_FILE, RULE_LECH_SHA256,
} from "./tra-google-do.mjs";
import {
  judgeFull, totalsFull, measureLabelsFor, ocrShaProblem, readOldOcrSha, labelCountProblem, gateCode,
  RULE_FILE as KCT_RULE_FILE, RULE_SHA256 as KCT_RULE_SHA256,
} from "./kwe-chu-to-do.mjs";
import { toPolyItems, ALL_CODES, PHOTOS, SETS } from "./nang-t1-do.mjs";

export { gateCode };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
export const RULE_FILE = path.join(HERE, "kwe-sua-2-luat.md");
/** sha256 của kwe-sua-2-luat.md lúc commit luật 794f7e9 (04/12/2026). */
export const RULE_SHA256 = "588f5e5f8b515521cd5c3985741851e4567f2a1513d75a5b0f628ac9ba427cdd";
export const OUT_DIR = "D:\\tmp\\kwe-sua-2\\ket-qua";
export const OUT_NAME = "kwe-sua-2-do.json";
/** Kết quả đợt kwe-chu-to (CHỈ ĐỌC): câu K2 từng ca phải trùng khi chạy lại (L7). */
export const KCT_RESULT_FILE = "D:\\tmp\\kwe-chu-to\\ket-qua\\kwe-chu-to-do.json";
export const KCT_RESULT_SHA256 = "85f6db9ec8d061bad3709b9747a5082c23449910fad3769ecae7859d74a6e1f2";
/** L1: 3 ca thật (fixture trong tests/fixtures) + sha256 lúc commit luật. */
export const REAL_FIXTURES = Object.freeze({
  vifon: { file: path.join(ROOT, "tests", "fixtures", "kwe-vifon.json"), sha256: "ed9cb946c645128c2b0561e61641bef57d93b16dec05d8afc85178c2eb63f946" },
  chorokwon: { file: path.join(ROOT, "tests", "fixtures", "kwe-chorokwon.json"), sha256: "d67059f6abb4d104cbfffe7fa3868572a773ce405dd6f47a2fee71bffe864eb8" },
  coop: { file: path.join(ROOT, "tests", "fixtures", "kwe-coop.json"), sha256: "24e91aa1d99b23bceb58870ecfbc21dc14d8e50ccf8b28239ee9d012142519fe" },
});
/** L7: K2 chạy lại phải đúng số đợt kwe-chu-to. */
export const K2_EXPECT = Object.freeze({ all: 49, du: 18, sai: 4 });
/** L5: cổng thay K2. */
export const GATE = Object.freeze({ all: 49, du: 18, saiMax: 4 });
/** L4 / L5: các cách mới, theo thứ tự "đơn giản hơn" khi hòa. */
export const METHOD_ORDER = Object.freeze(["M1", "M2", "M3", "M4", "M5", "M6"]);
export const ALL_METHODS = Object.freeze(["K2", ...METHOD_ORDER]);
export const QUERY_WORDS_MAX = 8;

// ---------------------------------------------------------------------------
// Chấm ca thật (L3)
// ---------------------------------------------------------------------------

/** L3 (b): từ rác đứng riêng ("won" xét riêng). */
export const REAL_JUNK = Object.freeze(["close", "korea", "ron", "open", "made"]);
const TRIO = ["cho", "loc", "won"];
/** L3: tên hãng + từ tên món (dạng normalize) từng ca thật. */
export const REAL_CASES = Object.freeze({
  vifon: { brand: (T) => T.has("vifon"), mon: ["chao", "porridge", "mushroom", "nam"] },
  chorokwon: { brand: (T) => TRIO.every((w) => T.has(w)) || T.has("chorokwon"), mon: ["honey", "citron", "tea"] },
  coop: { brand: (T) => T.has("coop"), mon: ["muoi", "mui", "salt", "sea", "bien", "select"] },
});

/** Chấm một câu cho ca thật `name` (L3): { dat, hang, rac: [từ rác], soTu, monAn }. */
export function judgeReal(name, query) {
  const c = REAL_CASES[name];
  if (!c) throw new Error(`Ca thật lạ: ${name}`);
  const words = kw.normalize(query).split(" ").filter(Boolean);
  const T = new Set(words);
  const trio = TRIO.every((w) => T.has(w));
  const rac = words.filter((w) => REAL_JUNK.includes(w) || (w === "won" && !trio));
  const hang = c.brand(T);
  const soTu = words.length;
  return { dat: hang && rac.length === 0 && soTu >= 1 && soTu <= QUERY_WORDS_MAX, hang, rac, soTu, monAn: c.mon.some((w) => T.has(w)) };
}

/** Câu tra K2 + M1–M6 của một ca (K2 trên rowsOf như đợt kwe-chu-to, M* trên geoRows). */
export function queriesOf(rIndex, items) {
  return { K2: kw.kMethods(t1, rIndex, rowsOf(items)).K2, ...kw.mMethods(t1, rIndex, kw.geoRows(items)) };
}

/** 3 ca thật (L1, L3): fixture → { [ca]: { truyVan, cham } }. Chỉ mục chính. */
export function realCasesOf(rIndex, fixtures = REAL_FIXTURES) {
  const out = {};
  for (const [name, f] of Object.entries(fixtures)) {
    const fx = JSON.parse(fs.readFileSync(f.file, "utf8"));
    const truyVan = queriesOf(rIndex, fx.items);
    out[name] = { truyVan, cham: Object.fromEntries(Object.entries(truyVan).map(([m, q]) => [m, judgeReal(name, q)])) };
  }
  return out;
}

/** Số ca thật đạt / có từ tên món của một cách. */
export function realCount(real, method) {
  const xs = Object.values(real).map((c) => c.cham[method]).filter(Boolean);
  return { dat: xs.filter((j) => j.dat).length, monAn: xs.filter((j) => j.monAn).length };
}

// ---------------------------------------------------------------------------
// Chọn (L5)
// ---------------------------------------------------------------------------

/**
 * totals = { K2, M1…M6: totalsFull }, real = realCasesOf(...). Cách đạt cổng: đạt chính ≥ 49, đạt đủ ≥ 18, sai ≤ 4,
 * ca thật đạt > K2. Nhiều → ca thật đạt → đạt đủ → đạt chính → ca thật có từ tên món → số nhỏ hơn. Không có → K2.
 */
export function chooseM(totals, real) {
  const k2Real = realCount(real, "K2").dat;
  const xet = METHOD_ORDER.filter((m) => totals[m]).map((m) => {
    const t = totals[m];
    const r = realCount(real, m);
    const dieuKien = { datChinh: t.all >= GATE.all, datDu: t.du.all >= GATE.du, sai: t.sai.all <= GATE.saiMax, caThat: r.dat > k2Real };
    return { cach: m, all: t.all, du: t.du.all, sai: t.sai.all, caThat: r.dat, monAn: r.monAn, dieuKien, dat: Object.values(dieuKien).every(Boolean) };
  });
  const ung = xet.filter((x) => x.dat);
  if (!ung.length) {
    return { chon: "K2", ungVien: [], xet, lyDo: `không cách nào đủ 4 điều kiện (đạt chính ≥ ${GATE.all}, đạt đủ ≥ ${GATE.du}, sai ≤ ${GATE.saiMax}, ca thật > ${k2Real}); giữ K2, app không đổi` };
  }
  const best = [...ung].sort((a, b) => b.caThat - a.caThat || b.du - a.du || b.all - a.all || b.monAn - a.monAn
    || METHOD_ORDER.indexOf(a.cach) - METHOD_ORDER.indexOf(b.cach))[0];
  return {
    chon: best.cach, ungVien: ung.map((x) => x.cach), xet,
    lyDo: `${best.cach}: ca thật ${best.caThat} (K2 ${k2Real}), đạt đủ ${best.du}, đạt chính ${best.all}, sai ${best.sai}`,
  };
}

/** Ca 60 có câu đổi so với K2 (L6): [{ code, set, cu, moi }]. */
export function changedCases(done, method) {
  return done.filter((c) => c.truyVan[method] !== c.truyVan.K2)
    .map((c) => ({ code: c.code, set: c.set, cu: c.truyVan.K2, moi: c.truyVan[method] }));
}

// ---------------------------------------------------------------------------
// Cổng thoát mã 3 (L7)
// ---------------------------------------------------------------------------

/** sha256 4 file luật; đúng → null, thiếu file / lệch → câu lỗi. Tham số chỉ để test / --kiem. */
export function ruleProblem({
  ruleSha = RULE_SHA256, kctSha = KCT_RULE_SHA256, tgSha = TG_RULE_SHA256, lechSha = RULE_LECH_SHA256,
  ruleFile = RULE_FILE, kctFile = KCT_RULE_FILE, tgFile = TG_RULE_FILE, lechFile = RULE_LECH_FILE,
} = {}) {
  const list = [
    ["kwe-sua-2-luat.md", ruleFile, ruleSha], ["kwe-chu-to-luat.md", kctFile, kctSha],
    ["tra-google-luat.md", tgFile, tgSha], ["tra-google-luat-lech-1.md", lechFile, lechSha],
  ];
  for (const [name, file, sha] of list) {
    if (!fs.existsSync(file) || sha256Of(file) !== sha) return `${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

/** sha256 3 fixture ca thật (L1); đúng → null. */
export function fixtureProblem(fixtures = REAL_FIXTURES) {
  for (const [name, f] of Object.entries(fixtures)) {
    if (!fs.existsSync(f.file) || sha256Of(f.file) !== f.sha256) return `fixture ca thật ${name} thiếu hoặc đã bị sửa (sha256 lệch)`;
  }
  return null;
}

/** geoRows phải trùng rowsOf (text / h / conf) (L1); đúng → null, lệch → câu lỗi nêu khóa ca. */
export function geoRowsProblem(key, rows, geo) {
  const a = JSON.stringify((rows || []).map(({ text, h, conf }) => ({ text, h, conf })));
  const b = JSON.stringify((geo || []).map(({ text, h, conf }) => ({ text, h, conf })));
  return a === b ? null : `geoRows khác rowsOf ở ca ${key}`;
}

/** Đọc câu K2 từng ca của kết quả đợt kwe-chu-to: { "A/<mã>": câu } hoặc câu lỗi (chuỗi) khi thiếu / sha lệch. */
export function readOldK2(file = KCT_RESULT_FILE, sha = KCT_RESULT_SHA256) {
  if (!fs.existsSync(file) || sha256Of(file) !== sha) return "kết quả đợt kwe-chu-to thiếu hoặc sha256 lệch";
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(j.cases)) return "kết quả đợt kwe-chu-to không có cases";
  return Object.fromEntries(j.cases.map((c) => [`${c.set}/${c.code}`, c.truyVan?.K2]));
}

/**
 * K2 chạy lại (L7): totals = totalsFull(…, "K2"), now = { "A/<mã>": câu }, old = readOldK2(). Đúng 49 / 18 / 4 và mọi
 * câu trùng → null; lệch → câu lỗi (nêu khóa, không in câu).
 */
export function k2Problem(totals, now, old, expect = K2_EXPECT) {
  if (!totals) return "thiếu số K2";
  if (totals.all !== expect.all || totals.du.all !== expect.du || totals.sai.all !== expect.sai) {
    return `K2 chạy lại lệch: ${totals.all} / ${totals.du.all} / ${totals.sai.all} (phải ${expect.all} / ${expect.du} / ${expect.sai})`;
  }
  if (!old || typeof old !== "object") return typeof old === "string" ? old : "thiếu câu K2 của đợt kwe-chu-to";
  const keys = Object.keys(now || {});
  if (!keys.length || keys.length !== Object.keys(old).length) return "số ca K2 khác đợt kwe-chu-to";
  const diff = keys.filter((k) => old[k] !== now[k]);
  return diff.length ? `câu K2 khác đợt kwe-chu-to ở ${diff.join(", ")}` : null;
}

// ---------------------------------------------------------------------------
// --kiem: dữ liệu giả + 3 fixture ca thật (không đọc chữ OCR thật của 60 ca)
// ---------------------------------------------------------------------------

function fakeTotals(all, du, sai = 0) {
  const z = (n) => ({ all: n, A: 0, B: 0 });
  return { all, A: 0, B: 0, du: z(du), sai: z(sai), khongNhanCoSo: z(0) };
}
const fakeReal = (pass) => Object.fromEntries(Object.entries(pass).map(([m, [dat, mon]]) => [m, { dat, monAn: mon }]));
/** real giả: { K2: [dat, mon] (mỗi ca), M1: … } → dạng realCasesOf (3 ca). */
function fakeRealCases(spec) {
  const names = ["vifon", "chorokwon", "coop"];
  return Object.fromEntries(names.map((n, i) => [n, { cham: fakeReal(Object.fromEntries(Object.entries(spec).map(([m, v]) => [m, [i < v[0], i < v[1]]]))) }]));
}

export function kiem() {
  const fails = [];
  const check = (cond, msg) => { if (!cond) fails.push(msg); };

  // 1. chấm ca thật trên chuỗi mẫu (L3)
  check(judgeReal("chorokwon", "CHO LOC WON TEA").dat, "Chorokwon: đủ bộ ba + không rác → đạt");
  check(judgeReal("chorokwon", "Chorokwon citron tea").dat, "Chorokwon: 'chorokwon' → đạt");
  check(!judgeReal("chorokwon", "RON TEA KOREA WON LOC CLOSE").dat, "Chorokwon: câu K2 trên điện thoại → trượt");
  check(!judgeReal("chorokwon", "CHO LOC WON RON TEA").dat, "Chorokwon: còn RON → trượt");
  check(!judgeReal("chorokwon", "WON LOC TEA").dat, "Chorokwon: thiếu CHO → trượt (won là rác)");
  check(JSON.stringify(judgeReal("chorokwon", "WON LOC TEA").rac) === JSON.stringify(["won"]), "won là rác khi thiếu bộ ba");
  check(!judgeReal("chorokwon", "CHO LOC WON MADE TEA").dat, "Chorokwon: MADE đứng riêng → trượt");
  check(judgeReal("chorokwon", "CHO LOC WON TEA").monAn, "Chorokwon: tea là từ tên món");
  check(!judgeReal("coop", "Select Mui Bin Tinh Sãy IODIZES REFINED SEA").dat, "Co.op: câu K2 trên điện thoại (mất COOP) → trượt");
  check(judgeReal("coop", "COOP Select refined sea salt").dat, "Co.op: có COOP → đạt");
  check(!judgeReal("coop", "COOP Select OPEN").dat, "Co.op: OPEN đứng riêng → trượt");
  check(!judgeReal("coop", "COOP a b c d e f g h").dat, "Co.op: > 8 từ → trượt");
  check(!judgeReal("coop", "").dat, "câu rỗng → trượt");
  check(judgeReal("vifon", "VIFON Cháo Đông Cô 70g").dat && judgeReal("vifon", "VIFON Cháo Đông Cô 70g").monAn, "Vifon: đạt + có cháo");
  check(!judgeReal("vifon", "Vi Fon Cháo").dat, "Vifon: 'vi fon' tách → trượt");

  // 2. luật chọn L5 trên tổng giả
  const okT = fakeTotals(49, 18, 4);
  const c0 = chooseM({ K2: okT, M1: fakeTotals(50, 20, 0) }, fakeRealCases({ K2: [2, 2], M1: [2, 3] }));
  check(c0.chon === "K2", `ca thật không hơn K2 → K2 (ra ${c0.chon})`);
  const c1 = chooseM({ K2: okT, M1: fakeTotals(48, 20, 0), M2: fakeTotals(49, 18, 4) }, fakeRealCases({ K2: [2, 2], M1: [3, 3], M2: [3, 0] }));
  check(c1.chon === "M2", `M1 thiếu đạt chính → M2 (ra ${c1.chon})`);
  const c2 = chooseM({ K2: okT, M3: fakeTotals(49, 17, 0) }, fakeRealCases({ K2: [2, 2], M3: [3, 3] }));
  check(c2.chon === "K2", `đạt đủ 17 < 18 → K2 (ra ${c2.chon})`);
  const c3 = chooseM({ K2: okT, M3: fakeTotals(49, 18, 5) }, fakeRealCases({ K2: [2, 2], M3: [3, 3] }));
  check(c3.chon === "K2", `sai 5 > 4 → K2 (ra ${c3.chon})`);
  const c4 = chooseM({ K2: okT, M5: fakeTotals(50, 18, 0), M6: fakeTotals(49, 19, 0) }, fakeRealCases({ K2: [1, 0], M5: [3, 0], M6: [2, 0] }));
  check(c4.chon === "M5", `nhiều ca thật đạt hơn thắng (ra ${c4.chon})`);
  const c5 = chooseM({ K2: okT, M5: fakeTotals(50, 18, 0), M6: fakeTotals(49, 19, 0) }, fakeRealCases({ K2: [1, 0], M5: [3, 0], M6: [3, 0] }));
  check(c5.chon === "M6", `hòa ca thật → đạt đủ cao hơn (ra ${c5.chon})`);
  const c6 = chooseM({ K2: okT, M5: fakeTotals(50, 18, 0), M6: fakeTotals(49, 18, 0) }, fakeRealCases({ K2: [1, 0], M5: [3, 0], M6: [3, 0] }));
  check(c6.chon === "M5", `hòa đủ → đạt chính cao hơn (ra ${c6.chon})`);
  const c7 = chooseM({ K2: okT, M5: fakeTotals(49, 18, 0), M6: fakeTotals(49, 18, 0) }, fakeRealCases({ K2: [1, 0], M5: [3, 1], M6: [3, 2] }));
  check(c7.chon === "M6", `hòa chính → nhiều từ tên món hơn (ra ${c7.chon})`);
  const c8 = chooseM({ K2: okT, M5: fakeTotals(49, 18, 0), M6: fakeTotals(49, 18, 0) }, fakeRealCases({ K2: [1, 0], M5: [3, 1], M6: [3, 1] }));
  check(c8.chon === "M5", `hòa hết → số nhỏ hơn (ra ${c8.chon})`);

  // 3. cổng mã 3 bằng giá trị giả
  const noFile = path.join(HERE, "khong-co-file-luat-nay.md");
  check(ruleProblem() === null, `sha256 4 file luật thật phải khớp: ${ruleProblem()}`);
  check(gateCode(ruleProblem({ ruleSha: "0".repeat(64) })) === 3, "sha luật mới giả → mã 3");
  check(gateCode(ruleProblem({ kctSha: "1".repeat(64) })) === 3, "sha luật kwe-chu-to giả → mã 3");
  check(gateCode(ruleProblem({ tgSha: "2".repeat(64) })) === 3, "sha luật tra-google giả → mã 3");
  check(gateCode(ruleProblem({ lechSha: "3".repeat(64) })) === 3, "sha lệch luật giả → mã 3");
  check(gateCode(ruleProblem({ kctFile: noFile })) === 3, "thiếu file luật cũ → mã 3");
  check(fixtureProblem() === null, `sha256 3 fixture thật phải khớp: ${fixtureProblem()}`);
  check(gateCode(fixtureProblem({ ...REAL_FIXTURES, coop: { ...REAL_FIXTURES.coop, sha256: "0".repeat(64) } })) === 3, "fixture sha giả → mã 3");
  const K = fakeTotals(49, 18, 4);
  const now = { "A/1": "x y", "B/1": "z" };
  check(k2Problem(K, now, { ...now }) === null, "K2 giả đúng → null");
  check(gateCode(k2Problem(fakeTotals(48, 18, 4), now, { ...now })) === 3, "K2 giả 48 → mã 3");
  check(gateCode(k2Problem(fakeTotals(49, 17, 4), now, { ...now })) === 3, "K2 đủ giả 17 → mã 3");
  check(gateCode(k2Problem(fakeTotals(49, 18, 5), now, { ...now })) === 3, "K2 sai giả 5 → mã 3");
  check(gateCode(k2Problem(K, now, { ...now, "B/1": "khac" })) === 3, "câu K2 giả lệch → mã 3");
  check(gateCode(k2Problem(K, now, { "A/1": "x y" })) === 3, "số ca K2 giả lệch → mã 3");
  check(gateCode(k2Problem(K, now, "kết quả đợt kwe-chu-to thiếu hoặc sha256 lệch")) === 3, "file K2 cũ thiếu → mã 3");
  check(typeof readOldK2(noFile) === "string", "readOldK2 file không có → câu lỗi");
  check(gateCode(geoRowsProblem("A/1", [{ text: "a", h: 1, conf: 0.5 }], [{ text: "a", h: 2, conf: 0.5 }])) === 3, "geoRows lệch giả → mã 3");
  check(geoRowsProblem("A/1", [{ text: "a", h: 1, conf: 0.5 }], [{ text: "a", h: 1, conf: 0.5, minY: 0 }]) === null, "geoRows trùng → null");
  const sh = { "A/1": "a".repeat(64) };
  check(gateCode(ocrShaProblem(sh, { "A/1": "b".repeat(64) })) === 3, "sha chữ OCR giả lệch → mã 3");
  // 18 nhãn thật đọc được (chỉ đọc cột khoi_luong)
  let labels = null;
  try { labels = measureLabelsFor(ALL_CODES, parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"))); } catch (e) { fails.push(e.message); }
  check(gateCode(labelCountProblem(labels)) === 0, "18 nhãn số đo thật → 0");
  check(gateCode(labelCountProblem({ a: { value: 1, group: "g" } })) === 3, "nhãn giả 1 mã → mã 3");

  // 4. 3 ca thật trên danh mục thật (chỉ fixture)
  const cat = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const ctx = buildContext(cat, [], null);
  const real = realCasesOf(ctx.rIndex);
  for (const fx of Object.values(REAL_FIXTURES)) {
    const items = JSON.parse(fs.readFileSync(fx.file, "utf8")).items;
    check(geoRowsProblem(path.basename(fx.file), rowsOf(items), kw.geoRows(items)) === null, `geoRows fixture ${fx.file}`);
  }
  for (const [name, c] of Object.entries(real)) {
    for (const [m, q] of Object.entries(c.truyVan)) check(kw.normalize(q).split(" ").filter(Boolean).length <= QUERY_WORDS_MAX, `${name} ${m} > 8 từ`);
  }
  check(realCount(real, "K2").dat === 2, `K2 ca thật trên máy phải 2 / 3 (ra ${realCount(real, "K2").dat})`);
  // giả lập chọn với tổng 60 ca giả = K2 (không đọc OCR thật): chỉ để in cách chọn theo ca thật
  const tot = Object.fromEntries(ALL_METHODS.map((m) => [m, fakeTotals(49, 18, 4)]));
  const pickFake = chooseM(tot, real);

  console.log("Dữ liệu giả: chấm ca thật trên chuỗi mẫu, luật chọn L5, cổng mã 3; 3 fixture ca thật trên danh mục thật");
  for (const m of ALL_METHODS) {
    const r = realCount(real, m);
    console.log(`  ${m.padEnd(3)} ca thật đạt ${r.dat}/3, có từ tên món ${r.monAn}/3`);
    for (const [name, c] of Object.entries(real)) {
      const j = c.cham[m];
      console.log(`      ${name.padEnd(9)} ${j.dat ? "đạt " : "trượt"} ${JSON.stringify(c.truyVan[m])}${j.rac.length ? `  rác: ${j.rac.join(", ")}` : ""}`);
    }
  }
  console.log(`  (tổng 60 ca GIẢ = K2 cho mọi cách) Chọn giả (KHÔNG phải kết quả đo): ${pickFake.chon} — ${pickFake.lyDo}`);
  if (fails.length) {
    for (const f of fails) console.error(`LỖI: ${f}`);
    return 1;
  }
  console.log("kiem: đạt");
  return 0;
}

// ---------------------------------------------------------------------------
// --do: 60 ca thật (KHÔNG chạy ở vòng 1)
// ---------------------------------------------------------------------------

function gitClean() {
  return execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim() === "";
}

/** Mã commit đang đo (git rev-parse HEAD), ghi vào file kết quả (trường commit). */
export function gitHead(cwd = ROOT) {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim();
}

/**
 * Phần cổng của --do (L7): mọi kiểm trước khi chạy cách mới. Lỗi bất kỳ ở đây → doMeasure thoát mã 3.
 * → { code } (dừng) hoặc dữ liệu (đi tiếp).
 */
function gatePhase({ overwrite }) {
  const problem = ruleProblem();
  if (problem) { console.error(problem); return { code: 3 }; }
  if (!gitClean()) { console.error("Worktree chưa sạch (git status --porcelain không rỗng)"); return { code: 3 }; }
  const commit = gitHead();
  if (!/^[0-9a-f]{40}$/.test(commit)) { console.error(`git rev-parse HEAD lạ: ${commit}`); return { code: 3 }; }
  const out = path.join(OUT_DIR, OUT_NAME);
  if (fs.existsSync(out) && !overwrite) { console.error(`Đã có ${out} (dùng --ghi-de để ghi đè)`); return { code: 1 }; }
  const fp = fixtureProblem();
  if (fp) { console.error(fp); return { code: 3 }; }
  const oldK2 = readOldK2();
  if (typeof oldK2 === "string") { console.error(oldK2); return { code: 3 }; }

  const products = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")).products;
  const truthRows = parseCsv(fs.readFileSync(TRUTH_FILE, "utf8"));
  const codes = fs.readdirSync(PHOTOS).filter((d) => fs.existsSync(path.join(PHOTOS, d, "front.jpg"))).sort();
  if (JSON.stringify(codes) !== JSON.stringify(ALL_CODES)) { console.error(`Danh sách ảnh lệch ALL_CODES (${codes.length} mã)`); return { code: 3 }; }
  const labels = labelsFor(codes, truthRows, products);
  const mLabels = measureLabelsFor(codes, truthRows); // nhãn không đọc được → ném → mã 3
  const lp = labelCountProblem(mLabels);
  if (lp) { console.error(lp); return { code: 3 }; }
  const hideSet = new Set(codes);
  const hiddenProducts = products.filter((p) => !hideSet.has(p.code));
  const ctx = buildContext(products, [], null);
  const hidden = buildContext(hiddenProducts, [], null);

  // đọc 60 ca, kiểm geoRows + K2 (chưa chạy cách mới)
  const cases = [];
  const ocrSha256 = {};
  const k2Now = {};
  for (const set of ["A", "B"]) {
    for (const code of codes) {
      const key = `${set}/${code}`;
      const buf = fs.readFileSync(path.join(SETS[set].dir, `${code}__front.json`));
      ocrSha256[key] = crypto.createHash("sha256").update(buf).digest("hex");
      const items = toPolyItems(JSON.parse(buf.toString("utf8")).items, set === "A" ? "box" : "auto");
      const rows = rowsOf(items);
      const gp = geoRowsProblem(key, rows, kw.geoRows(items));
      if (gp) { console.error(gp); return { code: 3 }; }
      const k2 = kw.kMethods(t1, ctx.rIndex, rows).K2;
      k2Now[key] = k2;
      cases.push({ code, set, items, k2, k2Cham: judgeFull(k2, labels[code], mLabels[code]) });
    }
  }
  const sp = ocrShaProblem(ocrSha256, readOldOcrSha());
  if (sp) { console.error(sp); return { code: 3 }; }
  const k2t = totalsFull(cases.map((c) => ({ set: c.set, cham: { K2: c.k2Cham } })), "K2");
  const kp = k2Problem(k2t, k2Now, oldK2);
  if (kp) { console.error(kp); return { code: 3 }; }
  return { out, commit, products, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, k2t };
}

export async function doMeasure({ overwrite = false, gate = gatePhase } = {}) {
  // mọi cổng mã 3 xong rồi mới chạy cách mới; lỗi bất kỳ trong phần cổng → mã 3
  let g;
  try {
    g = gate({ overwrite });
  } catch (e) {
    console.error(`Lỗi trước khi chạy cách mới: ${e?.message ?? e}`);
    return 3;
  }
  if (g.code !== undefined) return g.code;
  const { out, commit, products, labels, mLabels, hiddenProducts, ctx, hidden, cases, ocrSha256, k2t } = g;

  // từ đây: đã chạy cách mới trên ca thật (TÍNH là đã chạy --do); lỗi → ngoại lệ, mã 1
  console.log("Cổng mã 3 đạt (4 file luật, worktree sạch, 3 fixture, 18 nhãn số đo, sha256 60 file chữ OCR, geoRows = rowsOf, K2 49 / 18 / 4 + câu trùng); bắt đầu chạy M1–M6 trên 60 ca");
  const done = cases.map(({ code, set, items }) => {
    const truyVan = queriesOf(ctx.rIndex, items);
    for (const [m, q] of Object.entries(queriesOf(hidden.rIndex, items))) truyVan[`${m}-an`] = q;
    const cham = Object.fromEntries(Object.entries(truyVan).map(([m, v]) => [m, judgeFull(v, labels[code], mLabels[code])]));
    return { code, set, truyVan, cham, nhanSoDo: mLabels[code] };
  });
  const methods = [...ALL_METHODS, ...ALL_METHODS.map((m) => `${m}-an`)];
  const totals = Object.fromEntries(methods.map((m) => [m, totalsFull(done, m)]));
  const real = realCasesOf(ctx.rIndex);
  const pick = chooseM(totals, real);
  const doi = Object.fromEntries(METHOD_ORDER.map((m) => [m, changedCases(done, m)]));
  const nNhan = Object.values(mLabels).filter(Boolean).length * 2;
  console.log(`Commit ${commit}`);
  console.log(`Danh mục ${products.length} sp, bản ẩn ${hiddenProducts.length} sp; ${done.length} ca, ${nNhan} ca có nhãn số đo; K2 chạy lại ${k2t.all} / ${k2t.du.all} / ${k2t.sai.all}`);
  for (const m of ALL_METHODS) {
    const t = totals[m];
    const an = totals[`${m}-an`];
    const r = realCount(real, m);
    console.log(`  ${m.padEnd(3)} chính ${t.all}/60 (A ${t.A}, B ${t.B})  đủ ${t.du.all}/${nNhan} (A ${t.du.A}, B ${t.du.B})  sai ${t.sai.all}  không nhãn có số ${t.khongNhanCoSo.all}  ẩn ${an.all}  ca thật ${r.dat}/3 (món ${r.monAn})`);
    for (const [name, c] of Object.entries(real)) console.log(`      ${name.padEnd(9)} ${c.cham[m].dat ? "đạt " : "trượt"} ${JSON.stringify(c.truyVan[m])}`);
  }
  for (const m of METHOD_ORDER) {
    console.log(`  ${m}: ${doi[m].length} ca đổi câu so với K2`);
    for (const d of doi[m]) console.log(`      ${d.set}/${d.code}: ${JSON.stringify(d.cu)} → ${JSON.stringify(d.moi)}`);
  }
  for (const x of pick.xet) console.log(`  xét ${x.cach}: ${JSON.stringify(x.dieuKien)}`);
  console.log(`Chọn: ${pick.chon} — ${pick.lyDo}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const res = {
    at: new Date().toISOString(),
    commit,
    luat: {
      file: "test-ocr/chup-mat-do/kwe-sua-2-luat.md", sha256: RULE_SHA256,
      cu: [{ file: "test-ocr/chup-mat-do/kwe-chu-to-luat.md", sha256: KCT_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat.md", sha256: TG_RULE_SHA256 },
        { file: "test-ocr/chup-mat-do/tra-google-luat-lech-1.md", sha256: RULE_LECH_SHA256 }],
    },
    danhMuc: products.length, banAn: hiddenProducts.length, caCoNhanSoDo: nNhan, k2ChayLai: k2t,
    nhan: labels, nhanSoDo: mLabels, totals, caThat: real, doiCau: doi, chon: pick, ocrSha256,
    cases: done.map(({ code, set, truyVan, cham, nhanSoDo }) => ({
      code, set, nhanSoDo, truyVan,
      cham: Object.fromEntries(Object.entries(cham).map(([m, j]) => [m, { dat: j.dat, soDo: j.soDo, datDu: j.datDu, sai: j.sai }])),
    })),
  };
  fs.writeFileSync(out, JSON.stringify(res, null, 1), "utf8");
  console.log(`Ghi ${out}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  let code;
  if (argv.includes("--kiem")) code = kiem();
  else if (argv.includes("--do")) code = await doMeasure({ overwrite: argv.includes("--ghi-de") });
  else { console.error("Dùng --kiem (dữ liệu giả) hoặc --do [--ghi-de] (60 ca thật)"); code = 2; }
  process.exitCode = code;
}
