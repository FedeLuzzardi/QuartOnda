#!/bin/sh
set -e
d=$(mktemp -d); gcc -O3 -march=native -o "$d/fdtd" "$(dirname "$0")/fdtd.c" -lm; "$d/fdtd"; rm -r "$d"
