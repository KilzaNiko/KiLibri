# Measure before tuning

No script runs at activation. From the skill root use `node scripts/doctor.mjs --profile minimal --json` for capacity or `node scripts/doctor.mjs --tools rg,fd --select search` to probe a trusted PATH. Redact executable paths before sharing. Treat worker counts as upper bounds subject to live pressure.

Run `python scripts/benchmark.py --quick --json` with Python 3.10+ for a smoke measurement. Use repeated full runs for decisions. Compare equivalent outputs on fixed inputs, alternate order and isolate noisy jobs. Keep first invocation distinct from a flushed cold cache. Record hardware, runtime, build cost, median, tail latency, memory metric and missing measurements. Verify end-to-end effects including setup and verification. Keep the simpler method when differences are within variability.
