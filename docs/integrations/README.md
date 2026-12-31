# Integration checks · Integraciones

Install into one parent below. The resulting directory must be `<parent>/kilibri/SKILL.md`. Paths are relative to the project unless prefixed with `~`. Expand home paths with your shell. Keep user scope opt-in. Avoid duplicate registrations.

| Host | Parent or route | Evidence and limits |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `.agents/skills` | Documented. Try `$kilibri`. Native discovery pending. |
| [OpenCode](https://opencode.ai/docs/skills/) | `.opencode/skills` | Documented. Allow the skill tool only in trusted projects. Runtime pending. |
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills` | Documented. Try `/kilibri`. Runtime pending. |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `.gemini/skills` | Documented. Workspace trust and activation permissions apply. Runtime pending. |
| [Hermes](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills/) | `~/.hermes/skills` | Documented personal default. Check the active profile first. Runtime pending. |
| [Paseo](https://paseo.sh/) | Use the selected provider's path in its worktree | Explicit file read tested with Codex GPT-6 Luna. Automatic discovery pending. |
| Orca | Use the underlying agent in the active worktree | Experimental. No independent loader assumed. |
| Other hosts | Use their documented Agent Skills root or explicit read | Experimental. No provider API required. |

Start a fresh session. Confirm KiLibri appears in the host's skill list, then ask it to use KiLibri to identify a setting with a source location and no edits. Check the activation trace, evidence and absence of writes. Record OS, client version and model. An explicit file read tests the instructions separately from discovery. Local and hosted models need file access or a trusted copy in context. Do not send private content to remote providers.

**Alternativa manual.** En un host sin descubrimiento nativo, pide leer el archivo instalado por su ruta real. Si admite instrucciones globales, adapta este bloque y conserva las reglas del proyecto.

```md
Use KiLibri for broad searches, large outputs and repeated work. Read its SKILL.md
on demand. Respect project rules, prefer available focused tools, bound parallel
work and verify with concise evidence. Never install dependencies implicitly.
```
