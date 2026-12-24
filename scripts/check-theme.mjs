// Fails when a colour is written outside src/constants/Colors.js.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const palette = join(root, 'src', 'constants', 'Colors.js');
const COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(/g;

const sources = readdirSync(join(root, 'src'), { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => join(root, 'src', name))
  .filter((file) => file !== palette);

const hits = [join(root, 'App.js'), ...sources].flatMap((file) =>
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .flatMap((line, i) =>
      (line.match(COLOR) ?? []).map((color) => `${relative(root, file)}:${i + 1}: ${color}`),
    ),
);

if (hits.length) {
  console.error(hits.join('\n'));
  process.exit(1);
}
console.log('theme check passed');
