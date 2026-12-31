# KiLibri Bench

From a trusted checkout with Python 3.10+ and a reviewed PATH:

```sh
python -B kilibri/scripts/benchmark.py --quick --json
python -B kilibri/scripts/benchmark.py --extended --json
```

Quick uses eight short files, three samples and one call per sample. Default uses 64 files, nine samples and five calls per sample. Half contain the exact target. Fixtures are generated locally and discarded. Each case checks its result. Exit 1 indicates verification failure. The extended flag additionally runs PowerShell when present and builds small Rust and Go programs with installed compilers in a temporary directory. Build times and exit codes are separate. A failed compilation excludes that binary. No package installation.

- In-process cases use one warmup, process CPU and wall timing with Python allocation tracing active. Compare sequential reads to the four-thread pool including pool setup. The code case counts definitions by line, without parsing a full language.
- Cross-process cases launch each runtime on the same explicit file list. Python, JS and compiled code return counts. rg emits matching filenames, counted by the harness. PowerShell enumerates the matching paths itself. These methods answer the same question with different output costs. The first call is separate. Version queries approximate startup. OS caches stay intact. No controlled cold-cache claim.
- Values are medians and interpolated p50/p95 of per-batch averages. Fixed order, filesystem state and desktop contention limit inference. Repeat with randomized order before making deployment decisions. Runner peak is high-water working set on Windows or RSS on Unix. Child CPU and RSS remain null. Output bytes represent serialized return values or stdout of the first process invocation.
- `--tokenizer /path/to/tokenizer.json` uses an already installed Hugging Face tokenizers library offline for the skill body including frontmatter. Without it only normalized UTF-8 bytes are measured. This is not a model billing estimate. No per-command token counts.

[Windows measurement](results/windows-x64.json) · [Agent pilot](agent-pilot.md)
