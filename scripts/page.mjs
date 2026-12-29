import { readFile } from 'node:fs/promises';

// Assemble both editions from the same static templates. The practice scenes
// and their drawings ship in the initial response without another request.
const read = (file) => readFile(new URL('../docs/' + file, import.meta.url), 'utf8');
export async function page() {
  const [base, practice, pictures, fare, study, orders, orderStyles] = await Promise.all([
    read('index.html'),
    read('practice.html'),
    read('practice.svg'),
    read('fare.html'),
    read('study.html'),
    read('order-check/view.html'),
    read('order-check/view.css'),
  ]);
  return base
    .replace('<!-- practice -->', () => practice)
    .replace('<!-- fare -->', () => fare)
    .replace('<!-- study -->', () => study)
    .replace('<!-- order-check -->', () => '<style>' + orderStyles + '</style>' + orders)
    .replace('<!-- drawings -->', () => pictures);
}
export async function styles() {
  return (
    await Promise.all([read('style.css'), read('practice.css'), read('activities.css')])
  ).join('\n');
}
