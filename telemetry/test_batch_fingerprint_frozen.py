"""The fingerprint of a GPS batch must not change between server versions.

A phone repeats a batch whose ACK it lost, possibly after the server was updated. The
receipt holds the old fingerprint: a different one is answered with 409 and the phone keeps
the batch for ever. Every declared field is part of the fingerprint, an unset one too, so
a new optional field changes it for batches of apps that never send that field.

If this test fails, do not just write the new values here: first make sure that a batch
stored before the change still gets its stored fingerprint.
"""

import os

import pytest

os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost:5432/test")

from durable_routes import _batch_payload_fingerprint  # noqa: E402
from schemas import BatchPacket, GpsPacket  # noqa: E402

PACKET_FIELDS = {
    "device_id",
    "user_id",
    "lat",
    "lon",
    "altitude_m",
    "speed_ms",
    "accuracy_m",
    "activity_id",
    "timestamp",
    "seq",
    "idempotency_key",
    "segment_break",
}
BATCH_FIELDS = {"packets", "client_batch_id", "point_count", "max_seq", "activity_id"}

# Only what a packet must have, and every field the app can send.
BARE = {"device_id": "phone-1", "user_id": 7, "activity_id": 42, "lat": 52.1, "lon": 21.0}
BARE |= {"timestamp": 1_700_000_001.5, "seq": 1}
FULL = BARE | {
    "altitude_m": 110.5,
    "speed_ms": 6.25,
    "accuracy_m": 4.0,
    "idempotency_key": "42:1",
    "segment_break": True,
}


def test_the_field_lists_are_frozen():
    assert set(GpsPacket.model_fields) == PACKET_FIELDS
    assert set(BatchPacket.model_fields) == BATCH_FIELDS


@pytest.mark.parametrize(
    ("packet", "expected"),
    [
        (BARE, "62b5955796dbbcd26d235c012ee53546c1b990f0bd86027da020cf4c9e73cdb0"),
        (FULL, "ec9201e062800fff4603de2bae9bf3605a4f9c3146542d9c6ea46ddebf208089"),
    ],
    ids=["bare", "full"],
)
def test_a_stored_batch_keeps_its_fingerprint(packet, expected):
    batch = BatchPacket(packets=[GpsPacket(**packet)], client_batch_id="batch-1")

    fingerprint = _batch_payload_fingerprint(
        batch, activity_id=42, user_id=7, point_count=1, max_seq=1
    )

    assert fingerprint == expected
