// A bit per bucket lets the page rule out place-name prefixes immediately.
// Collisions can only cause an extra wait for the complete name list.
// A match must still pass the exact lookup in places.mjs.
export function bucket(word) {
  let code = 0;
  for (let i = 0; i < word.length; i++) code = (code * 31 + word.charCodeAt(i)) & 65535;
  return code;
}
