#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

# Arguments are explicit so tests can use temporary files and mocked OS commands.
ensure_swap() {
  local swapfile=$1 fstab=$2
  local required_kib=1048576 available_kib entry active
  entry=$(awk -v path="$swapfile" '
    $1 == path { count++; if ($3 == "swap") valid++ }
    END {
      if (!count) print "absent"
      else if (count == 1 && valid == 1) print "present"
      else print "conflict"
    }
  ' "$fstab")
  [[ "$entry" != conflict ]] || fail "Conflicting fstab entries for $swapfile"

  if [[ ! -e "$swapfile" && ! -L "$swapfile" ]]; then
    available_kib=$(df -Pk -- "$(dirname "$swapfile")" | awk 'NR == 2 { print $4 }')
    [[ "$available_kib" =~ ^[0-9]+$ ]] || fail "Cannot determine free disk space"
    # Leave at least 1 GiB available for application files after allocating swap.
    (( available_kib >= 2 * required_kib )) || fail "Need 2 GiB free before provisioning 1 GiB of swap"

    # Use real allocated blocks (not a sparse file); create with restrictive
    # permissions before writing any data. Never overwrite an existing file.
    (umask 077; set -o noclobber; : > "$swapfile")
    if ! dd if=/dev/zero of="$swapfile" bs=1M count=1024 conv=notrunc status=none ||
       ! mkswap -- "$swapfile" >/dev/null; then
      rm -f -- "$swapfile"
      fail "Could not create swap file"
    fi
  fi

  [[ -f "$swapfile" && ! -L "$swapfile" ]] || fail "Unsafe swap path: $swapfile"
  [[ $(stat -c '%u:%g:%a:%h' -- "$swapfile") == '0:0:600:1' ]] ||
    fail "Swap file must be root-owned, mode 0600, with one hard link"
  (( $(stat -c %s -- "$swapfile") >= required_kib * 1024 )) ||
    fail "Existing swap file is smaller than 1 GiB; inspect it manually"

  active=$(swapon --show=NAME --noheadings --raw)
  if ! grep -Fxq -- "$swapfile" <<< "$active"; then
    [[ $(blkid -p -s TYPE -o value -- "$swapfile") == swap ]] ||
      fail "Existing file is not formatted as swap; inspect it manually"
    swapon -- "$swapfile"
  fi
  if [[ "$entry" == absent ]]; then
    printf '\n%s none swap sw,nofail 0 0\n' "$swapfile" >> "$fstab"
  fi
  echo "Disk-backed swap is active and configured for reboot: $swapfile"
}

configure_build_memory() {
  local meminfo=$1 swapfile=$2 fstab=$3 mem_kib
  mem_kib=$(awk '$1 == "MemTotal:" { print $2; exit }' "$meminfo")
  [[ "$mem_kib" =~ ^[0-9]+$ ]] || fail "Unable to determine physical memory"

  if (( mem_kib < 1048576 )); then
    ensure_swap "$swapfile" "$fstab"
    # EB performs its own locked production bundle install after prebuild.
    # Local config is read by that invocation; a shell export would not persist.
    bundle config set --local jobs 1
  elif [[ -e "$swapfile" || -L "$swapfile" ]]; then
    # Keep a previously managed swap file active after a future instance resize.
    ensure_swap "$swapfile" "$fstab"
  else
    echo "At least 1 GiB physical memory; no additional swap required"
  fi
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  [[ $(id -u) == 0 ]] || fail "Elastic Beanstalk prebuild hook must run as root"
  # Serialize provisioning in case two platform operations overlap.
  exec 9>/run/lock/luismercado-build-memory.lock
  flock -x 9
  configure_build_memory /proc/meminfo /swapfile-apa-extra /etc/fstab
fi
