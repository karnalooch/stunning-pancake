"""When a token issued earlier stops working, the same for access and refresh tokens.

* The password was changed, reset or set by an administrator: the token carries a digest
  of the password hash it was issued with (``CHECK_REVOKE_TOKEN`` of SimpleJWT).
* The account was disabled (``User.tokens_revoked_at``), also when it is enabled again.

The preview of an account (``preview_token``) belongs to two people. It ends with either
event for either of them, and when the viewer is no longer a global owner. It cannot be
renewed.

A telemetry token is checked by another service, which does not know the account. It is
issued only for a working access token and lives five minutes.
"""

from django.contrib.auth import get_user_model
from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.exceptions import AuthenticationFailed
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.utils import get_md5_hash_password

PREVIEW_CLAIM = "impersonated"
VIEWER_ID_CLAIM = "impersonator_id"
VIEWER_REVOKE_CLAIM = "impersonator_hash_password"


def preview_token(viewer, user) -> AccessToken:
    """An access token with which ``viewer`` sees the account of ``user``."""
    token = AccessToken.for_user(user)
    token[PREVIEW_CLAIM] = True
    token[VIEWER_ID_CLAIM] = viewer.pk
    token[VIEWER_REVOKE_CLAIM] = get_md5_hash_password(viewer.password)
    return token


def refuse_revoked(user, token) -> None:
    """Raise ``AuthenticationFailed`` (401) when ``token`` was issued before either event."""
    _refuse_ended(user, token, api_settings.REVOKE_TOKEN_CLAIM)
    if not token.get(PREVIEW_CLAIM):
        return
    viewer = get_user_model().objects.filter(pk=token.get(VIEWER_ID_CLAIM)).first()
    if viewer is None or not viewer.is_active or viewer.role != "GLOBAL_OWNER":
        raise AuthenticationFailed(_("The session has ended."), code="session_ended")
    _refuse_ended(viewer, token, VIEWER_REVOKE_CLAIM)


def _refuse_ended(user, token, password_claim) -> None:
    if token.get(password_claim) != get_md5_hash_password(user.password):
        raise AuthenticationFailed(_("The password has been changed."), code="password_changed")
    revoked_at = user.tokens_revoked_at
    # ``iat`` has whole seconds, so a token of the same second counts as earlier.
    if revoked_at is not None and token.get("iat", 0) <= int(revoked_at.timestamp()):
        raise AuthenticationFailed(_("The session has ended."), code="session_ended")
