import { Platform } from 'react-native';

/**
 * Android draws pins into the map itself, so a picture layer added afterwards
 * covers them. There the street pictures are the map's own background instead.
 * iPhone keeps its separate layer, and gets no extra props from here.
 */
export const TILES_IN_STYLE = Platform.OS === 'android';
export function streetMapProps(tileUrl: string, paint: Record<string, number> = {}): { mapStyle?: object } {
  return TILES_IN_STYLE ? { mapStyle: {
    version: 8,
    sources: { street: { type: 'raster', tiles: [tileUrl], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
    layers: [{ id: 'street', type: 'raster', source: 'street', paint }],
  } } : {};
}
