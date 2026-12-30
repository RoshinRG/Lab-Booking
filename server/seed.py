import os

from dotenv import load_dotenv

load_dotenv()

from index import create_app  # noqa: E402
from config.database import db  # noqa: E402
from models.model import Equipment, User  # noqa: E402
from migrate import migrate_schema  # noqa: E402

EQUIPMENT = [
    ("Desktop PC", "Computer / Programming Lab"),
    ("Laptop", "Computer / Programming Lab"),
    ("Server", "Computer / Programming Lab"),
    ("Projector", "Computer / Programming Lab"),
    ("Printer", "Computer / Programming Lab"),
    ("Scanner", "Computer / Programming Lab"),
    ("Network-Attached Storage", "Computer / Programming Lab"),
    ("UPS", "Computer / Programming Lab"),
    ("GPU Workstation", "AI & Data Science Lab"),
    ("NVIDIA Jetson Kit", "AI & Data Science Lab"),
    ("Google Coral Board", "AI & Data Science Lab"),
    ("Webcam", "AI & Data Science Lab"),
    ("Depth Camera", "AI & Data Science Lab"),
    ("VR Headset", "AI & Data Science Lab"),
    ("Router", "Networking Lab"),
    ("Managed Switch", "Networking Lab"),
    ("Firewall Appliance", "Networking Lab"),
    ("Wireless Access Point", "Networking Lab"),
    ("LAN Tester", "Networking Lab"),
    ("Crimping Tool", "Networking Lab"),
    ("Patch Panel", "Networking Lab"),
    ("Digital Storage Oscilloscope", "Electronics Lab"),
    ("Function Generator", "Electronics Lab"),
    ("Regulated Power Supply", "Electronics Lab"),
    ("Digital Multimeter", "Electronics Lab"),
    ("LCR Meter", "Electronics Lab"),
    ("Breadboard Trainer Kit", "Electronics Lab"),
    ("IC Tester", "Electronics Lab"),
    ("Spectrum Analyzer", "Electronics Lab"),
    ("Soldering Station", "Electronics Lab"),
    ("Arduino Kit", "Embedded / IoT Lab"),
    ("Raspberry Pi", "Embedded / IoT Lab"),
    ("ESP32 Kit", "Embedded / IoT Lab"),
    ("STM32 Board", "Embedded / IoT Lab"),
    ("8051 Trainer Kit", "Embedded / IoT Lab"),
    ("FPGA Board", "Embedded / IoT Lab"),
    ("Sensor Kit", "Embedded / IoT Lab"),
    ("Logic Analyzer", "Embedded / IoT Lab"),
    ("LoRa Module", "Embedded / IoT Lab"),
    ("DC Motor", "Electrical Lab"),
    ("Induction Motor", "Electrical Lab"),
    ("Transformer", "Electrical Lab"),
    ("Wattmeter", "Electrical Lab"),
    ("Ammeter", "Electrical Lab"),
    ("Voltmeter", "Electrical Lab"),
    ("Rheostat", "Electrical Lab"),
    ("Tachometer", "Electrical Lab"),
    ("Spectrometer", "Physics Lab"),
    ("Travelling Microscope", "Physics Lab"),
    ("Laser Source", "Physics Lab"),
    ("Optical Bench", "Physics Lab"),
    ("Vernier Caliper", "Physics Lab"),
    ("Screw Gauge", "Physics Lab"),
    ("Analytical Balance", "Chemistry Lab"),
    ("pH Meter", "Chemistry Lab"),
    ("Conductivity Meter", "Chemistry Lab"),
    ("Colorimeter", "Chemistry Lab"),
    ("UV-Vis Spectrophotometer", "Chemistry Lab"),
    ("Centrifuge", "Chemistry Lab"),
    ("Hot Plate Stirrer", "Chemistry Lab"),
    ("Fume Hood", "Chemistry Lab"),
    ("Lathe", "Mechanical / Workshop"),
    ("Milling Machine", "Mechanical / Workshop"),
    ("Drilling Machine", "Mechanical / Workshop"),
    ("Welding Set", "Mechanical / Workshop"),
    ("3D Printer", "Mechanical / Workshop"),
    ("CNC Machine", "Mechanical / Workshop"),
    ("Laser Cutter", "Mechanical / Workshop"),
    ("Robotic Arm", "Robotics / Drone Lab"),
    ("Line-Follower Kit", "Robotics / Drone Lab"),
    ("Drone", "Robotics / Drone Lab"),
    ("Servo Motor Kit", "Robotics / Drone Lab"),
]


def seed():
    staff_password = os.getenv("STAFF_PASSWORD")
    if not staff_password:
        raise RuntimeError("Set STAFF_PASSWORD in server/.env before seeding")

    app = create_app()
    with app.app_context():
        migrate_schema()
        if not User.query.filter_by(email="staff@lab.com").first():
            staff = User(name="Lab Staff", email="staff@lab.com", role="staff")
            staff.set_password(staff_password)
            db.session.add(staff)

        for name, category in EQUIPMENT:
            equipment = Equipment.query.filter_by(name=name).first()
            if equipment:
                equipment.category = category
            else:
                db.session.add(Equipment(name=name, category=category))

        db.session.commit()
        print("Seeded staff@lab.com and equipment inventory.")


if __name__ == "__main__":
    seed()