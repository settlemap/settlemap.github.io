#!/bin/sh
# Builds local OSRM routing for driving and cycling over greater Melbourne and Geelong, for commute-road.mjs.
# Needs osmium and Docker, and data/osm/australia-latest.osm.pbf from Geofabrik (OpenStreetMap, ODbL).
# Clips to the commute grid's box with a margin, so the build fits a small Docker VM.
# Then serves car on :5101 and bike on :5102 (stop with: docker rm -f sm-osrm-car sm-osrm-bike).
set -e
cd "$(dirname "$0")/../data/osm"
IMG=ghcr.io/project-osrm/osrm-backend:latest
[ -f melb.osm.pbf ] || osmium extract -b 143.2,-39.0,146.6,-36.9 australia-latest.osm.pbf -o melb.osm.pbf --overwrite
for m in car bicycle; do
  mkdir -p "$m" && cp -n melb.osm.pbf "$m/melb.osm.pbf" 2>/dev/null || true
  if [ ! -f "$m/melb.osrm.mldgr" ]; then
    docker run --rm -v "$PWD/$m:/d" $IMG osrm-extract -p /opt/$m.lua /d/melb.osm.pbf
    docker run --rm -v "$PWD/$m:/d" $IMG osrm-partition /d/melb.osrm
    docker run --rm -v "$PWD/$m:/d" $IMG osrm-customize /d/melb.osrm
  fi
done
docker rm -f sm-osrm-car sm-osrm-bike >/dev/null 2>&1 || true
docker run -d --name sm-osrm-car -p 127.0.0.1:5101:5000 -v "$PWD/car:/d" $IMG osrm-routed --algorithm mld --max-table-size 10000 /d/melb.osrm
docker run -d --name sm-osrm-bike -p 127.0.0.1:5102:5000 -v "$PWD/bicycle:/d" $IMG osrm-routed --algorithm mld --max-table-size 10000 /d/melb.osrm
