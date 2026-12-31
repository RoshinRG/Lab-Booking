import os
import uuid
from datetime import date, datetime, time, timedelta

from flask import Blueprint, abort, current_app, g, jsonify, request, send_file

# Check these names against your project; login_required must set g.user_id
from models.model import Booking, Equipment, Issue, db
from utils.auth import login_required, staff_required

extras_bp = Blueprint("extras", __name__, url_prefix="/api/extras")


class Extension(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, nullable=False)
    new_end = db.Column(db.DateTime, nullable=False)
    status = db.Column(db.String(10), nullable=False, default="pending")


class Fault(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, nullable=False)
    equipment_id = db.Column(db.Integer, nullable=False)
    note = db.Column(db.String(500), nullable=False)
    photo = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.now)


def fail(message, code=409):
    db.session.rollback()
    abort(current_app.response_class(jsonify(error=message).get_data(), code, mimetype="application/json"))


def own_booking(bid):
    b = db.session.query(Booking).filter_by(id=bid, user_id=g.user_id).with_for_update().first()
    if not b:
        fail("Booking not found", 404)
    return b, Issue.query.filter_by(booking_id=bid).first()


def parse(value):
    try:
        return date.fromisoformat(value or "")
    except ValueError:
        fail("Choose a valid date", 400)


def check_free(booking, start, end):
    db.session.query(Equipment).filter_by(id=booking.equipment_id).with_for_update().first()
    clash = Booking.query.filter(
        Booking.id != booking.id,
        Booking.equipment_id == booking.equipment_id,
        Booking.status.in_(["approved", "issued"]),
        Booking.start_time <= end,
        Booking.end_time >= start,
    ).first()
    if clash:
        fail("Those dates are already booked")


@extras_bp.post("/bookings/<int:bid>/<action>")
@login_required
def change(bid, action):
    b, issue = own_booking(bid)
    data = request.get_json(silent=True) or {}
    upcoming = not issue and b.status in ("pending", "approved") and b.start_time > datetime.now()

    if action == "cancel" and upcoming:
        b.status = "cancelled"
    elif action == "reschedule" and upcoming:
        first, last = parse(data.get("start")), parse(data.get("end"))
        if first < date.today() or last < first:
            fail("Check your dates", 400)
        start, end = datetime.combine(first, time.min), datetime.combine(last, time(23, 59, 59))
        check_free(b, start, end)
        b.start_time, b.end_time, b.status = start, end, "pending"
    elif action == "extend" and issue and not issue.return_date and b.end_time > datetime.now():
        end = datetime.combine(parse(data.get("end")), time(23, 59, 59))
        if end <= b.end_time:
            fail("Pick a later end date", 400)
        if Extension.query.filter_by(booking_id=bid, status="pending").first():
            fail("An extension request is already pending")
        check_free(b, b.end_time + timedelta(seconds=1), end)
        db.session.add(Extension(booking_id=bid, new_end=end))
    else:
        fail("This booking can't be changed that way")

    db.session.commit()
    return jsonify(ok=True)


@extras_bp.post("/faults")
@login_required
def report_fault():
    note = request.form.get("note", "").strip()[:500]
    item = db.session.get(Equipment, request.form.get("equipment_id", type=int) or 0)
    if not note or not item:
        fail("Describe the fault", 400)

    name, photo = None, request.files.get("photo")
    if photo and photo.filename:
        data = photo.read(3 * 1024 * 1024 + 1)
        ext = "jpg" if data.startswith(b"\xff\xd8\xff") else "png" if data.startswith(b"\x89PNG") else None
        if not ext or len(data) > 3 * 1024 * 1024:
            fail("Use a JPG or PNG under 3 MB", 400)
        folder = os.path.join(current_app.instance_path, "faults")
        os.makedirs(folder, exist_ok=True)
        name = f"{uuid.uuid4().hex}.{ext}"
        with open(os.path.join(folder, name), "wb") as f:
            f.write(data)

    db.session.add(Fault(user_id=g.user_id, equipment_id=item.id, note=note, photo=name))
    db.session.commit()
    return jsonify(ok=True)


@extras_bp.get("/staff")
@staff_required
def inbox():
    extensions = []
    for x in Extension.query.filter_by(status="pending"):
        b = db.session.get(Booking, x.booking_id)
        extensions.append({"id": x.id, "student": b.user.name, "equipment": b.equipment.name,
                           "from": b.end_time.isoformat(), "to": x.new_end.isoformat()})
    faults = [{"id": f.id, "equipment": db.session.get(Equipment, f.equipment_id).name,
               "note": f.note, "photo": bool(f.photo)}
              for f in Fault.query.order_by(Fault.id.desc()).limit(50)]
    return jsonify(extensions=extensions, faults=faults)


@extras_bp.post("/extensions/<int:xid>/<decision>")
@staff_required
def decide(xid, decision):
    x = db.session.get(Extension, xid)
    if not x or x.status != "pending" or decision not in ("approve", "reject"):
        fail("Request already handled")
    if decision == "approve":
        b = db.session.get(Booking, x.booking_id)
        issue = Issue.query.filter_by(booking_id=b.id).first()
        if not issue or issue.return_date or b.end_time < datetime.now():
            fail("Item is returned or overdue. Reject this request.")
        check_free(b, b.end_time + timedelta(seconds=1), x.new_end)
        b.end_time = x.new_end
    x.status = "approved" if decision == "approve" else "rejected"
    db.session.commit()
    return jsonify(ok=True)


@extras_bp.get("/faults/<int:fid>/photo")
@staff_required
def fault_photo(fid):
    f = db.session.get(Fault, fid)
    if not f or not f.photo:
        abort(404)
    return send_file(os.path.join(current_app.instance_path, "faults", f.photo))