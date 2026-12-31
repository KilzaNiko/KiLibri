# KiLibri doctor

`doctor.mjs` checks the selected local toolchain and reports machine capacity. It requires Node.js 22 or newer (Bun can run the script too) and has no package dependencies.

```sh
node kilibri/scripts/doctor.mjs
node kilibri/scripts/doctor.mjs --json --profile developer --performance balanced
node kilibri/scripts/doctor.mjs --profile custom --tools rg,node,python --select data
node --test tests/doctor.test.mjs
```

Options:

- `--json` prints a compact, single-line machine-readable object.
- `--profile minimal|recommended|developer|data|multimedia|full|custom` chooses tool rows. `minimal` selects none; `recommended` selects its group; each specialist profile includes `recommended` plus its own group; `full` selects every row. `custom` requires `--tools`.
- `--tools id,...` explicitly selects known IDs and takes precedence over a profile's default membership.
- `--select search|edit|code|data|media|shell|runtime` includes task recommendations. It does not broaden the diagnostics selection.
- `--performance eco|balanced|performance|adaptive` chooses a suggested worker count. `balanced` is the default. `adaptive` also accounts for load where the OS exposes it.

The script requires `kilibri/scripts/tools.tsv`. It reads UTF-8, LF or CRLF, without a header. Each non-empty line has exactly seven non-empty tab-separated fields: `id`, `group`, comma-separated aliases (or `-`), version arguments, winget ID, brew formula, apt package. Use `-` when a package manager has no entry. Groups are `recommended`, `developer`, `data`, `multimedia`, or `extra`. Duplicate IDs and malformed rows are errors. Version arguments are whitespace-separated argv entries.

Executable discovery checks only absolute `PATH` entries (relative entries are ignored), excludes paths within the process cwd, skips WindowsApps aliases, and on Windows accepts only `.COM` and `.EXE` files (never `.CMD` or `.BAT`). Version checks launch the resolved absolute path with an argument vector (no shell), a temporary working directory, and an 1.8 second timeout. A result is available only when the child exits with status 0 and writes non-empty output. Captured stdout and stderr are capped at 4 KiB total. At most three version checks run concurrently. Timeout, output overflow, failed exit, empty output, or explicit cancellation means unavailable.

SIGINT and SIGTERM abort active checks. On POSIX, each check runs in its own process group so cancellation and timeout kill the group; on Windows Node kills the direct child process. Tools that spawn descendants on Windows may leave those descendants running because this dependency-free implementation does not create Windows Job Objects. The current working directory is used only as an exclusion boundary for executable discovery; manifest and test paths are anchored to their own module locations. This keeps CI runs independent of the directory from which `node --test` is launched.

Concurrency reserves one CPU when more than one is available and limits memory using currently free RAM at 1.5 GB per worker. `balanced` is at most half the available parallel CPUs; `performance` may use all unreserved CPU capacity; `adaptive` also reduces workers when load is high. Every mode returns at least one worker. Install identifiers are recommendations only; the doctor does not install tools.

Exit codes: `0` all selected tools are available (an empty selection succeeds), `1` at least one selected tool is unavailable, `2` invalid arguments or manifest/diagnostic setup error. JSON includes `ok`, `profile`, `task`, `hardware`, `concurrency`, `tools`, and `recommendations`.
