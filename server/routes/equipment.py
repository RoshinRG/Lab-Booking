from datetime import datetime

from flask import Blueprint, g, request
from sqlalchemy import and_, func, or_

from config.database import db
from models.model import Booking, Equipment, Issue
from utils.auth import auth, user_from_request

bp = Blueprint("equipment", __name__)

DETAIL_LIMITS = {
    "photo_url": 500,
    "specifications": 5000,
    "safety_rules": 5000,
    "location": 120,
}


def parse_details(body, item=None):
    details = {}
    for field, limit in DETAIL_LIMITS.items():
        if field not in body and item is not None:
            continue
        value = body.get(field)
        if value is None:
            details[field] = None
        elif not isinstance(value, str):
            return None, f"{field.replace('_', ' ').capitalize()} must be text"
        else:
            value = value.strip()
            if len(value) > limit:
                return None, f"{field.replace('_', ' ').capitalize()} must be {limit} characters or fewer"
            details[field] = value or None
    return details, None


@bp.get("")
def list_equipment():
    query = Equipment.query.order_by(Equipment.name)
    category = request.args.get("category")
    if category:
        query = query.filter_by(category=category)

    user = user_from_request()
    include_unavailable = request.args.get("include_unavailable") == "true"
    if not user or user.role != "staff":
        if not user or not include_unavailable:
            query = query.filter_by(active=True, maintenance=False)
    return {"data": [e.to_dict() for e in query.all()]}


@bp.get("/availability")
@auth("student")
def equipment_availability():
    now = datetime.now()
    bookings = (
        db.session.query(Booking, Issue.id, Issue.returned_at)
        .outerjoin(Issue, Issue.booking_id == Booking.id)
        .filter(
            Booking.status.in_(("pending", "approved")),
            or_(
                and_(Issue.id.is_(None), Booking.end_time > now),
                and_(Issue.id.is_not(None), Issue.returned_at.is_(None)),
                Issue.returned_at > now,
            ),
        )
        .order_by(Booking.equipment_id, Booking.start_time)
        .all()
    )
    return {
        "data": [
            {
                "equipment_id": booking.equipment_id,
                "start_time": booking.start_time.isoformat(),
                "end_time": booking.end_time.isoformat(),
                "effective_end_time": (returned_at or booking.end_time).isoformat(),
                "status": booking.status,
                "mine": booking.user_id == g.user.id,
                "checked_out": issue_id is not None and returned_at is None,
            }
            for booking, issue_id, returned_at in bookings
        ]
    }


@bp.post("")
@auth("staff")
def add_equipment():
    body = request.get_json(silent=True) or {}
    name = body.get("name")
    category = body.get("category")
    name = name.strip() if isinstance(name, str) else ""
    category = category.strip() if isinstance(category, str) else ""
    if not name or not category:
        return {"message": "Name and category are required"}, 400

    if Equipment.query.filter(func.lower(Equipment.name) == name.lower()).first():
        return {"message": "Equipment with this name already exists"}, 409

    active = body.get("active", True)
    maintenance = body.get("maintenance", False)
    if not isinstance(active, bool) or not isinstance(maintenance, bool):
        return {"message": "Equipment status must be active, maintenance, or disabled"}, 400

    details, error = parse_details(body)
    if error:
        return {"message": error}, 400
    item = Equipment(name=name, category=category, active=active, maintenance=maintenance, **details)
    db.session.add(item)
    db.session.commit()
    return item.to_dict(), 201


@bp.put("/<int:equipment_id>")
@auth("staff")
def update_equipment(equipment_id):
    item = db.session.get(Equipment, equipment_id)
    if not item:
        return {"message": "Equipment not found"}, 404

    body = request.get_json(silent=True) or {}
    name = item.name
    category = item.category
    if "name" in body:
        name = body["name"].strip() if isinstance(body["name"], str) else ""
        if not name:
            return {"message": "Name and category are required"}, 400
    if "category" in body:
        category = body["category"].strip() if isinstance(body["category"], str) else ""
        if not category:
            return {"message": "Name and category are required"}, 400
    if "name" in body and Equipment.query.filter(
        func.lower(Equipment.name) == name.lower(),
        Equipment.id != item.id,
    ).first():
        return {"message": "Equipment with this name already exists"}, 409

    active = body.get("active", item.active)
    maintenance = body.get("maintenance", item.maintenance)
    if not isinstance(active, bool) or not isinstance(maintenance, bool):
        return {"message": "Equipment status must be active, maintenance, or disabled"}, 400

    details, error = parse_details(body, item)
    if error:
        return {"message": error}, 400
    item.name = name
    item.category = category
    if "active" in body:
        item.active = active
    if "maintenance" in body:
        item.maintenance = maintenance
    for field, value in details.items():
        setattr(item, field, value)
    db.session.commit()
    return item.to_dict()


@bp.get("/<int:equipment_id>/bookings")
@auth()
def equipment_bookings(equipment_id):
    if not db.session.get(Equipment, equipment_id):
        return {"message": "Equipment not found"}, 404

    bookings = (
        db.session.query(Booking, Issue.returned_at)
        .outerjoin(Issue, Issue.booking_id == Booking.id)
        .filter(
            Booking.equipment_id == equipment_id,
            Booking.status.in_(["pending", "approved"]),
        )
        .order_by(Booking.start_time, Booking.id)
        .all()
    )
    data = [
        {
            "id": booking.id,
            "start_time": booking.start_time.isoformat(),
            "end_time": booking.end_time.isoformat(),
            "effective_end_time": (returned_at or booking.end_time).isoformat(),
            "returned_at": returned_at.isoformat() if returned_at else None,
            "status": booking.status,
            "mine": booking.user_id == g.user.id,
        }
        for booking, returned_at in bookings
    ]
    return {"data": data}