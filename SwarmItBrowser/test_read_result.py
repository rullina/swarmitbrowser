"""Cross-check browser Web Crypto with the local readback helper."""
import base64
import json
import os
import shutil
import subprocess
import unittest

from read_result import decrypt_result


NODE = shutil.which("node.exe" if os.name == "nt" else "node")
KEY = bytes(range(32))
JOB = "af" * 16
SEAL = """
const {subtle} = require("node:crypto").webcrypto;
const {readFileSync} = require("node:fs");
(async () => {
  const [key, job, aad, data] = JSON.parse(readFileSync(0, "utf8"));
  const mac = await subtle.importKey("raw", Buffer.from(key, "hex"),
    {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const material = await subtle.sign("HMAC", mac, Buffer.from("read:" + job));
  const aes = await subtle.importKey("raw", material, "AES-GCM", false, ["encrypt"]);
  const iv = require("node:crypto").webcrypto.getRandomValues(new Uint8Array(12));
  const result = await subtle.encrypt({name:"AES-GCM",iv,additionalData:Buffer.from(aad)},
    aes, Buffer.from(JSON.stringify(data)));
  process.stdout.write(Buffer.concat([iv, Buffer.from(result)]).toString("base64"));
})();
"""


def seal(data, aad=JOB):
    return subprocess.check_output(
        [NODE, "-e", SEAL], timeout=5,
        input=json.dumps([KEY.hex(), JOB, aad, data]).encode(),
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ).decode("ascii")


@unittest.skipUnless(NODE, "Requires Node.js")
class ReadResult(unittest.TestCase):
    def test_webcrypto(self):
        data = {"title": "Я" * 180, "text": "🌐" * 6000}
        blob = seal(data)
        self.assertEqual(decrypt_result(KEY, JOB, blob), data)
        self.assertNotEqual(blob, seal(data))

    def test_authentication(self):
        data = {"title": "", "text": "fixture"}
        blob = seal(data)
        for index in (0, 12, -1):
            changed = bytearray(base64.b64decode(blob))
            changed[index] ^= 1
            with self.assertRaises(ValueError):
                decrypt_result(KEY, JOB, base64.b64encode(changed).decode())
        for key, job, body in ((KEY, JOB, seal(data, "wrong")), (KEY, "other", blob),
                               (bytes(32), JOB, blob), (KEY, JOB, blob[:-4]),
                               (KEY, JOB, "?" * 44), (KEY, JOB, "A" * 100004)):
            with self.assertRaisesRegex(ValueError, "^Invalid background result$"):
                decrypt_result(key, job, body)

    def test_shape(self):
        for data in ({"title": "", "text": "  "}, {"title": "", "text": 1},
                     {"title": "x"*181, "text": "x"}, {"title": "", "text": "y"*6001},
                     {"title": "", "text": "x", "extra": "y"}, ["x"]):
            with self.assertRaises(ValueError):
                decrypt_result(KEY, JOB, seal(data))
