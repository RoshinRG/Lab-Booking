from datetime import datetime
from math import ceil

from werkzeug.security import check_password_hash, generate_password_hash

from config.database import db


def iso(value):
    return value.isoformat() if value else None


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="student")
    department = db.Column(db.String(120))
    year = db.Column(db.String(4))

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "email": self.email, "role": self.role}


class Equipment(db.Model):
    __tablename__ = "equipment"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    category = db.Column(db.String(80), nullable=False)
    active = db.Column(db.Boolean, nullable=False, default=True)
    maintenance = db.Column(db.Boolean, nullable=False, default=False)
    photo_url = db.Column(db.String(500))
    specifications = db.Column(db.Text)
    safety_rules = db.Column(db.Text)
    location = db.Column(db.String(120))

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "active": self.active,
            "maintenance": self.maintenance,
            "photo_url": self.photo_url,
            "specifications": self.specifications,
            "safety_rules": self.safety_rules,
            "location": self.location,
        }


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    equipment_id = db.Column(db.Integer, db.ForeignKey("equipment.id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    start_time = db.Column(db.DateTime, nullable=False)
    end_time = db.Column(db.DateTime, nullable=False)
    # pending, approved, rejected, cancelled
    status = db.Column(db.String(20), nullable=False, default="pending")
    reason = db.Column(db.String(255))
    purpose = db.Column(db.String(500), nullable=False, default="")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    equipment = db.relationship("Equipment")
    user = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "equipment_id": self.equipment_id,
            "equipment": self.equipment.name,
            "student": self.user.name,
            "start_time": iso(self.start_time),
            "end_time": iso(self.end_time),
            "status": self.status,
            "reason": self.reason,
            "purpose": self.purpose,
            "created_at": iso(self.created_at),
        }


class Issue(db.Model):
    __tablename__ = "issues"

    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id"), unique=True, nullable=False)
    issued_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    returned_at = db.Column(db.DateTime)
    note = db.Column(db.String(255))
    return_condition = db.Column(db.String(20), nullable=False, default="ok")

    booking = db.relationship("Booking")

    def to_dict(self):
        due = self.booking.end_time
        late_until = self.returned_at or datetime.now()
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "equipment": self.booking.equipment.name,
            "student": self.booking.user.name,
            "start_time": iso(self.booking.start_time),
            "end_time": iso(self.booking.end_time),
            "issued_at": iso(self.issued_at),
            "due": iso(due),
            "returned_at": iso(self.returned_at),
            "condition": self.return_condition,
            "days_late": max(0, ceil((late_until - due).total_seconds() / 86400)),
            "note": self.note,
        }


class Fine(db.Model):
    __tablename__ = "fines"

    id = db.Column(db.Integer, primary_key=True)
    issue_id = db.Column(db.Integer, db.ForeignKey("issues.id"), nullable=False)
    damage_type = db.Column(db.String(40), nullable=False)
    description = db.Column(db.String(255))
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    # unpaid, paid
    status = db.Column(db.String(20), nullable=False, default="unpaid")
    payment_method = db.Column(db.String(20))
    paid_at = db.Column(db.DateTime)
    receipt_no = db.Column(db.String(40))
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)

    issue = db.relationship("Issue")

    def to_dict(self):
        return {
            "id": self.id,
            "issue_id": self.issue_id,
            "equipment": self.issue.booking.equipment.name,
            "student": self.issue.booking.user.name,
            "issued_at": iso(self.issue.issued_at),
            "condition": self.issue.return_condition,
            "damage_type": self.damage_type,
            "description": self.description,
            "amount": float(self.amount),
            "status": self.status,
            "payment_method": self.payment_method,
            "paid_at": iso(self.paid_at),
            "receipt_no": self.receipt_no,
            "created_at": iso(self.created_at),
        }


class EmailOutbox(db.Model):
    __tablename__ = "email_outbox"

    id = db.Column(db.Integer, primary_key=True)
    event_key = db.Column(db.String(160), unique=True, nullable=False)
    recipient = db.Column(db.String(120), nullable=False)
    subject = db.Column(db.String(200), nullable=False)
    body = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(20), nullable=False, default="pending")
    attempts = db.Column(db.Integer, nullable=False, default=0)
    error = db.Column(db.String(1000))
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    sent_at = db.Column(db.DateTime)