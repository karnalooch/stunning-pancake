"""Refresh token rotation that survives a lost response (#460).

SimpleJWT blacklists the presented refresh token and answers with a new one. If
that answer never reaches the phone, the only token it has is refused and the
session ends. Here the *same* answer is given again when the immediately previous
token is presented once more within JWT_REFRESH_REUSE_GRACE_SECONDS.

No extra table and no stored token: the successor's ``jti`` is an HMAC of the
previous ``jti``, so a presented token P leads to at most one successor S, also
for parallel requests, and the pair can be rebuilt from P's signed claims and
S's dates. The existence of S is what tells a rotated token from a revoked one.

A repeated P is answered only while S exists and is not blacklisted: once S was
used, or revoked, P is refused. Account deactivation and the change of the password
are checked first, always.
"""

from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer as BaseRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import datetime_from_epoch, datetime_to_epoch

from users.token_revocation import PREVIEW_CLAIM, refuse_revoked


def _derived_jti(purpose: str, jti: str) -> str:
    return salted_hmac(f"users.jwt_refresh.{purpose}", jti, algorithm="sha256").hexdigest()


class PresentedRefreshToken(RefreshToken):
    """Signature, expiry and type are verified; rotate() decides on the blacklist."""

    def check_blacklist(self) -> None:
        pass


def rotate(token: PresentedRefreshToken) -> dict[str, str]:
    """Answer with the one successor of ``token``, or raise TokenError."""
    jti_claim = api_settings.JTI_CLAIM
    successor_jti = _derived_jti("refresh", token[jti_claim])

    with transaction.atomic():
        # The unique blacklist row decides which of several parallel requests rotates.
        blacklisted, first_use = token.blacklist()
        if first_use:
            # The encoded token is deliberately not stored.
            successor, _created = OutstandingToken.objects.get_or_create(
                jti=successor_jti,
                defaults={
                    "user_id": blacklisted.token.user_id,
                    "token": "",
                    "created_at": token.current_time,
                    "expires_at": datetime_from_epoch(
                        datetime_to_epoch(token.current_time + token.lifetime)
                    ),
                },
            )
        else:
            successor = _repeatable_successor(blacklisted, successor_jti)

    # Everything below depends only on the presented token and the stored row,
    # so a repeated request gets the very same pair, not another valid one.
    token.current_time = successor.created_at
    token[jti_claim] = successor.jti
    token["exp"] = datetime_to_epoch(successor.expires_at)
    token.set_iat(at_time=successor.created_at)
    access = token.access_token
    access.set_iat(at_time=successor.created_at)
    access[jti_claim] = _derived_jti("access", successor.jti)
    return {"access": str(access), "refresh": str(token)}


def _repeatable_successor(blacklisted: BlacklistedToken, successor_jti: str) -> OutstandingToken:
    grace = timedelta(seconds=settings.JWT_REFRESH_REUSE_GRACE_SECONDS)
    if grace and timezone.now() - blacklisted.blacklisted_at <= grace:
        successor = OutstandingToken.objects.filter(
            jti=successor_jti, blacklistedtoken__isnull=True
        ).first()
        if successor is not None:
            return successor
    raise TokenError(_("Token is blacklisted"))


class TokenRefreshSerializer(BaseRefreshSerializer):
    # Keeps the library's name: it is also the OpenAPI component name.

    def validate(self, attrs):
        token = PresentedRefreshToken(attrs["refresh"])
        # None once the account was deleted: refused below like a disabled one.
        user = (
            get_user_model()
            .objects.filter(**{api_settings.USER_ID_FIELD: token[api_settings.USER_ID_CLAIM]})
            .first()
        )
        if not api_settings.USER_AUTHENTICATION_RULE(user):
            raise AuthenticationFailed(
                self.error_messages["no_active_account"], "no_active_account"
            )
        if token.get(PREVIEW_CLAIM):
            raise TokenError(_("The preview of an account cannot be renewed."))
        refuse_revoked(user, token)
        return rotate(token)
