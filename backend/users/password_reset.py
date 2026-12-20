"""Password reset tokens, valid for 30 minutes and once, in whichever server process.

A token works only for the password and the e-mail address it was asked for: a new one,
however it was set, ends the links sent before.

They live in Redis next to the request limits, under a digest, so a copy of Redis gives
no token. While Redis is unavailable a token is kept in the memory of the process that
made it and works only there.
"""

import hashlib
import logging
import secrets

from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.utils.crypto import salted_hmac
from redis.exceptions import RedisError

from core.email_service import EmailService
from core.throttling import PasswordResetLimit

logger = logging.getLogger(__name__)

VALID_FOR = 30 * 60


def _key(token: str) -> str:
    return f"password_reset:{hashlib.sha256(token.encode()).hexdigest()}"


def _state(user) -> str:
    return salted_hmac(__name__, f"{user.password}\n{user.email}", algorithm="sha256").hexdigest()


def new_token(user) -> str:
    token = secrets.token_urlsafe(32)
    asked_for = (user.pk, _state(user))
    try:
        caches["limits"].set(_key(token), asked_for, VALID_FOR)
    except (RedisError, OSError) as exc:
        logger.error("password_reset.redis_unavailable err=%s", type(exc).__name__)
        caches["limits_fallback"].set(_key(token), asked_for, VALID_FOR)
    return token


def _first_answer(method: str, token: str):
    """What the shared cache says, or else the memory of this process."""
    for name in ("limits", "limits_fallback"):
        try:
            answer = getattr(caches[name], method)(_key(token))
        except (RedisError, OSError) as exc:
            logger.error("password_reset.redis_unavailable err=%s", type(exc).__name__)
            continue
        if answer:
            return answer
    return None


def account_of(token: str):
    """The account of a token that still works, or None."""
    asked_for = _first_answer("get", token)
    if not isinstance(asked_for, (tuple, list)):
        return None
    user_id, state_then = asked_for
    user = get_user_model().objects.filter(pk=user_id).first()
    if user is None or _state(user) != state_then:
        return None
    return user


def use_up(token: str) -> bool:
    """End the token; False when another request has just used it."""
    return bool(_first_answer("delete", token))


def send_reset(user) -> None:
    if not PasswordResetLimit().allows(user):
        return
    EmailService.send_password_reset(user.email, user.username, new_token(user))
