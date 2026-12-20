"""When a token issued earlier stops working, the same for access and refresh tokens.

* The password was changed, reset or set by an administrator: the token carries a digest
  of the password hash it was issued with (``CHECK_REVOKE_TOKEN`` of SimpleJWT).
* The account was disabled (``User.tokens_revoked_at``), also when it is enabled again.

A telemetry token is checked by another service, which does not know the account. It is
issued only for a working access token and lives five minutes.
"""

from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.exceptions import AuthenticationFailed
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.utils import get_md5_hash_password


def refuse_revoked(user, token) -> None:
    """Raise ``AuthenticationFailed`` (401) when ``token`` was issued before either event."""
    if token.get(api_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
        raise AuthenticationFailed(_("The password has been changed."), code="password_changed")
    revoked_at = user.tokens_revoked_at
    # ``iat`` has whole seconds, so a token of the same second counts as earlier.
    if revoked_at is not None and token.get("iat", 0) <= int(revoked_at.timestamp()):
        raise AuthenticationFailed(_("The session has ended."), code="session_ended")
