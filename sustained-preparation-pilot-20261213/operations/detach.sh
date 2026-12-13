#!/usr/bin/env bash
set -euo pipefail
sock=$1
shift
# A private tmux server survives the client session, and exits once its only job ends.
test ! -e "$sock"
tmux -f /dev/null -S "$sock" new-session -d -s attended "$@"
tmux -S "$sock" display-message -p '#{pid} #{pane_pid}'
