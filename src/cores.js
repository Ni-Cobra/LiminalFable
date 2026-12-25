// How many workers there may be at once. A phone says it has eight cores, but most of them are slow ones, all of them get hot together, and
// the sound and the picture want the few that are not: there, less is asked for at a time. Main thread only.
export const PHONE = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
const cores = globalThis.navigator?.hardwareConcurrency || 4;
// spare: how many cores to leave to everybody else; phone: how many workers at the most on one
export const workers = (spare, phone) => Math.max(1, Math.min(PHONE ? phone : 4, cores - spare));
