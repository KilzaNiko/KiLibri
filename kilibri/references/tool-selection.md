# Select by total cost

Keep the project's pinned stack. Among equivalent methods use the available one with the lowest setup + compile + repeated startup and runtime cost within memory, security and maintenance limits. Prefer specialized compiled tools, especially Rust when suitable. Use OS facilities for small jobs. Consider Bun for short JS/TS tasks after checking API compatibility. Reuse Node or Python environments when libraries or deployment matter. Amortize a Rust, Go or C++ build over repeated heavy work before adding a binary.

| Need | Candidate | Trade-off or fallback |
| --- | --- | --- |
| Content or paths | ripgrep, fd (fdfind) | Git grep and ls-files cover tracked files. Check ignore semantics. |
| Syntax or text changes | ast-grep, sd | Grammar support varies. Preview replacements before writing. Use project refactoring tools for symbol resolution. |
| JSON, pipelines | jq, Nushell | Prefer streaming filters. PowerShell objects can cost more memory. |
| Analytics | DuckDB | Project only needed columns. Disable unneeded external access. Use SQLite for indexed point lookups and transactions. |
| Python | uv, Ruff | Respect virtualenv and lockfiles. Avoid implicit downloads. Ruff cannot replace a type checker. |
| JS/TS | Bun, Biome | Follow package manager and lint rules. Do not reformat unrelated code. |
| Tool versions | mise | Only trust reviewed config and hooks. Prefer pinned executables already present. |
| History | Git | Inspect scoped diffs. Preserve user changes and avoid global config edits. |
| Media | FFmpeg, ImageMagick | Bound resolution, duration, delegates and threads. Prefer stream copy when valid. |
| OCR | Tesseract | Check language packs and compare a sample against the original. |
| Archives | 7-Zip | List first. Reject escaping paths, links and excessive expansion. |
| Windows | PowerShell 7 | Use literal paths and structured cmdlets. Check encoding on 5.1. |

Do not confuse Linux sg with ast-grep. Check versions, expected features and architecture before use. Missing tools are a reason to reconsider the method before installing.
