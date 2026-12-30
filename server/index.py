import os

from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS

load_dotenv()

from config.database import db
import models.model  # noqa: F401  (registers the tables)
from routes import auth, bookings, equipment, fines, issues, profile, reports


def create_app(config=None):
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=os.getenv("SECRET_KEY"),
        SQLALCHEMY_DATABASE_URI=os.getenv("DATABASE", "sqlite:///lab_booking.db"),
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        DUE_REMINDER_MINUTES=os.getenv("DUE_REMINDER_MINUTES", "1440"),
    )
    if config:
        app.config.update(config)
    if not app.config.get("SECRET_KEY"):
        raise RuntimeError("Set SECRET_KEY in server/.env")
    try:
        app.config["DUE_REMINDER_MINUTES"] = int(app.config["DUE_REMINDER_MINUTES"])
    except (TypeError, ValueError) as exc:
        raise RuntimeError("DUE_REMINDER_MINUTES must be a positive integer") from exc
    if app.config["DUE_REMINDER_MINUTES"] < 1:
        raise RuntimeError("DUE_REMINDER_MINUTES must be a positive integer")

    allowed_origins = {"http://localhost:5173", "http://localhost:5174"}
    ui_origin = os.getenv("UI")
    if ui_origin:
        allowed_origins.add(ui_origin)
    CORS(app, origins=sorted(allowed_origins))
    db.init_app(app)

    app.register_blueprint(auth.bp, url_prefix="/api/auth")
    app.register_blueprint(equipment.bp, url_prefix="/api/equipment")
    app.register_blueprint(bookings.bp, url_prefix="/api/bookings")
    app.register_blueprint(issues.bp, url_prefix="/api/issues")
    app.register_blueprint(fines.bp, url_prefix="/api/fines")
    app.register_blueprint(reports.bp, url_prefix="/api/reports")
    app.register_blueprint(profile.bp, url_prefix="/api/profile")

    with app.app_context():
        db.create_all()
    return app


if __name__ == "__main__":
    create_app().run(debug=True, port=5000, use_reloader=False)