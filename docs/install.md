# Install · Instalación

Start from a reviewed checkout or extract the ZIP into a new directory. Verify the digest before extraction with `sha256sum -c SHA256SUMS`, `shasum -a 256 -c SHA256SUMS` or compare `Get-FileHash .\kilibri-0.1.0-alpha.1.zip -Algorithm SHA256` against the published value. A checksum from the same channel detects corruption, not author identity.

Use a trusted PATH, source and private parent directory. Avoid concurrent installs and shared writable ancestors. Choose one [host path](integrations/README.md). From the directory containing kilibri:

| Operation | Windows PowerShell 5.1+ | Linux / macOS Bash 3.2+ |
| --- | --- | --- |
| Preview | `.\kilibri\scripts\install.ps1 -Target .agents/skills -DryRun` | `bash kilibri/scripts/install.sh --target .agents/skills --dry-run` |
| Install | `.\kilibri\scripts\install.ps1 -Target .agents/skills` | `bash kilibri/scripts/install.sh --target .agents/skills` |
| Update from reviewed new source | add `-Update` | add `--update` |
| Remove managed copy | add `-Uninstall` | add `--uninstall` |
| Inspect selected tools | add `-Profile custom -Tools rg,git -DryRun` | add `--profile custom --tools rg,git --dry-run` |

Use the same installer family for the entire lifecycle. Manifests differ. Preserve local edits separately before an update. Never discard a conflict to force installation. Bash needs common Unix utilities and sha256sum or shasum. On Windows respect execution policy and downloaded file restrictions. If blocked, a manual copy of the reviewed kilibri directory works without scripts. Manual copies are unmanaged.

**Profiles** · Minimal (default) copies the skill alone. Recommended checks rg, fd and jq. Developer, data and multimedia add their group to recommended. Full includes extra runtimes. Custom takes exact IDs. Review [the catalog](../kilibri/scripts/tools.tsv) before opting in. A dash means no configured package. Versions are diagnostic, without forced upgrades.

**Optional changes** · Only add `-InstallDeps` or `--install-deps` after reviewing missing tools and package sources. Windows uses winget with user scope. Bash prefers Homebrew, then apt-get with existing permissions. Package availability varies by release and architecture. No automatic elevation, PATH edits or removal of shared packages. Managers can install transitive dependencies and their changes are separate from the skill transaction. Recheck versions with Doctor in a fresh shell. Package transactions are experimental and excluded from automated tests.

**En español** · El destino es la carpeta padre. Primero simula, revisa las rutas y después quita el indicador de simulación. El perfil mínimo no necesita Node ni Python. Los perfiles adicionales detectan herramientas. La instalación de paquetes requiere una opción adicional explícita. Usa siempre el mismo instalador para actualizar y desinstalar. Si detecta cambios locales, consérvalos y revisa el conflicto.
