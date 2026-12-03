"""Tra Google qua SerpApi cho POST /tra-google (đợt ocr-kwe-gg vòng 1): phần thuần, test được không cần FastAPI.

- normalize_q: chữ thường, gộp khoảng trắng; rỗng / > 200 ký tự / không phải chuỗi -> QueryError (400).
- TtlCache: bộ nhớ đệm trong RAM (tối đa 500 mục, 7 ngày; đồng hồ truyền vào được). Mất khi máy chủ ngủ / khởi động lại.
- HourLimiter: đếm lượt trong 3.600 giây gần nhất (cửa sổ trượt, RAM), cho trần cả máy chủ và trần mỗi người.
- search: gọi SerpApi bằng urllib của thư viện chuẩn (KHÔNG dùng thư viện HTTP của requirements-dev: ảnh Docker không có), engine=google, gl=vn, hl=vi,
  num=10, hết giờ 15 giây; hàm gọi mạng (fetch) truyền vào được để test. Lỗi -> SerpApiError(kind), không kèm câu lỗi
  gốc (câu lỗi của urllib có thể chứa URL có khóa).
- parse_results: organic_results -> tối đa 10 mục {tieu_de, link, mo_ta, anh_nho, nguon}.

Không ghi log ở đây. Không bao giờ đưa khóa / URL / q vào câu lỗi.
"""
from __future__ import annotations

import json
import math
import re
import socket
import time
import urllib.error
import urllib.request
from collections import OrderedDict, deque
from urllib.parse import urlencode, urlsplit

MAX_Q_LEN = 200
MAX_RESULTS = 10
SERPAPI_URL = "https://serpapi.com/search.json"
SERPAPI_TIMEOUT_S = 15
MAX_RESPONSE_BYTES = 2 * 1024 * 1024  # phản hồi SerpApi lớn hơn -> coi như dữ liệu lạ
MAX_THUMB_DATA = 50 * 1024            # ảnh nhỏ dạng data: tối đa 50 KB (cả chuỗi)
MAX_URL_LEN = 2048
MAX_TITLE_LEN = 300
MAX_SNIPPET_LEN = 1000
MAX_SOURCE_LEN = 120
CACHE_MAX_ITEMS = 500
CACHE_TTL_S = 7 * 86400
HOUR_SECONDS = 3600.0

_DATA_IMG_RE = re.compile(r"data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*={0,2}")
_CTRL_RE = re.compile(r"[\x00-\x20\x7f]")


class QueryError(ValueError):
    """q sai: trả 400 với câu tiếng Việt."""

    def __init__(self, message: str):
        super().__init__(message)
        self.status = 400
        self.message = message


class SerpApiError(Exception):
    """Lỗi khi gọi / đọc SerpApi. kind: auth | quota | upstream | timeout | network | bad_json. KHÔNG chứa câu lỗi gốc."""

    def __init__(self, kind: str):
        super().__init__(kind)
        self.kind = kind


def normalize_q(q) -> str:
    """Chuỗi -> chữ thường, gộp mọi khoảng trắng thành 1 dấu cách, bỏ 2 đầu. Rỗng / > 200 ký tự / không phải chuỗi -> lỗi."""
    if not isinstance(q, str):
        raise QueryError("Thiếu từ khóa tra cứu (trường \"q\" phải là chữ).")
    s = " ".join(q.lower().split())
    if not s:
        raise QueryError("Từ khóa tra cứu đang trống.")
    if len(s) > MAX_Q_LEN:
        raise QueryError(f"Từ khóa tra cứu quá dài (tối đa {MAX_Q_LEN} ký tự).")
    return s


class TtlCache:
    """Bộ nhớ đệm trong RAM: tối đa max_items mục, mỗi mục sống ttl_s giây; đầy thì bỏ mục dùng lâu nhất."""

    def __init__(self, max_items: int = CACHE_MAX_ITEMS, ttl_s: float = CACHE_TTL_S, clock=time.monotonic):
        self.max_items = max_items
        self.ttl_s = ttl_s
        self.clock = clock
        self._items: OrderedDict[str, tuple] = OrderedDict()  # khóa -> (hết hạn lúc, giá trị)

    def __len__(self):
        return len(self._items)

    def get(self, key: str):
        entry = self._items.get(key)
        if entry is None:
            return None
        if self.clock() >= entry[0]:
            del self._items[key]
            return None
        self._items.move_to_end(key)
        return entry[1]

    def set(self, key: str, value) -> None:
        now = self.clock()
        if key in self._items:
            del self._items[key]
        elif len(self._items) >= self.max_items:
            for k in [k for k, (exp, _) in self._items.items() if now >= exp]:
                del self._items[k]
            while len(self._items) >= self.max_items:
                self._items.popitem(last=False)
        self._items[key] = (now + self.ttl_s, value)


class HourLimiter:
    """Mỗi khóa giữ thời điểm các lượt trong 3.600 giây gần nhất (trong RAM). Giữ tối đa max_keys khóa.
    check(key, record=False) chỉ xem còn lượt không; record=True thì còn lượt mới ghi lượt."""

    def __init__(self, per_hour: int, max_keys: int = 10_000, clock=time.monotonic, window: float = HOUR_SECONDS):
        self.per_hour = per_hour
        self.max_keys = max_keys
        self.clock = clock
        self.window = window
        self._hits: OrderedDict[str, deque] = OrderedDict()

    def check(self, key: str, record: bool = True):
        """(cho qua?, số giây nên chờ)."""
        now = self.clock()
        q = self._hits.get(key)
        if q is None:
            if not record:
                return (True, 0) if self.per_hour > 0 else (False, int(self.window))
            if len(self._hits) >= self.max_keys:
                for k in [k for k, d in self._hits.items() if not d or now - d[-1] >= self.window]:
                    del self._hits[k]
                while len(self._hits) >= self.max_keys:
                    self._hits.popitem(last=False)
            q = self._hits[key] = deque()
        self._hits.move_to_end(key)
        while q and now - q[0] >= self.window:
            q.popleft()
        if len(q) >= self.per_hour:
            retry = max(1, math.ceil(self.window - (now - q[0]))) if q else int(self.window)
            return False, retry
        if record:
            q.append(now)
        return True, 0


# ---------------- gọi SerpApi ----------------

def default_fetch(url: str, timeout: float, opener=None):
    """GET url bằng urllib -> (mã HTTP, thân bytes, đọc tối đa MAX_RESPONSE_BYTES + 1). Lỗi HTTP -> (mã, b"").
    Hết giờ -> TimeoutError; lỗi mạng khác -> OSError. Không bao giờ ghi URL ra đâu cả."""
    opener = opener or urllib.request.urlopen
    try:
        with opener(url, timeout=timeout) as resp:
            status = getattr(resp, "status", None) or resp.getcode()
            return int(status), resp.read(MAX_RESPONSE_BYTES + 1)
    except urllib.error.HTTPError as e:
        code = e.code
        try:
            e.close()
        except Exception:  # noqa: BLE001
            pass
        return int(code), b""
    except urllib.error.URLError as e:
        if isinstance(e.reason, (socket.timeout, TimeoutError)):
            raise TimeoutError() from None
        raise OSError() from None
    except (socket.timeout, TimeoutError):
        raise TimeoutError() from None


def build_url(q: str, api_key: str) -> str:
    params = {"engine": "google", "q": q, "gl": "vn", "hl": "vi", "num": str(MAX_RESULTS), "api_key": api_key}
    return SERPAPI_URL + "?" + urlencode(params)


def search(q: str, api_key: str, fetch=None, timeout: float = SERPAPI_TIMEOUT_S) -> list:
    """q đã chuẩn hóa -> danh sách kết quả (parse_results). Chạy đồng bộ: app gọi trong threadpool.
    Lỗi -> SerpApiError(kind); lỗi lạ khác (không phải mạng) ném tiếp để app bắt."""
    fetch = fetch or default_fetch
    url = build_url(q, api_key)
    try:
        status, body = fetch(url, timeout)
    except TimeoutError:
        raise SerpApiError("timeout") from None
    except OSError:
        raise SerpApiError("network") from None
    if status in (401, 403):
        raise SerpApiError("auth")
    if status == 429:
        raise SerpApiError("quota")
    if status != 200:
        raise SerpApiError("upstream")
    if not isinstance(body, (bytes, bytearray)) or len(body) > MAX_RESPONSE_BYTES:
        raise SerpApiError("bad_json")
    try:
        data = json.loads(bytes(body).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise SerpApiError("bad_json") from None
    return parse_results(data)


# ---------------- đọc kết quả ----------------

def _text(value, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _http_url(value, schemes) -> str:
    """URL hợp lệ (scheme trong schemes, có tên miền, không ký tự điều khiển / khoảng trắng, ≤ 2048) -> giữ nguyên; sai -> ""."""
    if not isinstance(value, str):
        return ""
    v = value.strip()
    if not v or len(v) > MAX_URL_LEN or _CTRL_RE.search(v):
        return ""
    try:
        parts = urlsplit(v)
        host = parts.hostname
    except ValueError:
        return ""
    if parts.scheme.lower() not in schemes or not host:
        return ""
    return v


def clean_link(value) -> str:
    return _http_url(value, ("http", "https"))


def clean_thumb(value) -> str:
    """Ảnh nhỏ: chỉ https://… hoặc data:image/(png|jpeg|webp|gif);base64,… ≤ 50 KB; còn lại ""."""
    if not isinstance(value, str):
        return ""
    v = value.strip()
    if v.startswith("data:"):
        return v if len(v) <= MAX_THUMB_DATA and _DATA_IMG_RE.fullmatch(v) else ""
    return _http_url(v, ("https",))


def host_of(link: str) -> str:
    host = (urlsplit(link).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def parse_results(data) -> list:
    """organic_results -> tối đa 10 mục {tieu_de, link, mo_ta, anh_nho, nguon}. Mục không phải dict / link không phải
    http(s) bị bỏ. Thiếu organic_results / không phải danh sách / không phải JSON object -> SerpApiError("bad_json")."""
    if not isinstance(data, dict) or not isinstance(data.get("organic_results"), list):
        raise SerpApiError("bad_json")
    out = []
    for r in data["organic_results"]:
        if len(out) >= MAX_RESULTS:
            break
        if not isinstance(r, dict):
            continue
        link = clean_link(r.get("link"))
        if not link:
            continue
        out.append({
            "tieu_de": _text(r.get("title"), MAX_TITLE_LEN),
            "link": link,
            "mo_ta": _text(r.get("snippet"), MAX_SNIPPET_LEN),
            "anh_nho": clean_thumb(r.get("thumbnail")),
            "nguon": _text(r.get("source"), MAX_SOURCE_LEN) or host_of(link)[:MAX_SOURCE_LEN],
        })
    return out


# ---------------- câu lỗi cho người dùng ----------------
# (mã HTTP, câu tiếng Việt, Retry-After hoặc None) theo kind của SerpApiError
ERROR_REPLIES = {
    "auth": (502, "Dịch vụ tra Google từ chối yêu cầu của máy chủ. Thử lại sau.", None),
    "quota": (503, "Dịch vụ tra Google đang hết lượt. Thử lại sau.", 3600),
    "upstream": (502, "Dịch vụ tra Google đang lỗi. Thử lại sau.", None),
    "network": (502, "Máy chủ không kết nối được dịch vụ tra Google. Thử lại sau.", None),
    "timeout": (503, f"Dịch vụ tra Google không trả lời trong {SERPAPI_TIMEOUT_S} giây. Thử lại sau.", 30),
    "bad_json": (502, "Không đọc được kết quả tra Google. Thử lại sau.", None),
}
MSG_NO_KEY = "Máy chủ chưa được cấu hình để tra Google."
MSG_SERVER_CAP = "Máy chủ đã tra Google đủ số lượt cho phép trong 1 giờ. Thử lại sau {retry} giây."
MSG_USER_CAP = "Bạn đã tra Google đủ {n} lượt trong 1 giờ. Thử lại sau {retry} giây."
MSG_IP_CAP = "Gửi quá nhiều yêu cầu (tối đa {n} mỗi phút). Thử lại sau {retry} giây."
MSG_BAD_BODY = "Yêu cầu tra Google không hợp lệ (cần JSON dạng {\"q\": \"…\"})."
MSG_SERVER_ERROR = "Lỗi máy chủ khi tra Google, thử lại sau."
