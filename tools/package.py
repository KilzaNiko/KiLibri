"""Build an allowlisted, deterministic release from reviewed source files."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
out = root / "dist"
out.mkdir(exist_ok=True)
dest = out / "kilibri-0.1.0-alpha.1.zip"
paths = ["SKILL.md", "scripts/install.ps1", "scripts/install.sh", "scripts/doctor.mjs",
         "scripts/tools.tsv", "scripts/benchmark.py"]
paths.extend("references/" + p.name for p in (root / "kilibri/references").glob("*.md"))
with ZipFile(dest, "w") as archive:
    for name in sorted(paths + ["LICENSE"]):
        source = root / "LICENSE" if name == "LICENSE" else root / "kilibri" / name
        if source.is_symlink() or not source.resolve().is_relative_to(root):
            raise ValueError(name)
        entry = ZipInfo("kilibri/" + name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, source.read_bytes().replace(b"\r\n", b"\n"), ZIP_DEFLATED)
with ZipFile(dest) as archive:
    if archive.testzip() is not None or "kilibri/SKILL.md" not in archive.namelist():
        raise ValueError("Archive verification failed")
digest = sha256(dest.read_bytes()).hexdigest()
(out / "SHA256SUMS").write_text(f"{digest}  {dest.name}\n", encoding="ascii", newline="\n")
print(digest, dest.name)
