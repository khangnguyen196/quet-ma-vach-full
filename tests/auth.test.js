// Test phần thuần của đăng nhập (src/auth.js, đợt dang-nhap): đọc biến môi trường, địa chỉ quay về sau Google,
// xóa mã đăng nhập khỏi địa chỉ, trạng thái hiển thị. Chạy bằng node, không cần import.meta.env hay trình duyệt.
// Chạy: npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";

// import động + catch: chưa có src/auth.js thì từng test đỏ riêng (thử đỏ / xanh), không phải lỗi cả file
const auth = await import("../src/auth.js").catch(() => ({}));

const URL_OK = "https://abcdefgh.supabase.co";
const KEY_OK = "sb_publishable_khoa-cong-khai-thu";
const PAGES = "https://khangnguyen196.github.io/quet-ma-vach-full/";

describe("authConfig(env)", () => {
  test("đủ 2 biến https → { url, key } (bỏ khoảng trắng, bỏ / cuối)", () => {
    assert.deepEqual(auth.authConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }), { url: URL_OK, key: KEY_OK });
    assert.deepEqual(auth.authConfig({ VITE_SUPABASE_URL: ` ${URL_OK}/ `, VITE_SUPABASE_PUBLISHABLE_KEY: ` ${KEY_OK} ` }), { url: URL_OK, key: KEY_OK });
  });

  test("thiếu 1 / cả 2 biến, rỗng, chỉ khoảng trắng → null", () => {
    for (const env of [
      {}, { VITE_SUPABASE_URL: URL_OK }, { VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK },
      { VITE_SUPABASE_URL: "", VITE_SUPABASE_PUBLISHABLE_KEY: "" },
      { VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "" },
      { VITE_SUPABASE_URL: "", VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK },
      { VITE_SUPABASE_URL: "   ", VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK },
      { VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "  " }
    ]) {
      assert.equal(auth.authConfig(env), null, JSON.stringify(env));
    }
    assert.equal(auth.authConfig(undefined), null);
    assert.equal(auth.authConfig(null), null);
  });

  test("URL không phải https (http, không có giao thức, hỏng) → null", () => {
    for (const url of ["http://abcdefgh.supabase.co", "abcdefgh.supabase.co", "không phải url", "https://", "javascript:alert(1)", "ftp://x.supabase.co"]) {
      assert.equal(auth.authConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }), null, url);
    }
  });

  test("dán nhầm khóa BÍ MẬT (sb_secret_…, JWT role service_role) → null", () => {
    for (const key of ["sb_secret_khoa-bi-mat-gia", "  sb_secret_co-khoang-trang ", jwtOf({ iss: "supabase", role: "service_role" })]) {
      assert.equal(auth.authConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: key }), null, key);
    }
  });

  test("khóa công khai vẫn nhận: sb_publishable_…, JWT anon cũ, 3 phần không giải được, gần giống tiền tố", () => {
    for (const key of [KEY_OK, jwtOf({ iss: "supabase", role: "anon" }), "a.b.c", "x.@@@.y", "sb_secretX"]) {
      assert.deepEqual(auth.authConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: key }), { url: URL_OK, key }, key);
    }
  });
});

describe("secretEnvNames(env) (vite.config.js chặn build)", () => {
  test("env rỗng / undefined / null → []", () => {
    assert.deepEqual(auth.secretEnvNames({}), []);
    assert.deepEqual(auth.secretEnvNames(undefined), []);
    assert.deepEqual(auth.secretEnvNames(null), []);
  });

  test("publishable key, JWT anon, URL → []", () => {
    assert.deepEqual(auth.secretEnvNames({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" }), []);
    assert.deepEqual(auth.secretEnvNames({ VITE_SUPABASE_PUBLISHABLE_KEY: jwtOf({ iss: "supabase", role: "anon" }) }), []);
  });

  test("sb_secret_… → [tên biến], không trả giá trị", () => {
    const names = auth.secretEnvNames({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_GIA_DE_THU" });
    assert.deepEqual(names, ["VITE_SUPABASE_PUBLISHABLE_KEY"]);
    assert.ok(!JSON.stringify(names).includes("GIA_DE_THU"));
  });

  test("JWT giả role service_role → [tên biến]", () => {
    assert.deepEqual(
      auth.secretEnvNames({ VITE_SUPABASE_PUBLISHABLE_KEY: jwtOf({ iss: "supabase", role: "service_role", ref: "GIA" }) }),
      ["VITE_SUPABASE_PUBLISHABLE_KEY"]
    );
  });

  test("biến không bắt đầu VITE_ chứa sb_secret_ → [] (Vite không nhúng)", () => {
    assert.deepEqual(auth.secretEnvNames({ SUPABASE_SECRET: "sb_secret_GIA", vite_x: "sb_secret_GIA" }), []);
  });

  test("object giống config.env thật của Vite (BASE_URL, MODE, DEV, PROD, SSR) → chỉ tên biến VITE_ xấu", () => {
    assert.deepEqual(
      auth.secretEnvNames({
        BASE_URL: "./", MODE: "production", DEV: false, PROD: true, SSR: false,
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_GIA"
      }),
      ["VITE_SUPABASE_PUBLISHABLE_KEY"]
    );
  });

  test("2 biến xấu → cả 2 tên, sắp theo tên", () => {
    assert.deepEqual(
      auth.secretEnvNames({
        VITE_Z_KEY: "sb_secret_GIA_1",
        VITE_SUPABASE_URL: URL_OK,
        VITE_A_KEY: jwtOf({ role: "service_role", ref: "GIA" })
      }),
      ["VITE_A_KEY", "VITE_Z_KEY"]
    );
  });

  // Đợt ocr-kwe-gg vòng 4: khóa SerpApi chỉ được nằm ở máy chủ. Mọi biến VITE_* có TÊN (hạ chữ thường) chứa "serpapi"
  // bị chặn, bất kể giá trị (kể cả rỗng); vẫn chỉ trả tên.
  test("VITE_SERPAPI_KEY → [tên biến], không trả giá trị", () => {
    const names = auth.secretEnvNames({ VITE_SERPAPI_KEY: "abc" });
    assert.deepEqual(names, ["VITE_SERPAPI_KEY"]);
    assert.ok(!JSON.stringify(names).includes("abc"));
  });

  test("tên không bắt đầu VITE_ chứa serpapi → [] (Vite không nhúng)", () => {
    assert.deepEqual(auth.secretEnvNames({ vite_serpapi: "x", SERPAPI_KEY: "x" }), []);
  });

  test("VITE_ + tên chứa SerpApi viết hoa / thường lẫn, giá trị rỗng → vẫn có tên", () => {
    assert.deepEqual(auth.secretEnvNames({ VITE_MY_SerpApi_X: "" }), ["VITE_MY_SerpApi_X"]);
  });

  test("lẫn biến serpapi + khóa Supabase bí mật + biến tốt → đủ tên xấu, sắp theo tên, không trùng", () => {
    assert.deepEqual(
      auth.secretEnvNames({
        VITE_SERPAPI_KEY: "sb_secret_GIA",
        VITE_SUPABASE_URL: URL_OK,
        VITE_A_KEY: "sb_secret_GIA_2",
        VITE_B_SERPAPI: "x",
        VITE_OCR_SERVER_URL: "https://ocr.example.com"
      }),
      ["VITE_A_KEY", "VITE_B_SERPAPI", "VITE_SERPAPI_KEY"]
    );
  });

  test("VITE_SERP_API_KEY (có _ ở giữa) → cũng chặn", () => {
    assert.deepEqual(auth.secretEnvNames({ VITE_SERP_API_KEY: "x", VITE_SERPXAPI: "x" }), ["VITE_SERP_API_KEY"]);
  });

  test("authConfig không đổi khi có biến serpapi", () => {
    assert.deepEqual(
      auth.authConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", VITE_SERPAPI_KEY: "abc" }),
      auth.authConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" })
    );
  });

  // Đợt ocr-kwe-gg vòng 5: giá trị rỗng / undefined vẫn chặn theo tên, không ném.
  test("VITE_SERPAPI_KEY rỗng / undefined → [tên biến], không ném", () => {
    assert.deepEqual(auth.secretEnvNames({ VITE_SERPAPI_KEY: "" }), ["VITE_SERPAPI_KEY"]);
    assert.deepEqual(auth.secretEnvNames({ VITE_SERPAPI_KEY: undefined }), ["VITE_SERPAPI_KEY"]);
  });
});

// Đợt ocr-kwe-gg vòng 5: câu lỗi của plugin chặn khóa (vite.config.js) tách 2 loại; chỉ nhận TÊN biến nên không bao giờ
// chứa giá trị.
describe("secretEnvMessage(names) (câu lỗi plugin chặn khóa)", () => {
  const GOOGLE = "là khóa dịch vụ tìm Google, chỉ để ở máy chủ (server/.env hoặc secret Azure); bỏ biến này khỏi VITE_*.";
  const SUPA = "đang chứa khóa BÍ MẬT của Supabase";

  test("tên khóa dịch vụ tìm Google → câu Google, không nhắc Supabase", () => {
    const m = auth.secretEnvMessage(["VITE_SERPAPI_KEY"]);
    assert.equal(m, "Biến VITE_SERPAPI_KEY " + GOOGLE);
    assert.ok(!m.includes("Supabase"));
  });

  test("tên khác → câu Supabase cũ, không nhắc Google", () => {
    const m = auth.secretEnvMessage(["VITE_SUPABASE_PUBLISHABLE_KEY"]);
    assert.equal(m, "Biến VITE_SUPABASE_PUBLISHABLE_KEY " + SUPA + " (sb_secret_… hoặc service_role). "
      + "Chỉ dùng publishable key. Đổi khóa bí mật này trên Supabase rồi sửa biến.");
    assert.ok(!m.includes("Google"));
  });

  test("cả hai loại → nêu cả hai, mỗi tên đúng loại", () => {
    const m = auth.secretEnvMessage(["VITE_A_KEY", "VITE_B_SERP_API", "VITE_SERPAPI_KEY"]);
    assert.ok(m.includes("Biến VITE_B_SERP_API, VITE_SERPAPI_KEY " + GOOGLE), m);
    assert.ok(m.includes("Biến VITE_A_KEY " + SUPA), m);
  });

  test("câu không chứa giá trị: nối với secretEnvNames, giá trị không lọt", () => {
    const env = { VITE_SERPAPI_KEY: "thu-gia-123", VITE_X: "sb_secret_GIA_DE_THU" };
    const m = auth.secretEnvMessage(auth.secretEnvNames(env));
    assert.ok(m.includes("VITE_SERPAPI_KEY") && m.includes("VITE_X"));
    assert.ok(!m.includes("thu-gia-123") && !m.includes("sb_secret_GIA"));
  });

  test("rỗng / sai dạng → chuỗi rỗng, không ném", () => {
    assert.equal(auth.secretEnvMessage([]), "");
    assert.equal(auth.secretEnvMessage(undefined), "");
    assert.equal(auth.secretEnvMessage("VITE_SERPAPI_KEY"), "");
  });
});

/** JWT giả (chữ ký rác): chỉ để kiểm phần payload. */
function jwtOf(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.chu-ky-gia`;
}

describe("redirectUrl(location)", () => {
  test("trang Pages: giữ nguyên, có / cuối", () => {
    assert.equal(auth.redirectUrl(new URL(PAGES)), PAGES);
  });

  test("…/index.html → bỏ index.html, giữ / cuối", () => {
    assert.equal(auth.redirectUrl(new URL(PAGES + "index.html")), PAGES);
  });

  test("https://localhost:5173/ → https://localhost:5173/", () => {
    assert.equal(auth.redirectUrl(new URL("https://localhost:5173/")), "https://localhost:5173/");
    assert.equal(auth.redirectUrl(new URL("https://localhost:5173/index.html")), "https://localhost:5173/");
  });

  test("bỏ query và # (không gửi ?code= cũ, không gửi dữ liệu trang)", () => {
    assert.equal(auth.redirectUrl(new URL(PAGES + "?code=abc&x=1#tu-do")), PAGES);
  });

  test("nhận object kiểu window.location ({ origin, pathname })", () => {
    assert.equal(auth.redirectUrl({ origin: "https://khangnguyen196.github.io", pathname: "/quet-ma-vach-full/index.html" }), PAGES);
  });
});

describe("cleanAuthParams(url)", () => {
  test("bỏ code / error / error_description, giữ tham số khác và #", () => {
    assert.equal(auth.cleanAuthParams(PAGES + "?code=abc"), PAGES);
    assert.equal(auth.cleanAuthParams(PAGES + "?x=1&code=abc&y=2#h"), PAGES + "?x=1&y=2#h");
    assert.equal(
      auth.cleanAuthParams(PAGES + "?error=access_denied&error_description=Huy+dang+nhap&keep=ok"),
      PAGES + "?keep=ok"
    );
  });

  test("không có tham số đăng nhập → giữ nguyên", () => {
    assert.equal(auth.cleanAuthParams(PAGES), PAGES);
    assert.equal(auth.cleanAuthParams(PAGES + "?a=1"), PAGES + "?a=1");
    assert.equal(auth.cleanAuthParams("https://localhost:5173/?codex=1"), "https://localhost:5173/?codex=1");
  });

  test("nhận URL object", () => {
    assert.equal(auth.cleanAuthParams(new URL("https://localhost:5173/?code=z&q=2")), "https://localhost:5173/?q=2");
  });

  test("phần sau # : bỏ lỗi / mã / token, giữ khóa khác; # rỗng thì bỏ hẳn dấu #", () => {
    assert.equal(auth.cleanAuthParams(PAGES + "#error=access_denied&error_code=403&error_description=Huy"), PAGES);
    assert.equal(
      auth.cleanAuthParams(PAGES + "#access_token=aaa&refresh_token=bbb&token_type=bearer&expires_in=3600&expires_at=1&provider_token=ccc"),
      PAGES
    );
    assert.equal(auth.cleanAuthParams(PAGES + "?x=1#error=server_error&tab=2"), PAGES + "?x=1#tab=2");
    assert.equal(auth.cleanAuthParams(PAGES + "?code=abc#access_token=aaa"), PAGES);
    assert.equal(auth.cleanAuthParams(PAGES + "#"), PAGES + "#", "không có khóa đăng nhập → giữ nguyên");
  });

  test("# không có khóa đăng nhập → giữ nguyên từng ký tự", () => {
    assert.equal(auth.cleanAuthParams(PAGES + "#tu-do"), PAGES + "#tu-do");
    assert.equal(auth.cleanAuthParams(PAGES + "#a=1&b=%20x"), PAGES + "#a=1&b=%20x");
  });
});

describe("hasAuthParams(url)", () => {
  test("tính cả ? và #", () => {
    assert.equal(auth.hasAuthParams(PAGES), false);
    assert.equal(auth.hasAuthParams(PAGES + "?a=1#tu-do"), false);
    assert.equal(auth.hasAuthParams(PAGES + "?code=abc"), true);
    assert.equal(auth.hasAuthParams(PAGES + "#error=access_denied"), true);
    assert.equal(auth.hasAuthParams(PAGES + "#access_token=aaa"), true);
  });
});

describe("authErrorFromUrl(url)", () => {
  test("có error → câu tiếng Việt ngắn; không có → rỗng", () => {
    assert.equal(auth.authErrorFromUrl(PAGES), "");
    assert.equal(auth.authErrorFromUrl(PAGES + "?code=abc"), "");
    const msg = auth.authErrorFromUrl(PAGES + "?error=access_denied&error_description=User+cancelled");
    assert.match(msg, /hủy|danh sách/i);
    assert.ok(!msg.includes("User cancelled"), "không chép nguyên câu tiếng Anh từ địa chỉ");
    assert.ok(auth.authErrorFromUrl(PAGES + "?error=server_error").length > 0);
  });

  test("lỗi sau dấu # (#error=…) cũng nhận ra", () => {
    const msg = auth.authErrorFromUrl(PAGES + "#error=access_denied&error_code=403&error_description=User+cancelled");
    assert.match(msg, /hủy|danh sách/i);
    assert.ok(!msg.includes("User cancelled"));
    assert.ok(auth.authErrorFromUrl(PAGES + "#error_description=Loi+gi+do").length > 0, "chỉ có error_description");
    assert.ok(auth.authErrorFromUrl(PAGES + "#error=server_error").length > 0);
    assert.equal(auth.authErrorFromUrl(PAGES + "#access_token=aaa"), "");
    assert.equal(auth.authErrorFromUrl(PAGES + "#tu-do"), "");
  });
});

describe("renderAuthBox(view) (src/render.js)", () => {
  test("không chèn câu lỗi (câu lỗi nằm ở #authMsg cố định), không role=alert / aria-live", async () => {
    const { renderAuthBox } = await import("../src/render.js");
    for (const mode of ["loading", "unavailable", "signedOut", "signedIn"]) {
      const html = renderAuthBox({ visible: true, mode, email: "ai@example.com", error: "<b>lỗi</b>", busy: false });
      assert.ok(!html.includes("lỗi"), mode);
      assert.ok(!html.includes("auth-msg"), mode);
      assert.ok(!html.includes('role="alert"') && !html.includes("aria-live"), mode);
    }
  });

  test("signedIn: email được escape (không chèn thẻ HTML từ email)", async () => {
    const { renderAuthBox } = await import("../src/render.js");
    const html = renderAuthBox({ visible: true, mode: "signedIn", email: "<b>x</b>@a.b", error: "", busy: false });
    assert.ok(html.includes("&lt;b&gt;"), html);
    assert.ok(!html.includes("<b>"), html);
  });
});

describe("authMessage(view) (chữ cho #authMsg)", () => {
  test("có lỗi → chuỗi lỗi (chữ thô, main.js đặt bằng textContent; #authMsg luôn hiện, không dùng hidden)", () => {
    assert.equal(auth.authMessage({ visible: true, mode: "signedOut", error: "<b>lỗi</b>" }), "<b>lỗi</b>");
  });

  test("không lỗi / khối ẩn / null → chuỗi rỗng", () => {
    for (const v of [{ visible: true, mode: "signedOut", error: "" }, { visible: false, mode: "hidden", error: "x" }, null, undefined]) {
      assert.equal(auth.authMessage(v), "", JSON.stringify(v));
    }
  });
});

describe("authErrorAfterSession({ urlError, hasSession, failed }) (câu lỗi sau getSession)", () => {
  const URL_ERR = "Chưa đăng nhập: đã hủy, hoặc email này chưa có trong danh sách thử của app.";
  const FAIL = "Đăng nhập không thành công. Thử lại sau.";

  test("chưa có phiên + lỗi từ địa chỉ → câu lỗi từ địa chỉ (kể cả khi getSession lỗi)", () => {
    assert.equal(auth.authErrorAfterSession({ urlError: URL_ERR, hasSession: false, failed: false }), URL_ERR);
    assert.equal(auth.authErrorAfterSession({ urlError: URL_ERR, hasSession: false, failed: true }), URL_ERR);
  });

  test("đang có phiên → bỏ câu lỗi từ địa chỉ (không hiện 'Chưa đăng nhập' khi đã đăng nhập)", () => {
    assert.equal(auth.authErrorAfterSession({ urlError: URL_ERR, hasSession: true, failed: false }), "");
  });

  test("getSession lỗi, không có lỗi từ địa chỉ → câu lỗi chung", () => {
    assert.equal(auth.authErrorAfterSession({ urlError: "", hasSession: false, failed: true }), FAIL);
    assert.equal(auth.authErrorAfterSession({ urlError: URL_ERR, hasSession: true, failed: true }), FAIL);
  });

  test("không lỗi gì / thiếu tham số → rỗng", () => {
    assert.equal(auth.authErrorAfterSession({ urlError: "", hasSession: false, failed: false }), "");
    assert.equal(auth.authErrorAfterSession({ urlError: "", hasSession: true, failed: false }), "");
    assert.equal(auth.authErrorAfterSession({}), "");
    assert.equal(auth.authErrorAfterSession(), "");
  });
});

describe("emailOf(session)", () => {
  test("có email → email; null / thiếu user / thiếu email / không phải chuỗi → rỗng", () => {
    assert.equal(auth.emailOf({ user: { email: "ai@example.com" } }), "ai@example.com");
    for (const s of [null, undefined, {}, { user: null }, { user: {} }, { user: { email: 123 } }, "chuoi"]) {
      assert.equal(auth.emailOf(s), "", JSON.stringify(s));
    }
  });
});

describe("authView(state)", () => {
  test("chưa cấu hình → ẩn", () => {
    assert.deepEqual(auth.authView({ configured: false }), { visible: false, mode: "hidden", email: "", error: "", busy: false });
  });

  test("đang tải / chưa đăng nhập / đã đăng nhập / không tải được", () => {
    assert.equal(auth.authView({ configured: true, loading: true }).mode, "loading");
    assert.equal(auth.authView({ configured: true, session: null }).mode, "signedOut");
    const v = auth.authView({ configured: true, session: { user: { email: "ai@example.com" } } });
    assert.deepEqual([v.visible, v.mode, v.email], [true, "signedIn", "ai@example.com"]);
    assert.equal(auth.authView({ configured: true, unavailable: true, error: "mất mạng" }).mode, "unavailable");
  });

  test("giữ câu lỗi và cờ bận", () => {
    const v = auth.authView({ configured: true, session: null, error: "Đã hủy", busy: true });
    assert.deepEqual([v.mode, v.error, v.busy], ["signedOut", "Đã hủy", true]);
  });
});
