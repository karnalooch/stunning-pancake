"""MFA setup and verification API (P2 Auth)."""

from __future__ import annotations

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from users.jwt_views import token_pair_for_user
from users.mfa import code_is_valid, generate_totp_secret, provisioning_uri
from users.mfa_policy import ADMIN_ROLES


def _claim(request, name) -> bool:
    return bool(request.auth.get(name)) if hasattr(request.auth, "get") else False


class NotImpersonating(BasePermission):
    """MFA belongs to the person; nobody changes or confirms it in their place."""

    message = "MFA cannot be changed while impersonating a user."

    def has_permission(self, request, view):
        return not _claim(request, "impersonated")


class FullSessionForWorkingMFA(BasePermission):
    """Once MFA works, only a session confirmed with it may replace it."""

    message = "Confirm this session with MFA first."

    def has_permission(self, request, view):
        return not request.user.mfa_enabled or _claim(request, "mfa_verified")


def _current_code_missing(request):
    """A 400 answer unless ``current_code`` fits the MFA that works now."""
    user = request.user
    code = str(request.data.get("current_code") or "").strip()
    if user.mfa_enabled and not code_is_valid(user, user.mfa_secret, code):
        return Response(
            {"error": "Current verification code is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def mfa_status_view(request):
    user = request.user
    return Response(
        {
            "mfa_enabled": bool(getattr(user, "mfa_enabled", False)),
            "required_for_role": user.role in ADMIN_ROLES,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, NotImpersonating, FullSessionForWorkingMFA])
def mfa_setup_view(request):
    """Generate a new TOTP secret (not enabled until verified).

    Replacing MFA that works needs ``current_code`` here and in ``mfa/enable/``.
    """
    if (refused := _current_code_missing(request)) is not None:
        return refused
    secret = generate_totp_secret()
    user = request.user
    user.mfa_secret_pending = secret
    user.save(update_fields=["mfa_secret_pending"])
    return Response(
        {
            "secret": secret,
            "provisioning_uri": provisioning_uri(secret, user.username),
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, NotImpersonating, FullSessionForWorkingMFA])
def mfa_enable_view(request):
    if (refused := _current_code_missing(request)) is not None:
        return refused
    code = str(request.data.get("code", "")).strip()
    user = request.user
    secret = getattr(user, "mfa_secret_pending", None) or getattr(user, "mfa_secret", None)
    if not secret or not code_is_valid(user, secret, code):
        return Response({"error": "Invalid verification code."}, status=status.HTTP_400_BAD_REQUEST)
    user.mfa_secret = secret
    user.mfa_enabled = True
    user.mfa_secret_pending = ""
    user.save(update_fields=["mfa_secret", "mfa_enabled", "mfa_secret_pending"])
    return Response({"mfa_enabled": True, **token_pair_for_user(user)})


@api_view(["POST"])
@permission_classes([IsAuthenticated, NotImpersonating])
def mfa_verify_session_view(request):
    user = request.user
    code = str(request.data.get("code", "")).strip()
    if not user.mfa_enabled or not code_is_valid(user, user.mfa_secret, code):
        return Response({"error": "Invalid verification code."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(token_pair_for_user(user))


@api_view(["POST"])
@permission_classes([IsAuthenticated, NotImpersonating])
def mfa_disable_view(request):
    user = request.user
    if getattr(user, "role", None) in ADMIN_ROLES:
        return Response(
            {"error": "MFA is mandatory for administrative roles."},
            status=status.HTTP_403_FORBIDDEN,
        )
    code = str(request.data.get("code", "")).strip()
    secret = getattr(user, "mfa_secret", None)
    if user.mfa_enabled and secret and not code_is_valid(user, secret, code):
        return Response({"error": "Invalid verification code."}, status=status.HTTP_400_BAD_REQUEST)
    user.mfa_enabled = False
    user.mfa_secret = ""
    user.mfa_secret_pending = ""
    user.save(update_fields=["mfa_enabled", "mfa_secret", "mfa_secret_pending"])
    return Response({"mfa_enabled": False})
