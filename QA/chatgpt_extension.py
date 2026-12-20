"""Stage the pinned Chrome Web Store package for portable Chromium."""
from base64 import b64decode
import hashlib
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

EXTENSION_ID = "hehggadaopoacecdllhhajmbjkdcmajg"
VERSION = "1.26.1217.11231"
# Pinned Web Store download. Update the URL, version and digest together.
URL = ("https://clients2.googleusercontent.com/crx/blobs/"
       "AVFY1MMNkR3PWqs82_2iFi2wIoTKy3qliSfL4pfzrlX33-BwCzWPnZKZ2W1KPQ1ZwRWyBppT3llxJNxUNX86UFwaaqtnfYPo5_TkEEBnw0hFmv1NzryI8V6_IK6_zhoN5kn4AMZSmuU3W1_k5Owuv_-5fR9ZO7jIqGw0lw/"
       "HEHGGADAOPOACECDLLHHAJMBJKDCMAJG_1_26_1217_11231.crx")
DIGEST = "dc4b04ab07a77b81452b6886cc532e811e93e8de6b908a8eaa31e4aea54e48ea"
# Public developer key in the CRX3 header. Unpacked builds otherwise get a
# directory-dependent ID, breaking the browser/desktop app association.
PUBLIC_KEY = (
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAr5M/DZ28sAuOnk9v8C2IPTLNEZ0F0pv9qwRzMAbGbE0NB6I6T+wS6Na2n0sbQOK98iezN2FX26dsBWMELXtf4YCETdRiFSBOnNhZObZdrxeTTrhk1AhKA/Id5vgDWfSZ3Q+9BjBWHYK9yuTGo3PMK/yOW/CH6cSn07btvn7Aq+t+KrAwGOJewCN7gGojOrshJs/YwdxwxpUnb7s6QbFGkPKg9G6as4y4ipQ8fiQHRAcKm+mUK/CoCVSL+c4Yog0CSJqEEaruOeh8CgM4V0LX4kw5rs/4THAvTwtYRsW0n3faVR7uGj1eadsWuKciQHxpRMI9I4EE7yuaxavv3Agf6QIDAQAB"
)


def unpack(data, target):
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected ChatGPT extension download. Check the pinned Web Store version.")
    key = b64decode(PUBLIC_KEY, validate=True)
    header_end = 12 + int.from_bytes(data[8:12], "little")
    identifier = hashlib.sha256(key).hexdigest()[:32].translate(str.maketrans("0123456789abcdef", "abcdefghijklmnop"))
    if data[:8] != b"Cr24\x03\0\0\0" or key not in data[12:header_end] or identifier != EXTENSION_ID:
        raise ValueError("Unexpected ChatGPT extension ID.")
    with ZipFile(BytesIO(data)) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        if manifest.get("version") != VERSION or manifest.get("manifest_version") != 3:
            raise ValueError("Unexpected ChatGPT extension manifest.")
        target.mkdir()
        for name in archive.namelist():
            if name.startswith("_metadata/") or name == "manifest.json":
                continue
            if name.startswith("/") or ".." in name.split("/") or "\\" in name or ":" in name:
                raise ValueError("Unexpected ChatGPT extension path.")
            archive.extract(name, target)
        manifest["key"] = PUBLIC_KEY
        (target / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def bundle_chatgpt(package):
    with urlopen(URL, timeout=60) as response:
        if not response.url.startswith("https://"):
            raise ValueError("Expected HTTPS for the Chrome Web Store download.")
        unpack(response.read(16 * 1024 * 1024), package / "chatgpt-extension")


if __name__ == "__main__":
    bundle_chatgpt(Path(__file__).resolve().parents[1] / "SwarmItBrowser")
