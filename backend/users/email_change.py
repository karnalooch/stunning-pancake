"""What happens after the e-mail address of an account has changed."""

from core.email_service import EmailService, send_in_background

from .serializers import UniqueIdentityMixin


def notify_old_address(user, old_email: str) -> None:
    """A short message to the address the account had before, whoever changed it."""
    if not old_email or old_email == user.email:
        return
    if old_email.lower().endswith(f"@{UniqueIdentityMixin.RESERVED_DOMAIN}"):
        return  # made by the server, nobody reads it
    send_in_background(EmailService.send_email_changed, old_email, user.username)
