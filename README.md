<a id="top"></a>

<p align="right"><strong>Español</strong> &nbsp; / &nbsp; <a href="README.en.md">English</a></p>

<div align="center">

<a href="kilibri/SKILL.md"><img src="assets/branding/header.svg" width="100%" alt="KiLibri — Lightweight by nature. Fast by design."></a>

<br><br>

<a href="CHANGELOG.md"><img src="assets/branding/version.svg" alt="Versión 0.1.0-alpha.1"></a>
<a href="kilibri/SKILL.md"><img src="assets/branding/size.svg" alt="SKILL.md · 2 188 bytes"></a>
<a href=".github/workflows/check.yml"><img src="assets/branding/ci.svg" alt="CI · Windows, Ubuntu, macOS"></a>
<a href="LICENSE"><img src="assets/branding/license.svg" alt="Licencia MIT"></a>

<p>
  <a href="#ki-install"><strong>Instalación</strong></a> ·
  <a href="#ki-profiles"><strong>Perfiles</strong></a> ·
  <a href="#ki-architecture"><strong>Arquitectura</strong></a> ·
  <a href="#ki-example"><strong>Ejemplo</strong></a> ·
  <a href="#ki-tools"><strong>Utilidades</strong></a> ·
  <a href="#ki-benchmarks"><strong>Mediciones</strong></a> ·
  <a href="#ki-compatibility"><strong>Compatibilidad</strong></a>
</p>

</div>

---

**KiLibri es una [Agent Skill](https://agentskills.io/specification) para trabajar con menos contexto y limitar el uso de recursos.** El núcleo funciona con Markdown, sin servicios residentes ni dependencias obligatorias.

KiLibri ayuda al agente a decidir **qué leer, qué ejecutar y cuándo parar**. Para localizar una opción de configuración, busca primero la clave y sus usos. Para procesar miles de filas, calcula los resultados localmente y devuelve solo la evidencia necesaria.

---

<a id="ki-install"></a>

## Instalación

| Modalidad | Qué necesitas | Cómo empezar |
| :--- | :--- | :--- |
| **Lectura directa** | Acceso del agente al repositorio | Pídele que lea [SKILL.md](kilibri/SKILL.md) y aplique sus instrucciones a una tarea. |
| **Instalación gestionada** | PowerShell 5.1+ o Bash | Simula la copia con el comando de tu plataforma. |
| **ZIP portable** | Python 3.10+ para empaquetar | Ejecuta `python tools/package.py` para generar el ZIP y `SHA256SUMS` en `dist/`. |

Para **Codex**, simula la instalación desde la raíz del repositorio o del ZIP extraído. Si usas otro agente, cambia el [directorio de destino](docs/integrations/README.md).

**Windows** · PowerShell 5.1+

```powershell
.\kilibri\scripts\install.ps1 -Target .agents/skills -DryRun
```

**Linux · macOS · WSL** · Bash

```bash
bash kilibri/scripts/install.sh --target .agents/skills --dry-run
```

Comprueba la ruta y repite el comando sin `-DryRun` o `--dry-run`. Abre una sesión nueva y pide al agente que use KiLibri.

> [!TIP]
> El perfil **minimal** funciona sin Node, Python ni Bun. También puedes copiar la carpeta completa `kilibri/` manualmente. El instalador solo gestiona las copias que crea.

<details>
<summary><strong>¿Qué carpeta usa cada agente?</strong></summary>

| Agente | Carpeta padre de `kilibri/` |
| :--- | :--- |
| Codex | `.agents/skills` |
| Claude Code | `.claude/skills` |
| OpenCode | `.opencode/skills` |
| Gemini CLI | `.gemini/skills` |
| Hermes Agent | `~/.hermes/skills` |
| Paseo · Orca | Usa la ruta del agente que ejecutan. |

Estas rutas proceden de la documentación de cada cliente. Consulta los [límites de integración y la alternativa manual](docs/integrations/README.md) antes de activar la skill.

</details>

---

<a id="ki-profiles"></a>

## Perfiles

Los perfiles definen qué herramientas comprueba el instalador. Instalar paquetes requiere una opción explícita.

| Perfil | Cuándo elegirlo | Herramientas |
| :--- | :--- | :--- |
| **Minimal** | Empezar con la configuración predeterminada | Solo la skill |
| **Recommended** | Buscar archivos, texto y datos JSON | `rg` · `fd` · `jq` |
| **Developer** | Analizar y editar código | + Git, ast-grep, Bun, uv, Ruff, Biome, mise, sd |
| **Data** | Consultar datos locales | + DuckDB, SQLite, Nushell |
| **Multimedia** | Procesar vídeo, imágenes y texto escaneado | + FFmpeg, ImageMagick, Tesseract, 7-Zip |
| **Full** | Revisar el entorno completo | Todo el [catálogo](kilibri/scripts/tools.tsv) |
| **Custom** | Comprobar solo las herramientas elegidas | Por ejemplo, `rg,git` |

El signo **+** indica que se incluyen también las herramientas de Recommended. [Actualizar o desinstalar →](docs/install.md)

---

<a id="ki-architecture"></a>

## Arquitectura

El agente empieza por [SKILL.md](kilibri/SKILL.md). Según la tarea, puede consultar una de las [nueve guías](kilibri/references/) o ejecutar una utilidad local.

```mermaid
flowchart LR
    A["Solicitud"] --> S["KiLibri · SKILL.md"]
    S --> E["Ejecutar la tarea"]
    S -.-> R["Guías bajo demanda"]
    S -.-> D["Doctor · Entorno"]
    S -.-> B["Bench · Medición"]
    R --> E
    D --> E
    B --> E
    E --> V["Verificar y entregar"]
    style S fill:#103636,stroke:#36bc9a,color:#e6fffa
    style D fill:#142f4d,stroke:#579edd,color:#e5f3ff
    style B fill:#292446,stroke:#a98beb,color:#f1eaff
```

[Selección de herramientas](kilibri/references/tool-selection.md) · [Contexto](kilibri/references/context-efficiency.md) · [Concurrencia](kilibri/references/concurrency.md) · [Seguridad](kilibri/references/security.md)

---

<a id="ki-example"></a>

## Ejemplo

> Usa KiLibri para localizar las herramientas multimedia sin paquete apt. Devuelve los identificadores y la evidencia.

El agente puede resolverlo con una sola consulta al [catálogo](kilibri/scripts/tools.tsv#L16).

**Bash**

```bash
awk -F '\t' '$2 == "multimedia" && $7 == "-" {print NR, $1, $7}' kilibri/scripts/tools.tsv
```

<details>
<summary><strong>Consulta equivalente en PowerShell</strong></summary>

```powershell
$line = 0
Get-Content kilibri/scripts/tools.tsv | ForEach-Object {
    $line++
    $fields = $_ -split "`t"
    if ($fields[1] -eq 'multimedia' -and $fields[6] -eq '-') {
        "$line $($fields[0]) $($fields[6])"
    }
}
```

</details>

**Salida**

```text
16 magick -
```

**Resultado**　`magick` · La columna 7 contiene `-` en la fila 16. [Ver prueba de regresión](tests/test_skill.py).

---

<a id="ki-tools"></a>

## Utilidades

Ambas utilidades son opcionales y se ejecutan localmente.

| | Para qué sirve | Requisito |
| :--- | :--- | :--- |
| [Doctor](docs/doctor.md) | Detecta herramientas y recomienda cuántas tareas ejecutar a la vez. | Node.js 22+ |
| [Bench](benchmarks/README.md) | Compara métodos locales y verifica que den el mismo resultado. | Python 3.10+ |

```sh
node kilibri/scripts/doctor.mjs --profile minimal --json
node kilibri/scripts/doctor.mjs --tools rg,fd --select search
python -B kilibri/scripts/benchmark.py --quick --json
```

Doctor usa **Balanced** por defecto y devuelve código 1 si falta una herramienta seleccionada. No instala paquetes.

---

<a id="ki-benchmarks"></a>

## Mediciones

**¿Conviene leer 64 archivos en paralelo?** En esta prueba local, la lectura secuencial terminó antes.

| Lectura con Python | Mediana por ejecución |
| :--- | ---: |
| Secuencial | **4.892 ms** |
| Cuatro hilos, incluida la creación del grupo | 7.723 ms |

Windows 11 x64 · 9 lotes de 5 lecturas completas. El [ensayo con agentes](benchmarks/agent-pilot.md) no demostró mejoras de precisión ni ahorro de tokens.

[Datos originales](benchmarks/results/windows-x64.json)　·　[Reproducir la prueba](benchmarks/README.md)

---

<a id="ki-compatibility"></a>

## Compatibilidad

La [CI](.github/workflows/check.yml) ejecuta pruebas en Windows, Ubuntu y macOS. Las pruebas locales se hicieron en Windows 11 x64 con PowerShell 5.1 y Git Bash.

> [!NOTE]
> Windows 10, WSL, ARM64, Bun y el descubrimiento automático en cada cliente requieren validación adicional. Las pruebas no instalan paquetes reales.

---

<div align="center">

[Volver arriba ↑](#top)　·　[Diseño técnico](docs/research.md)　·　[Contribuir](CONTRIBUTING.md)　·　[Seguridad](SECURITY.md)　·　[Changelog](CHANGELOG.md)　·　[MIT](LICENSE)

</div>
