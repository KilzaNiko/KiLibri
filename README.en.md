<div align="center">

[Español](README.md)　·　**English**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/branding/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/branding/logo.svg">
  <img src="assets/branding/logo.png" width="144" height="144" alt="KiLibri">
</picture>

# KiLibri

### Lightweight by nature. Fast by design.

**High-performance, lightweight workflows for AI agents.**

`0.1.0-alpha.1`　·　[MIT](LICENSE)　·　[Agent Skills](https://agentskills.io/specification)　·　Zero daemons

[Install](#installation)　·　[Integrations](docs/integrations/README.md)　·　[Doctor](docs/doctor.md)　·　[Bench](benchmarks/README.md)

</div>

---

Where does a request limit come from? KiLibri guides an agent to find the definition, check which value wins and cite the evidence. The same routine scales to bulk edits and performance investigations.

> **The minimal skill only needs a Markdown reader.** The agent opens guides and runs utilities only when the task calls for them.

| 01 · Scope | 02 · Select | 03 · Run | 04 · Verify | 05 · Report |
| --- | --- | --- | --- | --- |
| Goal and risks | Available tools | Bounded batches | Focused test | Evidence and limits |

## Installation

From the checkout or extracted ZIP root, preview a Codex install. Review the destination and repeat without `-DryRun` or `--dry-run`.

**Windows · PowerShell**

```powershell
.\kilibri\scripts\install.ps1 -Target .agents/skills -DryRun
```

**Linux · macOS · WSL**

```bash
bash kilibri/scripts/install.sh --target .agents/skills --dry-run
```

The default profile is `minimal`. You can also copy the `kilibri/` folder to your agent’s skills directory. Manual copies remain unmanaged.

[Profiles, updates and removal](docs/install.md) · [Host paths and AGENTS.md snippet](docs/integrations/README.md)

## Try it

> Use KiLibri to find multimedia tools missing an apt package in kilibri/scripts/tools.tsv. Check the schema and return only IDs and evidence.

Answer verified by [tests/test_skill.py](tests/test_skill.py) → `magick`.

```sh
# Doctor · Node.js 22+
node kilibri/scripts/doctor.mjs --profile minimal --json
node kilibri/scripts/doctor.mjs --tools rg,fd --select search

# Bench · Python 3.10+
python -B kilibri/scripts/benchmark.py --quick --json
```

Doctor returns 1 if a selected tool is unavailable. It never installs packages. Balanced is the default mode.

## What we measured

Windows 11 x64 · 64 files · median per call across nine batches of five dataset reads.

| Method | ms |
| --- | ---: |
| Sequential Python | 4.892 |
| Python with four threads including pool setup | 7.723 |

Serial execution worked better for this small batch. The agent comparison demonstrated neither accuracy gains nor token savings.

[Raw data](benchmarks/results/windows-x64.json) · [Agent pilot](benchmarks/agent-pilot.md) · [Method](benchmarks/README.md)

<details>
<summary><b>Compatibility and alpha status</b></summary>

Locally tested on Windows 11 x64 with PowerShell 5.1 and Git Bash. CI targets Linux, macOS and Windows. Windows 10, WSL, ARM64, Bun and client auto-discovery need additional validation. Live package transactions are untested.

To build the ZIP and SHA-256 file from the repository run `python tools/package.py`. Files are written to `dist/`.

</details>

---

[SKILL.md](kilibri/SKILL.md) · [Architecture](docs/research.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)
