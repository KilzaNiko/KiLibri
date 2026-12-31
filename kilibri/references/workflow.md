# Choose the shortest verifiable path

| Request | First action | Stop when |
| --- | --- | --- |
| Locate a setting | Search tracked config files for its exact key | Cite the effective definition and precedence |
| Fix a defect | Reproduce once, trace the smallest failing boundary | Regression passes and adjacent behavior is checked |
| Bulk edit | Inventory matches, group by syntax, preview one diff | Counts reconcile, tests pass and unrelated changes remain intact |
| Analyze a dataset | Inspect schema, sample and missing values locally | Counts, units and edge cases reconcile |
| High-impact change | Map owners, permissions, rollback and dependencies | Required approval and independent verification are recorded |

For overlapping work, serialize writes or use isolated worktrees. Pass file ownership, constraints and a focused check to each authorized worker. Integrate in dependency order. If a command fails, identify the cause before retrying. Preserve the minimal reproducer when blocked.
