#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source .platform/hooks/prebuild/00_configure_build_memory.sh
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
swapfile="$scratch/swapfile"
fstab="$scratch/fstab"
meminfo="$scratch/meminfo"
calls="$scratch/calls"
active_log="$scratch/active"
signature="$scratch/signature"

# Mock privileged operations only. No changes to real swap, fstab, or Bundler.
df() { printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\nmock 5000000 0 %s 0%% /\n' "$free_kib"; }
dd() { echo dd >> "$calls"; truncate -s 1073741824 "$swapfile"; }
mkswap() { echo mkswap >> "$calls"; touch "$signature"; }
swapon() {
  if [[ $1 == --show=NAME ]]; then cat "$active_log"; else
    echo swapon >> "$calls"
    echo "$swapfile" >> "$active_log"
  fi
}
blkid() { [[ -f "$signature" ]] && echo swap; }
stat() {
  # Emulate root ownership; validate real file mode, link count and size.
  if [[ $2 == '%u:%g:%a:%h' ]]; then
    printf '0:0:%s\n' "$(command stat -c '%a:%h' -- "$swapfile")"
  else
    command stat "$@"
  fi
}
bundle() { echo "bundle $*" >> "$calls"; }

reset_case() {
  rm -f -- "$swapfile" "$signature"
  : > "$calls"
  printf '/dev/zram0\n' > "$active_log"
  printf '/dev/zram0 none swap defaults 0 0\n' > "$fstab"
  printf 'MemTotal: 469000 kB\n' > "$meminfo"
  free_kib=3000000
}
run_hook() { configure_build_memory "$meminfo" "$swapfile" "$fstab"; }
expect_failure() {
  if (run_hook) > "$scratch/error" 2>&1; then
    echo 'Expected hook failure' >&2
    exit 1
  fi
}
assert_count() { [[ $(grep -Fxc -- "$1" "$2" || true) == "$3" ]]; }

reset_case
run_hook
run_hook
assert_count dd "$calls" 1
assert_count mkswap "$calls" 1
assert_count swapon "$calls" 1
assert_count 'bundle config set --local jobs 1' "$calls" 2
assert_count "$swapfile none swap sw,nofail 0 0" "$fstab" 1
assert_count '/dev/zram0 none swap defaults 0 0' "$fstab" 1
assert_count /dev/zram0 "$active_log" 1

# Reboot: existing persisted swap becomes active again without rewriting it.
printf '/dev/zram0\n' > "$active_log"
run_hook
assert_count dd "$calls" 1
assert_count swapon "$calls" 2
assert_count "$swapfile none swap sw,nofail 0 0" "$fstab" 1

# Recovery file already exists and is active, but fstab entry is missing.
reset_case
(umask 077; truncate -s 1073741824 "$swapfile")
touch "$signature"
echo "$swapfile" >> "$active_log"
run_hook
assert_count dd "$calls" 0
assert_count swapon "$calls" 0
assert_count "$swapfile none swap sw,nofail 0 0" "$fstab" 1

# Larger instance needs no swap or build tuning.
reset_case
printf 'MemTotal: 2097152 kB\n' > "$meminfo"
run_hook
[[ ! -e "$swapfile" && ! -s "$calls" ]]

# Fail closed on low disk, malformed fstab, wrong permissions, symlinks,
# undersized files, or an unrelated file occupying the managed path.
reset_case
free_kib=2000000
expect_failure
[[ ! -e "$swapfile" && ! -s "$calls" ]]

reset_case
echo "$swapfile /mnt ext4 defaults 0 0" >> "$fstab"
expect_failure
[[ ! -e "$swapfile" && ! -s "$calls" ]]

reset_case
truncate -s 1073741824 "$swapfile"
chmod 0644 "$swapfile"
expect_failure
[[ ! -s "$calls" ]]

reset_case
ln -s "$fstab" "$swapfile"
expect_failure
[[ -L "$swapfile" && ! -s "$calls" ]]

reset_case
(umask 077; truncate -s 1024 "$swapfile")
expect_failure
[[ ! -s "$calls" ]]

reset_case
(umask 077; truncate -s 1073741824 "$swapfile")
expect_failure
[[ ! -s "$calls" ]]

echo 'Build memory regression tests passed'
