#!/bin/sh
# Win table over all maps and classes, one process each, capped at a minute: sh scripts/table.sh [seeds] [difficulty]
for m in gate cistern clockwork; do
  for c in ranger warden alchemist storm; do timeout 55 node scripts/summary.js $m ${1:-2} $c ${2:-normal} & done
  timeout 55 node scripts/summary.js $m 3 idle ${2:-normal} &
done; wait
