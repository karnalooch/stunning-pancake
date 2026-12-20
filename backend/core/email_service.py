"""
SendGrid Email Integration — SPORT Platform
============================================
Constitution §19: Communication Channels

Handles:
- Password reset emails
- User invitation emails
- Notices of a changed account address
- Beta feedback confirmation
- System alerts to admins
"""

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from html import escape

import sendgrid
from sendgrid.helpers.mail import Email, HtmlContent, Mail, Subject, To

logger = logging.getLogger(__name__)

SENDGRID_API_KEY = os.getenv("SENDGRID_API_KEY", "")
FROM_EMAIL = os.getenv("FROM_EMAIL", "no-reply@4velo.app")
FROM_NAME = os.getenv("FROM_NAME", "4VELO Platform")


SEND_TIMEOUT_S = 10
# In this process: a reset token is never written to the task queue.
_background = ThreadPoolExecutor(max_workers=1, thread_name_prefix="email")


def send_in_background(send, *args) -> None:
    _background.submit(send, *args)


class EmailService:
    @staticmethod
    def send(to_email: str, subject: str, body_html: str) -> bool:
        """Sends a transactional email via SendGrid."""
        if not SENDGRID_API_KEY:
            logger.warning("SendGrid API key not configured; transactional email skipped")
            return False

        try:
            sg = sendgrid.SendGridAPIClient(api_key=SENDGRID_API_KEY)
            sg.client.timeout = SEND_TIMEOUT_S
            message = Mail(
                from_email=Email(FROM_EMAIL, FROM_NAME),
                to_emails=To(to_email),
                subject=Subject(subject),
                html_content=HtmlContent(body_html),
            )
            response = sg.send(message)
            logger.info("Transactional email sent status=%s", response.status_code)
            return response.status_code in (200, 201, 202)
        except Exception:
            logger.exception("SendGrid transactional email failed")
            return False

    @classmethod
    def send_password_reset(cls, to_email: str, username: str, reset_token: str) -> bool:
        subject = "4VELO Platform — Password Reset"
        body = f"""
        <div style="font-family: monospace; max-width: 600px; margin: 0 auto; padding: 20px; background: #0B1D33; color: #F5E6CC;">
            <h1 style="color: #D4A373; font-size: 24px;">4VELO PASSWORD RESET</h1>
            <p>Account: <strong>{escape(username)}</strong></p>
            <p>Your password reset token:</p>
            <div style="background: #2D2418; padding: 16px; border: 1px solid #D4A373; margin: 16px 0;">
                <code style="font-size: 18px; color: #D4A373;">{reset_token}</code>
            </div>
            <p style="font-size: 12px; color: #8B7355;">This token expires in 30 minutes. If you did not request this, ignore this email.</p>
            <hr style="border-color: #D4A373;">
            <p style="font-size: 10px; color: #8B7355;">4VELO Platform — AntiGravity Systems</p>
        </div>
        """
        return cls.send(to_email, subject, body)

    @classmethod
    def send_email_changed(cls, to_email: str, username: str) -> bool:
        """To the address the account had before; the new one is not named."""
        name = escape(username)
        body = f"""
        <div style="font-family: monospace; max-width: 600px; margin: 0 auto; padding: 20px; background: #0B1D33; color: #F5E6CC;">
            <p>Adres e-mail konta <strong>{name}</strong> w 4VELO został zmieniony. Ten adres nie jest już z nim połączony. Jeśli to pomyłka, napisz do administratora.</p>
            <hr style="border-color: #D4A373;">
            <p>The e-mail address of the 4VELO account <strong>{name}</strong> was changed. This address no longer belongs to it. If this is a mistake, contact an administrator.</p>
        </div>
        """
        return cls.send(to_email, "4VELO — zmiana adresu e-mail / e-mail address changed", body)

    @classmethod
    def send_invitation(
        cls, to_email: str, username: str, temp_password: str, tenant_name: str = ""
    ) -> bool:
        subject = f"4VELO Platform — Invitation{f' to {tenant_name}' if tenant_name else ''}"
        username, tenant_name = escape(username), escape(tenant_name)
        body = f"""
        <div style="font-family: monospace; max-width: 600px; margin: 0 auto; padding: 20px; background: #0B1D33; color: #F5E6CC;">
            <h1 style="color: #D4A373; font-size: 24px;">YOU HAVE BEEN RECRUITED</h1>
            <p>Welcome to the 4VELO Platform{f" — {tenant_name}" if tenant_name else ""}.</p>
            <p>Your login credentials:</p>
            <div style="background: #2D2418; padding: 16px; border: 1px solid #D4A373; margin: 16px 0;">
                <p style="margin: 4px 0;"><strong>Username:</strong> <code style="color: #D4A373;">{username}</code></p>
                <p style="margin: 4px 0;"><strong>Password:</strong> <code style="color: #D4A373;">{temp_password}</code></p>
            </div>
            <p style="font-size: 12px; color: #8B7355;">Please change your password after first login.</p>
            <hr style="border-color: #D4A373;">
            <p style="font-size: 10px; color: #8B7355;">4VELO Platform — AntiGravity Systems</p>
        </div>
        """
        return cls.send(to_email, subject, body)

    @classmethod
    def send_beta_acknowledgment(cls, to_email: str, category: str) -> bool:
        subject = "4VELO — Beta Feedback Received"
        body = f"""
        <div style="font-family: monospace; max-width: 600px; margin: 0 auto; padding: 20px; background: #0B1D33; color: #F5E6CC;">
            <h1 style="color: #D4A373;">FEEDBACK RECEIVED</h1>
            <p>Thank you for your {category} report. Our team will review it during the beta period.</p>
            <p style="font-size: 12px; color: #8B7355;">Reference: Beta v0.2 RC Testing</p>
            <hr style="border-color: #D4A373;">
            <p style="font-size: 10px; color: #8B7355;">4VELO Platform — AntiGravity Systems</p>
        </div>
        """
        return cls.send(to_email, subject, body)
