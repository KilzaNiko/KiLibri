# Bound the input, preserve the evidence

1. Start from a known root. Check the diff and relevant untracked paths. Try `rg -l -F -- 'symbol' src` then `rg -n -C 2 -F -- 'symbol' src/module`. Use `git grep -n -F -e symbol -- src` for tracked files. Exit 1 can mean zero matches. Check stderr before concluding absence.
2. Keep ignore rules and binary filtering. Exclude generated output by path. Expand hidden or ignored scope only for a specific relevant file. For syntax-dependent matches, query the correct AST grammar and inspect outliers.
3. For large results, count by category first. Return representative rows, exact failing paths and line ranges, omitted count and the reproducible query. A per-file limit is not a global limit. Bound line width too. Preserve the first cause and final error across log truncation.
4. Project fields before serialization. Example for JSON Lines: `jq -c 'select(.failed == true) | {id,code}' events.jsonl`. For huge inputs, aggregate on disk or stream. Never pass raw private logs to an external model.
5. Cache within the task by query, working directory, content identity, tool version, flags and relevant environment. Recheck dirty files, generated inputs and lockfiles after writes. A Git revision alone misses local changes. Use timestamps for hints and hashes for uncertain reuse.
6. Compare UTF-8 bytes separately from tokens. Count the same framed text with the actual local tokenizer when available. Include instructions and tool calls in end-to-end comparisons. Report unknowns.
