from datetime import datetime

from flask import Blueprint, request

from config.database import db
from models.model import Booking, Issue
from utils.auth import auth

bp = Blueprint("issues", __name__)
RETURN_CONDITIONS = {"ok", "damaged", "missing_parts"}


@bp.get("")
@auth("staff")
def list_issues():
    issues = Issue.query.order_by(Issue.issued_at.desc()).all()
    return {"data": [i.to_dict() for i in issues]}


@bp.post("")
@auth("staff")
def issue_equipment():
    body = request.get_json(silent=True) or {}
    booking = db.session.get(Booking, body.get("booking_id") or 0)

    if not booking:
        return {"message": "Booking not found"}, 404
    if booking.status != "approved":
        return {"message": "Only approved bookings can be issued"}, 400
    if Issue.query.filter_by(booking_id=booking.id).first():
        return {"message": "This booking has already been issued"}, 409
    now = datetime.now()
    if now < booking.start_time:
        return {"message": "The booking slot has not started"}, 400
    if now >= booking.end_time:
        return {"message": "The booking slot has ended"}, 400

    issue = Issue(booking_id=booking.id, issued_at=now)
    db.session.add(issue)
    db.session.commit()
    return issue.to_dict(), 201


@bp.put("/<int:issue_id>/return")
@auth("staff")
def return_equipment(issue_id):
    issue = db.session.get(Issue, issue_id)
    if not issue:
        return {"message": "Issue record not found"}, 404
    if issue.returned_at:
        return {"message": "Already marked as returned"}, 400

    body = request.get_json(silent=True) or {}
    condition = body.get("condition", "ok")
    if condition not in RETURN_CONDITIONS:
        return {"message": "Choose OK, damaged, or missing parts"}, 400
    note = body.get("note") or ""
    if not isinstance(note, str) or len(note) > 255:
        return {"message": "Return note must be 255 characters or fewer"}, 400

    issue.returned_at = datetime.now()
    issue.return_condition = condition
    issue.note = note.strip() or None
    db.session.commit()
    return issue.to_dict()