#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$Target,

    [ValidateSet('minimal', 'recommended', 'developer', 'data', 'multimedia', 'full', 'custom')]
    [string]$Profile = 'minimal',

    [string[]]$Tools,
    [switch]$DryRun,
    [switch]$Update,
    [switch]$Uninstall,
    [switch]$InstallDeps
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$manifestName = '.kilibri-install-manifest'
$manifestHeader = 'KiLibri Windows manifest 1'
$utf8 = New-Object System.Text.UTF8Encoding($false, $true)

function Assert-OrdinaryItem($Item) {
    if (($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $Item.LinkType -eq 'HardLink') {
        throw "Link or reparse point refused: $($Item.FullName)"
    }
}

function Get-SafeItem([string]$Path) {
    $ancestor = [IO.Directory]::GetParent($Path)
    if ($null -ne $ancestor) {
        $ancestorItem = Get-SafeItem $ancestor.FullName
        if ($null -eq $ancestorItem) { return }
        if ($ancestorItem -isnot [IO.DirectoryInfo]) {
            throw "Expected a directory: $($ancestor.FullName)"
        }
    }
    try {
        $attributes = [IO.File]::GetAttributes($Path)
    } catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] {
        return
    }
    if ($attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Reparse point refused: $Path"
    }
    $item = Get-Item -LiteralPath $Path -Force
    Assert-OrdinaryItem $item
    $item
}

function Get-TreeItems([IO.DirectoryInfo]$Root, [switch]$SkipCaches) {
    foreach ($item in $Root.GetFileSystemInfos()) {
        Assert-OrdinaryItem $item
        if ($item.Name -match '[. ]$|[<>:"/\\|?*\x00-\x1f]' -or
            $item.Name -match '^(CON|PRN|AUX|NUL|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3])(?:\.|$)') {
            throw "Unsupported Windows file name: $($item.FullName)"
        }
        if ($item -is [IO.DirectoryInfo]) {
            if ($SkipCaches -and $item.Name -eq '__pycache__') { continue }
            $item
            Get-TreeItems $item -SkipCaches:$SkipCaches
        } else {
            $item
        }
    }
}

function Assert-PrimaryStreamOnly([string]$Path) {
    if (Get-Item -LiteralPath $Path -Stream '*' | Where-Object Stream -ne ':$DATA') {
        throw "Unexpected alternate data stream: $Path"
    }
}

function Get-Inventory([IO.DirectoryInfo]$Root, [switch]$Source) {
    $entries = @{}
    foreach ($item in (Get-TreeItems $Root -SkipCaches:$Source)) {
        $relativePath = $item.FullName.Substring($Root.FullName.Length + 1)
        if ($relativePath -eq $manifestName) {
            if ($Source -or $item -isnot [IO.FileInfo]) {
                throw "Reserved manifest path: $($item.FullName)"
            }
            continue
        }
        if ($entries.ContainsKey($relativePath)) { throw "Duplicate Windows path: $relativePath" }
        if ($item -is [IO.DirectoryInfo]) {
            $entries[$relativePath] = '-'
        } else {
            if (!$Source) { Assert-PrimaryStreamOnly $item.FullName }
            $entries[$relativePath] = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash
        }
    }
    $entries
}

function Assert-Payload($Entries) {
    foreach ($path in @('SKILL.md', 'scripts\install.ps1', 'scripts\tools.tsv')) {
        if (!$Entries.ContainsKey($path) -or $Entries[$path] -eq '-') {
            throw "Missing payload file: $path"
        }
    }
}

function Assert-Inventory($Expected, $Actual) {
    foreach ($path in $Actual.Keys) {
        if (!$Expected.ContainsKey($path)) { throw "Unowned entry: $path" }
        if ($Expected[$path] -ne $Actual[$path]) { throw "Modified entry: $path" }
    }
    foreach ($path in $Expected.Keys) {
        if (!$Actual.ContainsKey($path)) { throw "Missing entry: $path" }
    }
}

function Read-ManagedInventory($Root) {
    if ($Root -isnot [IO.DirectoryInfo]) { throw 'Managed installation is missing.' }

    $manifest = Get-SafeItem (Join-Path $Root.FullName $manifestName)
    if ($manifest -isnot [IO.FileInfo]) { throw "Unmanaged directory: $($Root.FullName)" }
    Assert-PrimaryStreamOnly $manifest.FullName
    $lines = [IO.File]::ReadAllLines($manifest.FullName, $utf8)
    if ($lines.Length -lt 2 -or $lines[0] -cne $manifestHeader) {
        throw "Invalid Windows install manifest: $($manifest.FullName)"
    }

    $entries = @{}
    for ($index = 1; $index -lt $lines.Length; $index++) {
        $fields = $lines[$index].Split([char]9)
        if ($fields.Length -ne 2 -or $fields[0] -notmatch '^(?:-|[A-F0-9]{64})$' -or
            !$fields[1] -or $entries.ContainsKey($fields[1])) {
            throw "Invalid manifest entry at line $($index + 1)."
        }
        # Manifest paths are dictionary keys. Filesystem paths come from enumeration.
        $entries[$fields[1]] = $fields[0]
    }
    Assert-Payload $entries
    Assert-Inventory $entries (Get-Inventory $Root)
    $entries
}

function Copy-Payload([string]$Source, [string]$Stage, $Entries) {
    foreach ($path in ($Entries.Keys | Sort-Object Length)) {
        $outputPath = Join-Path $Stage $path
        if ($Entries[$path] -eq '-') {
            [void][IO.Directory]::CreateDirectory($outputPath)
            continue
        }
        $item = Get-SafeItem (Join-Path $Source $path)
        if ($item -isnot [IO.FileInfo]) { throw "Source file disappeared: $path" }

        # Copy the primary stream, omitting download metadata and other named streams.
        $inputStream = [IO.File]::OpenRead($item.FullName)
        try {
            $outputStream = [IO.File]::Open($outputPath, [IO.FileMode]::CreateNew)
            try {
                $inputStream.CopyTo($outputStream)
            } finally {
                $outputStream.Dispose()
            }
        } finally {
            $inputStream.Dispose()
        }
    }

    $lines = @($manifestHeader; foreach ($path in ($Entries.Keys | Sort-Object)) {
        $Entries[$path] + [char]9 + $path
    })
    [IO.File]::WriteAllLines((Join-Path $Stage $manifestName), [string[]]$lines, $utf8)
}

function Remove-CheckedTree([IO.DirectoryInfo]$Root, $Expected) {
    # Delete leaf entries first, with nonrecursive directory deletion throughout.
    $items = @(Get-TreeItems $Root | Sort-Object { $_.FullName.Length } -Descending)
    if ($null -ne $Expected) {
        foreach ($item in $items) {
            $relativePath = $item.FullName.Substring($Root.FullName.Length + 1)
            if ($relativePath -ne $manifestName -and !$Expected.ContainsKey($relativePath)) {
                throw "Unowned entry: $relativePath"
            }
        }
        # Keep the manifest until payload removal succeeds.
        $items = @($items | Where-Object { $_.FullName -ne (Join-Path $Root.FullName $manifestName) }) +
            @(Get-SafeItem (Join-Path $Root.FullName $manifestName))
    }
    foreach ($item in $items) {
        $current = Get-SafeItem $item.FullName
        if ($null -eq $current -or $current.GetType() -ne $item.GetType()) {
            throw "Entry changed during removal: $($item.FullName)"
        }
        if ($null -ne $Expected) {
            $relativePath = $current.FullName.Substring($Root.FullName.Length + 1)
            if ($current -is [IO.FileInfo]) {
                Assert-PrimaryStreamOnly $current.FullName
                if ($relativePath -ne $manifestName -and
                    $Expected[$relativePath] -ne (Get-FileHash -LiteralPath $current.FullName -Algorithm SHA256).Hash) {
                    throw "Modified entry: $relativePath"
                }
            } elseif ($Expected[$relativePath] -ne '-') {
                throw "Modified entry: $relativePath"
            }
        }
        if ($current -is [IO.DirectoryInfo]) {
            [IO.Directory]::Delete($current.FullName)
        } else {
            Remove-Item -LiteralPath $current.FullName -Force
        }
    }
    [void](Get-SafeItem $Root.FullName)
    [IO.Directory]::Delete($Root.FullName)
}

function Restore-Installation([string]$Backup, [string]$Destination) {
    try {
        [void](Get-SafeItem $Backup)
        [void](Get-SafeItem $Destination)
        [IO.Directory]::Move($Backup, $Destination)
    } catch {
        Write-Warning "Rollback failed. Recover the original installation from '$Backup'. $($_.Exception.Message)"
    }
}

function Read-ToolCatalog([string]$Path) {
    $catalog = @{}
    $lineNumber = 0
    foreach ($line in [IO.File]::ReadAllLines($Path, $utf8)) {
        $lineNumber++
        if (!$line) { continue }
        $fields = $line.Split([char]9)
        if ($fields.Length -ne 7 -or ($fields | Where-Object { !($_.Trim()) }) -or
            $fields[0] -cnotmatch '^[a-z0-9][a-z0-9-]*$' -or
            $fields[1] -cnotin @('recommended', 'developer', 'data', 'multimedia', 'extra') -or
            $fields[2] -notmatch '^[a-z0-9][a-z0-9._-]*(?:,[a-z0-9][a-z0-9._-]*)*$' -or
            $fields[3] -notmatch '^[a-z0-9-]+(?: +[a-z0-9-]+)*$' -or
            $fields[4] -notmatch '^(?:-|[a-z0-9][a-z0-9._-]*)$' -or
            $catalog.ContainsKey($fields[0])) {
            throw "Invalid tools.tsv row at line $lineNumber."
        }
        $catalog[$fields[0]] = [pscustomobject]@{
            Id = $fields[0]
            Group = $fields[1]
            Aliases = $fields[2].Split(',')
            VersionArguments = $fields[3] -split ' +'
            WingetId = $fields[4]
        }
    }
    if (!$catalog.Count) { throw 'tools.tsv is empty.' }
    $catalog
}

function Select-Tools($Catalog) {
    if ($Profile -eq 'minimal') { return }
    if ($Profile -eq 'custom') {
        $ids = @{}
        foreach ($id in (($Tools -join ',').Split(','))) {
            $name = $id.Trim()
            if (!$Catalog.ContainsKey($name)) { throw "Unknown tool ID: '$name'." }
            $ids[$name] = $true
        }
        $Catalog.Values | Where-Object { $ids.ContainsKey($_.Id) } | Sort-Object Id
        return
    }
    $Catalog.Values | Where-Object {
        $Profile -eq 'full' -or $_.Group -eq 'recommended' -or $_.Group -eq $Profile
    } | Sort-Object Id
}

function Find-Application([string[]]$Names) {
    foreach ($name in $Names) {
        $application = Get-Command -Name $name -CommandType Application -All -ErrorAction SilentlyContinue |
            Where-Object {
                [IO.Path]::GetExtension($_.Path) -eq '.exe' -and
                !($_.Path.StartsWith("$($PWD.Path)\", [StringComparison]::OrdinalIgnoreCase)) -and
                !($name -like 'python*' -and $_.Path -like '*\Microsoft\WindowsApps\*')
            } |
            Select-Object -First 1
        if ($null -ne $application) { return $application.Path }
    }
}

function Invoke-VersionProbe([string]$Executable, [string[]]$Arguments) {
    $timeoutMs = 5000
    $outputLimit = 4096
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo.FileName = $Executable
    # Read-ToolCatalog allows only letters, digits and hyphens in each argument.
    $process.StartInfo.Arguments = $Arguments -join ' '
    $process.StartInfo.WorkingDirectory = $ExecutionContext.SessionState.Path.CurrentFileSystemLocation.ProviderPath
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardInput = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true

    $started = $false
    $streams = @()
    try {
        $clock = [Diagnostics.Stopwatch]::StartNew()
        $started = $process.Start()
        if (!$started) { throw "Could not start version check for '$Executable'." }
        $process.StandardInput.Close()

        # Drain both pipes concurrently in bounded chunks, even without newlines.
        $streams = foreach ($reader in @($process.StandardOutput, $process.StandardError)) {
            $buffer = New-Object 'char[]' 1024
            @{
                Reader = $reader
                Buffer = $buffer
                Output = New-Object System.Text.StringBuilder
                Read = $reader.ReadAsync($buffer, 0, $buffer.Length)
            }
        }
        $total = 0
        do {
            if ($clock.ElapsedMilliseconds -ge $timeoutMs) {
                throw "Version check timed out for '$Executable' after $timeoutMs ms."
            }
            $reading = $false
            foreach ($stream in $streams) {
                if ($null -eq $stream.Read) { continue }
                if ($stream.Read.IsCompleted) {
                    $count = $stream.Read.GetAwaiter().GetResult()
                    if ($count -eq 0) {
                        $stream.Read = $null
                        continue
                    }
                    $total += $count
                    if ($total -gt $outputLimit) {
                        throw "Version check exceeded the $outputLimit character output limit for '$Executable'."
                    }
                    [void]$stream.Output.Append($stream.Buffer, 0, $count)
                    $stream.Read = $stream.Reader.ReadAsync($stream.Buffer, 0, $stream.Buffer.Length)
                }
                $reading = $true
            }
            $pending = $reading -or !$process.HasExited
            if ($pending) { Start-Sleep -Milliseconds 20 }
        } while ($pending)

        foreach ($stream in $streams) {
            $version = $stream.Output.ToString() -split '[\r\n]+' |
                ForEach-Object { $_.Trim() } | Where-Object { $_ } | Select-Object -First 1
            if ($version) { break }
        }
        if ($process.ExitCode -ne 0 -or !$version) {
            throw "Version check failed for '$Executable' (exit code $($process.ExitCode))."
        }
        $version
    } finally {
        try {
            if ($started -and !$process.HasExited) {
                try { $process.Kill() } catch [InvalidOperationException] {
                    if (!$process.HasExited) { throw }
                }
                if (!$process.WaitForExit(1000)) {
                    throw "Could not stop version check for '$Executable'."
                }
            }
        } finally {
            foreach ($stream in $streams) { $stream.Reader.Dispose() }
            $process.Dispose()
        }
    }
}

function Invoke-WingetInstall([string]$Executable, [string]$PackageId) {
    $PSNativeCommandUseErrorActionPreference = $false
    & $Executable install --id $PackageId --exact --source winget --scope user --no-upgrade --disable-interactivity --skip-dependencies
    $exitCode = Get-Variable LASTEXITCODE -Scope Global -ValueOnly -ErrorAction SilentlyContinue
    if ($exitCode -ne 0) {
        throw "winget failed for '$PackageId' (exit code $exitCode)."
    }
}

function Invoke-ToolChecks($Selected) {
    $winget = $null
    foreach ($tool in $Selected) {
        $application = Find-Application $tool.Aliases
        if ($DryRun) {
            if ($application) {
                Write-Output "Would check version for $($tool.Id): $application"
            } elseif ($InstallDeps -and $tool.WingetId -ne '-') {
                Write-Output "Would request user-scope install for $($tool.Id) via winget: $($tool.WingetId)"
            } else {
                Write-Output "Missing tool: $($tool.Id)"
            }
            continue
        }

        if (!$application -and $InstallDeps -and $tool.WingetId -ne '-') {
            if (!$winget) {
                $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
                try {
                    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
                    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
                        throw 'Run dependency installation from a non-elevated PowerShell session.'
                    }
                } finally {
                    $identity.Dispose()
                }
                $winget = Find-Application @('winget')
                if (!$winget) { throw 'winget is required to install missing dependencies.' }
            }
            Invoke-WingetInstall $winget $tool.WingetId
            $application = Find-Application $tool.Aliases
            if (!$application) {
                Write-Warning "$($tool.Id) is unavailable on the current PATH after winget. Check it in a new session."
                continue
            }
        }

        if ($application) {
            $version = Invoke-VersionProbe $application $tool.VersionArguments
            Write-Output "$($tool.Id): $version"
        } elseif ($InstallDeps) {
            Write-Warning "$($tool.Id) is missing and has no winget package in tools.tsv."
        } else {
            Write-Output "Missing tool: $($tool.Id)"
        }
    }
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'This installer requires Windows.'
}
if ($Uninstall -and ($Update -or $InstallDeps)) {
    throw '-Uninstall conflicts with -Update and -InstallDeps.'
}
if ($PSBoundParameters.ContainsKey('Tools') -and $Profile -ne 'custom') {
    throw '-Tools requires -Profile custom.'
}
if ($Profile -eq 'custom' -and [string]::IsNullOrWhiteSpace(($Tools -join ','))) {
    throw '-Profile custom requires a comma-separated -Tools list.'
}

$provider = $null
$drive = $null
$parentPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath(
    $Target, [ref]$provider, [ref]$drive)
if ($provider.Name -ne 'FileSystem' -or $parentPath -match '^\\\\[?.]\\') {
    throw '-Target must be a Windows filesystem directory.'
}
$parentPath = [IO.Path]::GetFullPath($parentPath)
if ($parentPath.Length -gt [IO.Path]::GetPathRoot($parentPath).Length) {
    $parentPath = $parentPath.TrimEnd('\')
}
$destination = Join-Path $parentPath 'kilibri'
$destinationItem = Get-SafeItem $destination
if ($null -ne $destinationItem -and $destinationItem -isnot [IO.DirectoryInfo]) {
    throw "Target is occupied by a file: $destination"
}

$architecture = $env:PROCESSOR_ARCHITEW6432
if (!$architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
Write-Output "System: Windows $([Environment]::OSVersion.Version) ($architecture); PowerShell $($PSVersionTable.PSVersion)"

if ($Uninstall) {
    if ($null -eq $destinationItem) {
        Write-Output "KiLibri is already absent: $destination"
        return
    }
    $installed = Read-ManagedInventory $destinationItem
    if ($DryRun) {
        Write-Output "Would uninstall KiLibri: $destination"
        return
    }

    $backup = Join-Path $parentPath ('.kilibri-remove-' + [guid]::NewGuid().ToString('N'))
    [void](Get-SafeItem $destination)
    [IO.Directory]::Move($destination, $backup)
    try {
        $retired = Get-SafeItem $backup
        Assert-Inventory $installed (Read-ManagedInventory $retired)
    } catch {
        Restore-Installation $backup $destination
        throw
    }
    try {
        Remove-CheckedTree $retired $installed
    } catch {
        throw "Uninstall cleanup failed. Remaining files are at '$backup'. $($_.Exception.Message)"
    }
    Write-Output "Uninstalled KiLibri: $destination"
    return
}

$sourcePath = [IO.Directory]::GetParent($PSScriptRoot).FullName
$sourceItem = Get-SafeItem $sourcePath
if ($sourceItem -isnot [IO.DirectoryInfo]) { throw "Source directory is missing: $sourcePath" }

$installed = $null
if ($null -ne $destinationItem) {
    $installed = Read-ManagedInventory $destinationItem
}
if ($sourcePath -eq $destination) {
    $payload = $installed
} else {
    $comparison = [StringComparison]::OrdinalIgnoreCase
    if ($destination.StartsWith("$sourcePath\", $comparison) -or
        $sourcePath.StartsWith("$destination\", $comparison)) {
        throw 'Source and destination directories overlap.'
    }
    $payload = Get-Inventory $sourceItem -Source
}
Assert-Payload $payload
$catalog = Read-ToolCatalog (Join-Path $sourcePath 'scripts\tools.tsv')
$selected = @(Select-Tools $catalog)

$action = 'install'
if ($null -ne $installed) {
    $changed = $payload.Count -ne $installed.Count
    foreach ($path in $payload.Keys) {
        if ($payload[$path] -ne $installed[$path]) {
            $changed = $true
            break
        }
    }
    if (!$changed) {
        $action = 'keep'
    } elseif ($Update) {
        $action = 'update'
    } else {
        throw "KiLibri already exists at '$destination'. Use -Update to replace it."
    }
}

$toolList = if ($selected.Count) { ($selected | ForEach-Object Id) -join ', ' } else { 'none' }
Write-Output "Profile: $Profile; tools: $toolList"
if ($DryRun) {
    Write-Output "Would $action KiLibri: $destination"
    Invoke-ToolChecks $selected
    return
}
if ($action -eq 'keep') {
    Invoke-ToolChecks $selected
    Write-Output "KiLibri is already up to date: $destination"
    return
}

[void](Get-SafeItem $parentPath)
[void][IO.Directory]::CreateDirectory($parentPath)
[void](Get-SafeItem $parentPath)
$stage = Join-Path $parentPath ('.kilibri-stage-' + [guid]::NewGuid().ToString('N'))
$backup = Join-Path $parentPath ('.kilibri-backup-' + [guid]::NewGuid().ToString('N'))
$ownsStage = $false
$movedOld = $false
try {
    New-Item -ItemType Directory -Path $stage | Out-Null
    $ownsStage = $true
    Copy-Payload $sourcePath $stage $payload
    Invoke-ToolChecks $selected
    Assert-Inventory $payload (Read-ManagedInventory (Get-SafeItem $stage))
    if ($action -eq 'update') {
        Assert-Inventory $installed (Read-ManagedInventory (Get-SafeItem $destination))
        [IO.Directory]::Move($destination, $backup)
        $movedOld = $true
        Assert-Inventory $installed (Read-ManagedInventory (Get-SafeItem $backup))
    }
    [void](Get-SafeItem $destination)
    [IO.Directory]::Move($stage, $destination)
    $ownsStage = $false
} catch {
    if ($movedOld) { Restore-Installation $backup $destination }
    throw
} finally {
    if ($ownsStage) {
        try {
            $leftover = Get-SafeItem $stage
            if ($null -ne $leftover) { Remove-CheckedTree $leftover }
        } catch {
            Write-Warning "Staging cleanup failed at '$stage'. $($_.Exception.Message)"
        }
    }
}

if ($movedOld) {
    try {
        $retired = Get-SafeItem $backup
        Assert-Inventory $installed (Read-ManagedInventory $retired)
        Remove-CheckedTree $retired $installed
    } catch {
        throw "KiLibri was updated, but backup cleanup failed at '$backup'. $($_.Exception.Message)"
    }
}
Write-Output "Completed KiLibri operation '$action': $destination"
