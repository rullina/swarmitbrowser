"""Per-origin, owner-mediated enrollment. No provider or mailbox is enabled by default."""
import re
import secrets
from urllib.parse import urlsplit
import vault
from web_target import approved


def perform(store, data, provider=None):
    origin = urlsplit(approved(data["site"]))
    if origin.scheme != "https" or origin.path != "/" or origin.query or origin.fragment:
        raise ValueError()
    site = "https://" + origin.netloc
    op = data["op"]
    with store.tx() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS enrollment(
                   site TEXT PRIMARY KEY, identity BLOB, state TEXT, nonce TEXT)""")
        row = db.execute("SELECT * FROM enrollment WHERE site=?", (site,)).fetchone()
        state = row["state"] if row else "off"
        if op == "allow" and state == "off":
            mail = data["dedicated"].strip()
            if data.get("consent") is not True or not re.fullmatch(r"[^@\s]{1,64}@[^@\s]{1,180}\.[a-zA-Z]{2,24}", mail):
                raise ValueError()
            db.execute("INSERT INTO enrollment VALUES(?,?,?,?)",
                       (site, vault.encrypt_secret(mail), "manual", secrets.token_hex(16)))
            state = "manual"
        elif op == "submitted" and state == "manual":
            state = "pending"
        elif op == "verify" and state == "pending" and provider:
            # Only a trusted adapter can validate a challenge. Never take its verdict from the UI.
            if not provider(site, vault.decrypt_secret(row["identity"]), row["nonce"], data["code"]):
                raise ValueError()
            state = "verified"
        elif op == "confirmed" and state == "pending":
            state = "owner_confirmed"
        elif op == "stop" and state in ("manual","pending"):
            state = "paused_" + state
        elif op == "resume" and state.startswith("paused_"):
            state = state[7:]
        elif op == "revoke" and row:
            state = "revoked"
        elif op != "status":
            raise ValueError()
        if state in ("revoked","verified","owner_confirmed"):
            db.execute("UPDATE enrollment SET identity=NULL,nonce=NULL WHERE site=?", (site,))
        db.execute("UPDATE enrollment SET state=? WHERE site=?", (state,site))
        return dict(site=site,state=state)
