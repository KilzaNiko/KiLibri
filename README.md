<div align="center">

**Español**　·　[English](README.en.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/branding/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/branding/logo.svg">
  <img src="assets/branding/logo.png" width="144" height="144" alt="KiLibri">
</picture>

# KiLibri

### Lightweight by nature. Fast by design.

**High-performance, lightweight workflows for AI agents.**

`0.1.0-alpha.1`　·　[MIT](LICENSE)　·　[Agent Skills](https://agentskills.io/specification)　·　Sin servicios residentes

[Instalar](#instalación)　·　[Integraciones](docs/integrations/README.md)　·　[Doctor](docs/doctor.md)　·　[Bench](benchmarks/README.md)

</div>

---

¿Hace falta leer todo el repositorio para encontrar dónde se define un límite? KiLibri guía al agente para localizar la definición, comprobar qué valor prevalece y citar la evidencia. La misma rutina se adapta a una edición masiva o a un diagnóstico de rendimiento.

> **La skill mínima solo necesita un lector de Markdown.** El agente abre las guías y ejecuta las utilidades cuando la tarea lo justifica.

| 01 · Entender | 02 · Elegir | 03 · Ejecutar | 04 · Verificar | 05 · Entregar |
| --- | --- | --- | --- | --- |
| Objetivo y riesgos | Herramientas disponibles | Lotes acotados | Prueba específica | Evidencia y límites |

## Instalación

Desde la raíz del repositorio o del ZIP extraído, simula la instalación para Codex. Revisa el destino y repite sin `-DryRun` o `--dry-run`.

**Windows · PowerShell**

```powershell
.\kilibri\scripts\install.ps1 -Target .agents/skills -DryRun
```

**Linux · macOS · WSL**

```bash
bash kilibri/scripts/install.sh --target .agents/skills --dry-run
```

El perfil predeterminado es `minimal`. También puedes copiar la carpeta `kilibri/` a la ubicación de skills de tu agente. Las copias manuales quedan fuera del instalador.

[Perfiles, actualización y desinstalación](docs/install.md) · [Rutas por agente y bloque para AGENTS.md](docs/integrations/README.md)

## Pruébalo

> Usa KiLibri para encontrar qué herramientas multimedia carecen de paquete apt en kilibri/scripts/tools.tsv. Comprueba el esquema y devuelve solo los IDs y la evidencia.

Resultado comprobado mediante [tests/test_skill.py](tests/test_skill.py) → `magick`.

```sh
# Doctor · Node.js 22+
node kilibri/scripts/doctor.mjs --profile minimal --json
node kilibri/scripts/doctor.mjs --tools rg,fd --select search

# Bench · Python 3.10+
python -B kilibri/scripts/benchmark.py --quick --json
```

Doctor devuelve 1 si falta alguna herramienta seleccionada. No instala paquetes. El modo predeterminado es Balanced.

## Qué medimos

Windows 11 x64 · 64 archivos · mediana por llamada de nueve lotes de cinco lecturas del conjunto.

| Método | ms |
| --- | ---: |
| Python secuencial | 4.892 |
| Python con cuatro hilos, incluida la creación del grupo | 7.723 |

En este lote pequeño convino empezar en serie. La comparación de agentes no demostró mejoras de precisión ni ahorro de tokens.

[Datos completos](benchmarks/results/windows-x64.json) · [Ensayo A/B](benchmarks/agent-pilot.md) · [Metodología](benchmarks/README.md)

<details>
<summary><b>Compatibilidad y estado de la alfa</b></summary>

Probado localmente con Windows 11 x64, PowerShell 5.1 y Git Bash. La matriz de CI incluye Linux, macOS y Windows. Windows 10, WSL, ARM64, Bun y el descubrimiento automático de cada cliente requieren validación adicional. No se han probado instalaciones reales de paquetes.

Para construir el ZIP y su SHA-256 desde el repositorio usa `python tools/package.py`. Los archivos se guardan en `dist/`.

</details>

---

[SKILL.md](kilibri/SKILL.md) · [Arquitectura](docs/research.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md) · [Changelog](CHANGELOG.md)
