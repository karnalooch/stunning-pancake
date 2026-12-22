"""The answer to a request refused by a limit, whole in the language of the client.

REST framework joins its text for 429 from parts, of which only some are translated.
"""

from django.utils.translation import get_language_from_request
from rest_framework.exceptions import Throttled
from rest_framework.views import exception_handler

# One, a few (2-4, 22-24…), many (5-21, 25-31…).
_SECONDS = {"pl": ("sekundę", "sekundy", "sekund"), "en": ("second", "seconds", "seconds")}
_MINUTES = {"pl": ("minutę", "minuty", "minut"), "en": ("minute", "minutes", "minutes")}


def _amount(number: int, forms) -> str:
    one, few, many = forms
    if number == 1:
        form = one
    elif number % 10 in (2, 3, 4) and number % 100 not in (12, 13, 14):
        form = few
    else:
        form = many
    return f"{number} {form}"


def limit_message(wait, language: str) -> str:
    """``wait`` in seconds; None when the time is not known."""
    if wait is None:
        time = None
    elif wait < 60:
        time = _amount(max(int(wait), 1), _SECONDS[language])
    else:
        time = _amount(-(-int(wait) // 60), _MINUTES[language])  # rounded up
    if language == "pl":
        return f"Za dużo prób. Spróbuj ponownie {f'za {time}' if time else 'później'}."
    return f"Too many attempts. Try again {f'in {time}' if time else 'later'}."


def asked_language(request) -> str:
    """Polish unless the client asks for another language; we have Polish and English."""
    return "pl" if get_language_from_request(request).split("-")[0] == "pl" else "en"


def localized_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None and isinstance(exc, Throttled):
        response.data = {"detail": limit_message(exc.wait, asked_language(context["request"]))}
    return response
