/** Project document for thermal desalination. The numerical engines (MED, MSF, MVC/TVC) are added per process, each with its
 *  own reference case and tests; this module only owns the shape of the saved document and what the server accepts. */
export const PROCESSES = {
  med: { label: 'MED', long: 'Multi-effect distillation' },
  msf: { label: 'MSF', long: 'Multi-stage flash' },
  mvc: { label: 'MVC', long: 'Mechanical vapour compression' },
  tvc: { label: 'TVC', long: 'Thermal vapour compression (MED-TVC)' },
} as const;
export type ProcessKind = keyof typeof PROCESSES;
export const PROCESS_KINDS = Object.keys(PROCESSES) as ProcessKind[];

export interface StudioConfig {
  name: string;
  process: ProcessKind;
  /** Seawater feed to the plant, m³/h. */
  feed: number;
  /** Feed salinity as TDS, mg/L. */
  tds: number;
  /** Seawater inlet temperature, °C. */
  temp: number;
  [k: string]: unknown;
}
export interface ProjectPayload { schema: 1; config: StudioConfig; [k: string]: unknown }

export const DEFAULT_CONFIG: StudioConfig = { name: 'New project', process: 'med', feed: 500, tds: 45000, temp: 28 };

const RANGES: Array<[keyof StudioConfig & string, string, number, number]> = [['feed', 'Feed flow', 0.01, 1_000_000], ['tds', 'Feed TDS', 1000, 80000], ['temp', 'Seawater temperature', 0, 45]];

/** Throws an Error with a user-facing message when the configuration cannot be accepted. */
export function validateConfig(c: unknown): asserts c is StudioConfig {
  if (!c || typeof c !== 'object') throw new Error('Missing project configuration.');
  const x = c as Record<string, unknown>;
  if (typeof x.name !== 'string') throw new Error('Project name is missing.');
  if (typeof x.process !== 'string' || !(x.process in PROCESSES)) throw new Error('Choose MED, MSF, MVC or TVC.');
  for (const [k, label, lo, hi] of RANGES) {
    const v = x[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${label} must be between ${lo} and ${hi}.`);
  }
}
export const normalizeConfig = (c: Partial<StudioConfig>): StudioConfig => ({ ...DEFAULT_CONFIG, ...c });
