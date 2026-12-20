"""Password reset tokens, valid for 30 minutes and once, in whichever server process.

They live in Redis next to the request limits, under a digest, so a copy of Redis gives
no token. While Redis is unavailable a token is kept in the memory of the process that
made it and works only there.
"""

import hashlib
import logging
import secrets

from django.core.cache import caches
from redis.exceptions import RedisError

from core.email_service import EmailService

logger = logging.getLogger(__name__)

VALID_FOR = 30 * 60


def _key(token: str) -> str:
    return f"password_reset:{hashlib.sha256(token.encode()).hexdigest()}"


def new_token(user_id) -> str:
    token = secrets.token_urlsafe(32)
    try:
        caches["limits"].set(_key(token), user_id, VALID_FOR)
    except (RedisError, OSError) as exc:
        logger.error("password_reset.redis_unavailable err=%s", type(exc).__name__)
        caches["limits_fallback"].set(_key(token), user_id, VALID_FOR)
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


def user_id_of(token: str):
    """The account of a token that still works, or None."""
    return _first_answer("get", token)


def use_up(token: str) -> bool:
    """End the token; False when another request has just used it."""
    return bool(_first_answer("delete", token))


def send_reset(user_id, email: str, username: str) -> None:
    EmailService.send_password_reset(email, username, new_token(user_id))
