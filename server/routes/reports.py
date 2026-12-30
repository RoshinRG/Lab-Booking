from datetime import date, datetime, time, timedelta
from decimal import Decimal

from flask import Blueprint, request
from sqlalchemy import and_, case, func
from sqlalchemy.orm import joinedload

from config.database import db
from models.model import Booking, Equipment, Fine, Issue
from utils.auth import auth

bp = Blueprint("reports", __name__)


@bp.get("")
@auth("staff")
def report():
    today = date.today()
    try:
        start_date = datetime.strptime(request.args.get("from", (today - timedelta(days=29)).isoformat()), "%Y-%m-%d").date()
        end_date = datetime.strptime(request.args.get("to", today.isoformat()), "%Y-%m-%d").date()
    except ValueError:
        return {"message": "Use valid YYYY-MM-DD from and to dates"}, 400
    if end_date < start_date:
        return {"message": "The end date must be on or after the start date"}, 400

    start = datetime.combine(start_date, time.min)
    end = datetime.combine(end_date + timedelta(days=1), time.min)
    rows = (
        db.session.query(
            Equipment.id,
            Equipment.name,
            func.count(Booking.id).label("total"),
            func.sum(case((Booking.status == "approved", 1), else_=0)).label("approved"),
            func.sum(case((Booking.status == "pending", 1), else_=0)).label("pending"),
            func.sum(case((Booking.status == "rejected", 1), else_=0)).label("rejected"),
        )
        .outerjoin(
            Booking,
            and_(
                Booking.equipment_id == Equipment.id,
                Booking.start_time >= start,
                Booking.start_time < end,
            ),
        )
        .group_by(Equipment.id, Equipment.name)
        .order_by(Equipment.name.asc())
        .all()
    )
    equipment_rows = [
        {
            "id": equipment_id,
            "equipment": name,
            "total": int(total or 0),
            "approved": int(approved or 0),
            "pending": int(pending or 0),
            "rejected": int(rejected or 0),
        }
        for equipment_id, name, total, approved, pending, rejected in rows
    ]
    total_requests = sum(row["total"] for row in equipment_rows)
    approved_requests = sum(row["approved"] for row in equipment_rows)
    rejected_requests = sum(row["rejected"] for row in equipment_rows)
    decided_requests = approved_requests + rejected_requests
    most_used = max(
        (row for row in equipment_rows if row["total"]),
        key=lambda row: (row["total"], row["equipment"].casefold()),
        default=None,
    )

    paid_fines = (
        db.session.query(func.coalesce(func.sum(Fine.amount), 0))
        .filter(
            Fine.status == "paid",
            Fine.paid_at >= start,
            Fine.paid_at < end,
        )
        .scalar()
    )
    daily_rows = (
        db.session.query(func.date(Booking.start_time), func.count(Booking.id))
        .filter(Booking.start_time >= start, Booking.start_time < end)
        .group_by(func.date(Booking.start_time))
        .order_by(func.date(Booking.start_time))
        .all()
    )

    return {
        "data": {
            "from": start_date.isoformat(),
            "to": end_date.isoformat(),
            "summary": {
                "requests": total_requests,
                "approval_rate": round(approved_requests / decided_requests * 100, 1) if decided_requests else 0,
                "most_used": (
                    {"equipment": most_used["equipment"], "count": most_used["total"]}
                    if most_used
                    else None
                ),
                "fines_collected": float(paid_fines or Decimal("0")),
            },
            "equipment": equipment_rows,
            "daily": [{"date": day.isoformat(), "count": int(count)} for day, count in daily_rows],
        }
    }


@bp.get("/dashboard")
@auth("staff")
def dashboard():
    now = datetime.now()
    today_start = datetime.combine(now.date(), time.min)
    tomorrow = today_start + timedelta(days=1)
    upcoming_end = now + timedelta(days=7)
    usage_start = now - timedelta(days=30)

    pending_bookings = (
        Booking.query.filter_by(status="pending")
        .order_by(Booking.created_at.desc(), Booking.id.desc())
        .limit(5)
        .all()
    )
    pending = []
    for booking in pending_bookings:
        row = booking.to_dict()
        row["overlap"] = (
            Booking.query.filter(
                Booking.id != booking.id,
                Booking.equipment_id == booking.equipment_id,
                Booking.status == "approved",
                Booking.start_time < booking.end_time,
                Booking.end_time > booking.start_time,
            ).first()
            is not None
        )
        pending.append(row)

    schedule = (
        Booking.query.options(joinedload(Booking.equipment), joinedload(Booking.user))
        .filter(
            Booking.status == "approved",
            Booking.start_time >= now,
            Booking.start_time < upcoming_end,
        )
        .order_by(Booking.start_time)
        .all()
    )
    bookings_today = Booking.query.filter(
        Booking.status == "approved",
        Booking.start_time >= today_start,
        Booking.start_time < tomorrow,
    ).count()

    equipment = Equipment.query.order_by(Equipment.name).all()
    usage_counts = dict(
        db.session.query(Booking.equipment_id, func.count(Booking.id))
        .filter(
            Booking.status == "approved",
            Booking.start_time >= usage_start,
            Booking.start_time <= now,
        )
        .group_by(Booking.equipment_id)
        .all()
    )
    usage = [
        {"id": item.id, "equipment": item.name, "count": int(usage_counts.get(item.id, 0))}
        for item in equipment
    ]
    usage.sort(key=lambda row: (-row["count"], row["equipment"].casefold()))
    most_used = next((row for row in usage if row["count"]), None)

    open_issues = (
        Issue.query.join(Booking)
        .options(
            joinedload(Issue.booking).joinedload(Booking.equipment),
            joinedload(Issue.booking).joinedload(Booking.user),
        )
        .filter(Issue.returned_at.is_(None))
        .order_by(Booking.end_time)
        .all()
    )

    def issue_row(issue):
        return {
            "id": issue.id,
            "equipment": issue.booking.equipment.name,
            "student": issue.booking.user.name,
            "due": issue.booking.end_time.isoformat(),
        }

    overdue = [issue for issue in open_issues if issue.booking.end_time < now]
    due_today = [
        issue
        for issue in open_issues
        if today_start <= issue.booking.end_time < tomorrow and issue.booking.end_time >= now
    ]
    overdue_rows = [issue_row(issue) for issue in overdue[:5]]
    due_today_rows = [issue_row(issue) for issue in due_today[:5]]

    unpaid_fines = (
        Fine.query.options(
            joinedload(Fine.issue)
            .joinedload(Issue.booking)
            .joinedload(Booking.equipment),
            joinedload(Fine.issue).joinedload(Issue.booking).joinedload(Booking.user),
        )
        .filter_by(status="unpaid")
        .order_by(Fine.created_at.desc())
        .all()
    )
    unpaid_rows = [
        {
            "id": fine.id,
            "equipment": fine.issue.booking.equipment.name,
            "student": fine.issue.booking.user.name,
            "amount": float(fine.amount),
        }
        for fine in unpaid_fines[:5]
    ]
    unpaid_total = sum((fine.amount for fine in unpaid_fines), Decimal("0"))

    issued_equipment_ids = {
        equipment_id
        for (equipment_id,) in (
            db.session.query(Booking.equipment_id)
            .join(Issue, Issue.booking_id == Booking.id)
            .filter(Issue.returned_at.is_(None))
            .all()
        )
    }
    equipment_status = [
        {
            "id": item.id,
            "name": item.name,
            "status": (
                "Under maintenance"
                if item.maintenance or not item.active
                else "Issued"
                if item.id in issued_equipment_ids
                else "Available"
            ),
            "maintenance": item.maintenance,
            "active": item.active,
        }
        for item in equipment
    ]

    return {
        "data": {
            "pending_requests": pending,
            "schedule": [booking.to_dict() for booking in schedule],
            "needs_attention": {
                "overdue": overdue_rows,
                "due_today": due_today_rows,
                "unpaid_fines": unpaid_rows,
            },
            "equipment_status": equipment_status,
            "usage": usage,
            "stats": {
                "pending": Booking.query.filter_by(status="pending").count(),
                "bookings_today": bookings_today,
                "most_used": most_used,
                "overdue": len(overdue),
                "issued": len(open_issues),
                "unpaid_fines_total": float(unpaid_total),
                "unpaid_fines_count": len(unpaid_fines),
            },
        }
    }