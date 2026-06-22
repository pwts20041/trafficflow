type ZoneShape = { points?: unknown[] };

export function hasConfiguredZones(entryZones: unknown, exitZones: unknown): boolean {
  const entry = (Array.isArray(entryZones) ? entryZones : []) as ZoneShape[];
  const exit = (Array.isArray(exitZones) ? exitZones : []) as ZoneShape[];
  const valid = (zones: ZoneShape[]) =>
    zones.some((z) => Array.isArray(z.points) && z.points.length >= 3);
  return valid(entry) && valid(exit);
}

export function zonesConfiguredMessage(): string {
  return 'Configure entry and exit zones on the project intersection before running AI counting.';
}
