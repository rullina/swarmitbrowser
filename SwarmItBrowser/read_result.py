"""Open only authenticated, job-bound text. Never put keys or page contents in argv."""
import base64
import hmac
import json
import os
from pathlib import Path
import shutil
import subprocess


def decrypt_result(key: bytes, job: str, blob: str) -> dict:
    try:
        if not isinstance(key, bytes) or len(key) != 32 or not isinstance(job, str) or not 0 < len(job) <= 128:
            raise ValueError
        # Allow JSON escaping of all 6,180 characters, including surrogate pairs.
        if not isinstance(blob, str) or not 40 <= len(blob) <= 100_000:
            raise ValueError
        raw = base64.b64decode(blob, validate=True)
        if len(raw) <= 28 or base64.b64encode(raw).decode("ascii") != blob:
            raise ValueError
        node = shutil.which("node.exe" if os.name == "nt" else "node")
        if not node:
            raise ValueError
        subkey = hmac.digest(key, ("read:" + job).encode(), "sha256")
        proc = subprocess.run(
            [node, str(Path(__file__).with_name("decrypt_result.cjs"))],
            input=json.dumps([subkey.hex(), job, blob]).encode("ascii"),
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=5,
            env={k: os.environ[k] for k in ("SYSTEMROOT", "WINDIR") if k in os.environ},
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if proc.returncode:
            raise ValueError
        data = json.loads(proc.stdout.decode("utf8"))
        if not isinstance(data, dict) or data.keys() != {"title", "text"}:
            raise ValueError
        for field, limit in (("title", 180), ("text", 6000)):
            if not isinstance(data[field], str) or len(data[field]) > limit:
                raise ValueError
            data[field].encode("utf8")  # Reject unpaired surrogates.
        if not data["text"].strip():
            raise ValueError
        return data
    except (OSError, ValueError, RecursionError, subprocess.SubprocessError):
        raise ValueError("Invalid background result") from None
