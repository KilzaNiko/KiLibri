import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "kilibri"


class SkillTests(unittest.TestCase):
    def test_metadata_and_progressive_disclosure(self):
        text = (ROOT / "SKILL.md").read_text(encoding="utf8")
        prefix, header, body = text.split("---\n", 2)
        self.assertEqual(prefix, "")
        fields = dict(line.split(": ", 1) for line in header.strip().splitlines())
        self.assertEqual(fields["name"], ROOT.name)
        self.assertRegex(fields["name"], r"^[a-z0-9]+(-[a-z0-9]+)*$")
        self.assertLessEqual(len(fields["name"]), 64)
        self.assertTrue(0 < len(fields["description"]) <= 1024)
        self.assertLess(len(body.encode()), 3000)
        refs = re.findall(r"\]\((references/[^)]+)\)", body)
        self.assertEqual(set(refs), {f"references/{p.name}" for p in (ROOT / "references").glob("*.md")})

    def test_catalog_and_agent_oracle(self):
        rows = [line.split("\t") for line in (ROOT / "scripts/tools.tsv").read_text().splitlines()]
        self.assertTrue(all(len(row) == 7 for row in rows))
        self.assertEqual(len(rows), len({r[0] for r in rows}))
        self.assertEqual(sum(r[1] == "developer" for r in rows), 8)
        self.assertEqual([r[0] for r in rows if r[1] == "multimedia" and r[-1] == "-"], ["magick"])
