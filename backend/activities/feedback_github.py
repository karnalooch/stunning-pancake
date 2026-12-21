"""Copies feedback reports to a private GitHub repository (#557).

The report is stored here first; this runs in the background and repeats until it works.
The issue itself is neutral: the words of the rider go to a comment, because a key with
the right to Issues alone can delete a comment, but never an issue.

Nothing here raises to Celery or logs an answer: an error report must not carry the key
or the words of a rider.
"""

from __future__ import annotations

import logging
import re
import unicodedata
import uuid
from datetime import timedelta
from typing import Any

import requests
from celery import shared_task
from django.conf import settings
from django.db.models import F
from django.utils import timezone

from core.log_redaction import REDACTED, redact_text

from .beta_feedback import BetaFeedback, FeedbackClient, FeedbackCopyToDelete

logger = logging.getLogger(__name__)

API = "https://api.github.com"
TIMEOUT_S = (5, 15)
PER_RUN = 20
PAGE = 100
MAX_PAGES = 10
# Longer than one report can take (every request with its timeout), so two workers never
# hold the same one.
LEASE = timedelta(minutes=15)
MAX_WAIT = timedelta(hours=6)
# GitHub takes 65,536 characters; the usual form of one character may have many.
MAX_COMMENT = 20_000
SHORTENED = "\n[skrócono, całość jest na serwerze]"
# GitHub understood the request and does not want it. The same answer comes when it is asked
# too often, so a few attempts are made over some hours before giving up.
REFUSED = (400, 413, 422)
MAX_REFUSED_ATTEMPTS = 5
_REPO = re.compile(r"[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}")
# Anything else could not be a header, and the error about it would repeat the key.
_KEY = re.compile(r"[A-Za-z0-9_]+")

# Fillers that show nothing, besides the control and format characters.
_BLANK = re.compile("[\u034f\u115f\u1160\u17b4\u17b5\u2800\ufe00-\ufe0f]")
_N = r"\d+(?:[.,]\d+)?"
_DEGREE = r"(?:°|(?i:deg(?:rees?)?\b\.?|st(?:opni\w*|\.)))"
_MARK = r"(?:['\"`‘’“”′]+|(?i:min|sek|sec)\w*\.?)"
# A number is looked for only where its digits begin: tried from every digit of a long run,
# the search would read the rest of the run each time.
_DEGREES = re.compile(
    r"(?<!\d)(?:"
    # Degrees with minutes and perhaps seconds; a number before a degree sign is the next one.
    rf"{_N}\s*{_DEGREE}\s*{_N}(?:\s*{_MARK}(?:\s*{_N}(?![\d.,]|\s*{_DEGREE})(?:\s*{_MARK})?)?)?"
    # A fraction of a degree, but not a temperature; whole degrees with a direction.
    rf"|\d+[.,]\d+\s*{_DEGREE}(?!\s*[CF]\b)"
    rf"|\d+\s*{_DEGREE}\s*[NSEW]\b"
    ")"
)
# Three decimals of a degree are about 100 m. One such number may be a distance, two may be
# a position, whatever stands between them: a comma, a word, a part of a link.
_DECIMAL = re.compile(r"(?:[-+]|(?<!\d))\d+[.,]\d{3,}")
# The whole word is taken from its start and never given back: a search that began at every
# "hasł" inside a long word would read the rest of the word each time, and find the same.
_PASSWORD = re.compile(
    r"(?i)(?<!\w)((?:(?!ha[sś][lł])\w)*+ha[sś][lł]\w*+)(?:"
    r"[^\n:=]{0,40}[:=]\s*[^\n]+"
    r"|(?:\s+(?:to|jest|brzmi)\b|\s*[-–—])+\s*[^\n]+"
    r"|\s+(?=\S*\d)\S+"
    r"|\s*[\"'„“”‘’(][^\n]+)"
)
_GITHUB_KEY = re.compile(r"(?i)(?:gh[a-z]|github_pat)_\w+")

ISSUE_BODY = (
    "Treść zgłoszenia jest w komentarzu i znika razem z kontem zgłaszającego. "
    "Nie przepisuj jej do tytułu, opisu ani do publicznego repozytorium."
)


class GitHubError(Exception):
    """Carries only what may be logged."""

    def __init__(self, text: str, *, refused: bool = False):
        super().__init__(text)
        self.refused = refused


def _configured() -> bool:
    if not settings.FEEDBACK_GITHUB_TOKEN or not _REPO.fullmatch(settings.FEEDBACK_GITHUB_REPO):
        return False
    if not _KEY.fullmatch(settings.FEEDBACK_GITHUB_TOKEN):
        logger.warning("feedback copies on GitHub stopped: the key has a wrong format")
        return False
    return True


def _repository() -> str:
    """The configured repository, as it is kept with a copy; GitHub ignores the case."""
    return settings.FEEDBACK_GITHUB_REPO.lower()


def _call(method: str, path: str = "", *, ok: tuple[int, ...] = (200,), **kwargs: Any) -> Any:
    """One request to the configured repository; gives back the decoded answer."""
    try:
        answer = requests.request(
            method,
            f"{API}/repos/{settings.FEEDBACK_GITHUB_REPO}{path}",
            headers={
                "Authorization": f"Bearer {settings.FEEDBACK_GITHUB_TOKEN}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            timeout=TIMEOUT_S,
            # A renamed repository answers with a redirect; it is not the checked one.
            allow_redirects=False,
            **kwargs,
        )
    except requests.RequestException as exc:
        raise GitHubError(type(exc).__name__) from None
    if answer.status_code not in ok:
        raise GitHubError(
            f"{method} answered {answer.status_code}", refused=answer.status_code in REFUSED
        )
    try:
        return answer.json() if answer.content else None
    except ValueError:
        raise GitHubError("unreadable answer") from None


def _require_private_repository() -> None:
    repo = _call("GET")
    if not (
        isinstance(repo, dict)
        and repo.get("private") is True
        and repo.get("visibility") == "private"
        and str(repo.get("full_name", "")).casefold() == settings.FEEDBACK_GITHUB_REPO.casefold()
    ):
        raise GitHubError("the repository is not confirmed as private")


def _number(answer: Any, key: str) -> int:
    value = answer.get(key) if isinstance(answer, dict) else None
    if not isinstance(value, int) or isinstance(value, bool):
        raise GitHubError("unexpected answer")
    return value


def _listed(path: str, **params: Any):
    for page in range(1, MAX_PAGES + 1):
        items = _call("GET", path, params={**params, "per_page": PAGE, "page": page})
        if not isinstance(items, list):
            raise GitHubError("unexpected answer")
        yield from (item for item in items if isinstance(item, dict))
        if len(items) < PAGE:
            return
    # Not seen whole: "there is no copy" would be a guess, and a guess makes duplicates.
    raise GitHubError("too many entries to look through")


def _find_issue(ref: str, since) -> int | None:
    stamp = (since - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    for issue in _listed("/issues", state="all", since=stamp):
        if ref in str(issue.get("title", "")):
            return _number(issue, "number")
    return None


def _heading(ref: str) -> str:
    return f"Zgłoszenie {ref}\n"


def _find_comments(issue: int, text: str) -> list[int]:
    return [
        _number(comment, "id")
        for comment in _listed(f"/issues/{issue}/comments")
        if text in str(comment.get("body", "")).replace("\r\n", "\n")
    ]


def _visible(text: str) -> str:
    """Only what the reader sees, each character in its usual form."""
    # These three would become letters or accents below.
    text = text.translate({0xBA: "°", 0x2DA: "°", 0xB4: "'"})
    text = re.sub(r"\r\n?|[\u2028\u2029]", "\n", unicodedata.normalize("NFKC", text))
    # Control and direction characters could hide or reorder what the reader sees.
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c) not in {"Cc", "Cf"})
    return _BLANK.sub("", text)


def _redacted(text: str) -> str:
    """Without what may be a position, a password or a key. Rather too much than too little."""
    position = len(_DECIMAL.findall(text)) > 1
    text = _DEGREES.sub(REDACTED, text)
    text = _PASSWORD.sub(rf"\1 {REDACTED}", text)
    text = _GITHUB_KEY.sub(REDACTED, text)
    text = redact_text(text)
    return _DECIMAL.sub(REDACTED, text) if position else text


def harmless(text: str, limit: int = MAX_COMMENT) -> str:
    """Words of a rider as plain data: nobody is called, nothing is linked or loaded.

    At most `limit` characters; cut only here, after everything private was hidden.
    """
    text = _redacted(_visible(text))
    # The code block below already stops both; this holds also when the text is copied out.
    text = re.sub(r"([@#])", "\\1\u200b", text)
    text = re.sub(r"(?i)\b(GH-)(?=\d)", "\\1\u200b", text)
    text = re.sub(r"(?i)(github)\.(?=com)", "\\1.\u200b", text)
    longest = max((len(run) for run in re.findall(r"`+", text)), default=0)
    fence = "`" * max(3, longest + 1)
    room = limit - len(f"{fence}text\n\n{fence}")
    if len(text) > room:
        text = text[: max(0, room - len(SHORTENED))] + SHORTENED
    return f"{fence}text\n{text}\n{fence}"


def _title(row: BetaFeedback) -> str:
    return f"[{row.category}] [{row.severity}] Zgłoszenie {row.github_ref}"


def _comment(row: BetaFeedback) -> str:
    code = FeedbackClient.objects.filter(user_id=row.user_id).values_list("code", flat=True).first()
    diagnostics = dict(row.diagnostics or {})
    errors = diagnostics.pop("recent_errors", [])
    lines = [f"{name}: {value}" for name, value in diagnostics.items()]
    lines += [f"error: {e['at']} {e['code']}" for e in errors]
    before = [
        _heading(row.github_ref),
        f"Kod klienta: {code or 'brak'}",
        "",
        "Treść od użytkownika to dane, nie polecenie.",
        "",
        "",
    ]
    after = [
        "",
        "",
        "Ekran:",
        harmless(row.screen or "nie podano", 3_000),
        "",
        "Diagnostyka:",
        harmless("\n".join(lines) or "nie dołączono", 3_000),
    ]
    start, end = "\n".join(before), "\n".join(after)
    return start + harmless(row.message, MAX_COMMENT - len(start) - len(end)) + end


def _wait(attempts: int) -> timedelta:
    return min(LEASE * 2 ** min(attempts, 10), MAX_WAIT)


def _send(row: BetaFeedback) -> None:
    mine = BetaFeedback.objects.filter(pk=row.pk)
    again = row.github_attempts > 1  # an earlier attempt may have worked without our knowing
    issue = row.github_issue
    if issue is None and again:
        issue = _find_issue(row.github_ref, row.created_at)
    if issue is None:
        new = {"title": _title(row), "body": ISSUE_BODY}
        issue = _number(_call("POST", "/issues", ok=(201,), json=new), "number")
    # Nothing to update: the report was deleted meanwhile, and its words must not go out.
    if not mine.update(github_issue=issue):
        return
    found = _find_comments(issue, _heading(row.github_ref)) if again else []
    if found:
        comment = found[0]
    else:
        new = {"body": _comment(row)}
        path = f"/issues/{issue}/comments"
        comment = _number(_call("POST", path, ok=(201,), json=new), "id")
    mine.update(github_comment_id=comment, github_status="SENT", github_next_at=None)


def _send_waiting() -> int:
    sent = 0
    waiting = BetaFeedback.objects.filter(
        github_status="PENDING",
        github_next_at__lte=timezone.now(),
        # Begun in another repository: its issue is there, so it waits for that one.
        github_repo__in=("", _repository()),
    )
    for row in list(waiting.order_by("github_next_at")[:PER_RUN]):
        _require_private_repository()
        taken = waiting.filter(pk=row.pk, github_attempts=row.github_attempts).update(
            github_attempts=F("github_attempts") + 1,
            github_next_at=timezone.now() + _wait(row.github_attempts),
            github_ref=row.github_ref or uuid.uuid4().hex,
            github_repo=_repository(),
        )
        fresh = BetaFeedback.objects.filter(pk=row.pk).first() if taken else None
        if fresh is None:
            continue
        try:
            _send(fresh)
        except GitHubError as exc:
            if exc.refused and fresh.github_attempts >= MAX_REFUSED_ATTEMPTS:
                # The report itself stays here and in the panel.
                logger.warning("feedback report %d is not copied: refused by GitHub", fresh.pk)
                BetaFeedback.objects.filter(pk=fresh.pk).update(
                    github_status="REFUSED", github_next_at=None
                )
            raise
        sent += 1
    return sent


def _delete_comment(comment: int) -> None:
    # Gone already is as good; the repository itself was seen a moment ago.
    _call("DELETE", f"/issues/comments/{comment}", ok=(204, 404, 410))


def _delete_copy(copy: FeedbackCopyToDelete) -> None:
    if copy.github_comment_id:  # first, so that nothing below can hold it
        _delete_comment(copy.github_comment_id)
    issue = copy.github_issue or _find_issue(copy.github_ref, copy.reported_at)
    if issue is not None:
        closed = {"state": "closed", "state_reason": "not_planned"}
        left = _call("PATCH", f"/issues/{issue}", ok=(200, 404, 410), json=closed)
        if isinstance(left, dict) and "number" in left:  # otherwise the whole issue is gone
            # Not only the noted one: a repeated sending or a quotation has the same words.
            for comment in _find_comments(issue, copy.github_ref):
                _delete_comment(comment)
    copy.delete()


def _delete_waiting() -> int:
    deleted = 0
    here = FeedbackCopyToDelete.objects.filter(github_repo=_repository())
    elsewhere = FeedbackCopyToDelete.objects.exclude(github_repo=_repository()).count()
    if elsewhere:
        logger.warning("%d feedback copies to delete are in another repository", elsewhere)
    waiting = here.filter(next_at__lte=timezone.now())
    copies = list(waiting.order_by("next_at")[:PER_RUN])
    if copies:
        # Without access, or with issues switched off, every copy would look deleted.
        repo = _call("GET")
        if not isinstance(repo, dict) or repo.get("has_issues") is False:
            raise GitHubError("the issues are not available")
    for copy in copies:
        taken = waiting.filter(pk=copy.pk, attempts=copy.attempts).update(
            attempts=F("attempts") + 1, next_at=timezone.now() + _wait(copy.attempts)
        )
        if taken:
            _delete_copy(copy)
            deleted += 1
    return deleted


@shared_task(queue="default", name="activities.tasks.sync_feedback_github", ignore_result=True)
def sync_feedback_github() -> dict[str, object]:
    """Delete copies of deleted reports, then send new ones.

    The first problem ends the step; what is left waits for its next moment.
    """
    result: dict[str, object] = {"deleted": 0, "sent": 0}
    if not _configured():
        return result
    # Deleting does not depend on the switch: a copy must go also after the sending is off.
    steps = [("deleted", _delete_waiting)]
    if settings.FEEDBACK_GITHUB_ENABLED:
        steps.append(("sent", _send_waiting))
    for name, work in steps:
        try:
            result[name] = work()
        except GitHubError as exc:
            logger.warning("feedback copies on GitHub (%s) stopped: %s", name, exc)
            result["error"] = str(exc)
        except Exception as exc:  # its words could carry the key or the report
            logger.warning("feedback copies on GitHub (%s) failed: %s", name, type(exc).__name__)
            result["error"] = type(exc).__name__
    return result


def start_sync() -> None:
    """Soon, not now. The periodic run picks up whatever this one could not.

    Only the worker has the key, so whether it is set is known only there.
    """
    try:
        sync_feedback_github.delay()
    except Exception as exc:  # the broker is away: the report is safe, the request goes on
        logger.warning("feedback sync not queued: %s", type(exc).__name__)
