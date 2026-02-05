import json
import os
import re
import secrets
import sqlite3
from datetime import datetime
from hashlib import pbkdf2_hmac
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DB_PATH = "qa_pulse.db"
SESSIONS: dict[str, int] = {}

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")


def init_db() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


def hash_password(password: str, salt_hex: str) -> str:
    salt = bytes.fromhex(salt_hex)
    return pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120000).hex()


def validate_registration(payload: dict) -> str | None:
    required = ["firstName", "lastName", "email", "phone", "password", "confirmPassword"]
    for field in required:
        if not str(payload.get(field, "")).strip():
            return f"Поле '{field}' є обов'язковим."

    if not EMAIL_RE.match(payload["email"]):
        return "Некоректний формат email."

    if not PHONE_RE.match(payload["phone"]):
        return "Телефон має містити 10-15 цифр (можна з +)."

    password = payload["password"]
    if len(password) < 8:
        return "Пароль повинен містити мінімум 8 символів."
    if not re.search(r"[A-Z]", password):
        return "Пароль повинен містити хоча б одну велику літеру."
    if not re.search(r"[a-z]", password):
        return "Пароль повинен містити хоча б одну малу літеру."
    if not re.search(r"\d", password):
        return "Пароль повинен містити хоча б одну цифру."
    if not re.search(r"[^A-Za-z0-9]", password):
        return "Пароль повинен містити хоча б один спецсимвол."
    if payload["password"] != payload["confirmPassword"]:
        return "Паролі не співпадають."

    return None


class Handler(SimpleHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length).decode("utf-8") if length else "{}"
        return json.loads(raw)

    def do_POST(self) -> None:
        if self.path == "/api/register":
            payload = self._read_json()
            error = validate_registration(payload)
            if error:
                self._send_json(400, {"ok": False, "message": error})
                return

            salt = secrets.token_hex(16)
            password_hash = hash_password(payload["password"], salt)
            conn = sqlite3.connect(DB_PATH)
            try:
                conn.execute(
                    """
                    INSERT INTO users (first_name, last_name, email, phone, password_hash, salt, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        payload["firstName"].strip(),
                        payload["lastName"].strip(),
                        payload["email"].strip().lower(),
                        payload["phone"].strip(),
                        password_hash,
                        salt,
                        datetime.utcnow().isoformat(),
                    ),
                )
                conn.commit()
            except sqlite3.IntegrityError:
                self._send_json(409, {"ok": False, "message": "Користувач з таким email вже існує."})
                return
            finally:
                conn.close()

            self._send_json(201, {"ok": True, "message": "Реєстрація успішна. Тепер виконай вхід."})
            return

        if self.path == "/api/login":
            payload = self._read_json()
            email = str(payload.get("email", "")).strip().lower()
            password = str(payload.get("password", ""))
            if not email or not password:
                self._send_json(400, {"ok": False, "message": "Вкажи email та пароль."})
                return

            conn = sqlite3.connect(DB_PATH)
            row = conn.execute(
                "SELECT id, first_name, last_name, email, phone, password_hash, salt FROM users WHERE email = ?",
                (email,),
            ).fetchone()
            conn.close()

            if not row:
                self._send_json(401, {"ok": False, "message": "Невірний email або пароль."})
                return

            user_id, first_name, last_name, user_email, phone, saved_hash, salt = row
            if hash_password(password, salt) != saved_hash:
                self._send_json(401, {"ok": False, "message": "Невірний email або пароль."})
                return

            token = secrets.token_urlsafe(24)
            SESSIONS[token] = user_id
            self._send_json(
                200,
                {
                    "ok": True,
                    "token": token,
                    "user": {
                        "firstName": first_name,
                        "lastName": last_name,
                        "email": user_email,
                        "phone": phone,
                    },
                },
            )
            return

        self.send_error(404)

    def do_GET(self) -> None:
        if self.path == "/api/profile":
            auth = self.headers.get("Authorization", "")
            if not auth.startswith("Bearer "):
                self._send_json(401, {"ok": False, "message": "Unauthorized"})
                return
            token = auth.replace("Bearer ", "", 1)
            user_id = SESSIONS.get(token)
            if not user_id:
                self._send_json(401, {"ok": False, "message": "Unauthorized"})
                return

            conn = sqlite3.connect(DB_PATH)
            row = conn.execute(
                "SELECT first_name, last_name, email, phone FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            conn.close()
            if not row:
                self._send_json(404, {"ok": False, "message": "Користувач не знайдений."})
                return

            self._send_json(
                200,
                {
                    "ok": True,
                    "user": {
                        "firstName": row[0],
                        "lastName": row[1],
                        "email": row[2],
                        "phone": row[3],
                    },
                },
            )
            return

        return super().do_GET()


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "4180"))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"QA Pulse server running on http://0.0.0.0:{port}")
    server.serve_forever()
