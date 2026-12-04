"""Cấu hình máy chủ OCR, đọc từ biến môi trường (tên + mặc định giống server/.env.example).

SUPABASE_PUBLISHABLE_KEY là khóa CÔNG KHAI (nằm cả trong app trên trình duyệt). Không đọc JWT secret hay service_role
key. Bí mật DUY NHẤT: SERPAPI_KEY (/tra-google, đợt ocr-kwe-gg) - không in ra đâu cả (repr=False, câu lỗi chỉ nêu tên). Giá trị sai (không phải số, âm…) -> từ chối khởi động với câu tiếng Việt; riêng 2 biến
Supabase thì câu lỗi chỉ nêu TÊN biến, không in giá trị.
"""
from __future__ import annotations

import base64
import binascii
import json
import os
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

DEFAULT_ORIGIN = "https://khangnguyen196.github.io"
LOCALHOST_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"


class SettingsError(RuntimeError):
    """Cấu hình sai: máy chủ không khởi động."""


def _int(env, name, default, minimum):
    raw = env.get(name)
    if raw is None or str(raw).strip() == "":
        return default
    try:
        value = int(str(raw).strip())
    except ValueError:
        raise SettingsError(f"Biến {name}={raw!r} không phải số nguyên.") from None
    if value < minimum:
        raise SettingsError(f"Biến {name}={value} phải ≥ {minimum}.")
    return value


def _float(env, name, default, minimum_exclusive):
    raw = env.get(name)
    if raw is None or str(raw).strip() == "":
        return default
    try:
        value = float(str(raw).strip().replace(",", "."))
    except ValueError:
        raise SettingsError(f"Biến {name}={raw!r} không phải số.") from None
    if not value > minimum_exclusive or value != value or value == float("inf"):
        raise SettingsError(f"Biến {name}={value} phải là số > {minimum_exclusive:g}.")
    return value


def _flag(env, name, default=False):
    raw = env.get(name)
    if raw is None or str(raw).strip() == "":
        return default
    s = str(raw).strip().lower()
    if s in ("1", "true", "yes", "on"):
        return True
    if s in ("0", "false", "no", "off"):
        return False
    raise SettingsError(f"Biến {name}={raw!r} chỉ nhận 1 hoặc 0.")


def _text(env, name):
    raw = env.get(name)
    return "" if raw is None else str(raw).strip()


def _pos_int_named(env, name, default):
    """Số nguyên ≥ 1; sai -> SettingsError CHỈ nêu tên biến (không in giá trị). Dùng cho các biến /tra-google."""
    raw = env.get(name)
    if raw is None or str(raw).strip() == "":
        return default
    s = str(raw).strip()
    if not (s.isascii() and s.isdigit()) or len(s) > 9 or int(s) < 1:
        raise SettingsError(f"Biến {name} phải là số nguyên dương.")
    return int(s)


def _serpapi_key(env):
    """SERPAPI_KEY: khóa BÍ MẬT của SerpApi (chỉ máy chủ có). Thiếu -> "" (máy chủ vẫn chạy, /tra-google trả 503).
    Có khoảng trắng / ký tự điều khiển ở giữa -> SettingsError chỉ nêu tên biến. Không bao giờ in giá trị."""
    key = _text(env, "SERPAPI_KEY")
    if any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in key):
        raise SettingsError("Biến SERPAPI_KEY sai dạng (có khoảng trắng hoặc ký tự lạ).")
    return key


_HOST_RE = re.compile(r"[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*")
_DEFAULT_PORTS = {"http": 80, "https": 443}


def _origin(item: str) -> str:
    """1 nguồn dạng http(s)://host[:port] -> dạng trình duyệt gửi (chữ thường, bỏ cổng mặc định). Sai -> SettingsError."""
    bad = SettingsError(f"Biến ALLOWED_ORIGINS có nguồn sai dạng: {item!r}. Mỗi nguồn phải là http(s)://tên-miền[:cổng], "
                        "không có đường dẫn / dấu ? / # / tên đăng nhập, không dùng \"*\"; nhiều nguồn cách nhau dấu phẩy.")
    if any(c.isspace() for c in item) or "*" in item:
        raise bad
    try:
        parts = urlsplit(item)
        port = parts.port
    except ValueError:
        raise bad from None
    scheme = parts.scheme.lower()
    host = parts.hostname or ""
    if scheme not in _DEFAULT_PORTS or parts.path or parts.query or parts.fragment or "#" in item or "?" in item \
            or parts.username is not None or parts.password is not None or not _HOST_RE.fullmatch(host):
        raise bad
    if port is not None and port != _DEFAULT_PORTS[scheme]:
        return f"{scheme}://{host}:{port}"
    return f"{scheme}://{host}"


def parse_allowed_origins(raw) -> tuple:
    """ALLOWED_ORIGINS: nguồn cách nhau dấu phẩy; bỏ khoảng trắng, phần tử rỗng, "/" cuối, nguồn trùng.
    Trống / không đặt -> chỉ DEFAULT_ORIGIN. Có giá trị thì THAY mặc định (muốn giữ github.io thì ghi vào danh sách)."""
    out = []
    for piece in str(raw or "").split(","):
        item = piece.strip().rstrip("/")
        if not piece.strip():
            continue
        origin = _origin(item)
        if origin not in out:
            out.append(origin)
    return tuple(out) if out else (DEFAULT_ORIGIN,)


def normalize_supabase_url(url: str) -> str:
    """Bỏ khoảng trắng và "/" cuối (issuer của token = <url>/auth/v1)."""
    return str(url or "").strip().rstrip("/")


def _b64url_json(part: str):
    """Giải 1 phần base64url của JWT ra JSON; lỗi gì cũng trả None (coi như không phải JWT)."""
    try:
        raw = base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))
        return json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError, binascii.Error):
        return None


def is_secret_key(key: str) -> bool:
    """Khóa BÍ MẬT dán nhầm vào chỗ publishable key: tiền tố "sb_secret_", hoặc JWT (3 phần) có role = service_role.
    Repo công khai và app gửi khóa này cho trình duyệt: không bao giờ được dùng khóa bí mật."""
    key = str(key or "").strip()
    if key.startswith("sb_secret_"):
        return True
    parts = key.split(".")
    if len(parts) != 3:
        return False
    payload = _b64url_json(parts[1])
    return isinstance(payload, dict) and payload.get("role") == "service_role"


def supabase_config_problem(url: str, key: str) -> str | None:
    """Câu lỗi (tiếng Việt, CHỈ có tên biến, không có giá trị) nếu cấu hình Supabase thiếu / sai; đủ thì None."""
    url = normalize_supabase_url(url)
    key = str(key or "").strip()
    missing = [n for n, v in (("SUPABASE_URL", url), ("SUPABASE_PUBLISHABLE_KEY", key)) if not v]
    if missing:
        return ("AUTH_MODE=supabase cần đủ 2 biến SUPABASE_URL và SUPABASE_PUBLISHABLE_KEY (đang thiếu: "
                + ", ".join(missing) + "). Điền vào server/.env hoặc dùng AUTH_MODE=off để chạy thử.")
    try:
        parts = urlsplit(url)
        ok = parts.scheme == "https" and bool(parts.hostname) and not parts.query and not parts.fragment \
            and not parts.username and not any(c.isspace() for c in url)
    except ValueError:
        ok = False
    if not ok:
        return "Biến SUPABASE_URL phải là địa chỉ https://… của project Supabase (Project URL)."
    if is_secret_key(key):
        return ("Biến SUPABASE_PUBLISHABLE_KEY đang là khóa BÍ MẬT (secret / service_role), không phải publishable key. "
                "Thay bằng publishable key (Supabase → Project Settings → API Keys) và đổi khóa bí mật vừa lộ.")
    return None


_COMMIT_RE = re.compile(r"[0-9a-f]{7}")


def commit_from_env(raw) -> str:
    """GIT_SHA (Dockerfile ARG, workflow truyền 7 ký tự đầu của mã commit) -> chuỗi /health trả về.
    Đúng 7 ký tự 0-9 a-f thì giữ nguyên; thiếu / sai dạng (chữ hoa, dài / ngắn hơn, khoảng trắng…) -> "unknown":
    không bao giờ trả nguyên chuỗi lạ từ biến môi trường."""
    return raw if isinstance(raw, str) and _COMMIT_RE.fullmatch(raw) else "unknown"


@dataclass(frozen=True)
class Settings:
    ocr_threads: int = 8            # intra_op_num_threads của onnxruntime (inter_op luôn 1)
    ocr_offline: bool = False       # 1 = thiếu model thì từ chối khởi động, không tải
    max_bytes: int = 5 * 1024 * 1024  # trần dung lượng ảnh
    multipart_overhead: int = 64 * 1024  # phần đầu multipart cho phép thêm (thân = ảnh + phần này)
    max_pixels: int = 50_000_000    # trần số điểm ảnh (rộng × cao) trước khi giải mã (đo RAM ảnh lớn: server/README.md)
    # trần riêng cho JPEG progressive (libjpeg giữ hệ số DCT cả ảnh lúc giải mã: CMYK progressive 50 MP ~936 MB riêng)
    max_pixels_progressive: int = 40_000_000
    rate_limit_per_min: int = 20    # lượt /ocr và /tra-google mỗi IP trong 60 giây (chung 1 bộ đếm)
    rate_limit_max_ips: int = 10_000  # số IP tối đa giữ trong RAM
    max_concurrent: int = 1         # số ảnh OCR cùng lúc
    queue_max: int = 4              # số yêu cầu chờ tối đa (ngoài ảnh đang chạy)
    body_timeout_s: float = 30.0    # đọc thân ảnh tối đa bấy nhiêu giây, quá -> 408 (gửi rất chậm không giữ chỗ / RAM mãi)
    trust_proxy: bool = False       # 1 = lấy IP từ X-Forwarded-For (chỉ khi đứng sau proxy của mình)
    proxy_count: int = 1            # số proxy tin cậy phía trước (lấy phần tử thứ proxy_count tính từ phải)
    auth_mode: str = "off"          # off | supabase (kiểm token Supabase, cần 2 biến dưới)
    supabase_url: str = ""          # Project URL (https://<ref>.supabase.co), đã bỏ "/" cuối
    supabase_publishable_key: str = ""  # khóa CÔNG KHAI (publishable / anon), không phải secret / service_role
    rate_limit_user_per_min: int = 10   # lượt /ocr mỗi người dùng (user id) trong 60 giây (chỉ khi AUTH_MODE=supabase)
    rate_limit_max_users: int = 10_000  # số người dùng tối đa giữ trong RAM (cả giới hạn phút lẫn giới hạn ngày)
    # ảnh mỗi người dùng mỗi NGÀY UTC (chỉ khi AUTH_MODE=supabase; 0 = tắt). Đếm trong RAM: máy chủ ngủ / khởi động lại
    # thì về 0; đúng khi chỉ có 1 bản chạy (replica). Lớp chống dùng chùa, không phải sổ cái.
    daily_limit_per_user: int = 200
    cors_allow_localhost: bool = False
    allowed_origins: tuple = field(default=(DEFAULT_ORIGIN,))
    commit: str = "unknown"         # 7 ký tự mã commit của ảnh Docker (GIT_SHA), /health trả về
    # /tra-google (đợt ocr-kwe-gg): khóa SerpApi là BÍ MẬT -> repr=False (in Settings không lộ khóa); trống = tắt tra Google
    serpapi_key: str = field(default="", repr=False)
    tra_google_per_hour: int = 30       # lượt gọi SerpApi THẬT của cả máy chủ trong 1 giờ (trúng bộ nhớ đệm không tính)
    tra_google_user_per_hour: int = 10  # lượt tra (không trúng bộ nhớ đệm) mỗi người dùng trong 1 giờ
    tra_google_cache_days: int = 7      # số ngày giữ kết quả trong bộ nhớ đệm RAM (tối đa 500 câu; mất khi máy chủ ngủ)
    # lượt gọi SerpApi THẬT của cả máy chủ trong 1 NGÀY UTC (RAM, mất khi máy chủ ngủ / khởi động lại; lượt lỗi vẫn tính)
    # mặc định 25 (vòng 9, chủ dự án nâng từ 6): KHÔNG bảo vệ hạn mức tháng (25 x 30 > 250), trần tháng mới là trần cứng
    tra_google_per_day: int = 25
    # trần tháng: this_month_usage (account API của SerpApi, miễn phí) + lượt đã gọi từ lúc đọc ≥ số này -> 429
    tra_google_month_cap: int = 200

    @property
    def max_body(self) -> int:
        return self.max_bytes + self.multipart_overhead

    @property
    def cors_origin_regex(self):
        return LOCALHOST_ORIGIN_REGEX if self.cors_allow_localhost else None


def load_settings(env=None) -> Settings:
    env = os.environ if env is None else env
    auth_mode = str(env.get("AUTH_MODE") or "off").strip()
    supabase_url = normalize_supabase_url(_text(env, "SUPABASE_URL"))
    supabase_key = _text(env, "SUPABASE_PUBLISHABLE_KEY")
    if auth_mode == "supabase":
        problem = supabase_config_problem(supabase_url, supabase_key)
        if problem:
            raise SettingsError(problem)
    return Settings(
        ocr_threads=_int(env, "OCR_THREADS", 8, 1),
        ocr_offline=_flag(env, "OCR_OFFLINE"),
        max_bytes=_int(env, "MAX_BYTES", 5 * 1024 * 1024, 1),
        max_pixels=_int(env, "MAX_PIXELS", 50_000_000, 1),
        max_pixels_progressive=_int(env, "MAX_PIXELS_PROGRESSIVE", 40_000_000, 1),
        rate_limit_per_min=_int(env, "RATE_LIMIT_PER_MIN", 20, 1),
        rate_limit_max_ips=_int(env, "RATE_LIMIT_MAX_IPS", 10_000, 1),
        max_concurrent=_int(env, "MAX_CONCURRENT", 1, 1),
        queue_max=_int(env, "QUEUE_MAX", 4, 0),
        body_timeout_s=_float(env, "BODY_TIMEOUT_S", 30.0, 0),
        trust_proxy=_flag(env, "TRUST_PROXY"),
        proxy_count=_int(env, "PROXY_COUNT", 1, 1),
        auth_mode=auth_mode,
        supabase_url=supabase_url,
        supabase_publishable_key=supabase_key,
        rate_limit_user_per_min=_int(env, "RATE_LIMIT_USER_PER_MIN", 10, 1),
        rate_limit_max_users=_int(env, "RATE_LIMIT_MAX_USERS", 10_000, 1),
        daily_limit_per_user=_int(env, "DAILY_LIMIT_PER_USER", 200, 0),
        cors_allow_localhost=_flag(env, "CORS_ALLOW_LOCALHOST"),
        allowed_origins=parse_allowed_origins(env.get("ALLOWED_ORIGINS")),
        commit=commit_from_env(env.get("GIT_SHA")),
        serpapi_key=_serpapi_key(env),
        tra_google_per_hour=_pos_int_named(env, "TRA_GOOGLE_PER_HOUR", 30),
        tra_google_user_per_hour=_pos_int_named(env, "TRA_GOOGLE_USER_PER_HOUR", 10),
        tra_google_cache_days=_pos_int_named(env, "TRA_GOOGLE_CACHE_DAYS", 7),
        tra_google_per_day=_pos_int_named(env, "TRA_GOOGLE_PER_DAY", 25),
        tra_google_month_cap=_pos_int_named(env, "TRA_GOOGLE_MONTH_CAP", 200),
    )
