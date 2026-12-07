// Test bộ lọc của xuat-hang.mjs theo LỆCH LUẬT 1 kwe-sua-4 (kwe-sua-4-luat-lech-1.md) + LỆCH LUẬT 2 (kwe-sua-4-luat-lech-2.md:
// luật 7 về bản gốc): mỗi luật 2' / 4' / 5' / 6' / 7 / 8 có ca giả bắt được VÀ ca âm (phải giữ); brand rỗng không tính
// "hãng khác"; brand "X Green Farm" không làm 'x' thành từ chung; bản ẩn bỏ cả khóa chứa khóa ẩn. Danh sách sản phẩm GIẢ
// (không đọc danh mục thật), không mạng.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildHang, hiddenKeys, hiddenExtraKeys, otherNameCounts, RULES, COMMON_EN, FOOD_EN, NOT_BRAND, COUNTRY_NAMES, COMMON_DF_MIN,
  MIN_LETTERS, WINDOW_MAX,
} from "../xuat-hang.mjs";

let n = 0;
const P = (name, brand) => ({ code: String(++n), name, brand });
/** 400 sp đệm (brand 'Fillr', tên 'filler'): ngưỡng 0,3 % của luật 6' thành > 1 sp (≈ 1,2 trên ~410 sp). */
const FILL = Array.from({ length: 400 }, () => P("filler", "Fillr"));

describe("xuat-hang: luật lọc của lệch luật 1 (danh sách giả)", () => {
  const fake = [
    P("a", "IT'S"), P("b", "Ab Cd"), P("c", "A1 B2 C"),
    P("d", "Sản xuất tại"), P("e", "OCOP"), P("f", "Inconnue"), P("g", "GMP WHO"),
    P("h", "Hà Nội"), P("i", "Đà Lạt"),
    P("j", "Rice Kraft"), P("Rice Kraft bars", "Omega"), P("Rice Kraft chips", "Sigma"),
    P("k", "Zorbix"), P("Zorbix one", ""), P("Zorbix two", ""), P("Zorbix three", ""),
    P("l", "Vinx"), P("Vinx sữa", "Vinx Green Farm"), P("Vinx bánh", "Vinx Green Farm"), P("Vinx kẹo", "Vinx Green Farm"),
    P("m", "Bảo Long"), P("Bánh Bảo Long", "Kappa"),
    P("o", "Select"), P("p", "Coconut Water"), P("q", "Tea Plus"), P("r", "Goldkraft"), P("s", "Gold"),
    // ca âm (vòng 3): luật 7 gốc / 6' / 8
    P("t", "Phúc"), P("Trà Phúc", "Delta"), // khóa MỘT từ là âm tiết, từ đứng riêng ở 1 sp hãng khác → bỏ (7)
    P("u", "Qwrtz"), P("Qwrtz chips", "Epsilon"), // khóa một từ KHÔNG phải âm tiết, ở 1 sp hãng khác → giữ
    P("v", "Zorbq Kraft"), P("Zorbq Kraft bars", "Eta"), // cụm không phải âm tiết, 1 sp hãng khác (< ngưỡng 6') → giữ
    P("w", "Milk"), // một từ thuộc FOOD_EN (không thuộc COMMON_EN) → giữ (8)
    P("x", "Super Fresh Natural Gold"), // 4 từ toàn từ thường: luật 8 chỉ xét mục 2–3 từ → giữ
  ];
  const h = buildHang(fake, FILL);
  test("thứ tự luật + danh sách đủ", () => {
    assert.deepEqual([...RULES], ["ngan", "itChuCai", "tuDung", "khongPhaiHang", "tenNuoc", "tuChung", "amTietChung", "tuAnhThuong"]);
    assert.equal(MIN_LETTERS, 4);
    assert.equal(WINDOW_MAX, 4);
    assert.equal(COMMON_DF_MIN, 0.003);
    for (const w of ["select", "good", "happy", "simply", "home"]) assert.ok(COMMON_EN.includes(w), w);
    for (const w of ["water", "coconut", "tea", "candy"]) assert.ok(FOOD_EN.includes(w), w);
    for (const w of ["san xuat tai", "ocop", "gmp who", "inconnue", "no name"]) assert.ok(NOT_BRAND.includes(w), w);
    for (const w of ["ha noi", "sai gon", "da nang"]) assert.ok(COUNTRY_NAMES.includes(w), w);
  });
  test("2': MỌI khóa < 4 chữ cái bị bỏ (kể cả khóa nhiều từ: IT'S → 'its')", () => {
    assert.equal(h.status("IT'S"), "itChuCai");
    assert.equal(h.status("A1 B2 C"), "itChuCai");
    assert.equal(h.status("Ab Cd"), "giữ");
  });
  test("4': chữ in bao bì / chứng nhận / không có hãng", () => {
    for (const b of ["Sản xuất tại", "OCOP", "Inconnue", "GMP WHO"]) assert.equal(h.status(b), "khongPhaiHang", b);
  });
  test("5': tên thành phố", () => {
    assert.equal(h.status("Hà Nội"), "tenNuoc");
    assert.equal(h.status("Đà Lạt"), "tenNuoc");
  });
  test("6': cụm 2 từ liền nhau trong tên sp hãng khác ≥ 0,3 % → từ chung", () => {
    assert.ok(2 >= COMMON_DF_MIN * (fake.length + FILL.length) && 1 < COMMON_DF_MIN * (fake.length + FILL.length));
    assert.equal(h.dfOther("ricekraft"), 2);
    assert.equal(h.status("Rice Kraft"), "tuChung");
  });
  test("brand rỗng không tính 'hãng khác'", () => {
    assert.equal(h.dfOther("zorbix"), 0);
    assert.equal(h.status("Zorbix"), "giữ");
  });
  test("brand 'X Green Farm' không làm 'x' thành từ chung (so chuỗi con)", () => {
    assert.equal(h.dfOther("vinx"), 0);
    assert.equal(h.status("Vinx"), "giữ");
  });
  test("7 (gốc, lệch luật 2): khóa NHIỀU từ toàn âm tiết Việt ở 1 sp hãng khác → GIỮ (7' của lệch 1 đã bỏ)", () => {
    assert.equal(h.dfOther("baolong"), 1);
    assert.equal(h.dfSyllable("baolong"), 1); // cách đếm 7' cũ: chỉ in so sánh
    assert.equal(h.dfSingle("baolong"), 0);
    assert.equal(h.status("Bảo Long"), "giữ");
  });
  test("7 (gốc): khóa MỘT từ là âm tiết, từ đứng riêng trong tên 1 sp hãng khác → âm tiết chung", () => {
    assert.equal(h.dfSingle("phuc"), 1);
    assert.equal(h.status("Phúc"), "amTietChung");
  });
  test("7 (gốc): khóa một từ KHÔNG phải âm tiết ở 1 sp hãng khác → giữ", () => {
    assert.equal(h.dfSingle("qwrtz"), 1);
    assert.equal(h.status("Qwrtz"), "giữ");
  });
  test("6' biên + 7: cụm KHÔNG phải âm tiết ở đúng 1 sp hãng khác (dưới ngưỡng 6') → giữ", () => {
    assert.ok(1 < COMMON_DF_MIN * (fake.length + FILL.length));
    assert.equal(h.dfOther("zorbqkraft"), 1);
    assert.equal(h.status("Zorbq Kraft"), "giữ");
  });
  test("8 (ca âm): một từ thuộc FOOD_EN ('Milk') không bị bỏ; mục 4 từ toàn từ thường được giữ", () => {
    assert.ok(FOOD_EN.includes("milk") && !COMMON_EN.includes("milk"));
    assert.equal(h.status("Milk"), "giữ");
    assert.equal(h.status("Super Fresh Natural Gold"), "giữ");
  });
  test("8: từ tiếng Anh thường; mục hãng 2–3 từ toàn COMMON_EN ∪ FOOD_EN", () => {
    assert.equal(h.status("Select"), "tuAnhThuong");
    assert.equal(h.status("Gold"), "tuAnhThuong");
    assert.equal(h.status("Coconut Water"), "tuAnhThuong");
    assert.equal(h.status("Tea Plus"), "tuAnhThuong");
    assert.equal(h.status("Goldkraft"), "giữ");
  });
  test("số đếm từng luật + còn lại khớp", () => {
    const total = Object.values(h.stats.biLoc).reduce((a, b) => a + b, 0);
    assert.equal(total + h.stats.conLai, h.stats.gop);
    assert.deepEqual(Object.keys(h.stats.biLoc), [...RULES]);
  });
  test("otherNameCounts: cửa sổ 1–4 từ, mỗi sp 1 lần, bỏ brand rỗng, bỏ brand chứa khóa", () => {
    const docs = [P("ab cd ab cd", "Zz"), P("ab cd", ""), P("ab cd", "Abcd Foods"), P("x ab cd ef gh", "Yy")];
    const { other } = otherNameCounts(docs, new Set(["abcd", "abcdefgh", "xabcdefgh"]));
    assert.equal(other.get("abcd"), 2);
    assert.equal(other.get("abcdefgh"), 1);
    assert.equal(other.get("xabcdefgh"), undefined, "5 từ: ngoài cửa sổ 1–4");
  });
});

describe("bản ẩn (lệch luật 1)", () => {
  test("bỏ khóa ẩn + khóa CHỨA khóa ẩn ≥ 4 chữ cái; khóa ẩn ngắn chỉ bỏ đúng nó", () => {
    const keys = ["abcd", "abcdfoods", "xabcd", "ab1", "xab1", "zeta"];
    const hide = new Set(["abcd", "ab1"]);
    assert.deepEqual(hiddenKeys(keys, hide), ["xab1", "zeta"]);
    assert.deepEqual(hiddenExtraKeys(keys, hide), ["abcdfoods", "xabcd"]);
  });
});
