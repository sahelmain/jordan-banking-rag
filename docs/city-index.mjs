// Outside the static build (CLI, tests) the complete index is synchronous.
// The build supplies the same records in two parts to speed up first paint.
export { cityGroups, countries } from './place-data.mjs';
export const deferred = null;
