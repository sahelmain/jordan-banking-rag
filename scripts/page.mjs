import { readFile } from 'node:fs/promises';

// Assemble both editions from the same static templates. The practice scenes
// and their drawings ship in the initial response without another request.
const read = (file) => readFile(new URL('../docs/' + file, import.meta.url), 'utf8');
export async function page() {
  const [base, practice, pictures, fare, study] = await Promise.all([
    read('index.html'),
    read('practice.html'),
    read('practice.svg'),
    read('fare.html'),
    read('study.html'),
  ]);
  return base
    .replace('<!-- practice -->', () => practice)
    .replace('<!-- fare -->', () => fare)
    .replace('<!-- study -->', () => study)
    .replace('<!-- drawings -->', () => pictures);
}
export async function styles() {
  return (
    await Promise.all([read('style.css'), read('practice.css'), read('activities.css')])
  ).join('\n');
}
