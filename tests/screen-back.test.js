// Đợt tra-gg-chinh vòng 3 (+ vòng 4: kiểm bước miễn ghi + bất biến cặp): luật ghi "màn trước" cho nút "← Quay lại" (src/screen-back.js).
// Mô hình đơn giản của showScreen / goBack trong main.js: màn hiện tại + backInfo; mô hình gọi shouldRecordBack THẬT
// để quyết có ghi hay không. Kiểm (a) ca cụ thể, (b) vét mọi chuỗi thao tác ngắn, (c) mẫu sai: hàm giả bị bắt.
// Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { shouldRecordBack, BACK_SCREENS } from "../src/screen-back.js";

const MAX_STEPS = 7;
// Số chuỗi đã vét với MAX_STEPS = 7 (kể cả chuỗi ngắn hơn và chuỗi rỗng; lấy từ lần chạy đầu, giữ cố định để biết bộ vét
// không bị thu hẹp khi sửa mô hình).
const EXPECTED_SEQUENCES = 57217;

// Thao tác người dùng (giống main.js):
// - menu:lookup / menu:pantry / menu:compare: mục của menu "Tính năng khác" (opener = btnMore);
// - google: nút "Tra Google" ở đầu trang (không opener);
// - cmpFromLookup: nút "So sánh với sản phẩm khác" dưới kết quả tra (chỉ có ở màn Quét mã);
// - back: "← Quay lại" (chỉ ở Tủ đồ / So sánh): về backInfo[màn] (chưa có thì google), không ghi màn trước.
const ACTIONS = ["menu:lookup", "menu:pantry", "menu:compare", "google", "cmpFromLookup", "back"];

/** Thao tác dùng được ở màn cur. */
function available(cur) {
  return ACTIONS.filter((a) => (a === "cmpFromLookup" ? cur === "lookup" : a === "back" ? BACK_SCREENS.includes(cur) : true));
}

/**
 * Làm 1 thao tác, trả trạng thái mới (không đổi trạng thái cũ) + mô tả bước để kiểm.
 * rule: hàm quyết có ghi (shouldRecordBack thật hoặc hàm giả của mẫu sai).
 */
function step(state, action, rule) {
  const back = { ...state.back };
  let to, opener = null, isBack = false;
  if (action.startsWith("menu:")) { to = action.slice(5); opener = "btnMore"; }
  else if (action === "google") to = "google";
  else if (action === "cmpFromLookup") { to = "compare"; opener = "btnCompareResult"; }
  else { const b = back[state.cur] || { key: "google", opener: null }; to = b.key; opener = b.opener; isBack = true; }
  const from = state.cur;
  // Mở đúng màn đang ở: showScreen chỉ đưa focus, không làm gì thêm
  if (to === from) return { state, move: null, focus: null };
  const recorded = rule(state.back, from, to, isBack);
  if (recorded) back[to] = { key: from, opener };
  return { state: { cur: to, back }, move: { from, to, isBack, recorded }, focus: isBack ? opener : null };
}

/** Chạy cả chuỗi thao tác từ màn mặc định google. */
function run(actions, rule = shouldRecordBack) {
  let state = { cur: "google", back: {} }, last = null;
  for (const a of actions) {
    assert.ok(available(state.cur).includes(a), `thao tác ${a} không có ở màn ${state.cur}`);
    last = step(state, a, rule);
    state = last.state;
  }
  return { cur: state.cur, back: state.back, focus: last?.focus ?? null };
}

/** (i) Đi theo back từ pantry / compare, trong ≤ 2 bước phải tới màn ngoài BACK_SCREENS. Trả câu lỗi hoặc null. */
function loopError(back) {
  for (const s of BACK_SCREENS) {
    const k1 = back[s]?.key ?? "google";
    if (!BACK_SCREENS.includes(k1)) continue;
    const k2 = back[k1]?.key ?? "google";
    if (BACK_SCREENS.includes(k2)) return `vòng quay lại: ${s} → ${k1} → ${k2}`;
  }
  return null;
}

/** (ii) Bước tiến X → Y (Y có nút quay lại, không phải ca chống lặp) thì backInfo[Y].key === X. */
function recordError(before, after, move) {
  if (!move || move.isBack || !BACK_SCREENS.includes(move.to)) return null;
  const loopCase = BACK_SCREENS.includes(move.from) && before.back[move.from]?.key === move.to;
  if (loopCase) return null;
  const got = after.back[move.to]?.key;
  return got === move.from ? null : `${move.from} → ${move.to}: backInfo.${move.to} = ${got}, đúng là ${move.from}`;
}

/**
 * (iii, vòng 4) Bước tiến được miễn ghi (hàm trả false, không phải quay lại, from !== to): kiểm theo NGHĨA, không chép
 * điều kiện của hàm: backInfo[to] giữ nguyên như trước bước, và khi to là màn có nút quay lại thì backInfo[to] (nếu có)
 * không trỏ về from (from cũng là màn có nút quay lại → cặp trỏ về nhau). to là Tra Google / Quét mã thì backInfo[to] cũ
 * có thể trỏ về from nhưng không bao giờ dùng để quay lại (ca pantry → google sau khi google → pantry), nên không tính.
 *
 * Vòng 5 (G1 reviewer vòng 4), giới hạn của kiểm này (giữ cả 2 vế, không đổi logic):
 * - Vế 1 `after.back[to] !== before.back[to]` chỉ kiểm MÔ HÌNH: step() chỉ ghi backInfo khi move.recorded là true, nên
 *   với mọi hàm (thật hay giả) vế này không bao giờ bắt được gì; nó canh trường hợp sau này ai đó sửa step().
 * - Vế 2 (to là Tủ đồ / So sánh mà backInfo[to] trỏ về from cũng là Tủ đồ / So sánh) với hàm thật trùng bất biến (iv):
 *   from đang có backInfo[from] trỏ về to (vì miễn ghi) + backInfo[to] trỏ về from = cặp trỏ về nhau.
 * - Bằng chứng hàm giả "xét nhầm chiều" (ruleWrongSide) sai là pairErrors > 0 (test (d)); số exemptErrors của hàm giả
 *   đó có lẫn báo nhầm (vế 2 coi mọi bước miễn ghi có backInfo[to] trỏ về from là lỗi, kể cả khi không tạo cặp), nên
 *   chỉ dùng như dấu hiệu "> 0", không phải số ca sai thật.
 */
function exemptError(before, after, move) {
  if (!move || move.isBack || move.recorded) return null;
  const { from, to } = move;
  if (after.back[to] !== before.back[to]) return `${from} → ${to} (miễn ghi): backInfo.${to} bị đổi`;
  const k = after.back[to]?.key;
  if (BACK_SCREENS.includes(to) && k !== undefined && BACK_SCREENS.includes(k) && k === from) return `${from} → ${to} (miễn ghi): backInfo.${to} trỏ về ${from}`;
  return null;
}

/** (iv, vòng 4) Bất biến sau MỌI bước: Tủ đồ và So sánh không cùng lúc trỏ về nhau. */
function pairError(back) {
  return back.pantry?.key === "compare" && back.compare?.key === "pantry" ? "Tủ đồ ↔ So sánh trỏ về nhau" : null;
}

/** Vét mọi chuỗi ≤ maxSteps thao tác. Trả { sequences, errors (≤ 5 mẫu), loopErrors, recordErrors, exemptErrors, pairErrors }. */
function explore(rule, maxSteps = MAX_STEPS) {
  const res = { sequences: 0, errors: [], loopErrors: 0, recordErrors: 0, exemptErrors: 0, pairErrors: 0 };
  const walk = (state, path) => {
    res.sequences++;
    if (path.length === maxSteps) return;
    for (const a of available(state.cur)) {
      const { state: next, move } = step(state, a, rule);
      const p = [...path, a];
      const le = loopError(next.back), re = recordError(state, next, move);
      const ee = exemptError(state, next, move), pe = pairError(next.back);
      if (le) { res.loopErrors++; if (res.errors.length < 5) res.errors.push(`${p.join(" → ")}: ${le}`); }
      if (re) { res.recordErrors++; if (res.errors.length < 5) res.errors.push(`${p.join(" → ")}: ${re}`); }
      if (ee) { res.exemptErrors++; if (res.errors.length < 5) res.errors.push(`${p.join(" → ")}: ${ee}`); }
      if (pe) { res.pairErrors++; if (res.errors.length < 5) res.errors.push(`${p.join(" → ")}: ${pe}`); }
      walk(next, p);
    }
  };
  walk({ cur: "google", back: {} }, []);
  return res;
}

// Ca cụ thể: [tên, thao tác, màn sau cùng, focus sau cùng = nút đã mở màn (btnMore = nút "Tính năng khác" ở đầu trang)]
const CASES = [
  // Ca A (review vòng 2): đi qua Tra Google rồi mở lại So sánh: Quay lại phải về Tra Google, không về Tủ đồ
  ["A", ["menu:pantry", "menu:compare", "google", "menu:compare", "back"], "google", "btnMore"],
  // Ca A': Quét mã → So sánh (nút dưới kết quả) → Tra Google → menu So sánh → Quay lại về Tra Google, không về Quét mã
  ["A'", ["menu:lookup", "cmpFromLookup", "google", "menu:compare", "back"], "google", "btnMore"],
  // Ca B: Tra Google → So sánh → Quét mã → nút So sánh dưới kết quả → Quay lại về Quét mã, focus về nút đã bấm
  ["B", ["menu:compare", "menu:lookup", "cmpFromLookup", "back"], "lookup", "btnCompareResult"],
  // Ca (g) của vòng 2: Tra Google → So sánh → Tủ đồ → menu So sánh → Quay lại về Tra Google (không lặp)
  ["(g)", ["menu:compare", "menu:pantry", "menu:compare", "back"], "google", "btnMore"],
  // Biến thể (g): Tra Google → So sánh → Tủ đồ → Quay lại (So sánh) → Quay lại về Tra Google
  ["(g) 2 lần quay lại", ["menu:compare", "menu:pantry", "back", "back"], "google", "btnMore"]
];

/** Kiểm các ca cụ thể với 1 hàm; trả danh sách tên ca sai. */
function failedCases(rule) {
  return CASES.filter(([, actions, cur, focus]) => {
    const r = run(actions, rule);
    return r.cur !== cur || r.focus !== focus;
  }).map(([name]) => name);
}

// Hàm giả cho mẫu sai
const ruleV2 = (back, from, to, isBack) => !isBack && from !== to && back[from]?.key !== to; // luật vòng 2
const ruleAlways = (back, from, to, isBack) => !isBack && from !== to; // luật vòng 1: luôn ghi
// vòng 4: chống lặp xét nhầm chiều (miễn khi backInfo[to] đã trỏ về from, thay vì backInfo[from] trỏ về to)
const ruleWrongSide = (back, from, to, isBack) => !isBack && from !== to && !(BACK_SCREENS.includes(from) && back[to]?.key === from);

describe("screen-back.js: shouldRecordBack (tra-gg-chinh vòng 3)", () => {
  test("BACK_SCREENS = Tủ đồ, So sánh, đóng băng", () => {
    assert.deepEqual([...BACK_SCREENS], ["pantry", "compare"]);
    assert.ok(Object.isFrozen(BACK_SCREENS));
  });

  test("luật cơ bản: quay lại / cùng màn không ghi; chống lặp chỉ xét ở Tủ đồ / So sánh", () => {
    assert.equal(shouldRecordBack({}, "google", "compare", false), true);
    assert.equal(shouldRecordBack({}, "google", "compare", true), false);
    assert.equal(shouldRecordBack({}, "compare", "compare", false), false);
    assert.equal(shouldRecordBack({ pantry: { key: "compare" } }, "pantry", "compare", false), false);
    // màn hiện tại không có nút quay lại: giá trị cũ không chặn
    assert.equal(shouldRecordBack({ google: { key: "compare" } }, "google", "compare", false), true);
    assert.equal(shouldRecordBack({ lookup: { key: "compare" } }, "lookup", "compare", false), true);
  });

  test("(a) ca A, A', B, (g): Quay lại về đúng màn, focus đúng nút", () => {
    for (const [name, actions, cur, focus] of CASES) {
      const r = run(actions);
      assert.equal(r.cur, cur, `ca ${name}: màn sau Quay lại`);
      assert.equal(r.focus, focus, `ca ${name}: focus sau Quay lại`);
    }
  });

  test(`(b) vét mọi chuỗi ≤ ${MAX_STEPS} bước: không vòng quay lại, bước tiến ghi đúng màn trước, bước miễn ghi giữ nguyên, Tủ đồ ↔ So sánh không trỏ về nhau`, () => {
    const t0 = Date.now();
    const r = explore(shouldRecordBack);
    const ms = Date.now() - t0;
    assert.deepEqual(r.errors, []);
    // số chuỗi (kể cả chuỗi rỗng và chuỗi ngắn hơn) cố định với bộ thao tác trên; đổi bộ thao tác thì đổi số này
    assert.equal(r.sequences, EXPECTED_SEQUENCES);
    console.info(`screen-back: vét ${r.sequences} chuỗi ≤ ${MAX_STEPS} bước trong ${ms} ms`);
  });

  test("(c) mẫu sai: luật vòng 2 trượt ca A / A' / B; luật luôn ghi trượt (i) và ca (g)", () => {
    assert.deepEqual(failedCases(shouldRecordBack), []);
    const v2 = failedCases(ruleV2);
    for (const name of ["A", "A'", "B"]) assert.ok(v2.includes(name), `luật vòng 2 phải trượt ca ${name}`);
    const v2All = explore(ruleV2);
    assert.ok(v2All.recordErrors > 0, "vét với luật vòng 2 phải bắt lỗi (ii)");
    const always = explore(ruleAlways);
    assert.ok(always.loopErrors > 0, "vét với luật luôn ghi phải bắt vòng quay lại (i)");
    assert.ok(failedCases(ruleAlways).includes("(g)"), "luật luôn ghi phải trượt ca (g)");
  });

  test("(d, vòng 4) mẫu sai: luật luôn ghi trượt bất biến Tủ đồ ↔ So sánh; luật xét nhầm chiều trượt kiểm bước miễn ghi", () => {
    const real = explore(shouldRecordBack);
    assert.equal(real.exemptErrors, 0);
    assert.equal(real.pairErrors, 0);
    const always = explore(ruleAlways);
    assert.ok(always.pairErrors > 0, "luật luôn ghi phải trượt bất biến (iv)");
    const wrong = explore(ruleWrongSide);
    assert.ok(wrong.exemptErrors > 0, "luật xét nhầm chiều phải trượt kiểm bước miễn ghi (iii)");
    assert.ok(wrong.pairErrors > 0, "luật xét nhầm chiều phải trượt bất biến (iv)");
    console.info(`screen-back mẫu sai: luôn ghi cặp ${always.pairErrors}; nhầm chiều miễn ghi ${wrong.exemptErrors}, cặp ${wrong.pairErrors}`);
  });
});
