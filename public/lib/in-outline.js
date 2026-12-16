// Whether a point lies inside a suburb outline. Shared by the build (which stops belong to a suburb) and the
// suburb page (whether an address is in the suburb).

/** Ray casting on a GeoJSON Polygon or MultiPolygon ([lng, lat] rings; holes count as outside). */
export function inOutline(outline, [lat, lng]) {
  if (!outline?.coordinates) return false;
  const polys = outline.type === 'Polygon' ? [outline.coordinates] : outline.type === 'MultiPolygon' ? outline.coordinates : [];
  const inRing = (ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; } return c; };
  return polys.some((rings) => inRing(rings[0]) && !rings.slice(1).some(inRing));
}

