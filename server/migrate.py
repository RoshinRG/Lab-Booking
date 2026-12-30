from datetime import datetime

from sqlalchemy import inspect, text

from config.database import db


def migrate_schema():
    db.create_all()
    dialect = db.engine.dialect.name
    inspector = inspect(db.engine)
    booking_columns = {column["name"] for column in inspector.get_columns("bookings")}
    equipment_columns = {column["name"] for column in inspector.get_columns("equipment")}
    issue_columns = {column["name"] for column in inspector.get_columns("issues")}
    user_columns = {column["name"] for column in inspector.get_columns("users")}
    changes = []

    student_details = {
        "department": "VARCHAR(120)",
        "year": "VARCHAR(4)",
    }
    if dialect not in ("mysql", "sqlite") and any(
        column not in user_columns for column in student_details
    ):
        raise RuntimeError(f"Student profile migration does not support the {dialect} database dialect")
    for column, column_type in student_details.items():
        if column not in user_columns:
            db.session.execute(text(
                f"ALTER TABLE users ADD COLUMN {column} {column_type}"
            ))
            changes.append(f"users.{column}")

    if "purpose" not in booking_columns:
        if dialect not in ("mysql", "sqlite"):
            raise RuntimeError(f"Catalog migration does not support the {dialect} database dialect")
        db.session.execute(text(
            "ALTER TABLE bookings ADD COLUMN purpose VARCHAR(500) NOT NULL DEFAULT ''"
        ))
        changes.append("bookings.purpose")

    equipment_details = {
        "photo_url": "VARCHAR(500)",
        "specifications": "TEXT",
        "safety_rules": "TEXT",
        "location": "VARCHAR(120)",
    }
    if dialect not in ("mysql", "sqlite") and any(
        column not in equipment_columns for column in equipment_details
    ):
        raise RuntimeError(f"Catalog migration does not support the {dialect} database dialect")
    for column, column_type in equipment_details.items():
        if column not in equipment_columns:
            db.session.execute(text(
                f"ALTER TABLE equipment ADD COLUMN {column} {column_type}"
            ))
            changes.append(f"equipment.{column}")

    if "created_at" not in booking_columns:
        if dialect == "mysql":
            statement = "ALTER TABLE bookings ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP"
        elif dialect == "sqlite":
            stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            statement = f"ALTER TABLE bookings ADD COLUMN created_at DATETIME NOT NULL DEFAULT '{stamp}'"
        else:
            raise RuntimeError(f"Dashboard migration does not support the {dialect} database dialect")
        db.session.execute(text(statement))
        changes.append("bookings.created_at")

    if "maintenance" not in equipment_columns:
        if dialect == "mysql":
            statement = "ALTER TABLE equipment ADD COLUMN maintenance BOOLEAN NOT NULL DEFAULT FALSE"
        elif dialect == "sqlite":
            statement = "ALTER TABLE equipment ADD COLUMN maintenance BOOLEAN NOT NULL DEFAULT 0"
        else:
            raise RuntimeError(f"Dashboard migration does not support the {dialect} database dialect")
        db.session.execute(text(statement))
        changes.append("equipment.maintenance")

    if "return_condition" not in issue_columns:
        if dialect == "mysql":
            statement = "ALTER TABLE issues ADD COLUMN return_condition VARCHAR(20) NOT NULL DEFAULT 'ok'"
        elif dialect == "sqlite":
            statement = "ALTER TABLE issues ADD COLUMN return_condition VARCHAR(20) NOT NULL DEFAULT 'ok'"
        else:
            raise RuntimeError(f"Dashboard migration does not support the {dialect} database dialect")
        db.session.execute(text(statement))
        changes.append("issues.return_condition")

    db.session.commit()
    return changes


if __name__ == "__main__":
    from index import create_app

    app = create_app()
    with app.app_context():
        changes = migrate_schema()
    if changes:
        print(f"Applied schema migration: {', '.join(changes)}")
    else:
        print("Database schema is up to date.")
