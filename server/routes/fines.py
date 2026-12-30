from datetime import datetime
from decimal import Decimal, InvalidOperation

from flask import Blueprint, g, request

from config.database import db
from models.model import Booking, Fine, Issue
from utils.auth import auth

bp = Blueprint("fines", __name__)

DAMAGE_TYPES = ["Broken", "Missing parts", "Not working", "Lost", "Cosmetic"]
PAYMENT_METHODS = ["cash", "upi", "card"]


def can_view(fine):
    return g.user.role == "staff" or fine.issue.booking.user_id == g.user.id


@bp.get("")
@auth()
def list_fines():
    query = (
        Fine.query.join(Issue, Fine.issue_id == Issue.id)
        .join(Booking, Issue.booking_id == Booking.id)
        .order_by(Fine.created_at.desc())
    )
    if g.user.role != "staff":
        query = query.filter(Booking.user_id == g.user.id)
    return {"data": [f.to_dict() for f in query.all()]}


@bp.get("/<int:fine_id>")
@auth()
def get_fine(fine_id):
    fine = db.session.get(Fine, fine_id)
    if not fine or not can_view(fine):
        return {"message": "Fine not found"}, 404
    return fine.to_dict()


@bp.post("")
@auth("staff")
def record_fine():
    body = request.get_json(silent=True) or {}
    issue = db.session.get(Issue, int(body.get("issue_id") or 0))
    damage_type = body.get("damage_type")

    try:
        amount = Decimal(str(body.get("amount")))
    except (InvalidOperation, ValueError):
        return {"message": "Enter a valid amount"}, 400

    if not issue:
        return {"message": "Issue record not found"}, 404
    if damage_type not in DAMAGE_TYPES:
        return {"message": "Choose a damage type from the list"}, 400
    if amount <= 0 or amount > 1000000:
        return {"message": "Amount must be greater than 0"}, 400

    fine = Fine(
        issue_id=issue.id,
        damage_type=damage_type,
        description=(body.get("description") or "").strip() or None,
        amount=amount,
    )
    db.session.add(fine)
    db.session.commit()
    return fine.to_dict(), 201


@bp.put("/<int:fine_id>/pay")
@auth("staff")
def pay_fine(fine_id):
    fine = db.session.get(Fine, fine_id)
    if not fine:
        return {"message": "Fine not found"}, 404
    if fine.status == "paid":
        return {"message": "This fine is already paid"}, 400

    method = (request.get_json(silent=True) or {}).get("payment_method")
    if method not in PAYMENT_METHODS:
        return {"message": "Choose cash, UPI or card"}, 400

    now = datetime.now()
    fine.status = "paid"
    fine.payment_method = method
    fine.paid_at = now
    fine.receipt_no = f"RCPT-{now:%Y%m%d}-{fine.id:04d}"
    db.session.commit()
    return fine.to_dict()