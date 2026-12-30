import smtplib
from datetime import datetime, timedelta, timezone

from flask import current_app

from config.database import db
from models.model import Booking, EmailOutbox, Issue
from utils.mailer import mail_settings, send_email

LOCAL_TZ = timezone(timedelta(hours=5, minutes=30), name="Asia/Kolkata")


def queue_email(event_key, recipient, subject, body):
    if not EmailOutbox.query.filter_by(event_key=event_key).first():
        db.session.add(EmailOutbox(
            event_key=event_key,
            recipient=recipient,
            subject=subject,
            body=body,
        ))


def queue_booking_status(booking):
    start = booking.start_time.strftime("%d %b %Y, %I:%M %p")
    end = booking.end_time.strftime("%d %b %Y, %I:%M %p")
    if booking.status == "approved":
        subject = f"Booking approved: {booking.equipment.name}"
        body = f"Hello {booking.user.name},\n\nYour booking for {booking.equipment.name} has been approved.\nSlot: {start} – {end}\n"
    else:
        subject = f"Booking update: {booking.equipment.name}"
        body = f"Hello {booking.user.name},\n\nYour booking for {booking.equipment.name} was rejected.\nReason: {booking.reason or 'Please contact lab staff.'}\nSlot: {start} – {end}\n"
    queue_email(
        f"booking-{booking.id}-{booking.status}",
        booking.user.email,
        subject,
        body,
    )


def queue_due_reminders(now=None):
    current = now or datetime.now(LOCAL_TZ)
    if current.tzinfo is None:
        current = current.replace(tzinfo=LOCAL_TZ)
    current = current.astimezone(LOCAL_TZ)
    now_naive = current.replace(tzinfo=None)
    reminder_minutes = current_app.config["DUE_REMINDER_MINUTES"]
    issues = (
        Issue.query.join(Booking)
        .filter(
            Issue.returned_at.is_(None),
            Booking.status == "approved",
            Booking.end_time > now_naive,
        )
        .all()
    )
    queued = 0
    for issue in issues:
        due = issue.booking.end_time.replace(tzinfo=LOCAL_TZ)
        issued = issue.issued_at.replace(tzinfo=LOCAL_TZ)
        reminder_at = due - timedelta(minutes=reminder_minutes)
        if issued > reminder_at:
            reminder_at = due.replace(hour=9, minute=0, second=0, microsecond=0)
        if reminder_at < issued or reminder_at >= due or not reminder_at <= current < due:
            continue
        event_key = f"due-reminder-issue-{issue.id}"
        if EmailOutbox.query.filter_by(event_key=event_key).first():
            continue
        booking = issue.booking
        due_label = due.strftime("%d %b %Y, %I:%M %p")
        queue_email(
            event_key,
            booking.user.email,
            f"Return reminder: {booking.equipment.name}",
            f"Hello {booking.user.name},\n\nPlease return {booking.equipment.name} by {due_label}.\n",
        )
        queued += 1
    if queued:
        db.session.commit()
    return queued


def deliver_pending_emails(limit=100):
    settings = mail_settings()
    if not settings:
        current_app.logger.error("Email delivery is unavailable; configure SMTP_USER, SMTP_PASSWORD, SMTP_HOST, and SMTP_PORT")
        return 0

    ids = [
        row.id for row in EmailOutbox.query.filter_by(status="pending")
        .order_by(EmailOutbox.id).limit(limit).all()
    ]
    sent = 0
    for mail_id in ids:
        claimed = EmailOutbox.query.filter_by(id=mail_id, status="pending").update(
            {"status": "sending", "attempts": EmailOutbox.attempts + 1},
            synchronize_session=False,
        )
        db.session.commit()
        if not claimed:
            continue
        db.session.expire_all()
        mail = db.session.get(EmailOutbox, mail_id)
        try:
            send_email(settings, mail.recipient, mail.subject, mail.body)
        except (OSError, smtplib.SMTPException) as error:
            mail.status = "failed"
            mail.error = str(error)[:1000]
            current_app.logger.exception("Notification email delivery failed for outbox item %s", mail_id)
        else:
            mail.status = "sent"
            mail.sent_at = datetime.now(LOCAL_TZ).replace(tzinfo=None)
            mail.error = None
            sent += 1
        db.session.commit()
    return sent
