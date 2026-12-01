"""Documents (plan 88): pure rules. A document's **main subject** (a character, a location, an item) and its
**citations** (`@[Name](id)` in a text page's Markdown: characters, locations, other documents) are kept as system
relationships (services/relationships.py `set_subject`, `sync_citations`), read by whoever sees the document.

A document's owners write it (its title, icon, pages, subject), share it and delete it, whatever the Saga template's
rules: players write their own documents. See docs/concepts/rulesets.md ("Documents").
"""
import re
from typing import Any

SUBJECT_KINDS = ("character", "location", "item")
CITABLE_KINDS = ("character", "location", "document")
# A citation in Markdown: @[the name as written](the resource's id)
CITATION = re.compile(r"@\[([^\]\n]{1,200})\]\((\d{1,10})\)")
MAX_CITATIONS = 500


def citations(pages: Any) -> list[int]:
    """The resources a document's text pages cite, in order of first citation (no repeats)."""
    out: list[int] = []
    for page in pages if isinstance(pages, list) else []:
        if not isinstance(page, dict) or page.get("kind") != "text":
            continue
        for match in CITATION.finditer(str(page.get("text") or "")):
            rid = int(match.group(2))
            if rid not in out:
                out.append(rid)
            if len(out) >= MAX_CITATIONS:
                return out
    return out
