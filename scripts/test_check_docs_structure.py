from pathlib import Path

from check_docs_structure import (
    duplicate_adr_ids,
    superseded_authority_pointers,
    unexpected_top_level_markdown,
)


def test_duplicate_adr_ids_detects_collision(tmp_path: Path) -> None:
    (tmp_path / "012-first.md").write_text("# one", encoding="utf-8")
    (tmp_path / "012-second.md").write_text("# two", encoding="utf-8")
    (tmp_path / "013-third.md").write_text("# three", encoding="utf-8")

    assert duplicate_adr_ids(tmp_path) == {
        "012": ["012-first.md", "012-second.md"]
    }


def test_duplicate_adr_ids_ignores_index(tmp_path: Path) -> None:
    (tmp_path / "README.md").write_text("# index", encoding="utf-8")
    (tmp_path / "016-mobile-performance-budgets.md").write_text("# adr", encoding="utf-8")

    assert duplicate_adr_ids(tmp_path) == {}


def test_unexpected_top_level_markdown_rejects_new_sprawl(tmp_path: Path) -> None:
    (tmp_path / "README.md").write_text("# docs", encoding="utf-8")
    (tmp_path / "RANDOM_NEW_PLAN.md").write_text("# nope", encoding="utf-8")

    assert unexpected_top_level_markdown(tmp_path) == ["RANDOM_NEW_PLAN.md"]


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def test_pointer_to_superseded_authority_is_found_in_both_languages(tmp_path: Path) -> None:
    design = tmp_path / "docs" / "design"
    _write(design / "OLD.md", "# Old\n\n> **SUPERSEDED (2026-09-28):** see new\n")
    _write(design / "OLDER.md", "# Older\n\n| **Status** | **SUPERSEDED / HISTORICAL** |\n")
    _write(design / "en.md", "> Current visual authority is `docs/design/OLD.md` + baseline.\n")
    _write(tmp_path / "docs" / "pl" / "pl.md", "> Aktualnym źródłem prawdy jest [stary](../design/OLDER.md).\n")

    assert superseded_authority_pointers(tmp_path) == [
        ("docs/design/en.md", "docs/design/OLD.md"),
        ("docs/pl/pl.md", "docs/design/OLDER.md"),
    ]


def test_pointer_to_current_authority_and_archive_are_accepted(tmp_path: Path) -> None:
    design = tmp_path / "docs" / "design"
    _write(design / "NEW.md", "# New\n\nThis supersedes OLD.md and is normative.\n")
    _write(design / "OLD.md", "> **SUPERSEDED:** history\n")
    _write(design / "a.md", "> Current UI authority (since 2026-09-28) is `docs/design/NEW.md`; `OLD.md` is history.\n")
    _write(tmp_path / "docs" / "archive" / "b.md", "> Current visual authority is `docs/design/OLD.md`.\n")

    assert superseded_authority_pointers(tmp_path) == []
