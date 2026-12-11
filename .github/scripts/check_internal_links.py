#!/usr/bin/env python3
"""Fail if any active HTML page has a broken internal link, asset, or anchor.

Scans .html/.htm files under the repo root (excluding workout/legacy/) for
local href/src references and verifies that every target file and #fragment
anchor exists.
Run from the repo root: python3 .github/scripts/check_internal_links.py
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

EXTERNAL = re.compile(r"^\s*(?:[a-z][a-z0-9+.-]*:|//)", re.I)
SKIP_DIRS = {".git", ".claude", "node_modules"}
SKIP_PREFIXES = (Path("workout/legacy"),)
HREF_TAGS = {"a", "link"}
SRC_TAGS = {"script", "img", "source", "audio", "video", "iframe"}


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.refs = []  # (line, tag, attr, url)

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        line = self.getpos()[0]
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "a" and a.get("name"):
            self.ids.add(a["name"])
        if tag in HREF_TAGS and "href" in a:
            self.refs.append((line, tag, "href", a["href"].strip()))
        if tag in SRC_TAGS and "src" in a:
            self.refs.append((line, tag, "src", a["src"].strip()))


def is_skipped(rel):
    if SKIP_DIRS.intersection(rel.parts):
        return True
    return any(rel == p or p in rel.parents for p in SKIP_PREFIXES)


def parse_file(path):
    p = PageParser()
    p.feed(path.read_text(encoding="utf-8", errors="replace"))
    return p


def resolve_target(root, source_file, raw_path):
    if not raw_path:
        return source_file
    decoded = unquote(raw_path)
    if decoded.startswith("/"):
        candidate = (root / decoded.lstrip("/")).resolve()
    else:
        candidate = (source_file.parent / decoded).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    if candidate.is_dir():
        return candidate / "index.html"
    return candidate


def main(root):
    active_pages = []
    parsed = {}
    for path in sorted(root.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in {".html", ".htm"}:
            continue
        rel = path.relative_to(root)
        if is_skipped(rel):
            continue
        active_pages.append(path)
        parsed[path.resolve()] = parse_file(path)

    problems = []
    checked = 0
    for page in active_pages:
        rel = page.relative_to(root)
        for line, tag, attr, url in parsed[page.resolve()].refs:
            if not url or EXTERNAL.match(url):
                continue
            checked += 1
            parts = urlsplit(url)
            target = resolve_target(root, page, parts.path)
            if target is None or not target.is_file():
                problems.append((rel, line, f'broken internal {attr}="{url}" (target missing)'))
                continue
            if parts.fragment:
                if target.suffix.lower() in {".html", ".htm"}:
                    resolved_target = target.resolve()
                    if resolved_target not in parsed:
                        parsed[resolved_target] = parse_file(resolved_target)
                    if parts.fragment not in parsed[resolved_target].ids:
                        problems.append(
                            (rel, line, f'broken anchor {attr}="{url}" (#{parts.fragment} not found in {target.relative_to(root)})')
                        )

    for rel, line, what in problems:
        print(f"{rel}:{line}: {what}")
    if problems:
        print(f"\n{len(problems)} broken internal link(s)/anchor(s) found across {len(active_pages)} page(s).")
        return 1
    print(f"Checked {checked} internal link(s) across {len(active_pages)} page(s): all OK.")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()))
