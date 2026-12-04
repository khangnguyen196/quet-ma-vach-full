"""Máy chủ OCR nhỏ (FastAPI): POST /ocr nhận 1 ảnh, trả các khung chữ của RapidOCR R1 (không cls); GET /health;
POST /tra-google tra Google qua SerpApi (đợt ocr-kwe-gg, phần thuần ở tra_google.py).

Chạy thử trên máy (chỉ 127.0.0.1): server/chay-thu.ps1. Chi tiết, định dạng trả về, giới hạn: server/README.md.
Không lưu ảnh, không file tạm, log không có IP / tên file / chữ OCR.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.requests import ClientDisconnect

import auth
import imaging
import tra_google
import upload
from ocr_engine import ENGINE_INFO
from ratelimit import ConcurrencyGate, DailyLimiter, QueueFull, SlidingWindowLimiter, client_ip, rate_key
from settings import Settings, load_settings

SERVER_VERSION = "0.1.0"
QUEUE_RETRY_AFTER = 5  # giây gợi ý chờ khi hàng đợi đầy

log = logging.getLogger("ocr_server")


def setup_logging():
    """Log riêng: chỉ thời gian + thông điệp (đường dẫn, mã, byte, số khung, giây). Tắt access log của uvicorn (có IP)."""
    logging.getLogger("uvicorn.access").disabled = True
    if not log.handlers:
        h = logging.StreamHandler(sys.stderr)
        h.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
        log.addHandler(h)
    log.setLevel(logging.INFO)


def error(status: int, message: str, headers=None) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status, headers=headers)


# ---- danh mục ứng viên (đợt kho-lon vòng 2, P4): cờ tùy chọn CATALOG_PATH ----
CANDIDATES_K = 10


def catalog_path_from_env(env=None) -> str:
    """CATALOG_PATH: THƯ MỤC chỉ mục dựng sẵn (catalog_search.py build; nạp bằng mmap, ảnh Docker dùng cách này) hoặc
    file danh mục .jsonl / .jsonl.gz (dựng trong RAM lúc khởi động, cho test / thử); trống / không có = không nạp
    (/ocr trả y hệt trước)."""
    env = os.environ if env is None else env
    return str(env.get("CATALOG_PATH") or "").strip()


def load_catalog(path: str):
    """Nạp danh mục MỘT lần (lúc khởi động). Lỗi -> log tên lỗi, trả None: OCR vẫn chạy, chỉ không có candidates."""
    if not path:
        return None
    t = time.perf_counter()
    try:
        from catalog_search import CatalogIndex  # import lười: không đặt CATALOG_PATH thì không cần file này

        cat = CatalogIndex.load(path)
    except Exception as e:  # noqa: BLE001
        log.error("KHÔNG nạp được danh mục (CATALOG_PATH): %s; /ocr chạy không có candidates", type(e).__name__)
        return None
    log.info("danh mục: %d sản phẩm, %d từ, nạp %.1fs (%s)", cat.N, len(cat.vocab), time.perf_counter() - t,
             "thư mục mmap" if getattr(cat, "mmapped", False) else "dựng trong RAM")
    return cat


def attach_candidates(catalog, result: dict, timing: dict | None = None) -> dict:
    """Thêm "candidates" (<= 10 mục {code, name, brand, img, text, grp, score}) tính từ chính items OCR. Tìm lỗi -> bỏ
    khóa candidates, log chỉ tên lỗi (không chữ OCR), trả result như cũ.
    timing (dict, tùy chọn): ghi "searchMs" = số ms CHỈ của catalog.search (H3 vòng 3 đọc từ dòng log /ocr)."""
    if catalog is None:
        return result
    t = time.perf_counter()
    try:
        cands = catalog.search(result.get("items") or [], CANDIDATES_K)
        if timing is not None:
            timing["searchMs"] = (time.perf_counter() - t) * 1000
        result["candidates"] = [
            {"code": str(c["code"]), "name": str(c["name"]), "brand": str(c["brand"]), "img": str(c["img"]),
             "text": str(c["text"]), "grp": str(c["grp"]), "score": float(c["score"])}
            for c in cands
        ]
    except Exception as e:  # noqa: BLE001
        result.pop("candidates", None)
        log.error("lỗi khi tìm ứng viên: %s", type(e).__name__)
    return result


TRA_GOOGLE_MAX_BODY = 4096  # thân JSON của /tra-google tối đa 4 KB (q ≤ 200 ký tự)


def tg_error(status: int, message: str, ma: str, headers=None) -> JSONResponse:
    """Lỗi của /tra-google: {"loi": "<câu tiếng Việt>", "ma": "<loại lỗi>"} (khác /ocr dùng "error", theo hợp đồng của
    đợt ocr-kwe-gg; "ma" thêm ở vòng 2 lượt B, một trong tra_google.ERROR_CODES, để app phân biệt loại lỗi)."""
    return JSONResponse({"loi": message, "ma": ma}, status_code=status, headers=headers)


async def read_tra_google_q(request: Request) -> str:
    """Đọc thân JSON {"q": "…"} (tối đa TRA_GOOGLE_MAX_BODY byte) -> q đã chuẩn hóa. Sai -> tra_google.QueryError."""
    buf = bytearray()
    async for chunk in request.stream():
        buf += chunk
        if len(buf) > TRA_GOOGLE_MAX_BODY:
            raise tra_google.QueryError(tra_google.MSG_BAD_BODY)
    try:
        data = json.loads(bytes(buf).decode("utf-8"))
    except (ValueError, UnicodeDecodeError, RecursionError):  # RecursionError: JSON lồng quá sâu ("[[[[…")
        raise tra_google.QueryError(tra_google.MSG_BAD_BODY) from None
    if not isinstance(data, dict):
        raise tra_google.QueryError(tra_google.MSG_BAD_BODY)
    return tra_google.normalize_q(data.get("q"))


def create_app(settings: Settings | None = None, engine=None, verifier=None, catalog=None, tra_google_fetch=None,
               tra_google_clock=None) -> FastAPI:
    """engine: đối tượng có .run(img) -> list, .loaded, .info (test truyền engine giả); None = nạp RapidOCR lúc khởi động.
    verifier: bộ kiểm token (test truyền bản có hàm tải giả); None = tự tạo khi AUTH_MODE=supabase.
    catalog: chỉ mục danh mục có .search(items, k) (test truyền); None = nạp từ CATALOG_PATH lúc khởi động (nếu có).
    tra_google_fetch: hàm (url, timeout) -> (mã, bytes) thay cho urllib (test truyền SerpApi giả); None = urllib thật.
    tra_google_clock: đồng hồ (giây) cho bộ nhớ đệm + trần giờ / ngày / tháng của /tra-google (test truyền đồng hồ
    giả); None = time.monotonic cho bộ nhớ đệm / trần giờ / giữ account, time.time cho trần ngày UTC."""
    settings = settings or load_settings()
    auth.check_startup(settings)  # supabase thiếu / sai biến, giá trị lạ -> ném lỗi, không khởi động
    setup_logging()
    if verifier is None:
        verifier = auth.make_verifier(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.auth_mode == "supabase" and app.state.verifier is not None:
            await run_in_threadpool(auth.warm_up_log, app.state.verifier)  # 1 dòng log "JWKS: n khóa (…)"
        if app.state.engine is None:
            from ocr_engine import OcrEngine

            try:
                app.state.engine = OcrEngine(settings.ocr_threads, settings.ocr_offline)
            except Exception as e:
                log.error("KHÔNG KHỞI ĐỘNG được: %s", e)
                raise
        if app.state.catalog is None and app.state.catalog_path:
            app.state.catalog = await run_in_threadpool(load_catalog, app.state.catalog_path)
        yield

    app = FastAPI(title="OCR R1", version=SERVER_VERSION, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.engine = engine
    app.state.settings = settings
    app.state.verifier = verifier
    app.state.catalog = catalog
    app.state.catalog_path = catalog_path_from_env()
    app.state.limiter = SlidingWindowLimiter(settings.rate_limit_per_min, settings.rate_limit_max_ips)
    # giới hạn theo người dùng (user id của Supabase), cộng thêm với giới hạn theo IP
    app.state.user_limiter = SlidingWindowLimiter(settings.rate_limit_user_per_min, settings.rate_limit_max_users)
    # giới hạn mỗi người mỗi ngày UTC (trong RAM, mất khi máy chủ ngủ / khởi động lại), cộng thêm với 2 giới hạn phút
    app.state.daily_limiter = DailyLimiter(settings.daily_limit_per_user, settings.rate_limit_max_users)
    app.state.gate = ConcurrencyGate(settings.max_concurrent, settings.queue_max)
    # /tra-google (đợt ocr-kwe-gg): bộ nhớ đệm + 2 trần theo giờ, đều trong RAM (mất khi máy chủ ngủ / khởi động lại)
    tg_clock = tra_google_clock or time.monotonic
    app.state.tra_google_fetch = tra_google_fetch
    app.state.tg_cache = tra_google.TtlCache(tra_google.CACHE_MAX_ITEMS, settings.tra_google_cache_days * 86400, tg_clock)
    app.state.tg_server_limiter = tra_google.HourLimiter(settings.tra_google_per_hour, 1, tg_clock)
    app.state.tg_user_limiter = tra_google.HourLimiter(settings.tra_google_user_per_hour, settings.rate_limit_max_users,
                                                       tg_clock)
    # vòng 2: trần ngày UTC cả máy chủ + trần tháng qua account.json của SerpApi (đều trong RAM)
    app.state.tg_day_limiter = tra_google.UtcDayLimiter(settings.tra_google_per_day, tra_google_clock or time.time)
    app.state.tg_month_guard = tra_google.MonthGuard(settings.tra_google_month_cap, tra_google.ACCOUNT_TTL_S, tg_clock)
    # vòng 3: chỉ MỘT yêu cầu đọc account.json một lúc (yêu cầu khác chờ rồi dùng số vừa đọc)
    app.state.tg_account_lock = asyncio.Lock()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
        expose_headers=["Retry-After"],  # trang khác tên miền mới đọc được số giây chờ của 429 / 503
    )

    @app.middleware("http")
    async def log_requests(request: Request, call_next):
        t = time.perf_counter()
        request.state.nbytes = 0
        request.state.nboxes = 0
        request.state.search_ms = None
        response = await call_next(request)
        # KHÔNG ghi IP, tên file, chữ OCR, query string: chỉ đường dẫn, mã, byte, số khung, ms tìm ứng viên, giây
        # ("tìm -" = không tìm: không có danh mục / không tới bước tìm / tìm lỗi)
        sms = request.state.search_ms
        log.info("%s %s %d %dB %d khung tìm %s %.3fs", request.method, request.url.path, response.status_code,
                 request.state.nbytes, request.state.nboxes, "-" if sms is None else f"{sms:.1f}ms",
                 time.perf_counter() - t)
        return response

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request, exc):
        msg = {404: "Không có đường dẫn này.", 405: "Phương thức không được hỗ trợ."}.get(exc.status_code, "Yêu cầu không hợp lệ.")
        return error(exc.status_code, msg)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        return error(422, "Yêu cầu không hợp lệ.")

    @app.exception_handler(Exception)
    async def server_error(request, exc):
        log.error("lỗi máy chủ: %s", type(exc).__name__)
        return error(500, "Lỗi máy chủ, thử lại sau.")

    @app.get("/health")
    async def health(request: Request):
        eng = request.app.state.engine
        loaded = bool(eng is not None and getattr(eng, "loaded", False))
        # commit: 7 ký tự mã commit của ảnh Docker (biến GIT_SHA), sai dạng / không có -> "unknown"
        # catalog (vòng 3): đã nạp danh mục ứng viên chưa + số sản phẩm (không lộ đường dẫn CATALOG_PATH)
        cat = request.app.state.catalog
        n = getattr(cat, "N", 0) if cat is not None else 0
        return {"ok": loaded, "modelLoaded": loaded, "engine": dict(ENGINE_INFO), "version": SERVER_VERSION,
                "commit": request.app.state.settings.commit,
                "catalog": {"loaded": cat is not None, "n": n if isinstance(n, int) and not isinstance(n, bool) else 0}}

    @app.post("/ocr")
    async def ocr(request: Request):
        st: Settings = request.app.state.settings
        # Thứ tự: giới hạn IP -> kiểm token -> giới hạn theo người dùng (phút, rồi ngày UTC) -> model -> hàng đợi -> đọc ảnh.
        # IP trước để ai gửi dồn dập token rác không làm máy chủ gọi Supabase liên tục.
        # IPv6 đếm theo mạng /64 (rate_key), IPv4 theo từng địa chỉ
        ok, retry = request.app.state.limiter.check(rate_key(client_ip(request, st.trust_proxy, st.proxy_count)))
        if not ok:
            return error(429, f"Gửi quá nhiều ảnh (tối đa {st.rate_limit_per_min} ảnh mỗi phút). Thử lại sau {retry} giây.",
                         {"Retry-After": str(retry)})
        try:
            user_id = await auth.check_request(st.auth_mode, request, request.app.state.verifier)
        except auth.AuthError as e:
            return error(e.status, e.message, e.headers)
        except Exception as e:  # noqa: BLE001 - lỗi lạ khi kiểm token (PyJWT / cryptography…): 500 NGAY ở đây để có
            # header CORS (handler Exception chung nằm ngoài CORSMiddleware). Log chỉ tên lỗi: câu lỗi có thể chứa token.
            log.error("lỗi khi kiểm đăng nhập: %s", type(e).__name__)
            return error(500, "Lỗi khi kiểm đăng nhập trên máy chủ.")
        if user_id is not None:
            ok, retry = request.app.state.user_limiter.check(user_id)
            if not ok:
                return error(429, f"Tài khoản này gửi quá nhiều ảnh (tối đa {st.rate_limit_user_per_min} ảnh mỗi phút). "
                                  f"Thử lại sau {retry} giây.", {"Retry-After": str(retry)})
            ok, retry = request.app.state.daily_limiter.check(user_id)
            if not ok:
                hours, minutes = divmod((retry + 59) // 60, 60)  # làm tròn lên tới phút
                return error(429, f"Tài khoản này đã gửi đủ {st.daily_limit_per_user} ảnh hôm nay (ngày tính theo giờ UTC, "
                                  f"đổi ngày lúc 7 giờ sáng giờ Việt Nam). Thử lại sau {hours} giờ {minutes} phút.",
                             {"Retry-After": str(retry)})
        eng = request.app.state.engine
        if eng is None or not getattr(eng, "loaded", False):
            return error(503, "Máy chủ chưa nạp xong model OCR.", {"Retry-After": str(QUEUE_RETRY_AFTER)})
        # Giành chỗ TRƯỚC khi đọc thân ảnh: hàng đợi đầy thì 503 ngay, chưa đọc byte nào (RAM có trần:
        # tối đa MAX_CONCURRENT + QUEUE_MAX ảnh trong RAM cùng lúc).
        try:
            slot = request.app.state.gate.reserve()
        except QueueFull:
            return error(503, "Máy chủ đang bận (hàng đợi đầy). Thử lại sau ít giây.", {"Retry-After": str(QUEUE_RETRY_AFTER)})
        try:
            try:
                async with asyncio.timeout(st.body_timeout_s):
                    data, nbytes = await upload.read_image(request, st.max_bytes, st.max_body)
            except TimeoutError:
                secs = f"{st.body_timeout_s:g}".replace(".", ",")
                return error(408, f"Gửi ảnh quá lâu (quá {secs} giây). Kiểm tra mạng rồi thử lại.")
            except upload.UploadError as e:
                return error(e.status, e.message)
            except ClientDisconnect:
                # khách đóng kết nối giữa chừng: không phải lỗi máy chủ, 1 dòng log, không traceback
                log.info("khách ngắt kết nối khi đang gửi ảnh")
                return error(400, "Kết nối bị ngắt khi đang gửi ảnh.")
            request.state.nbytes = nbytes
            await slot.acquire()  # chờ khóa OCR (ảnh đã nằm trong RAM, đã tính vào chỗ đã giành)
            result = await run_in_threadpool(process, eng, data, st.max_pixels, st.max_pixels_progressive)
            if request.app.state.catalog is not None:  # vẫn giữ chỗ hàng đợi: tìm ứng viên tính vào lượt này
                timing = {}
                result = await run_in_threadpool(attach_candidates, request.app.state.catalog, result, timing)
                request.state.search_ms = timing.get("searchMs")
        except imaging.ImageError as e:
            return error(e.status, e.message)
        except Exception as e:  # noqa: BLE001 - lỗi lạ (engine…): trả 500 NGAY ở đây để có header CORS
            # (handler Exception chung nằm ngoài CORSMiddleware nên 500 từ đó không có CORS). Log chỉ tên lỗi.
            log.error("lỗi máy chủ: %s", type(e).__name__)
            return error(500, "Lỗi máy chủ, thử lại sau.")
        finally:
            slot.release()  # mọi đường ra (lỗi, 408, 413, 415, ngắt, huỷ) trả chỗ đúng 1 lần
        request.state.nboxes = len(result["items"])
        return result

    @app.post("/tra-google")
    async def tra_google_route(request: Request):
        """Tra Google qua SerpApi (đợt ocr-kwe-gg). Thứ tự: giới hạn IP -> kiểm token (như /ocr) -> đọc q -> trần mỗi
        người (chỉ XEM) -> bộ nhớ đệm (trúng thì trả, không tính lượt) -> thiếu khóa? -> trần giờ cả máy chủ -> trần
        ngày UTC (chỉ XEM) -> đọc account.json nếu hết hạn giữ ACCOUNT_TTL_S (2 phút) (khóa: 1 yêu cầu đọc một lúc; lỗi -> 503) ->
        XEM LẠI 4 trần người / giờ / ngày / tháng rồi ghi lượt cả 4 ngay (không await ở giữa, vòng 3) -> gọi SerpApi
        trong threadpool -> lưu bộ nhớ đệm (trừ [] chưa chắc chắn). Mọi lỗi bắt TẠI ĐÂY (có header CORS); log không
        có q / URL / khóa / câu lỗi gốc, chỉ tên lỗi / số đếm."""
        st: Settings = request.app.state.settings
        try:
            ip_key = rate_key(client_ip(request, st.trust_proxy, st.proxy_count))
            ok, retry = request.app.state.limiter.check(ip_key)  # dùng chung bộ đếm IP với /ocr
            if not ok:
                return tg_error(429, tra_google.MSG_IP_CAP.format(n=st.rate_limit_per_min, retry=retry), "ip_cap",
                                {"Retry-After": str(retry)})
            try:
                user_id = await auth.check_request(st.auth_mode, request, request.app.state.verifier)
            except auth.AuthError as e:
                return tg_error(e.status, e.message, "auth" if e.status == 401 else "auth_error", e.headers)
            try:
                q = await read_tra_google_q(request)
            except tra_google.QueryError as e:
                return tg_error(e.status, e.message, "bad_q")
            except ClientDisconnect:
                log.info("tra-google: khách ngắt kết nối khi đang gửi")
                return tg_error(400, tra_google.MSG_BAD_BODY, "bad_q")
            # AUTH_MODE=off (chạy thử): không có user id -> đếm theo IP để trần mỗi người vẫn có tác dụng
            user_key = f"u:{user_id}" if user_id is not None else f"ip:{ip_key}"
            ulim: tra_google.HourLimiter = request.app.state.tg_user_limiter
            ok, retry = ulim.check(user_key, record=False)
            if not ok:
                return tg_error(429, tra_google.MSG_USER_CAP.format(n=st.tra_google_user_per_hour, retry=retry), "user_cap",
                                {"Retry-After": str(retry)})
            cached = request.app.state.tg_cache.get(q)
            if cached is not None:
                log.info("tra-google: cache trúng")
                return {"ket_qua": [dict(r) for r in cached], "cache": True}
            if not st.serpapi_key:
                log.warning("tra-google: thiếu SERPAPI_KEY")
                return tg_error(503, tra_google.MSG_NO_KEY, "no_key")
            # các trần cả máy chủ: CHỈ XEM trước (giờ -> ngày -> tháng), cho qua hết mới ghi lượt, để trần này chặn
            # thì không tiêu lượt của trần khác
            slim: tra_google.HourLimiter = request.app.state.tg_server_limiter
            dlim: tra_google.UtcDayLimiter = request.app.state.tg_day_limiter
            month: tra_google.MonthGuard = request.app.state.tg_month_guard

            def caps_blocked(with_user: bool):
                """Xem (record=False) các trần theo thứ tự người -> giờ -> ngày -> tháng; bị chặn -> phản hồi lỗi
                (cùng mã / ma / Retry-After), cho qua hết -> None. Không await."""
                if with_user:
                    ok_, retry_ = ulim.check(user_key, record=False)
                    if not ok_:
                        return tg_error(429, tra_google.MSG_USER_CAP.format(n=st.tra_google_user_per_hour, retry=retry_),
                                        "user_cap", {"Retry-After": str(retry_)})
                ok_, retry_ = slim.check("*", record=False)
                if not ok_:
                    log.warning("tra-google: chạm trần cả máy chủ")
                    return tg_error(429, tra_google.MSG_SERVER_CAP.format(retry=retry_), "hour_cap",
                                    {"Retry-After": str(retry_)})
                ok_, retry_ = dlim.check(record=False)
                if not ok_:
                    log.warning("tra-google: chạm trần ngày")
                    return tg_error(429, tra_google.MSG_DAY_CAP.format(retry=retry_), "day_cap",
                                    {"Retry-After": str(retry_)})
                if not month.allowed():
                    log.warning("tra-google: chạm trần tháng")
                    return tg_error(429, tra_google.MSG_MONTH_CAP, "month_cap")
                return None

            # xem trước giờ / ngày (chưa đọc account: trần tháng xem sau khi có số)
            ok, retry = slim.check("*", record=False)
            if not ok:
                log.warning("tra-google: chạm trần cả máy chủ")
                return tg_error(429, tra_google.MSG_SERVER_CAP.format(retry=retry), "hour_cap", {"Retry-After": str(retry)})
            ok, retry = dlim.check(record=False)
            if not ok:
                log.warning("tra-google: chạm trần ngày")
                return tg_error(429, tra_google.MSG_DAY_CAP.format(retry=retry), "day_cap", {"Retry-After": str(retry)})
            if month.needs_refresh():
                # vòng 3: khóa để chỉ 1 yêu cầu đọc account.json; vào khóa kiểm lại (yêu cầu khác có thể vừa đọc xong)
                async with request.app.state.tg_account_lock:
                    if month.needs_refresh():
                        snapshot = month.extra_snapshot()
                        try:
                            usage = await run_in_threadpool(tra_google.read_account_usage, st.serpapi_key,
                                                            request.app.state.tra_google_fetch)
                        except tra_google.AccountError as e:
                            # không biết đã dùng bao nhiêu lượt trong tháng -> coi như hết, KHÔNG gọi tìm kiếm.
                            # Nhật ký chỉ có TÊN loại lỗi (danh sách cố định, đợt tra-gg-sau), không câu lỗi gốc.
                            log.warning("tra-google: account lỗi %s", e.log_name)
                            return tg_error(503, tra_google.MSG_ACCOUNT_ERROR, "account_error")
                        month.set_usage(usage, since=snapshot)
            # vòng 3: sau mọi await, XEM LẠI cả 4 trần rồi ghi lượt ngay; KHÔNG có await nào giữa xem lại và ghi
            # (yêu cầu song song có thể đã ghi lượt trong lúc yêu cầu này chờ account.json)
            blocked = caps_blocked(with_user=True)
            if blocked is not None:
                return blocked
            slim.check("*", record=True)
            dlim.check(record=True)
            month.record()
            ulim.check(user_key, record=True)
            log.info("tra-google: serpapi gọi")
            try:
                parsed = await run_in_threadpool(tra_google.search_detail, q, st.serpapi_key,
                                                 request.app.state.tra_google_fetch)
            except tra_google.SerpApiError as e:
                status, message, retry_after, ma = tra_google.ERROR_REPLIES[e.kind]
                log.warning("tra-google: serpapi lỗi %s %s", e.kind, e.log_name)  # kind + tên loại lỗi (cố định)
                return tg_error(status, message, ma, {"Retry-After": str(retry_after)} if retry_after else None)
            results = parsed.results
            log.info("tra-google: bỏ %d/%d ảnh nhỏ", parsed.thumbs_dropped, parsed.thumbs_total)  # chỉ số, không URL
            if parsed.cacheable:
                request.app.state.tg_cache.set(q, [dict(r) for r in results])
            else:
                log.info("tra-google: không có organic (không lưu)")
            return {"ket_qua": results, "cache": False}
        except Exception as e:  # noqa: BLE001 - lỗi lạ (kể cả khi kiểm token): trả 500 NGAY để có header CORS.
            # Log chỉ tên lỗi: câu lỗi có thể chứa token / URL có khóa / q.
            log.error("tra-google: lỗi máy chủ %s", type(e).__name__)
            return tg_error(500, tra_google.MSG_SERVER_ERROR, "server_error")

    return app


def process(engine, data, max_pixels: int, max_pixels_progressive: int | None = None) -> dict:
    """Chạy trong threadpool: giải mã + thu nhỏ + OCR. Tọa độ theo ảnh SAU khi thu nhỏ (width, height)."""
    t0 = time.perf_counter()
    img, (ow, oh) = imaging.decode(data, max_pixels, max_pixels_progressive=max_pixels_progressive)
    t1 = time.perf_counter()
    items = engine.run(img)
    t2 = time.perf_counter()
    w, h = img.size
    return {
        "items": items,
        "width": w,
        "height": h,
        "origWidth": ow,
        "origHeight": oh,
        "ms": round((t2 - t0) * 1000, 1),
        "msOcr": round((t2 - t1) * 1000, 1),
        "engine": dict(ENGINE_INFO),
    }


app = create_app()
