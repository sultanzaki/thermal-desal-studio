/** Project document for thermal desalination. Each process keeps its own inputs under its own key; only the selected
 *  process is validated and calculated. MED is implemented; MSF, MVC and TVC are added in later phases. */
import { DEFAULT_MED, MedError, validateMed, type MedInput } from './med/model.ts';

export const PROCESSES = {
  med: { label: 'MED', long: 'Multi-effect distillation', ready: true },
  msf: { label: 'MSF', long: 'Multi-stage flash', ready: false },
  mvc: { label: 'MVC', long: 'Mechanical vapour compression', ready: false },
  tvc: { label: 'TVC', long: 'Thermal vapour compression (MED-TVC)', ready: false },
} as const;
export type ProcessKind = keyof typeof PROCESSES;
export const PROCESS_KINDS = Object.keys(PROCESSES) as ProcessKind[];

export interface StudioConfig {
  name: string;
  process: ProcessKind;
  med: MedInput;
  [k: string]: unknown;
}
export interface ProjectPayload { schema: 1; config: StudioConfig; [k: string]: unknown }

export const DEFAULT_CONFIG: StudioConfig = { name: 'New project', process: 'med', med: DEFAULT_MED };

/** Throws an Error with a user-facing message when the configuration cannot be accepted. */
export function validateConfig(c: unknown): asserts c is StudioConfig {
  if (!c || typeof c !== 'object') throw new Error('Missing project configuration.');
  const x = c as Record<string, unknown>;
  if (typeof x.name !== 'string') throw new Error('Project name is missing.');
  if (typeof x.process !== 'string' || !(x.process in PROCESSES)) throw new Error('Choose MED, MSF, MVC or TVC.');
  if (x.med === null || typeof x.med !== 'object') throw new Error('MED inputs are missing.');
  try { validateMed(x.med as MedInput); } catch (e) { if (e instanceof MedError) throw new Error(e.message); throw e; }
}
export const normalizeConfig = (c: Partial<StudioConfig>): StudioConfig => ({ ...DEFAULT_CONFIG, ...c, med: { ...DEFAULT_MED, ...(c.med ?? {}) } });
