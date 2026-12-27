"""Synthetic Android resources for the offline rehearsal and tests."""

import struct

NAME, VALUE = 0x01010003, 0x01010024

# --- The smallest files with the layout that aapt2 writes ---


def chunk(kind: int, header: bytes, body: bytes) -> bytes:
    return struct.pack("<HHI", kind, 8 + len(header), 8 + len(header) + len(body)) + header + body


def string_pool(texts: list[str], utf8: bool = False) -> bytes:
    offsets, data = [], b""
    for text in texts:
        offsets.append(len(data))
        if utf8:
            raw = text.encode()
            for size in (len(text), len(raw)):
                data += bytes([size >> 8 | 0x80, size & 0xFF] if size > 0x7F else [size])
            data += raw + b"\0"
        else:
            size = len(text)
            data += struct.pack("<HH", size >> 16 | 0x8000, size & 0xFFFF) if size > 0x7FFF else (
                struct.pack("<H", size)
            )  # fmt: skip
            data += text.encode("utf-16-le") + b"\0\0"
    data += b"\0" * (-len(data) % 4)
    head = struct.pack("<IIIII", len(texts), 0, 0x100 if utf8 else 0, 28 + 4 * len(texts), 0)
    return chunk(0x0001, head, struct.pack(f"<{len(texts)}I", *offsets) + data)


def manifest(
    entries, parents=("manifest", "application"), utf8=False, twice=False, package=None
) -> bytes:
    """`entries`: (name, value); int is a reference. `twice`: with a second, empty application.

    `package`: a text, or a list of (raw, typed) for attributes whose two forms differ.
    """
    pool = ["name", "value"]  # Their numbers are in the resource map, in this order.

    def text(value: str) -> int:
        if value not in pool:
            pool.append(value)
        return pool.index(value)

    def typed(value) -> tuple[int, int]:
        if isinstance(value, bool):
            return 0x12, 0xFFFFFFFF if value else 0
        if isinstance(value, int):
            return 0x01, value
        if isinstance(value, float):
            return 0x10, int(value)
        return 0x03, text(value)

    def start(tag: str, *attributes) -> bytes:
        body = struct.pack("<IIHHHHHH", 0xFFFFFFFF, text(tag), 20, 20, len(attributes), 0, 0, 0)
        for number, value in attributes:
            body += struct.pack("<IIIHBBI", 0, number, 0xFFFFFFFF, 8, 0, *typed(value))
        return chunk(0x0102, bytes(8), body)

    def end(tag: str) -> bytes:
        return chunk(0x0103, bytes(8), struct.pack("<II", 0xFFFFFFFF, text(tag)))

    def root(tag: str) -> bytes:  # <manifest package="...">: an attribute without a namespace
        if package is None:
            return start(tag)
        forms = [(package, package)] if isinstance(package, str) else package
        body = struct.pack("<IIHHHHHH", 0xFFFFFFFF, text(tag), 20, 20, len(forms), 0, 0, 0)
        for raw, value in forms:  # raw None: the attribute has no raw text
            kind, data = typed(value)
            raw = 0xFFFFFFFF if raw is None else text(raw)
            body += struct.pack("<IIIHBBI", 0xFFFFFFFF, text("package"), raw, 8, 0, kind, data)
        return chunk(0x0102, bytes(8), body)

    nodes = b"".join(start(tag) if i else root(tag) for i, tag in enumerate(parents))
    for name, value in entries:
        nodes += start("meta-data", (0, name), *([] if value is None else [(1, value)]))
        nodes += end("meta-data")
    for tag in reversed(parents):
        nodes += end(tag)
        if twice and tag == "application":
            nodes += start(tag) + end(tag)
    ids = chunk(0x0180, b"", struct.pack("<II", NAME, VALUE))
    return chunk(0x0003, b"", string_pool(pool, utf8) + ids + nodes)


def resources(*values: str, flags: int = 0) -> bytes:
    """string/2 of package 0x7f, type 0x0b, with one value for each configuration."""
    types = b""
    for number in range(len(values)):
        entry = struct.pack("<HHIHBBI", 8, 0, 0, 8, 0, 0x03, number)
        config = struct.pack("<I", 4)
        head = struct.pack("<BBHII", 0x0B, flags, 0, 3, 20 + len(config) + 12) + config
        types += chunk(0x0201, head, struct.pack("<III", 0xFFFFFFFF, 0xFFFFFFFF, 0) + entry)
    package = chunk(0x0200, struct.pack("<I", 0x7F) + bytes(276), string_pool(["x"]) + types)
    return chunk(0x0002, struct.pack("<I", 1), string_pool(list(values)) + package)
