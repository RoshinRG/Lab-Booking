from datetime import datetime, time

from flask import Blueprint, current_app, g, request
from sqlalchemy import and_, or_
from sqlalchemy.exc import SQLAlchemyError

from config.database import db
from models.model import Booking, Equipment, Issue
from utils.auth import auth
from utils.notifications import queue_booking_status

bp = Blueprint("bookings", __name__)


def parse_time(value):
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    return parsed.replace(tzinfo=None)


def has_clash(equipment_id, start, end, exclude_id=None, statuses=("approved",), lock=False):
    """True when an active reservation overlaps the requested slot."""
    query = (
        Booking.query.outerjoin(Issue, Issue.booking_id == Booking.id)
        .filter(
            Booking.equipment_id == equipment_id,
            Booking.status.in_(statuses),
            Booking.start_time < end,
            or_(
                and_(Issue.id.is_(None), Booking.end_time > start),
                and_(Issue.id.is_not(None), Issue.returned_at.is_(None)),
                Issue.returned_at > start,
            ),
        )
    )
    if exclude_id:
        query = query.filter(Booking.id != exclude_id)
    if lock:
        query = query.with_for_update()
    return query.first() is not None


@bp.post("")
@auth("student")
def create_booking():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return {"message": "A booking request is required"}, 400

    start = parse_time(body.get("start_time"))
    end = parse_time(body.get("end_time"))
    if not start or not end:
        return {"message": "Valid start and end times are required"}, 400
    if end <= start:
        return {"message": "End time must be after start time"}, 400
    all_day = body.get("all_day", False)
    if not isinstance(all_day, bool):
        return {"message": "all_day must be true or false"}, 400
    now = datetime.now()
    if all_day:
        if start.date() < now.date():
            return {"message": "Bookings cannot start in the past"}, 400
    elif start < now:
        return {"message": "Bookings cannot start in the past"}, 400
    if all_day and (start.time() != time.min or end.time() != time.min or end.date() <= start.date()):
        return {"message": "All-day bookings must cover complete calendar days"}, 400

    purpose = body.get("purpose")
    if not isinstance(purpose, str) or not purpose.strip() or len(purpose.strip()) > 500:
        return {"message": "Purpose is required and must be 500 characters or fewer"}, 400

    multiple = "equipment_ids" in body
    raw_ids = body.get("equipment_ids") if multiple else [body.get("equipment_id")]
    if multiple and all_day is not True:
        return {"message": "Multi-item requests must reserve complete days"}, 400
    if not isinstance(raw_ids, list) or not raw_ids:
        return {"message": "Select at least one equipment item"}, 400
    if any(not isinstance(value, int) or isinstance(value, bool) for value in raw_ids):
        return {"message": "Equipment IDs must be integers"}, 400
    if any(value <= 0 for value in raw_ids) or len(set(raw_ids)) != len(raw_ids):
        return {"message": "Equipment selection contains an invalid or duplicate item"}, 400

    try:
        items = (
            Equipment.query.filter(Equipment.id.in_(raw_ids))
            .order_by(Equipment.id)
            .with_for_update()
            .all()
        )
        if len(items) != len(raw_ids):
            return {"message": "One or more equipment items were not found"}, 404
        for item in items:
            if not item.active or item.maintenance:
                return {"message": f"{item.name} is unavailable"}, 409
            if has_clash(
                item.id, start, end, statuses=("approved", "pending"), lock=True
            ):
                return {"message": f"{item.name} is booked for the selected dates"}, 409

        bookings = [
            Booking(
                equipment_id=item.id,
                user_id=g.user.id,
                start_time=start,
                end_time=end,
                purpose=purpose.strip(),
            )
            for item in items
        ]
        db.session.add_all(bookings)
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception("Booking transaction failed")
        return {"message": "Could not save the booking request. Please try again."}, 500

    if multiple:
        return {"data": [booking.to_dict() for booking in bookings]}, 201
    return bookings[0].to_dict(), 201


@bp.get("")
@auth()
def list_bookings():
    query = Booking.query.order_by(Booking.start_time.desc())
    if g.user.role != "staff":
        query = query.filter_by(user_id=g.user.id)
    bookings = query.all()
    data = []
    cancellable_ids = set()
    if g.user.role != "staff" and bookings:
        booking_ids = [booking.id for booking in bookings]
        issued_ids = {
            booking_id
            for (booking_id,) in db.session.query(Issue.booking_id)
            .filter(Issue.booking_id.in_(booking_ids))
            .all()
        }
        now = datetime.now()
        cancellable_ids = {
            booking.id
            for booking in bookings
            if booking.status in ("pending", "approved")
            and booking.start_time > now
            and booking.id not in issued_ids
        }

    for booking in bookings:
        row = booking.to_dict()
        if g.user.role == "staff":
            row["student_id"] = booking.user_id
            row["clash"] = (
                has_clash(booking.equipment_id, booking.start_time, booking.end_time, booking.id)
                if booking.status == "pending"
                else False
            )
        else:
            row["can_cancel"] = booking.id in cancellable_ids
        data.append(row)
    return {"data": data}


@bp.put("/<int:booking_id>")
@auth("staff")
def review_booking(booking_id):
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return {"message": "Booking not found"}, 404
    if booking.status != "pending":
        return {"message": f"This booking is already {booking.status}"}, 400

    body = request.get_json(silent=True) or {}
    status = body.get("status")

    if status == "approved":
        Equipment.query.filter_by(id=booking.equipment_id).with_for_update().first()
        db.session.refresh(booking, with_for_update=True)
        if booking.status != "pending":
            return {"message": f"This booking is already {booking.status}"}, 400
        if has_clash(
            booking.equipment_id,
            booking.start_time,
            booking.end_time,
            booking.id,
            lock=True,
        ):
            return {"message": "Slot already booked"}, 409
    elif status == "rejected":
        raw_reason = body.get("reason")
        if not isinstance(raw_reason, str) or not raw_reason.strip():
            return {"message": "A reason is required to reject a booking"}, 400
        reason = raw_reason.strip()
        if len(reason) > 255:
            return {"message": "Rejection messages must be 255 characters or fewer"}, 400
        booking.reason = reason
    else:
        return {"message": "Status must be approved or rejected"}, 400

    booking.status = status
    queue_booking_status(booking)
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception("Booking review transaction failed")
        return {"message": "Could not save the booking review and notification"}, 500
    return booking.to_dict()


@bp.delete("/<int:booking_id>")
@auth("student")
def cancel_booking(booking_id):
    booking = Booking.query.filter_by(id=booking_id, user_id=g.user.id).with_for_update().first()
    if not booking:
        return {"message": "Booking not found"}, 404
    if booking.status not in ("pending", "approved"):
        return {"message": "Only pending or approved bookings can be cancelled"}, 400
    if booking.start_time <= datetime.now():
        return {"message": "Bookings can only be cancelled before the slot starts"}, 400
    if Issue.query.filter_by(booking_id=booking.id).first():
        return {"message": "An issued booking cannot be cancelled"}, 400

    booking.status = "cancelled"
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception("Booking cancellation failed")
        return {"message": "Could not cancel the booking. Please try again."}, 500
    return booking.to_dict()