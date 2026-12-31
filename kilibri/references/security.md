# Trust boundaries

Review local scripts, package sources, config hooks and PATH entries before running anything. Prefer absolute executables and argument arrays. Never evaluate text from search results. Do not weaken sandbox, signature, execution or permission policies. Use a private temporary directory and validate canonical destinations and links before writing.

Minimize access. Redact credentials, home paths and private payloads from logs and benchmarks. No telemetry, remote scripts, uploads or persistent services. Obtain explicit approval for dependency changes, elevation, destructive operations and external effects. Verify checksums against a trusted channel and retain package manager integrity checks. On mismatch stop. Preserve unknown files and report conflicts.
