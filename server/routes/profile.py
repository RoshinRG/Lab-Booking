from flask import Blueprint, g, request

from config.database import db
from utils.auth import auth

bp = Blueprint("profile", __name__)


@bp.get("")
@auth()
def get_profile():
    return {
        "name": g.user.name,
        "email": g.user.email,
        "role": g.user.role,
        "department": g.user.department,
        "year": g.user.year,
    }


@bp.put("")
@auth()
def change_password():
    body = request.get_json(silent=True) or {}
    new_password = body.get("new_password") or ""

    # 400, not 401, so the frontend does not log the user out
    if not g.user.check_password(body.get("current_password") or ""):
        return {"message": "Current password is incorrect"}, 400
    if len(new_password) < 8:
        return {"message": "New password must be at least 8 characters"}, 400

    g.user.set_password(new_password)
    db.session.commit()
    return {"message": "Password changed"}