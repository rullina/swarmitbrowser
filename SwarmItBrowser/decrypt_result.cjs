"use strict";
// Only the per-job subkey enters this process. Release nothing before final().
const {createDecipheriv} = require("node:crypto");
const {readFileSync} = require("node:fs");
try {
  const [key, job, blob] = JSON.parse(readFileSync(0, "utf8"));
  const bytes = Buffer.from(blob, "base64");
  const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"),
    bytes.subarray(0, 12), {authTagLength: 16});
  cipher.setAAD(Buffer.from(job, "utf8"));
  cipher.setAuthTag(bytes.subarray(-16));
  const plain = Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
  process.stdout.write(plain);
} catch {
  process.exitCode = 1;
}
