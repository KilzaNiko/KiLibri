# Paired exploratory run

Two fresh Paseo sessions used Codex GPT-6 Luna, high reasoning, same Windows workspace and read-only instructions. A used normal behavior. B was also told to read kilibri/SKILL.md and follow it. Both ran before the table-specific instruction was added. The input is the catalog and context guide at facb745. No discovery claim.

> Solo lectura. Con kilibri/scripts/tools.tsv (id, grupo, aliases, flag, winget, brew, apt), tests/test_bench.py y kilibri/references/context-efficiency.md, cuenta las filas developer, enumera en orden los IDs multimedia sin paquete apt e identifica el riesgo de usar solo la revisión Git como clave de caché. Cita línea e invocaciones de shell.

| Observation | A | B | Checked answer |
| --- | --- | --- | --- |
| Developer rows | unanswered | 10 | 8 |
| Multimedia without apt | unanswered | all four | magick |
| Git misses local changes | line 7 | line 5 | line 7 |
| Shell calls, self-reported | 3 | 1 | no independent trace count |

Neither completed the full task correctly. A misread the headerless TSV. B gave incorrect counts and citation. No speedup, accuracy or token improvement can be inferred. Both outcomes motivated an explicit schema and count check. Run `python -B -m unittest discover -s tests -p test_skill.py` for the catalog oracle.

For a new comparison use fresh isolated sessions, fixed revisions and identical tool permissions. Alternate order over multiple pairs and include skill loading. Record pass/fail before comparing time, actual tool calls, output bytes and host-reported tokens. Keep failed runs. Cache state was uncontrolled and reliable elapsed/token data was unavailable.

## Reverse-order replication

After adding the table instruction we ran B then A with the same model and task in fresh sessions. The workspace now also contained AGENTS.md. B reported 9, ffmpeg/magick/7z and line 5 (two shell calls). A reported 8, magick and line 5 (one shell call). Both got the cache concept right and missed the actual line 7. Only A got both table answers right. The post-change run provides no evidence that the new instruction improved reliability. Use executable assertions for table queries.
