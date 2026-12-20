"""The message of a refused request: one language, correct number forms."""

import pytest
from rest_framework.exceptions import NotFound, Throttled
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from core.exception_handler import limit_message, localized_exception_handler


@pytest.mark.parametrize(
    ("wait", "pl", "en"),
    [
        (0, "za 1 sekundę", "in 1 second"),
        (1, "za 1 sekundę", "in 1 second"),
        (2, "za 2 sekundy", "in 2 seconds"),
        (4, "za 4 sekundy", "in 4 seconds"),
        (5, "za 5 sekund", "in 5 seconds"),
        (12, "za 12 sekund", "in 12 seconds"),
        (14, "za 14 sekund", "in 14 seconds"),
        (21, "za 21 sekund", "in 21 seconds"),
        (22, "za 22 sekundy", "in 22 seconds"),
        (30, "za 30 sekund", "in 30 seconds"),
        (60, "za 1 minutę", "in 1 minute"),
        (61, "za 2 minuty", "in 2 minutes"),
        (3600, "za 60 minut", "in 60 minutes"),
        (None, "później", "later"),
    ],
)
def test_number_forms(wait, pl, en):
    assert limit_message(wait, "pl") == f"Za dużo prób. Spróbuj ponownie {pl}."
    assert limit_message(wait, "en") == f"Too many attempts. Try again {en}."


def answer(exc, language=None):
    headers = {"HTTP_ACCEPT_LANGUAGE": language} if language else {}
    request = Request(APIRequestFactory().get("/", **headers))
    return localized_exception_handler(exc, {"request": request})


@pytest.mark.parametrize(
    ("language", "start"),
    [
        (None, "Za dużo prób."),
        ("pl", "Za dużo prób."),
        ("pl-PL,pl;q=0.9,en;q=0.8", "Za dużo prób."),
        ("en", "Too many attempts."),
        ("en-US,en;q=0.9,pl;q=0.8", "Too many attempts."),
        ("de-DE,de", "Too many attempts."),
    ],
)
def test_the_language_asked_for_and_polish_without_one(language, start):
    refused = answer(Throttled(30), language)
    assert refused.status_code == 429
    assert refused["Retry-After"] == "30"
    assert refused.data["detail"].startswith(start)


def test_other_errors_stay_as_they_were():
    assert answer(NotFound("no such ride"), "en").data == {"detail": "no such ride"}
    assert localized_exception_handler(ValueError("x"), {"request": None}) is None
