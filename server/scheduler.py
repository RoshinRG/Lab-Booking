from datetime import datetime

from apscheduler.schedulers.blocking import BlockingScheduler

from index import create_app
from migrate import migrate_schema
from utils.notifications import LOCAL_TZ, deliver_pending_emails, queue_due_reminders


def run():
    app = create_app()
    with app.app_context():
        changes = migrate_schema()
    if changes:
        app.logger.info("Applied schema migration: %s", ", ".join(changes))

    scheduler = BlockingScheduler(timezone=LOCAL_TZ)

    def in_app_context(job):
        with app.app_context():
            job()

    scheduler.add_job(
        lambda: in_app_context(queue_due_reminders),
        "interval",
        seconds=60,
        id="queue-due-reminders",
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(LOCAL_TZ),
    )
    scheduler.add_job(
        lambda: in_app_context(deliver_pending_emails),
        "interval",
        seconds=30,
        id="deliver-email-outbox",
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(LOCAL_TZ),
    )
    app.logger.info("Email reminder scheduler started in Asia/Kolkata.")
    scheduler.start()


if __name__ == "__main__":
    run()
