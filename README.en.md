<p align="right"><a href="README.md">Español</a> &nbsp; / &nbsp; <strong>English</strong></p>

<a href="kilibri/SKILL.md">
  <img src="assets/branding/header.svg" width="100%" alt="KiLibri — Lightweight by nature. Fast by design.">
</a>

<div align="center">

**High-performance, lightweight workflows for AI agents.**

[Get started](#get-started)　·　[See an example](#a-real-example)　·　[Choose your agent](docs/integrations/README.md)　·　[Measurements](#measurements)

</div>

---

KiLibri helps agents decide **what to read, what to run and when to stop**. To locate a setting, search for its key and uses first. To process thousands of rows, compute the answer locally and return just the evidence needed to verify it.

| At activation | On demand | Background |
| :--- | :--- | :--- |
| [2 188 bytes](kilibri/SKILL.md) of instructions | [9 guides](kilibri/references/) and 2 utilities | No resident services |

## Get started

Choose [your agent’s directory](docs/integrations/README.md). These examples preview a Codex installation from the repository or extracted ZIP root.

**Windows** · PowerShell 5.1+

```powershell
.\kilibri\scripts\install.ps1 -Target .agents/skills -DryRun
```

**Linux · macOS · WSL** · Bash

```bash
bash kilibri/scripts/install.sh --target .agents/skills --dry-run
```

Check the path and repeat without `-DryRun` or `--dry-run`. Open a fresh session and ask your agent to use KiLibri.

> [!TIP]
> The **minimal** profile works without Node, Python or Bun. You can also copy the entire `kilibri/` directory manually. The installer only manages copies it creates.

[Profiles, updates and removal →](docs/install.md)

## A real example

> Use KiLibri to find multimedia tools without an apt package. Return the IDs and supporting evidence.

The agent can answer with a single query against the [catalog](kilibri/scripts/tools.tsv#L16).

```bash
awk -F '\t' '$2 == "multimedia" && $7 == "-" {print NR, $1, $7}' kilibri/scripts/tools.tsv
```

```text
16 magick -
```

**Result**　`magick` · Column 7 contains `-` on line 16. [See the regression test](tests/test_skill.py).

<details>
<summary><strong>How the agent chooses its next step</strong></summary>

1. **Scope** · Identify the expected result and risks.
2. **Select** · Use available tools and respect the project stack.
3. **Run** · Batch related queries and cap concurrent work.
4. **Verify** · Check the answer against the source and test edge cases.
5. **Report** · Cite evidence and identify open questions.

</details>

## Optional tools

| | Purpose | Requires |
| :--- | :--- | :--- |
| [Doctor](docs/doctor.md) | Check available tools and estimate safe concurrency. | Node.js 22+ |
| [Bench](benchmarks/README.md) | Compare local methods and verify equivalent results. | Python 3.10+ |

```sh
node kilibri/scripts/doctor.mjs --profile minimal --json
node kilibri/scripts/doctor.mjs --tools rg,fd --select search
python -B kilibri/scripts/benchmark.py --quick --json
```

Doctor defaults to **Balanced** and exits with code 1 if a selected tool is missing. It never installs packages.

## Measurements

**Should you read 64 files in parallel?** On this machine, sequential reads finished sooner.

| Python reads | Median per run |
| :--- | ---: |
| Sequential | **4.892 ms** |
| Four threads including pool setup | 7.723 ms |

Windows 11 x64 · 9 batches of 5 full reads. The [agent pilot](benchmarks/agent-pilot.md) showed no evidence of accuracy gains or token savings.

[Raw results](benchmarks/results/windows-x64.json)　·　[Reproduce the benchmark](benchmarks/README.md)

<details>
<summary><strong>Compatibility and distribution · 0.1.0-alpha.1</strong></summary>

[CI](.github/workflows/check.yml) covers Windows, Ubuntu and macOS. Local tests ran on Windows 11 x64 with PowerShell 5.1 and Git Bash. Windows 10, WSL, ARM64, Bun, automatic client discovery and live package installs need further validation.

To build the ZIP and its SHA-256 checksum in `dist/`, run `python tools/package.py`.

</details>

---

<div align="center">

[Agent Skills](https://agentskills.io/specification)　·　[Architecture](docs/research.md)　·　[Contribute](CONTRIBUTING.md)　·　[Security](SECURITY.md)　·　[Changelog](CHANGELOG.md)　·　[MIT](LICENSE)

</div>
