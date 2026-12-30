import os
import smtplib
from email.message import EmailMessage


def mail_settings():
    sender = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    try:
        port = int(os.getenv("SMTP_PORT", "465"))
    except ValueError:
        return None
    if not sender or not password or not 1 <= port <= 65535:
        return None
    return {
        "host": os.getenv("SMTP_HOST", "smtp.gmail.com"),
        "port": port,
        "sender": sender,
        "password": password,
    }


def send_email(settings, recipient, subject, body):
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings["sender"]
    message["To"] = recipient
    message.set_content(body)
    with smtplib.SMTP_SSL(settings["host"], settings["port"], timeout=10) as smtp:
        smtp.login(settings["sender"], settings["password"])
        smtp.send_message(message)
