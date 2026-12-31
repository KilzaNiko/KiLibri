# Bound work

Start with one worker. Estimate usable CPUs from affinity and quotas, free RAM after reserving headroom, and peak memory per job. Cap workers by the smallest of independent tasks, CPU budget and memory budget. Include child threads. Unknown memory or busy interactive sessions favor serial execution.

- Eco uses one job.
- Balanced starts with at most half of usable CPUs, reserving one when possible.
- Performance may use remaining spare capacity while preserving desktop responsiveness.
- Adaptive samples between batches. Reduce concurrency on rising load, paging, thermal or I/O pressure. Increase one step only after a successful batch.

Serialize writes sharing a lock, output, cache or database. Limit random reads on rotational or unknown storage. Check accelerator availability, memory and transfer cost before offloading. Do not probe personal files or unrelated processes.

Use host job handles and deadlines. On failure stop scheduling, signal owned children, wait a bounded grace period and terminate only confirmed owned descendants if authorized. Retain errors and verify exit codes. Never kill by executable name. Prefer CLI, APIs and headless execution. Ask before GUI control or focus changes.
