<p align="right"><strong>Español</strong> &nbsp; / &nbsp; <a href="README.en.md">English</a></p>

<a href="kilibri/SKILL.md">
  <img src="assets/branding/header.svg" width="100%" alt="KiLibri — Lightweight by nature. Fast by design.">
</a>

<div align="center">

**Flujos de trabajo ligeros y de alto rendimiento para agentes de IA.**

[Empezar](#primeros-pasos)　·　[Ver un ejemplo](#un-ejemplo-real)　·　[Elegir agente](docs/integrations/README.md)　·　[Mediciones](#mediciones)

</div>

---

KiLibri ayuda al agente a decidir **qué leer, qué ejecutar y cuándo parar**. Para localizar una opción de configuración, busca primero la clave y sus usos. Para procesar miles de filas, calcula los resultados localmente y devuelve solo la evidencia necesaria.

| Al activar la skill | Bajo demanda | En segundo plano |
| :--- | :--- | :--- |
| [2 188 bytes](kilibri/SKILL.md) de instrucciones | [9 guías](kilibri/references/) y 2 utilidades | Sin servicios residentes |

## Primeros pasos

Elige la carpeta de [tu agente](docs/integrations/README.md). Estos ejemplos usan Codex y simulan la instalación desde la raíz del repositorio o del ZIP extraído.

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

[Perfiles, actualizaciones y desinstalación →](docs/install.md)

## Un ejemplo real

> Usa KiLibri para localizar las herramientas multimedia sin paquete apt. Devuelve los identificadores y la evidencia.

El agente puede resolverlo con una sola consulta al [catálogo](kilibri/scripts/tools.tsv#L16).

```bash
awk -F '\t' '$2 == "multimedia" && $7 == "-" {print NR, $1, $7}' kilibri/scripts/tools.tsv
```

```text
16 magick -
```

**Resultado**　`magick` · La columna 7 contiene `-` en la fila 16. [Ver prueba de regresión](tests/test_skill.py).

<details>
<summary><strong>Cómo decide el agente qué hacer</strong></summary>

1. **Entender** · Identifica el resultado esperado y los riesgos.
2. **Elegir** · Usa las herramientas disponibles y respeta el stack del proyecto.
3. **Ejecutar** · Agrupa consultas y limita el trabajo simultáneo.
4. **Verificar** · Contrasta la respuesta con la fuente y comprueba los casos límite.
5. **Entregar** · Cita la evidencia y señala lo pendiente.

</details>

## Utilidades opcionales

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

## Mediciones

**¿Conviene leer 64 archivos en paralelo?** En esta prueba local, la lectura secuencial terminó antes.

| Lectura con Python | Mediana por ejecución |
| :--- | ---: |
| Secuencial | **4.892 ms** |
| Cuatro hilos, incluida la creación del grupo | 7.723 ms |

Windows 11 x64 · 9 lotes de 5 lecturas completas. El [ensayo con agentes](benchmarks/agent-pilot.md) no demostró mejoras de precisión ni ahorro de tokens.

[Datos originales](benchmarks/results/windows-x64.json)　·　[Reproducir la prueba](benchmarks/README.md)

<details>
<summary><strong>Compatibilidad y distribución · 0.1.0-alpha.1</strong></summary>

La [CI](.github/workflows/check.yml) cubre Windows, Ubuntu y macOS. Las pruebas locales se hicieron en Windows 11 x64 con PowerShell 5.1 y Git Bash. Windows 10, WSL, ARM64, Bun, el descubrimiento automático de cada cliente y las instalaciones reales de paquetes requieren validación adicional.

Para generar el ZIP y su SHA-256 en `dist/`, ejecuta `python tools/package.py`.

</details>

---

<div align="center">

[Agent Skills](https://agentskills.io/specification)　·　[Arquitectura](docs/research.md)　·　[Contribuir](CONTRIBUTING.md)　·　[Seguridad](SECURITY.md)　·　[Changelog](CHANGELOG.md)　·　[MIT](LICENSE)

</div>
