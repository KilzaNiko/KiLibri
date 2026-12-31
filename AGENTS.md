# KiLibri contributors

Respect the user's scope and project conventions. For large searches or repetitive work, use [KiLibri](kilibri/SKILL.md) on demand. Prefer focused available tools, cap concurrent work and verify with concise evidence. Never install tools implicitly.

Keep activation dependency-free. Update the shared catalog and both installers together. Run `python -B -m unittest discover -s tests` and `node --test tests/doctor.test.mjs tests/install.test.mjs` for integration changes. Never commit credentials or raw private logs.
