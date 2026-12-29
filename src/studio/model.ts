/** Project document for thermal desalination. Each process keeps its own inputs under its own key; only the selected
 *  process is validated and calculated. All four processes are implemented. */
import { BLANK_COMPARE, BLANK_MED, BLANK_MSF, BLANK_MVC, BLANK_TVC } from './blank.ts';
import { DEFAULT_COMPARE, validateCompare, type CompareInput } from './compare.ts';
import { DEFAULT_MED, type MedInput } from './med/model.ts';
import { DEFAULT_MSF, type MsfInput } from './msf/model.ts';
import { DEFAULT_MVC, type MvcInput } from './mvc/model.ts';
import { DEFAULT_TVC, type TvcInput } from './tvc/model.ts';

export const PROCESSES = {
  med: { label: 'MED', long: 'Multi-effect distillation', ready: true },
  msf: { label: 'MSF', long: 'Multi-stage flash', ready: true },
  mvc: { label: 'MVC', long: 'Mechanical vapour compression', ready: true },
  tvc: { label: 'TVC', long: 'Thermal vapour compression (MED-TVC)', ready: true },
} as const;
export type ProcessKind = keyof typeof PROCESSES;
export const PROCESS_KINDS = Object.keys(PROCESSES) as ProcessKind[];

export interface StudioConfig {
  name: string;
  process: ProcessKind;
  med: MedInput;
  msf: MsfInput;
  mvc: MvcInput;
  tvc: TvcInput;
  compare: CompareInput;
  [k: string]: unknown;
}
export interface ProjectPayload { schema: 1; config: StudioConfig; [k: string]: unknown }

export const DEFAULT_CONFIG: StudioConfig = { name: 'New project', process: 'med', med: DEFAULT_MED, msf: DEFAULT_MSF, mvc: DEFAULT_MVC, tvc: DEFAULT_TVC, compare: DEFAULT_COMPARE };

/** What a new project starts from: every number 0, to be entered or replaced by the example. */
export const BLANK_CONFIG: StudioConfig = { name: 'New project', process: 'med', med: BLANK_MED, msf: BLANK_MSF, mvc: BLANK_MVC, tvc: BLANK_TVC, compare: BLANK_COMPARE };

/** Throws an Error with a user-facing message when the configuration cannot be accepted. Saving needs a well-formed document,
 *  not a design that solves: the workspace explains infeasible or unfinished designs as they are typed. */
export function validateConfig(c: unknown): asserts c is StudioConfig {
  if (!c || typeof c !== 'object') throw new Error('Missing project configuration.');
  const x = c as Record<string, unknown>;
  if (typeof x.name !== 'string') throw new Error('Project name is missing.');
  if (typeof x.process !== 'string' || !(x.process in PROCESSES)) throw new Error('Choose MED, MSF, MVC or TVC.');
  for (const k of ['med', 'msf', 'mvc', 'tvc'] as const) if (x[k] === null || typeof x[k] !== 'object') throw new Error(`${k.toUpperCase()} inputs are missing.`);
  if (x.compare !== undefined && (x.compare === null || typeof x.compare !== 'object')) throw new Error('Comparison settings are invalid.');
  for (const k of ['med', 'msf', 'mvc', 'tvc'] as const) for (const [f, v] of Object.entries(x[k] as Record<string, unknown>)) {
    const ok = v === undefined || v === null || typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && (Number.isNaN(v) || (v >= 0 && v <= 1e9)));
    if (!ok) throw new Error(`${k.toUpperCase()}: ${f} is not a valid number (it must be 0 or more).`);
  }
  // Comparison settings are only range-checked once a capacity has been entered.
  if (x.compare !== undefined && (x.compare as CompareInput).capacity > 0) validateCompare(x.compare as CompareInput);
}
export const normalizeConfig = (c: Partial<StudioConfig>): StudioConfig => ({ ...DEFAULT_CONFIG, ...c, med: { ...DEFAULT_MED, ...(c.med ?? {}) }, msf: { ...DEFAULT_MSF, ...(c.msf ?? {}) }, mvc: { ...DEFAULT_MVC, ...(c.mvc ?? {}) }, tvc: { ...DEFAULT_TVC, ...(c.tvc ?? {}) }, compare: { ...DEFAULT_COMPARE, ...(c.compare ?? {}) } });
