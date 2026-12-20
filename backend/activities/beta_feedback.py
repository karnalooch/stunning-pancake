import math
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models, transaction
from django.db.models.signals import pre_delete
from django.dispatch import receiver
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .feedback_diagnostics import clean_diagnostics
from .live_map_rbac import has_live_map_access

MESSAGE_MAX_LENGTH = 4000
REPORTS_PER_HOUR = 5
CLOSED_RETENTION_DAYS = 90
# Without the letters and digits that are easily mistaken for one another.
_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def new_client_code() -> str:
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(12))


class FeedbackClient(models.Model):
    """The random code that stands for a person in reports outside this server (#557).

    Only this row ties the code to an account, and it goes away with the account.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="feedback_client"
    )
    code = models.CharField(max_length=12, unique=True, default=new_client_code)

    class Meta:
        app_label = "activities"
        db_table = "beta_feedback_client"

    def __str__(self):
        return f"FeedbackClient #{self.pk}"


class BetaFeedback(models.Model):
    """Feedback sent from the app."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="beta_feedback",
    )
    category = models.CharField(
        max_length=30,
        choices=[
            ("BUG", "Bug Report"),
            ("FEATURE", "Feature Request"),
            ("UX", "UX / Design"),
            ("PERF", "Performance"),
            ("OTHER", "Other"),
        ],
        default="OTHER",
    )
    message = models.TextField()
    screen = models.CharField(
        max_length=100, blank=True, help_text="Which screen the feedback is about"
    )
    severity = models.IntegerField(
        default=3,
        choices=[(1, "Critical"), (2, "High"), (3, "Medium"), (4, "Low"), (5, "Cosmetic")],
    )
    resolved = models.BooleanField(default=False)
    admin_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    # Made by the app, so that a repeated sending does not create a second report.
    report_id = models.UUIDField(null=True, blank=True)
    # `db_default` here and below: an older server can still write to the new table.
    diagnostics = models.JSONField(default=dict, db_default={}, blank=True)
    # Empty: not meant for GitHub, e.g. received while the forwarding was off.
    github_status = models.CharField(
        max_length=10,
        blank=True,
        default="",
        db_default="",
        choices=[
            ("PENDING", "Waits for sending"),
            ("SENT", "Sent"),
            ("REFUSED", "Refused by GitHub"),
        ],
    )
    # Random name of the report on GitHub; says nothing about the account.
    github_ref = models.CharField(max_length=32, blank=True, default="", db_default="")
    # The repository the copy went to; the configured one may be another by now.
    github_repo = models.CharField(max_length=140, blank=True, default="", db_default="")
    github_attempts = models.PositiveIntegerField(default=0, db_default=0)
    # Nobody else takes the report before this moment.
    github_next_at = models.DateTimeField(null=True, blank=True)
    github_issue = models.PositiveBigIntegerField(null=True, blank=True)
    github_comment_id = models.PositiveBigIntegerField(null=True, blank=True)

    class Meta:
        app_label = "activities"
        db_table = "beta_feedback"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("user", "report_id"),
                name="beta_feedback_user_report_id_unique",
            ),
        ]

    def __str__(self):
        return f"BetaFeedback #{self.id} — {self.user.username} — {self.category}"


class FeedbackCopyToDelete(models.Model):
    """A copy on GitHub whose report is gone here. Knows nothing about the account."""

    github_ref = models.CharField(max_length=32)
    github_repo = models.CharField(max_length=140, blank=True, default="", db_default="")
    github_issue = models.PositiveBigIntegerField(null=True)
    github_comment_id = models.PositiveBigIntegerField(null=True)
    reported_at = models.DateTimeField()
    attempts = models.PositiveIntegerField(default=0)
    next_at = models.DateTimeField()

    class Meta:
        app_label = "activities"
        db_table = "beta_feedback_copy_to_delete"

    def __str__(self):
        return f"FeedbackCopyToDelete #{self.pk}"


def _start_github_sync() -> None:
    from .feedback_github import start_sync

    start_sync()


@receiver(pre_delete, sender=BetaFeedback)
def remember_github_copy(sender, instance, **kwargs) -> None:
    """Whoever deletes a report (account, retention, admin): its copy must go too."""
    del sender, kwargs
    # Locked and read again: the sender may have taken the report a moment ago.
    row = BetaFeedback.objects.select_for_update().filter(pk=instance.pk).first()
    if row is None or not row.github_ref:
        return
    now = timezone.now()
    FeedbackCopyToDelete.objects.create(
        github_ref=row.github_ref,
        github_repo=row.github_repo,
        github_issue=row.github_issue,
        github_comment_id=row.github_comment_id,
        reported_at=row.created_at,
        # A sending that has begun may still add the copy; wait until it has surely ended.
        next_at=max(now, row.github_next_at or now),
    )
    transaction.on_commit(_start_github_sync)


def purge_closed_feedback(*, now=None) -> int:
    """Reports are kept for 90 days after they were closed."""
    cutoff = (now or timezone.now()) - timedelta(days=CLOSED_RETENTION_DAYS)
    rows = BetaFeedback.objects.filter(resolved=True, resolved_at__lte=cutoff)
    return rows.delete()[1].get("activities.BetaFeedback", 0)


def feedback_for_export(user) -> list[dict[str, object]]:
    """The reports of one person, for the export of their data."""
    return [
        {
            "id": f.id,
            "category": f.category,
            "message": f.message,
            "screen": f.screen,
            "severity": f.severity,
            "diagnostics": f.diagnostics,
            "resolved": f.resolved,
            "created_at": f.created_at.isoformat(),
            "resolved_at": f.resolved_at.isoformat() if f.resolved_at else None,
        }
        for f in BetaFeedback.objects.filter(user=user).order_by("created_at")
    ]


class BetaFeedbackInput(serializers.Serializer):
    message = serializers.CharField(max_length=MESSAGE_MAX_LENGTH)
    category = serializers.ChoiceField(
        choices=BetaFeedback._meta.get_field("category").choices, default="OTHER"
    )
    severity = serializers.ChoiceField(
        choices=BetaFeedback._meta.get_field("severity").choices, default=3
    )
    screen = serializers.CharField(max_length=100, allow_blank=True, default="")
    report_id = serializers.UUIDField(allow_null=True, default=None)


class BetaFeedbackCreateView(APIView):
    """Any authenticated user can submit beta feedback."""

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request):
        given = BetaFeedbackInput(data=request.data)
        if not given.is_valid():
            return Response(
                {"error": "Invalid feedback.", "fields": given.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        fields = given.validated_data
        diagnostics, refused = clean_diagnostics(request.data.get("diagnostics"), request.user)

        client, _ = FeedbackClient.objects.get_or_create(user=request.user)
        with transaction.atomic():
            # One report of a person at a time: the limit and the repetition are exact.
            FeedbackClient.objects.select_for_update().get(pk=client.pk)
            own = BetaFeedback.objects.filter(user=request.user)
            request_id = fields["report_id"]
            known = own.filter(report_id=request_id).first() if request_id else None
            if known is not None:
                return self._received(known, [], status.HTTP_200_OK)

            now = timezone.now()
            hour = timedelta(hours=1)
            recent = own.filter(created_at__gt=now - hour).order_by("-created_at")
            recent = list(recent.values_list("created_at", flat=True)[:REPORTS_PER_HOUR])
            if len(recent) == REPORTS_PER_HOUR:
                wait = max(1, math.ceil((recent[-1] + hour - now).total_seconds()))
                return Response(
                    {"error": "Too many reports. Try again later.", "retry_after": wait},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                    headers={"Retry-After": str(wait)},
                )

            forward = settings.FEEDBACK_GITHUB_ENABLED
            feedback = BetaFeedback.objects.create(
                user=request.user,
                diagnostics=diagnostics,
                github_status="PENDING" if forward else "",
                github_next_at=now if forward else None,
                **fields,
            )
            if forward:
                transaction.on_commit(_start_github_sync)
        return self._received(feedback, refused, status.HTTP_201_CREATED)

    @staticmethod
    def _received(feedback, refused, code):
        return Response(
            {
                "id": feedback.id,
                "report_id": feedback.report_id,
                "status": "received",
                "message": "Thank you for your feedback!",
                "diagnostics_refused": refused,
            },
            status=code,
        )


class BetaFeedbackListView(generics.ListAPIView):
    """Admin view to list all beta feedback entries."""

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        if not has_live_map_access(request.user):
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)

        qs = BetaFeedback.objects.select_related("user").order_by("-created_at")
        role = getattr(request.user, "role", None)
        tenant_id = getattr(request.user, "tenant_id", None)
        if role in ("TENANT_ADMIN", "TENANT_MODERATOR") and tenant_id:
            qs = qs.filter(user__tenant_id=tenant_id)
        qs = qs[:50]
        data = []
        for f in qs:
            data.append(
                {
                    "id": f.id,
                    "username": f.user.username,
                    "category": f.category,
                    "message": f.message,
                    "screen": f.screen,
                    "severity": f.severity,
                    "resolved": f.resolved,
                    "admin_notes": f.admin_notes,
                    "diagnostics": f.diagnostics,
                    "created_at": f.created_at.isoformat(),
                }
            )
        return Response(data)


class BetaFeedbackResolveView(APIView):
    """Admin marks feedback as resolved."""

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request, feedback_id):
        if not has_live_map_access(request.user):
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)

        try:
            feedback = BetaFeedback.objects.select_related("user").get(pk=feedback_id)
            role = getattr(request.user, "role", None)
            tenant_id = getattr(request.user, "tenant_id", None)
            if role in ("TENANT_ADMIN", "TENANT_MODERATOR") and tenant_id:
                if feedback.user.tenant_id != tenant_id:
                    return Response({"error": "Forbidden"}, status=status.HTTP_403_FORBIDDEN)
            feedback.resolved = True
            feedback.admin_notes = request.data.get("admin_notes", feedback.admin_notes)
            feedback.resolved_at = feedback.resolved_at or timezone.now()
            # Only these: the sending to GitHub may be changing the rest of the row.
            feedback.save(update_fields=["resolved", "resolved_at", "admin_notes"])
            return Response({"id": feedback.id, "resolved": True})
        except BetaFeedback.DoesNotExist:
            return Response({"error": "Feedback not found"}, status=status.HTTP_404_NOT_FOUND)
