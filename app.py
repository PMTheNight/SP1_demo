"""AU SmartBike local server and student verification API."""

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, session

# 1. Application settings
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
app = Flask(__name__, static_folder=None)
app.config.update(
    SECRET_KEY=os.environ.get("SECRET_KEY"),
    MAIL_MODE=os.environ.get("MAIL_MODE", "console"),
    MS_TENANT_ID=os.environ.get("MS_TENANT_ID", ""),
    MS_CLIENT_ID=os.environ.get("MS_CLIENT_ID", ""),
    MS_CLIENT_SECRET=os.environ.get("MS_CLIENT_SECRET", ""),
    MAIL_FROM=os.environ.get("MAIL_FROM", ""),
    DATABASE=str(BASE_DIR / "data" / "smartbike.sqlite3"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    MAX_CONTENT_LENGTH=4096,
)
if not app.secret_key:
    raise RuntimeError("Set SECRET_KEY in SP1/.env before starting the server.")

CODE_LIFETIME = 600
RESEND_DELAY = 60
MAX_ATTEMPTS = 5
SESSION_LIFETIME = 8 * 60 * 60
EMAIL_PATTERN = re.compile(r"u[0-9]{1,20}@au\.edu")


# 2. Database and verification helpers
@contextmanager
def database():
    path = Path(app.config["DATABASE"])
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        connection.executescript("""
            CREATE TABLE IF NOT EXISTS challenges (
                email TEXT PRIMARY KEY, id TEXT, digest TEXT,
                expires REAL, requested REAL, attempts INTEGER
            );
            CREATE TABLE IF NOT EXISTS users (
                email TEXT PRIMARY KEY, created REAL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY, email TEXT, expires REAL
            );
            CREATE TABLE IF NOT EXISTS requests (
                ip TEXT, created REAL
            );
        """)
        connection.execute("BEGIN IMMEDIATE")
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def code_digest(challenge_id, code):
    return hmac.new(
        app.secret_key.encode(),
        f"{challenge_id}:{code}".encode(),
        hashlib.sha256,
    ).hexdigest()


def read_email(payload):
    email = payload.get("email", "")
    return email.strip().lower() if isinstance(email, str) else ""


def failure(message, status=400, **extra):
    return jsonify(error=message, **extra), status


# Only same-origin JSON requests may change authentication state.
@app.before_request
def validate_auth_request():
    if request.path.startswith("/api/auth/") and request.method == "POST":
        origin = request.headers.get("Origin")
        if origin and origin != request.host_url.rstrip("/"):
            return failure("Request origin is not allowed.", 403)
        if not request.is_json or not isinstance(request.get_json(silent=True), dict):
            return failure("Send a JSON object.")


@app.after_request
def prevent_auth_caching(response):
    if request.path.startswith("/api/auth/"):
        response.headers["Cache-Control"] = "no-store"
    return response


# 3. Microsoft 365 delivery (credentials stay on the server)
def mail_ready():
    if app.config["MAIL_MODE"] == "console":
        return True
    return app.config["MAIL_MODE"] == "microsoft" and all(
        app.config[key] for key in
        ("MS_TENANT_ID", "MS_CLIENT_ID", "MS_CLIENT_SECRET", "MAIL_FROM")
    )


def deliver_code(email, code):
    if app.config["MAIL_MODE"] == "console":
        print(f"[SmartBike console mail] {email}: {code} (expires in 10 minutes)", flush=True)
        return

    # Obtain an app-only access token using the AU-approved app registration.
    tenant = quote(app.config["MS_TENANT_ID"], safe="")
    token_request = Request(
        f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
        data=urlencode({
            "client_id": app.config["MS_CLIENT_ID"],
            "client_secret": app.config["MS_CLIENT_SECRET"],
            "scope": "https://graph.microsoft.com/.default",
            "grant_type": "client_credentials",
        }).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urlopen(token_request, timeout=10) as response:
        token = json.load(response)["access_token"]

    sender = quote(app.config["MAIL_FROM"], safe="")
    message = {
        "message": {
            "subject": "Your AU SmartBike verification code",
            "body": {
                "contentType": "Text",
                "content": (
                    f"Your AU SmartBike verification code is: {code}\n\n"
                    "This code expires in 10 minutes and can only be used once. "
                    "Do not share it with anyone.\n\n"
                    "If you did not request this code, you can ignore this email."
                ),
            },
            "toRecipients": [{"emailAddress": {"address": email}}],
        },
        "saveToSentItems": False,
    }
    mail_request = Request(
        f"https://graph.microsoft.com/v1.0/users/{sender}/sendMail",
        data=json.dumps(message).encode(),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urlopen(mail_request, timeout=10) as response:
        if response.status != 202:
            raise ValueError("Mail service did not accept the message.")


# 4. Request a six-digit verification code
@app.get("/api/auth/config")
def auth_config():
    return jsonify(local=app.config["MAIL_MODE"] == "console", mailReady=mail_ready())


@app.post("/api/auth/request-code")
def request_code():
    email = read_email(request.get_json())
    if not EMAIL_PATTERN.fullmatch(email):
        return failure("Enter your u…@au.edu student email.")
    if not mail_ready():
        return failure("Microsoft 365 email delivery is not configured yet. Contact the administrator.", 503)

    now = time.time()
    with database() as db:
        db.execute("DELETE FROM requests WHERE created < ?", (now - 3600,))
        count = db.execute(
            "SELECT COUNT(*) FROM requests WHERE ip = ?", (request.remote_addr,)
        ).fetchone()[0]
        if count >= 20:
            return failure("Too many code requests. Try again in one hour.", 429, retryAfter=3600)
        previous = db.execute("SELECT * FROM challenges WHERE email = ?", (email,)).fetchone()
        if previous and now - previous["requested"] < RESEND_DELAY:
            remaining = max(1, int(RESEND_DELAY - (now - previous["requested"])) + 1)
            return failure("Please wait before requesting another code.", 429, retryAfter=remaining)

        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge_id = secrets.token_urlsafe(24)
        db.execute(
            "INSERT OR REPLACE INTO challenges VALUES (?, ?, ?, ?, ?, 0)",
            (email, challenge_id, code_digest(challenge_id, code), now + CODE_LIFETIME, now),
        )
        db.execute("INSERT INTO requests VALUES (?, ?)", (request.remote_addr, now))

    try:
        deliver_code(email, code)
    except (HTTPError, URLError, OSError, ValueError, KeyError):
        # Never log tokens, provider response bodies, or real-email OTPs.
        app.logger.warning("Verification email delivery failed; check Microsoft 365 configuration.")
        with database() as db:
            db.execute(
                "UPDATE challenges SET expires = 0, digest = '' WHERE email = ? AND id = ?",
                (email, challenge_id),
            )
        return failure("Could not send the email. Try again in one minute or contact support.", 503, retryAfter=RESEND_DELAY)
    return jsonify(challengeId=challenge_id, retryAfter=RESEND_DELAY)


# 5. Verify once, create the student, and start a server-backed session
@app.post("/api/auth/verify-code")
def verify_code():
    payload = request.get_json()
    email = read_email(payload)
    code = payload.get("code", "")
    if not EMAIL_PATTERN.fullmatch(email) or not isinstance(code, str) or not re.fullmatch(r"[0-9]{6}", code):
        return failure("Enter a valid student email and six-digit code.")

    now = time.time()
    with database() as db:
        challenge = db.execute("SELECT * FROM challenges WHERE email = ?", (email,)).fetchone()
        if not challenge or challenge["expires"] <= now:
            return failure("Code expired or unavailable. Request a new code.")
        if challenge["attempts"] >= MAX_ATTEMPTS:
            return failure("Too many incorrect attempts. Request a new code.", 429)
        supplied_id = payload.get("challengeId")
        matches = (not supplied_id or supplied_id == challenge["id"]) and hmac.compare_digest(
            challenge["digest"], code_digest(challenge["id"], code)
        )
        if not matches:
            db.execute("UPDATE challenges SET attempts = attempts + 1 WHERE email = ?", (email,))
            return failure("Incorrect code. Use the newest code and try again.")

        # Keep the resend timestamp while marking the code consumed.
        db.execute("UPDATE challenges SET expires = 0, digest = '' WHERE email = ?", (email,))
        db.execute("INSERT OR IGNORE INTO users VALUES (?, ?)", (email, now))
        db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
        db.execute("DELETE FROM sessions WHERE token = ?", (session.get("token", ""),))
        token = secrets.token_urlsafe(32)
        db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token, email, now + SESSION_LIFETIME))
    session.clear()
    session["token"] = token
    return jsonify(user={"email": email})


@app.get("/api/auth/me")
def current_user():
    with database() as db:
        user = db.execute(
            "SELECT email FROM sessions WHERE token = ? AND expires > ?",
            (session.get("token", ""), time.time()),
        ).fetchone()
    if not user:
        session.clear()
        return failure("Please sign in to continue.", 401)
    return jsonify(user={"email": user["email"]})


@app.post("/api/auth/logout")
def logout():
    with database() as db:
        db.execute("DELETE FROM sessions WHERE token = ?", (session.get("token", ""),))
    session.clear()
    return jsonify(ok=True)


# 6. Public frontend files (never expose .env or data)
@app.get("/")
@app.get("/index.html")
def login_page():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/css/<path:filename>")
def styles(filename):
    return send_from_directory(BASE_DIR / "css", filename)


@app.get("/js/<path:filename>")
def scripts(filename):
    return send_from_directory(BASE_DIR / "js", filename)


@app.get("/pages/<path:filename>")
def pages(filename):
    return send_from_directory(BASE_DIR / "pages", filename)


@app.get("/assets/<path:filename>")
def assets(filename):
    return send_from_directory(BASE_DIR / "assets", filename)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=False)
