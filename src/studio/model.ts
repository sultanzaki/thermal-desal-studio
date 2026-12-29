/** Project document for thermal desalination. Each process keeps its own inputs under its own key; only the selected
 *  process is validated and calculated. MED is implemented; MSF, MVC and TVC are added in later phases. */
import { DEFAULT_MED, MedError, validateMed, type MedInput } from './med/model.ts';
import { DEFAULT_MSF, MsfError, validateMsf, type MsfInput } from './msf/model.ts';

export const PROCESSES = {
  med: { label: 'MED', long: 'Multi-effect distillation', ready: true },
  msf: { label: 'MSF', long: 'Multi-stage flash', ready: true },
  mvc: { label: 'MVC', long: 'Mechanical vapour compression', ready: false },
  tvc: { label: 'TVC', long: 'Thermal vapour compression (MED-TVC)', ready: false },
} as const;
export type ProcessKind = keyof typeof PROCESSES;
export const PROCESS_KINDS = Object.keys(PROCESSES) as ProcessKind[];

export interface StudioConfig {
  name: string;
  process: ProcessKind;
  med: MedInput;
  msf: MsfInput;
  [k: string]: unknown;
}
export interface ProjectPayload { schema: 1; config: StudioConfig; [k: string]: unknown }

export const DEFAULT_CONFIG: StudioConfig = { name: 'New project', process: 'med', med: DEFAULT_MED, msf: DEFAULT_MSF };

/** Throws an Error with a user-facing message when the configuration cannot be accepted. */
export function validateConfig(c: unknown): asserts c is StudioConfig {
  if (!c || typeof c !== 'object') throw new Error('Missing project configuration.');
  const x = c as Record<string, unknown>;
  if (typeof x.name !== 'string') throw new Error('Project name is missing.');
  if (typeof x.process !== 'string' || !(x.process in PROCESSES)) throw new Error('Choose MED, MSF, MVC or TVC.');
  for (const k of ['med', 'msf'] as const) if (x[k] === null || typeof x[k] !== 'object') throw new Error(`${k.toUpperCase()} inputs are missing.`);
  // Only the selected process has to be valid: the other one may be half-edited.
  try { if (x.process === 'med') validateMed(x.med as MedInput); if (x.process === 'msf') validateMsf(x.msf as MsfInput); }
  catch (e) { if (e instanceof MedError || e instanceof MsfError) throw new Error(e.message); throw e; }
}
export const normalizeConfig = (c: Partial<StudioConfig>): StudioConfig => ({ ...DEFAULT_CONFIG, ...c, med: { ...DEFAULT_MED, ...(c.med ?? {}) }, msf: { ...DEFAULT_MSF, ...(c.msf ?? {}) } });
