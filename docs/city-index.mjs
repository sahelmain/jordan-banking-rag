// CLI and standalone previews use the complete snapshot. The web build splits
// these same groups and keeps the spelling and state with each city.
import { cityGroups as normalized, countries } from './place-data.mjs';
import { spellings, stateGroups } from './place-labels.mjs';
import { normalize } from './text.mjs';

export { countries };
export const deferred = null;

function prepare() {
  const pretty = new Map(),
    states = new Map();
  for (const [country, group] of spellings)
    for (const display of group.split('|')) {
      const key = country + '|' + normalize(display);
      pretty.set(key, pretty.has(key) ? null : display);
    }
  for (const [state, group] of stateGroups)
    for (const key of group.split('|')) {
      const prior = states.get(key);
      states.set(key, prior ? prior + ' ' + state : state);
    }
  const groups = new Map();
  for (const [code, names] of normalized)
    for (const name of names.split('|')) {
      const state = code === 'US' && states.get(name);
      const id = state ? code + ' ' + state : code;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(pretty.get(code + '|' + name) || name);
    }
  return [...groups].map(([id, names]) => {
    const code = id.slice(0, 2),
      state = id.slice(3);
    return state ? [code, names.join('|'), state] : [code, names.join('|')];
  });
}
export const cityGroups = prepare();
