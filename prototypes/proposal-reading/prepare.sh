#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 3 ]]; then
    echo 'Usage: bash prototypes/proposal-reading/prepare.sh output-directory retained-merge.zip retained-split.zip' >&2
    exit 2
fi

prototype=$(cd "$(dirname "$0")" && pwd)
output=$1
mkdir -p "$output/maps" "$output/reviews"
cp "$prototype"/{index.html,reading.js,style.css} "$output/"
cp "$prototype/../../docs/map-first-review/artifacts/144954-map.png" "$output/maps/membership.png"
unzip -p "$prototype/../../docs/release-candidates/activity-86110949/evidence/144954-review.zip" review.md > "$output/reviews/membership.md"
unzip -p "$2" proposal-145487-destination-registered-roster-registry-67096.png > "$output/maps/merge.png"
unzip -p "$2" review.md > "$output/reviews/merge.md"
unzip -p "$3" proposal-145276-remaining-registry-66961-projected.png > "$output/maps/split-remaining.png"
unzip -p "$3" proposal-145276-destination-registry-66961-projected.png > "$output/maps/split-new.png"
unzip -p "$3" review.md > "$output/reviews/split.md"
