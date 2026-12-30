import hmac
import os
import smtplib
import threading
import time

from flask import Blueprint, current_app, jsonify, request
from itsdangerous import BadData, URLSafeTimedSerializer

from config.database import db
from models.model import User
from utils.auth import create_token
from utils.mailer import mail_settings, send_email

bp = Blueprint("auth", __name__)
_reset_requests = {}
_reset_requests_lock = threading.Lock()
_reset_cooldown = 60
_reset_response = "If that email is registered, a reset link has been sent."


def _send_reset_email(app, settings, email, link):
    try:
        send_email(settings, email, "Reset your Lab Booking password", f"Reset your password within 30 minutes:\n{link}\n\nIgnore this if you didn't ask.")
    except (OSError, smtplib.SMTPException):
        app.logger.exception("Password reset email delivery failed")


def _rate_limited(email, now):
    with _reset_requests_lock:
        last = _reset_requests.get(email, 0)
        if now - last < _reset_cooldown:
            return True
        _reset_requests[email] = now
        expired = [key for key, value in _reset_requests.items() if now - value > 3600]
        for key in expired:
            del _reset_requests[key]
        return False


@bp.post("/register")
def register():
    body = request.get_json(silent=True) or {}
    name = (body.get("name") or "").strip()
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    department = body.get("department")
    year = body.get("year")

    if not name or not email or len(password) < 6:
        return {"message": "Name, email and a password of at least 6 characters are required"}, 400
    if (
        not isinstance(department, str)
        or not department.strip()
        or not isinstance(year, str)
        or year not in {"1", "2", "3", "4"}
    ):
        return {"message": "Select your department and year."}, 400
    if User.query.filter_by(email=email).first():
        return {"message": "An account with this email already exists"}, 409

    user = User(
        name=name,
        email=email,
        role="student",
        department=department.strip(),
        year=year,
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return {"message": "Account created"}, 201


@bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(body.get("password") or ""):
        return {"message": "Invalid email or password"}, 401
    return {"token": create_token(user), "role": user.role, "name": user.name}


@bp.post("/forgot")
def forgot_password():
    body = request.get_json(silent=True) or {}
    email = body.get("email")
    if not isinstance(email, str) or not email.strip():
        return {"message": "Email is required"}, 400
    email = email.strip().lower()

    settings = mail_settings()
    if not settings:
        current_app.logger.error("Password reset email is unavailable; configure SMTP settings")
        return {"message": "Password reset is temporarily unavailable. Please contact an administrator."}, 503
    if _rate_limited(email, time.time()):
        return {"message": "Please wait before requesting another reset link."}, 429

    user = User.query.filter_by(email=email).first()
    if user:
        signer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="password-reset")
        token = signer.dumps({"id": user.id, "hash": user.password_hash[-12:]})
        portal_env = "STAFF_PORTAL_URL" if user.role == "staff" else "STUDENT_PORTAL_URL"
        portal_default = "http://localhost:5174" if user.role == "staff" else "http://localhost:5173"
        portal_url = os.getenv(portal_env, portal_default).rstrip("/")
        app = current_app._get_current_object()
        threading.Thread(
            target=_send_reset_email,
            args=(app, settings, user.email, f"{portal_url}/reset-password?token={token}"),
            daemon=True,
        ).start()
    return jsonify(message=_reset_response)


@bp.post("/reset")
def reset_password():
    body = request.get_json(silent=True) or {}
    token = body.get("token")
    password = body.get("password")
    if not isinstance(password, str) or len(password) < 8:
        return {"message": "Use a password of at least 8 characters"}, 400
    if not isinstance(token, str) or not token:
        return {"message": "This link is invalid or has expired"}, 400

    signer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="password-reset")
    try:
        payload = signer.loads(token, max_age=1800)
    except BadData:
        return {"message": "This link is invalid or has expired"}, 400

    user_id = payload.get("id") if isinstance(payload, dict) else None
    hash_tail = payload.get("hash") if isinstance(payload, dict) else None
    if not isinstance(user_id, int) or isinstance(user_id, bool) or not isinstance(hash_tail, str):
        return {"message": "This link is invalid or has expired"}, 400

    user = db.session.get(User, user_id)
    if not user or not hmac.compare_digest(user.password_hash[-12:], hash_tail):
        return {"message": "This link is invalid or has expired"}, 400

    user.set_password(password)
    db.session.commit()
    return {"message": "Password updated. You can log in now."}
