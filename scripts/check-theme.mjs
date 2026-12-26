// Fails when a colour is written outside src/constants/Colors.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const SOURCE = /\.(js|tsx?)$/;
const palette = join('src', 'constants', 'Colors.');
const COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(/g;

const sources = readdirSync(join(root, 'src'), { recursive: true })
  .map((name) => join('src', name))
  .filter((file) => SOURCE.test(file) && !file.startsWith(palette));
const app = readdirSync(root).filter((name) => /^App\./.test(name));

const hits = [...app, ...sources].flatMap((file) =>
  readFileSync(join(root, file), 'utf8')
    .split(/\r?\n/)
    .flatMap((line, i) => (line.match(COLOR) ?? []).map((color) => `${file}:${i + 1}: ${color}`)),
);

if (hits.length) {
  console.error(hits.join('\n'));
  process.exit(1);
}
console.log('theme check passed');
