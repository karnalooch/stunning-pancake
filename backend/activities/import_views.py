"""POST /api/activities/imports/ — a FIT or GPX file of the rider becomes a ride (#962).

Off unless ``RIDE_FILE_IMPORT_ENABLED``. The switch, the limit of attempts and the place of
the one running import are all asked before the request body is read. The file stays in
memory, never on disk, and an answer to a refused file is only a code.
"""

from __future__ import annotations

import logging
from io import BytesIO

from django.conf import settings
from django.core.files.uploadedfile import InMemoryUploadedFile
from django.core.files.uploadhandler import FileUploadHandler, SkipFile, StopUpload
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import permissions, serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from core.throttling import RideImportRateThrottle, UserRateThrottle

from .ride_file import MAX_FILE_BYTES, RideFileError
from .ride_import import import_ride, one_import_at_a_time
from .ride_sources import is_impersonated
from .serializers import ActivitySerializer

logger = logging.getLogger(__name__)

# The body is the file and the little a form adds to it.
MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024


class _InMemoryOnly(FileUploadHandler):
    """Takes the field ``file`` into memory; Django would put a large one on disk."""

    too_large = False

    def new_file(self, field_name, *args, **kwargs):
        if field_name != "file" or getattr(self, "buffer", None) is not None:
            raise SkipFile
        super().new_file(field_name, *args, **kwargs)
        self.buffer = BytesIO()

    def receive_data_chunk(self, raw_data, start):
        if self.buffer.tell() + len(raw_data) > MAX_FILE_BYTES:
            self.too_large = True
            raise StopUpload(connection_reset=False)
        self.buffer.write(raw_data)

    def file_complete(self, file_size):
        self.buffer.seek(0)
        return InMemoryUploadedFile(
            self.buffer, self.field_name, "ride", self.content_type, file_size, self.charset
        )


def _refused(code: str, status_code: int = status.HTTP_400_BAD_REQUEST) -> Response:
    return Response({"code": code}, status=status_code)


class _InPerson(permissions.BasePermission):
    """The file and the rides made of it are the rider's own, not a viewer's of the account."""

    message = "A ride cannot be imported while impersonating a user."

    def has_permission(self, request, view):
        return not is_impersonated(request)


class RideImportView(APIView):
    permission_classes = (permissions.IsAuthenticated, _InPerson)
    throttle_classes = (UserRateThrottle, RideImportRateThrottle)
    parser_classes = (MultiPartParser,)

    def initial(self, request, *args, **kwargs):
        # Before anything else: switched off, the address is not there.
        if not settings.RIDE_FILE_IMPORT_ENABLED:
            raise NotFound
        super().initial(request, *args, **kwargs)

    @extend_schema(
        request={
            "multipart/form-data": inline_serializer(
                "RideImportRequest",
                {
                    "file": serializers.FileField(),
                    "type": serializers.ChoiceField(["RUN", "BIKE", "WALK"], required=False),
                },
            )
        },
        responses={201: ActivitySerializer, 200: ActivitySerializer},
        description="Imports a ride from a FIT or GPX file. 200: this ride was imported before.",
    )
    def post(self, request):
        try:
            length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            length = 0
        if length > MAX_BODY_BYTES:
            return _refused("file_too_large")
        with one_import_at_a_time() as free:
            if not free:
                response = _refused("import_busy", status.HTTP_429_TOO_MANY_REQUESTS)
                response["Retry-After"] = "5"
                return response
            try:
                return self._import(request)
            except RideFileError as exc:
                return _refused(exc.code)
            except Exception as exc:
                # Only the kind of the error: an error report would carry the points.
                logger.error("ride_import.failed error_type=%s", type(exc).__name__)
                return _refused("import_failed", status.HTTP_503_SERVICE_UNAVAILABLE)

    def _import(self, request) -> Response:
        # Set before the body is read; the handlers of the settings would use the disk.
        memory = _InMemoryOnly(request._request)
        request._request.upload_handlers = [memory]
        upload = request.FILES.get("file")
        if memory.too_large:
            return _refused("file_too_large")
        if upload is None:
            return _refused("file_missing")
        activity, new = import_ride(request.user, upload.read(), request.data.get("type"))
        return Response(
            ActivitySerializer(activity).data,
            status=status.HTTP_201_CREATED if new else status.HTTP_200_OK,
        )
