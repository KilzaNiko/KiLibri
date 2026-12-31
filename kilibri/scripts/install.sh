#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C
die() { echo "KiLibri: $*" >&2; exit 1; }
target= profile=minimal tools= dry=0 deps=0 update=0 uninstall=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --target) target=$2; shift ;;
    --profile) profile=$2; shift ;;
    --tools) tools=$2; shift ;;
    --dry-run) dry=1 ;;
    --install-deps) deps=1 ;;
    --update) update=1 ;;
    --uninstall) uninstall=1 ;;
    *) die "Unknown argument: $1" ;;
  esac
  shift
done
[ -n "$target" ] || die '--target DIR required'
(( !uninstall || !(update || deps) )) || die 'Conflicting operations'
case "$profile" in
  custom) [[ $tools =~ ^[a-z0-9-]+(,[a-z0-9-]+)*$ ]] || die 'Expected --tools id,id' ;;
  minimal|recommended|developer|data|multimedia|full) [ -z "$tools" ] || die 'Use custom for --tools' ;;
  *) die 'Invalid profile' ;;
esac
src=$(cd -P -- "$(dirname -- "$0")/.." && pwd -P)
if [[ $target =~ ^[A-Za-z]:/ ]] && command -v cygpath >/dev/null; then target=$(cygpath -u "$target"); fi
case "$target" in /*) ;; *) target="$PWD/$target" ;; esac
target=${target%/}
ancestor=$target
while [ -n "$ancestor" ]; do
  [ ! -L "$ancestor" ] || die "Linked target: $ancestor"
  ancestor=${ancestor%/*}
done
dest=$target/kilibri
marker=.kilibri-sha256
[ ! -L "$dest" ] || die 'Linked installation'
if command -v sha256sum >/dev/null; then hash=(sha256sum); else hash=(shasum -a 256); fi

# Rebuild the inventory, never execute or dereference paths from a manifest.
inventory() (
  cd -- "$1" || exit 1
  find . -mindepth 1 -print0 | while IFS= read -r -d '' f; do
    [[ $f =~ ^\./[a-zA-Z0-9._/-]+$ ]] && [ ! -L "$f" ] || exit 1
    if [ "$f" = "./$marker" ]; then continue
    elif [ -d "$f" ]; then echo "dir $f"
    elif [ -f "$f" ]; then "${hash[@]}" "$f" || exit 1
    else exit 1
    fi
  done | sort
)
verify() {
  [ -f "$1/$marker" ] && [ -f "$1/SKILL.md" ] &&
    inventory "$1" | cmp -s - "$1/$marker" || die "Unmanaged or modified installation: $1"
}
echo "$(uname -s) $(uname -m) | $profile | $dest"
if [ -e "$dest" ]; then verify "$dest"; fi
if (( uninstall )); then
  echo "Uninstall $dest"
  if (( !dry )) && [ -d "$dest" ]; then rm -rf -- "$dest"; fi
  exit 0
fi

manager=none
if command -v brew >/dev/null; then manager=brew
elif command -v apt-get >/dev/null; then manager=apt
fi
packages=()
seen=,
while IFS=$'\t' read -r id group aliases arg winget brew apt || [ -n "$id" ]; do
  [[ $id =~ ^[a-z0-9][a-z0-9-]*$ && $aliases =~ ^[a-z0-9][a-z0-9.,_-]*$ && $arg =~ ^[-a-z0-9]+$ ]] || die 'Invalid catalog row'
  apt=${apt%$'\r'}
  seen="$seen$id,"
  case "$profile" in
    minimal) continue ;;
    full) ;;
    custom) [[ ,$tools, == *",$id,"* ]] || continue ;;
    *) [[ $group == recommended || $group == "$profile" ]] || continue ;;
  esac
  IFS=, read -ra names <<< "$aliases"
  binary=
  for name in "${names[@]}"; do
    binary=$(type -P "$name" || true)
    [[ $binary == /* && $binary != "$PWD/"* ]] && break
    binary=
  done
  if [ -n "$binary" ]; then
    if (( dry )); then echo "Would check $id at $binary"; continue; fi
    version=$(cd "$src" && "$binary" "$arg" 2>&1) || die "Version check failed for $id"
    printf '%s %s\n' "$id" "${version%%$'\n'*}"
  else
    package=-
    case "$manager" in brew) package=$brew ;; apt) package=$apt ;; esac
    echo "Missing $id ($manager $package)"
    if [[ $package != - ]]; then
      [[ $package =~ ^[a-z0-9][a-z0-9.+-]*$ ]] || die 'Invalid package'
      packages+=("$package")
    elif (( deps )); then die "No supported package for $id"
    fi
  fi
done < "$src/scripts/tools.tsv"
IFS=, read -ra requested <<< "$tools"
for id in ${requested[@]+"${requested[@]}"}; do [[ $seen == *",$id,"* ]] || die "Unknown tool: $id"; done
if (( dry )); then echo 'Dry run. No changes.'; exit 0; fi
mkdir -p -- "$target"
parent=$(cd -P -- "$target" && pwd -P)
[[ $parent/ != "$src/"* && $parent/kilibri != "$src" ]] || die 'Overlapping installation'
stage=$(mktemp -d "$parent/.kilibri.XXXXXXXX")
cleanup() {
  if [ -d "$stage/old" ]; then echo "Previous installation in $stage/old" >&2
  else rm -rf -- "$stage"
  fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
mkdir "$stage/new"
cp -R "$src/SKILL.md" "$src/references" "$src/scripts" "$stage/new/"
if [ -f "$src/LICENSE" ]; then cp "$src/LICENSE" "$stage/new/"; fi
find "$stage/new" -type d -name __pycache__ -prune -exec rm -rf -- {} +
inventory "$stage/new" > "$stage/new/$marker"
verify "$stage/new"
same=0
if [ -d "$dest" ]; then
  if cmp -s "$stage/new/$marker" "$dest/$marker"; then same=1
  elif (( !update )); then die 'Use --update for a different version'
  fi
fi
if (( deps )) && [ -n "${packages[0]:-}" ]; then
  case "$manager" in
    brew) HOMEBREW_NO_AUTO_UPDATE=1 brew install "${packages[@]}" ;;
    apt) apt-get install --no-remove "${packages[@]}" ;;
  esac
fi
if (( same )); then echo 'Already installed'; exit 0; fi
if [ -e "$dest" ]; then verify "$dest"; mv -- "$dest" "$stage/old"; fi
if ! mv -- "$stage/new" "$dest"; then
  if [ -d "$stage/old" ] && [ ! -e "$dest" ]; then mv -- "$stage/old" "$dest"; fi
  die 'Activation failed'
fi
if [ -d "$stage/old" ]; then verify "$stage/old"; rm -rf -- "$stage/old"; fi
echo "Installed $dest"
