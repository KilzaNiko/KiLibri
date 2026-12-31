#!/usr/bin/env python3
"""Portable, deterministic local microbenchmarks for KiLibri tooling."""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time
import tracemalloc
from pathlib import Path
from typing import Callable, Any


def which(name):
    # Do not resolve tools relative to the project (including Windows cwd lookup).
    for directory in os.get_exec_path():
        if not os.path.isabs(directory):
            continue
        candidate = Path(directory) / (name + ".exe" if os.name == "nt" else name)
        if candidate.is_relative_to(Path.cwd()):
            continue
        if candidate.is_file() and os.access(candidate, os.X_OK):
            resolved = candidate.resolve()
            if not resolved.is_relative_to(Path.cwd()) and "windowsapps" not in str(resolved).lower():
                return str(candidate.absolute())
    return None


def peak_memory():
    """Whole runner high water mark, excluding subprocesses."""
    if os.name == "nt":
        import ctypes as ct
        from ctypes import wintypes as wt

        class Counters(ct.Structure):
            _fields_ = [("cb", wt.DWORD), ("faults", wt.DWORD), ("peak", ct.c_size_t),
                        ("remaining", ct.c_size_t * 7)]

        data = Counters()
        data.cb = ct.sizeof(data)
        if ct.windll.psapi.GetProcessMemoryInfo(wt.HANDLE(-1), ct.byref(data), data.cb):
            return data.peak
        return None
    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * (1 if sys.platform == "darwin" else 1024)


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    if not ordered:
        return 0.0
    pos = (len(ordered) - 1) * fraction
    lo = int(pos)
    hi = min(lo + 1, len(ordered) - 1)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo)


def _bench(name: str, fn: Callable[[], Any], expected: Any, repetitions: int,
           calls: int, volume_bytes: int, tokens: int | None = None) -> dict[str, Any]:
    # Warm once, then measure repeatable batches; each invocation is checked.
    initial = fn()
    samples: list[float] = []
    cpu_samples: list[float] = []
    peak = 0
    verified = initial == expected
    for _ in range(repetitions):
        tracemalloc.start()
        cpu0, wall0 = time.process_time(), time.perf_counter()
        result = None
        for _ in range(calls):
            result = fn()
            verified = verified and result == expected
        elapsed, cpu = time.perf_counter() - wall0, time.process_time() - cpu0
        _, this_peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        peak = max(peak, this_peak)
        samples.append(elapsed / calls)
        cpu_samples.append(cpu / calls)
    return {"name": name, "calls_per_sample": calls, "repetitions": repetitions,
            "verified": verified, "wall_seconds_per_call_median": statistics.median(samples),
            "wall_seconds_per_call_p50": percentile(samples, .5),
            "wall_seconds_per_call_p95": percentile(samples, .95),
            "cpu_seconds_per_call_median": statistics.median(cpu_samples),
            "peak_tracemalloc_bytes": peak, "volume_bytes": volume_bytes,
            "output_bytes": len(json.dumps(initial).encode()), "tokens": tokens, "cold_start_measured": False}


def _runtime_versions() -> dict[str, Any]:
    versions: dict[str, Any] = {"python": platform.python_version()}
    for executable, args in (("node", ["--version"]), ("rg", ["--version"]),
                             ("bun", ["--version"]), ("rustc", ["--version"]),
                             ("go", ["version"]), ("pwsh", ["--version"]),
                             ("powershell", ["-NoProfile", "-NonInteractive", "-Command", "$PSVersionTable.PSVersion.ToString()"])):
        path = which(executable)
        if not path:
            versions[executable] = None
            continue
        try:
            cp = subprocess.run([path, *args], capture_output=True, text=True, timeout=3)
            versions[executable] = ((cp.stdout or cp.stderr).strip() or "unknown").splitlines()[0][:160]
        except (OSError, subprocess.TimeoutExpired):
            versions[executable] = "available; version query failed"
    return versions


def _process_case(name, command, expected, files, repetitions, calls, startup=False):
    def invoke():
        start = time.perf_counter()
        cp = subprocess.run(command, capture_output=True, timeout=30, cwd=files[0].parent)
        elapsed = time.perf_counter() - start
        if cp.returncode:
            raise RuntimeError(f"{name} exited {cp.returncode}")
        if startup:
            valid = bool(cp.stdout.strip())
        elif name == "rg":
            valid = len(cp.stdout.splitlines()) == expected
        else:
            valid = int(cp.stdout.strip()) == expected
        return valid, elapsed, len(cp.stdout)

    first, first_wall, output = invoke()
    samples = []
    verified = first
    for _ in range(repetitions):
        wall = 0.0
        for _ in range(calls):
            ok, elapsed, size = invoke()
            verified = verified and ok
            wall += elapsed
        samples.append(wall / calls)
    return {"name": ("startup_" if startup else "search_process_") + name,
            "runtime": name, "first_execution_wall_seconds": first_wall,
            "first_execution_verified": first, "repetitions": repetitions,
            "calls_per_sample": calls, "process_calls": 1 + repetitions * calls,
            "verified": verified, "wall_seconds_per_call_median": statistics.median(samples),
            "wall_seconds_per_call_p50": percentile(samples, .5),
            "wall_seconds_per_call_p95": percentile(samples, .95),
            "cpu_seconds_per_call_median": None, "peak_rss_bytes": None,
            "output_bytes": output, "volume_bytes": 0 if startup else sum(p.stat().st_size for p in files),
            "tokens": None, "cold_start_measured": False}


def compiled(root, builds):
    programs = {
        "rustc": ("rs", """
fn main() {
    println!("{}", std::env::args().skip(1).filter(|p|
        std::fs::read_to_string(p).unwrap().contains("KiLibri")).count());
}"""),
        "go": ("go", """
package main
import ("fmt"; "os"; "bytes")
func main() {
    n := 0
    for _, p := range os.Args[1:] {
        b, err := os.ReadFile(p)
        if err != nil { panic(err) }
        if bytes.Contains(b, []byte("KiLibri")) { n++ }
    }
    fmt.Println(n)
}""")}
    for name, (ext, code) in programs.items():
        compiler = which(name)
        if not compiler:
            continue
        src = root / ("search." + ext)
        src.write_text(code, encoding="utf-8")
        binary = root / (name + "-search" + (".exe" if os.name == "nt" else ""))
        flags = ["-O"] if name == "rustc" else ["build"]
        start = time.perf_counter()
        result = subprocess.run([compiler, *flags, "-o", str(binary), str(src)],
                                cwd=root, capture_output=True, timeout=120,
                                env=dict(os.environ, GOPROXY="off", GOTOOLCHAIN="local", GOCACHE=str(root / "cache")))
        builds[name] = {"seconds": time.perf_counter() - start, "exit": result.returncode}
        if result.returncode == 0:
            yield name, str(binary)


def run(quick: bool = False, extended: bool = False) -> dict[str, Any]:
    builds = {}
    repetitions, calls = (3, 1) if quick else (9, 5)
    file_count = 8 if quick else 64
    payload = "KiLibri deterministic benchmark line\n" * (16 if quick else 256)
    records = [{"id": i, "title": f"Book {i}", "text": payload} for i in range(file_count)]
    csv_data = "id,title\n" + "".join(f'{x["id"]},{x["title"]}\n' for x in records)
    json_data = json.dumps(records, ensure_ascii=False)
    target = "Book 3"
    expected_matches = sum(target in x["title"] for x in records)
    source = "def normalize(value):\n    return value.strip().lower()\n" * (8 if quick else 256)
    source_lines = source.splitlines()
    with tempfile.TemporaryDirectory(prefix="kilibri-bench-") as temp:
        root = Path(temp)
        for i, record in enumerate(records):
            (root / f"book-{i:04}.txt").write_text(record["text"] if i % 2 else payload.replace("KiLibri", "Control"), encoding="utf-8")
        files = sorted(root.glob("*.txt"))
        def search_files() -> int:
            return sum("KiLibri" in p.read_text(encoding="utf-8") for p in files)
        file_expected = len(files) // 2
        cases = [
            _bench("find_files", lambda: len(list(root.glob("book-*.txt"))), file_count, repetitions, calls, 0),
            _bench("search_content", lambda: sum(target in x["title"] for x in records), expected_matches, repetitions, calls, len(json_data.encode())),
            _bench("search_files", search_files, file_expected, repetitions, calls, sum(p.stat().st_size for p in files)),
            _bench("json_parse", lambda: len(json.loads(json_data)), file_count, repetitions, calls, len(json_data.encode())),
            _bench("csv_parse", lambda: len(list(csv.DictReader(io.StringIO(csv_data)))), file_count, repetitions, calls, len(csv_data.encode())),
            _bench("text_manipulation", lambda: " ".join(x.strip() for x in source_lines).count("normalize"), len(source_lines) // 2, repetitions, calls, len(source.encode())),
            _bench("code_analysis_lines", lambda: sum(line.lstrip().startswith("def ") for line in source_lines), len(source_lines) // 2, repetitions, calls, len(source.encode())),
            _bench("concurrent_io_threadpool", lambda: _thread_read(files), file_expected, repetitions, calls, sum(p.stat().st_size for p in files)),
        ]
        file_args = [p.name for p in files]
        py_code = "import pathlib,sys; print(sum('KiLibri' in pathlib.Path(p).read_text(encoding='utf-8') for p in sys.argv[1:]))"
        process_commands = [("python", [sys.executable, "-c", py_code, *file_args])]
        node = which("node")
        for node in filter(None, [node, which("bun")]):
            node_code = "const fs=require('fs'); console.log(process.argv.slice(1).filter(p=>fs.readFileSync(p,'utf8').includes('KiLibri')).length)"
            process_commands.append((Path(node).stem.lower(), [node, "-e", node_code, *file_args]))
        rg = which("rg")
        if rg:
            process_commands.append(("rg", [rg, "--files-with-matches", "--fixed-strings", "KiLibri", *file_args]))
        if extended:
            for tool, binary in compiled(root, builds):
                process_commands.append((tool, [binary, *file_args]))
            shell = which("pwsh") or which("powershell")
            if shell:
                code = "@(Get-ChildItem book-*.txt | Select-String -SimpleMatch KiLibri -List).Count"
                process_commands.append(("powershell", [shell, "-NoProfile", "-NonInteractive", "-Command", code]))
        for runtime, command in process_commands:
            if runtime not in builds and runtime != "powershell":
                cases.append(_process_case(runtime, [command[0], "--version"], None, files, repetitions, calls, True))
            cases.append(_process_case(runtime, command, file_expected, files, repetitions, calls))
    return {"runner_peak_bytes": peak_memory(), "compilations": builds, "schema_version": 2, "suite": "kilibri-local-microbenchmarks",
            "environment": {"python": platform.python_version(), "implementation": platform.python_implementation(),
             "platform": platform.platform(), "machine": platform.machine(), "processor": platform.processor() or None,
             "cpu_count": os.cpu_count(), "runtimes": _runtime_versions()},
            "configuration": {"quick": quick, "repetitions": repetitions, "calls_per_sample": calls,
             "fixture_file_count": file_count, "warmup_calls": 1}, "benchmarks": cases,
            "measurement_notes": ["Startup measures a fresh version query. OS caches are uncontrolled.",
             "Runner peak is process-wide. Per-case tracemalloc tracks Python allocations only.",
             "Token counts are null because no tokenizer dependency is installed or assumed.",
             "Cross-process search launches a fresh process for every call. Child CPU time and RSS are null because portable stdlib APIs do not expose them.",
             "Concurrency case uses Python ThreadPoolExecutor; timings are local microbenchmarks, not production workload estimates."]}


def _thread_read(files: list[Path]) -> int:
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=min(4, len(files) or 1)) as pool:
        return sum("KiLibri" in text for text in pool.map(lambda p: p.read_text(encoding="utf-8"), files))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tokenizer", type=Path, help="local tokenizer.json (requires tokenizers)")
    parser.add_argument("--quick", action="store_true", help="use small fixtures and fewer samples")
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    parser.add_argument("--extended", action="store_true", help="also compile local Rust/Go and run PowerShell when present")
    args = parser.parse_args(argv)
    result = run(args.quick, args.extended)
    skill = Path(__file__).resolve().parents[1] / "SKILL.md"
    text = skill.read_text(encoding="utf-8")
    result["activation"] = {"utf8_bytes": len(text.encode()), "tokens": None}
    if args.tokenizer:
        from hashlib import sha256
        from tokenizers import Tokenizer
        tokenizer = Tokenizer.from_file(str(args.tokenizer))
        result["activation"].update(tokens=len(tokenizer.encode(text, add_special_tokens=False).ids),
                                    tokenizer_sha256=sha256(args.tokenizer.read_bytes()).hexdigest())
    if args.json:
        print(json.dumps(result, indent=2, sort_keys=True))
    else:
        print(f"{result['suite']} ({result['environment']['python']})")
        for item in result["benchmarks"]:
            print(f"{item['name']:<28} {item['wall_seconds_per_call_median']:.6f}s verified={item['verified']}")
    return 0 if all(x["verified"] for x in result["benchmarks"]) else 1


if __name__ == "__main__":
    raise SystemExit(main())
