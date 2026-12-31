<a id="top"></a>

<p align="right"><a href="README.md">Español</a> &nbsp; / &nbsp; <strong>English</strong></p>

<div align="center">

<a href="kilibri/SKILL.md"><img src="assets/branding/header.svg" width="100%" alt="KiLibri — Lightweight by nature. Fast by design."></a>

<br><br>

<a href="CHANGELOG.md"><img src="assets/branding/version.svg" alt="Version 0.1.0-alpha.1"></a>
<a href="kilibri/SKILL.md"><img src="assets/branding/size.svg" alt="SKILL.md · 2 188 bytes"></a>
<a href=".github/workflows/check.yml"><img src="assets/branding/ci.svg" alt="CI · Windows, Ubuntu, macOS"></a>
<a href="LICENSE"><img src="assets/branding/license.svg" alt="License MIT"></a>

<p>
  <a href="#ki-install"><strong>Installation</strong></a> ·
  <a href="#ki-profiles"><strong>Profiles</strong></a> ·
  <a href="#ki-architecture"><strong>Architecture</strong></a> ·
  <a href="#ki-example"><strong>Example</strong></a> ·
  <a href="#ki-tools"><strong>Tools</strong></a> ·
  <a href="#ki-benchmarks"><strong>Measurements</strong></a> ·
  <a href="#ki-compatibility"><strong>Compatibility</strong></a>
</p>

</div>

---

**KiLibri is an [Agent Skill](https://agentskills.io/specification) for managing context and resource use.** The core runs on Markdown alone, with no resident services or required runtimes.

KiLibri helps agents decide **what to read, what to run and when to stop**. To locate a setting, search for its key and uses first. To process thousands of rows, compute the answer locally and return just the evidence needed to verify it.

---

<a id="ki-install"></a>

## Installation

| Method | What you need | First step |
| :--- | :--- | :--- |
| **Direct use** | Agent access to the checkout | Ask it to read [SKILL.md](kilibri/SKILL.md) and apply the instructions to a task. |
| **Managed install** | PowerShell 5.1+ or Bash | Preview the copy with the command for your platform. |
| **Portable ZIP** | Python 3.10+ to build | Run `python tools/package.py` to create the ZIP and `SHA256SUMS` in `dist/`. |

For **Codex**, preview the installation from the checkout or extracted ZIP root. For other agents, change the [target directory](docs/integrations/README.md).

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

<details>
<summary><strong>Which directory does my agent use?</strong></summary>

| Agent | Parent of `kilibri/` |
| :--- | :--- |
| Codex | `.agents/skills` |
| Claude Code | `.claude/skills` |
| OpenCode | `.opencode/skills` |
| Gemini CLI | `.gemini/skills` |
| Hermes Agent | `~/.hermes/skills` |
| Paseo · Orca | Use the underlying agent’s directory. |

These paths come from client documentation. Check [integration limits and manual activation](docs/integrations/README.md) before enabling the skill.

</details>

---

<a id="ki-profiles"></a>

## Profiles

Profiles decide which tools the installer checks. Package installation requires a separate opt-in.

| Profile | When to use it | Tools |
| :--- | :--- | :--- |
| **Minimal** | Start with the default setup | Skill only |
| **Recommended** | Search files, text and JSON | `rg` · `fd` · `jq` |
| **Developer** | Analyze and edit code | + Git, ast-grep, Bun, uv, Ruff, Biome, mise, sd |
| **Data** | Query local data | + DuckDB, SQLite, Nushell |
| **Multimedia** | Process video, images and scanned text | + FFmpeg, ImageMagick, Tesseract, 7-Zip |
| **Full** | Inspect the entire environment | The full [catalog](kilibri/scripts/tools.tsv) |
| **Custom** | Check specific tools | For example, `rg,git` |

A **+** means the profile also includes the Recommended tools. [Update or uninstall →](docs/install.md)

---

<a id="ki-architecture"></a>

## Architecture

The agent starts with [SKILL.md](kilibri/SKILL.md). Depending on the task, it can open one of the [nine guides](kilibri/references/) or run a local tool.

```mermaid
flowchart LR
    A["Request"] --> S["KiLibri · SKILL.md"]
    S --> E["Run the task"]
    S -.-> R["On-demand guides"]
    S -.-> D["Doctor · Environment"]
    S -.-> B["Bench · Measurement"]
    R --> E
    D --> E
    B --> E
    E --> V["Verify and report"]
    style S fill:#103636,stroke:#36bc9a,color:#e6fffa
    style D fill:#142f4d,stroke:#579edd,color:#e5f3ff
    style B fill:#292446,stroke:#a98beb,color:#f1eaff
```

[Tool selection](kilibri/references/tool-selection.md) · [Context](kilibri/references/context-efficiency.md) · [Concurrency](kilibri/references/concurrency.md) · [Security](kilibri/references/security.md)

---

<a id="ki-example"></a>

## Example

> Use KiLibri to find multimedia tools without an apt package. Return the IDs and supporting evidence.

The agent can answer with a single query against the [catalog](kilibri/scripts/tools.tsv#L16).

**Bash**

```bash
awk -F '\t' '$2 == "multimedia" && $7 == "-" {print NR, $1, $7}' kilibri/scripts/tools.tsv
```

<details>
<summary><strong>Equivalent PowerShell query</strong></summary>

```powershell
$line = 0
Get-Content kilibri/scripts/tools.tsv | ForEach-Object {
    $line++
    $fields = $_ -split "`t"
    if ($fields[1] -eq 'multimedia' -and $fields[6] -eq '-') {
        "$line $($fields[0]) $($fields[6])"
    }
}
```

</details>

**Output**

```text
16 magick -
```

**Result**　`magick` · Column 7 contains `-` on line 16. [See the regression test](tests/test_skill.py).

---

<a id="ki-tools"></a>

## Tools

Both tools are optional and run locally.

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

---

<a id="ki-benchmarks"></a>

## Measurements

**Should you read 64 files in parallel?** On this machine, sequential reads finished sooner.

| Python reads | Median per run |
| :--- | ---: |
| Sequential | **4.892 ms** |
| Four threads including pool setup | 7.723 ms |

Windows 11 x64 · 9 batches of 5 full reads. The [agent pilot](benchmarks/agent-pilot.md) showed no evidence of accuracy gains or token savings.

[Raw results](benchmarks/results/windows-x64.json)　·　[Reproduce the benchmark](benchmarks/README.md)

---

<a id="ki-compatibility"></a>

## Compatibility

[CI](.github/workflows/check.yml) runs tests on Windows, Ubuntu and macOS. Local testing used Windows 11 x64 with PowerShell 5.1 and Git Bash.

> [!NOTE]
> Windows 10, WSL, ARM64, Bun and automatic discovery in each client need additional validation. Tests do not install real packages.

---

<div align="center">

[Back to top ↑](#top)　·　[Design notes](docs/research.md)　·　[Contribute](CONTRIBUTING.md)　·　[Security](SECURITY.md)　·　[Changelog](CHANGELOG.md)　·　[MIT](LICENSE)

</div>
