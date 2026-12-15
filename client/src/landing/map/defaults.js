/** Shared, dependency-free map defaults (safe to import from the main bundle). */
export const DEFAULT_LAYERS = {
  buildings: true,
  roads: true,
  zones: true,
  markers: true,
  links: true,
  heatPoi: false,
  heatParts: false,
  coverage: false,
};

/** Control-room map: flat, network-focused. */
export const MONITOR_LAYERS = { ...DEFAULT_LAYERS, buildings: false, heatParts: true };
