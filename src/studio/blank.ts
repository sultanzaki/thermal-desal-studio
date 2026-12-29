/** A new project starts with every number at 0; the documented example values stay available as an example, for Reset and for tests. */
import { DEFAULT_COMPARE, type CompareInput } from './compare.ts';
import { DEFAULT_MED, type MedInput } from './med/model.ts';
import { DEFAULT_MSF, type MsfInput } from './msf/model.ts';
import { DEFAULT_MVC, type MvcInput } from './mvc/model.ts';
import { DEFAULT_TVC, type TvcInput } from './tvc/model.ts';

/** Same fields as `example`, numbers set to 0; choices (feed mode, the non-equilibrium switch) are kept. Optional numbers stay unset (automatic). */
export const blankOf = <T extends object>(example: T): T => Object.fromEntries(Object.entries(example).map(([k, v]) => [k, typeof v === 'number' ? 0 : v])) as T;

/** True while none of the required numbers has been entered (0, empty or missing). */
export const isBlank = <T extends object>(input: T, example: T): boolean =>
  Object.entries(example).every(([k, v]) => typeof v !== 'number' || !((input as Record<string, unknown>)[k] as number > 0));

export const BLANK_MED: MedInput = blankOf(DEFAULT_MED);
export const BLANK_MSF: MsfInput = blankOf(DEFAULT_MSF);
export const BLANK_MVC: MvcInput = blankOf(DEFAULT_MVC);
export const BLANK_TVC: TvcInput = blankOf(DEFAULT_TVC);
export const BLANK_COMPARE: CompareInput = blankOf(DEFAULT_COMPARE);
