"""Validate background targets without resolving names outside the profile proxy."""
from ipaddress import ip_address
import re
import unicodedata
from urllib.parse import quote, urlsplit


_LOCAL = ("localhost", "local", "internal", "localdomain", "lan", "home", "corp",
          "intranet", "arpa", "onion", "invalid", "test", "example")
_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_BAD_ESCAPE = re.compile(r"%(?![0-9a-fA-F]{2})")
_UNSAFE = re.compile(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff]")


def validate_expect(value: str) -> str:
    if not isinstance(value, str) or len(value) > 200 or _UNSAFE.search(value):
        raise ValueError("Invalid expected text")
    return value


def _host(raw: str) -> str:
    if "%" in raw:
        raise ValueError("Encoded hosts and zone identifiers are unsupported")
    host = unicodedata.normalize("NFC", raw.lower())
    if ":" not in host:
        # Do not silently send links to a different domain through IDNA 2003
        # transitional mappings (e.g. sharp s to ss).
        host = host.translate(str.maketrans("。．｡", "...")).removesuffix(".")
        labels = []
        for part in host.split("."):
            label = part.encode("idna").decode("ascii").lower()
            if "ß" in part or "ς" in part:
                label = "xn--" + part.encode("punycode").decode("ascii")
            if not _LABEL.fullmatch(label):
                raise ValueError("Invalid domain label")
            labels.append(label)
        host = ".".join(labels)
        if len(host) > 253 or len(labels) < 2 or labels[-1] in _LOCAL:
            raise ValueError("A public domain is required")
        # Chromium also interprets shortened, hexadecimal and octal IPv4.
        if not re.fullmatch(r"[0-9]+|0x[0-9a-f]*", labels[-1]):
            return host
    addr = ip_address(host)
    if (not addr.is_global or addr.is_multicast or addr.is_reserved or
            (addr.version == 6 and (addr.is_site_local or addr.ipv4_mapped or
                                    addr.sixtofour or addr.teredo))):
        raise ValueError("A public address is required")
    return f"[{addr}]" if addr.version == 6 else str(addr)


def approved(value: str) -> str:
    if (not isinstance(value, str) or not value or len(value) > 8192 or
            value != value.strip() or _UNSAFE.search(value) or "\\" in value or
            _BAD_ESCAPE.search(value)):
        raise ValueError("Invalid URL")
    parts = urlsplit(value)
    if (parts.scheme not in ("http", "https") or not parts.hostname or
            "@" in parts.netloc or parts.netloc.endswith(":") or parts.port == 0):
        raise ValueError("An HTTP(S) URL without credentials is required")
    if ("[" in parts.netloc or "]" in parts.netloc) and not re.fullmatch(
            r"\[[0-9A-Fa-f:.]+\](?::[0-9]+)?", parts.netloc):
        raise ValueError("Malformed IPv6 literal")
    host = _host(parts.hostname)
    default = 443 if parts.scheme == "https" else 80
    if parts.port is not None and parts.port != default:
        host += f":{parts.port}"
    if any(re.sub(r"%2[eE]", ".", seg) in (".", "..") for seg in parts.path.split("/")):
        raise ValueError("Ambiguous path")
    # Preserve existing percent escapes and separators, including blank query/fragment.
    path = quote(parts.path or "/", safe="/%:@!$&'()*+,;=-._~[]|")
    url = f"{parts.scheme}://{host}{path}"
    if "?" in value.partition("#")[0]:
        url += "?" + quote(parts.query, safe="/%?:@!$&()*+,;=-._~[]|^{}`")
    if "#" in value:
        url += "#" + quote(parts.fragment, safe="/%?:@!$&'()*+,;=-._~[]|^{}#")
    if len(url) > 8192:
        raise ValueError("URL too long")
    return url
