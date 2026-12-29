"""Check the static keyboard paths before JS enhances the portfolio pages."""

from contextlib import redirect_stdout
from html.parser import HTMLParser
from io import StringIO
from tempfile import TemporaryDirectory
from pathlib import Path
import unittest

from check_internal_links import is_skipped, main as check_links
from check_no_remote_scripts import main as check_scripts


class Navigation(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = []
        self.headings = []
        self.in_main = False
        self.in_label = False
        self.controls = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag == "main":
            self.in_main = True
        if self.in_main and tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.headings.append(int(tag[1]))
        if tag == "label":
            self.in_label = True
        if tag in ("input", "textarea", "select") and attrs.get("type") != "hidden":
            self.controls.append((attrs, self.in_label))

    def handle_endtag(self, tag):
        if tag == "main":
            self.in_main = False
        if tag == "label":
            self.in_label = False


class NavigationTest(unittest.TestCase):
    def test_landmarks_and_controls(self):
        pages = [p for p in Path(".").rglob("index.html") if not is_skipped(p)]
        self.assertIn(Path("workout/index.html"), pages)
        for page in pages:
            with self.subTest(page=page):
                parsed = Navigation(page.read_text(encoding="utf-8"))
                tags = parsed.tags
                self.assertEqual(parsed.headings[:1], [1], "Main must start with its page heading")
                for prev, level in zip(parsed.headings, parsed.headings[1:]):
                    self.assertLessEqual(level, prev + 1, "Heading skips a level in main")
                labels = {a["for"] for tag, a in tags if tag == "label" and a.get("for")}
                for control, wrapped in parsed.controls:
                    self.assertTrue(wrapped or control.get("id") in labels or control.get("aria-label")
                                    or control.get("aria-labelledby"), f"Missing control label: {control}")
                ids = [a["id"] for _, a in tags if a.get("id")]
                self.assertEqual(len(ids), len(set(ids)), "References must resolve uniquely")
                main, = [a for tag, a in tags if tag == "main"]
                skip, = [a for tag, a in tags if tag == "a" and "skip-link" in a.get("class", "").split()]
                self.assertEqual(skip["href"], "#" + main["id"])
                self.assertEqual(main.get("tabindex"), "-1", "Skip target must receive keyboard focus")
                self.assertEqual(sum(tag == "h1" for tag, _ in tags), 1)
                for tag, attrs in tags:
                    for key in ("aria-labelledby", "aria-controls", "aria-describedby"):
                        for target in attrs.get(key, "").split():
                            self.assertIn(target, ids, f"{tag} has a broken {key}")
                    if tag == "img":
                        self.assertIn("alt", attrs, "Decorative images need an explicit empty alt")
                    if tag == "dialog":
                        self.assertTrue(attrs.get("aria-labelledby") or attrs.get("aria-label"))

    def test_scrollable_projection_is_a_named_keyboard_stop(self):
        tags = Navigation(Path("tools/freedom/index.html").read_text(encoding="utf-8")).tags
        region, = [a for tag, a in tags if "table-wrap" in a.get("class", "").split()]
        self.assertEqual(region.get("tabindex"), "0")
        self.assertEqual(region.get("role"), "region")
        self.assertIn(region["aria-labelledby"], [a["id"] for tag, a in tags if tag == "h2" and a.get("id")])

    def test_shared_origin_pages_restrict_scripts_and_connections(self):
        for page in Path(".").rglob("index.html"):
            if is_skipped(page):
                continue
            with self.subTest(page=page):
                tags = Navigation(page.read_text(encoding="utf-8")).tags
                policy, = [a["content"] for tag, a in tags if tag == "meta" and
                           a.get("http-equiv", "").lower() == "content-security-policy"]
                directives = {}
                for rule in policy.split(";"):
                    if rule.strip():
                        name, *values = rule.split()
                        directives.setdefault(name, set(values))
                allowed_connections = {"'self'"}
                allowed_scripts = {"'self'", "'unsafe-inline'"}
                if page == Path("side-trips/index.html"):
                    # Only the guide's opt-in public lookups may use these endpoints.
                    allowed_connections.update({"https://public.api.bsky.app", "https://mastodon.social",
                                                "https://www.youtube.com/oembed"})
                    allowed_scripts = {"'self'"}
                self.assertIn("'self'", directives["connect-src"])
                self.assertLessEqual(directives["connect-src"], allowed_connections)
                self.assertEqual(directives.get("object-src"), {"'none'"})
                self.assertIn("'self'", directives["script-src"])
                self.assertLessEqual(directives["script-src"], allowed_scripts)

    def test_release_checks_catch_broken_links_and_remote_code(self):
        with TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            (root / "index.html").write_text(
                '<a href="missing/">Missing</a><a href="#absent">Broken</a>'
                '<script src="https://cdn.example.test/remote.js"></script>', encoding="utf-8")
            output = StringIO()
            with redirect_stdout(output):
                self.assertEqual(check_links(root), 1)
                self.assertEqual(check_scripts(root), 1)
            for expected in ("target missing", "#absent not found", "remote script:"):
                self.assertIn(expected, output.getvalue())

    def test_workout_tab_targets(self):
        tags = Navigation(Path("workout/index.html").read_text(encoding="utf-8")).tags
        panel, = [a for _, a in tags if a.get("role") == "tabpanel"]
        self.assertEqual(panel.get("tabindex"), "0")
        tabs = [a for tag, a in tags if tag == "button" and a.get("role") == "tab"]
        self.assertEqual([tab["data-tab"] for tab in tabs], ["plan", "train", "insights", "data"])
        for tab in tabs:
            self.assertEqual(tab["aria-controls"], panel["id"])
            self.assertEqual(tab["id"], "tab-" + tab["data-tab"])


if __name__ == "__main__":
    unittest.main()
