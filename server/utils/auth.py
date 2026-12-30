from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import current_app, g, request

from config.database import db
from models.model import User


def create_token(user):
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=8),
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def user_from_request():
    """Return the logged-in user from the Bearer token, or None."""
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    try:
        data = jwt.decode(header[7:], current_app.config["SECRET_KEY"], algorithms=["HS256"])
        return db.session.get(User, int(data["sub"]))
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None


def auth(role=None):
    """Require a valid token, and optionally a specific role."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = user_from_request()
            if not user:
                return {"message": "Please log in again"}, 401
            if role and user.role != role:
                return {"message": "You are not allowed to do this"}, 403
            g.user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator