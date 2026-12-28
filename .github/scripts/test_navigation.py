"""Check the static keyboard paths before JS enhances the portfolio pages."""

from html.parser import HTMLParser
from pathlib import Path
import unittest

from check_internal_links import is_skipped


class Navigation(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


class NavigationTest(unittest.TestCase):
    def test_landmarks_and_controls(self):
        pages = [p for p in Path(".").rglob("index.html") if not is_skipped(p)]
        self.assertIn(Path("workout/index.html"), pages)
        for page in pages:
            with self.subTest(page=page):
                tags = Navigation(page.read_text(encoding="utf-8")).tags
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
                    if tag == "dialog":
                        self.assertTrue(attrs.get("aria-labelledby") or attrs.get("aria-label"))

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
