import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { campaignSeed, generate, range } from '../src/engine.mjs';

const dir = new URL('../dist/', import.meta.url);
await rm(dir, { recursive: true, force: true });
const files = new Map();
const insert = async (name, source) =>
  files.set(name, await readFile(new URL(source, import.meta.url)));
for (const name of (
  await readdir(new URL('../src/', import.meta.url))
).sort()) {
  const contents = await readFile(
    new URL('../src/' + name, import.meta.url),
    'utf8',
  );
  files.set(
    'src/' + name.replace(/\.mjs$/, '.js'),
    Buffer.from(contents.replace(/\.mjs(?=['"])/g, '.js')),
  );
}
await insert('style.css', '../public/style.css');
await insert('LICENSE', '../LICENSE');
await insert(
  'fonts/cormorant.woff2',
  '../node_modules/@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2',
);
await insert(
  'fonts/dm-sans.woff2',
  '../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
);
await insert(
  'fonts/Cormorant-OFL',
  '../node_modules/@fontsource-variable/cormorant-garamond/LICENSE',
);
await insert(
  'fonts/DM-Sans-OFL',
  '../node_modules/@fontsource-variable/dm-sans/LICENSE',
);
const campaign = range(6).flatMap((level) =>
  range(18).map(
    (index) => generate(campaignSeed(level, index), { level }).puzzle,
  ),
);
files.set('campaign.json', Buffer.from(JSON.stringify(campaign)));
const assets = [
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'manifest.webmanifest',
];
const source = await readFile(
  new URL('../index.html', import.meta.url),
  'utf8',
);
const worker = await readFile(
  new URL('../public/sw.js', import.meta.url),
  'utf8',
);
const hash = createHash('sha256')
  .update(source)
  .update(worker)
  .update(process.env.DC_BUILD_VARIANT ?? '');
for (const [path, buffer] of files) hash.update(path).update(buffer);
for (const path of assets)
  hash.update(await readFile(new URL('../public/' + path, import.meta.url)));
const version = hash.digest('hex').slice(0, 16);
const folder = 'assets/' + version + '/';
await mkdir(dir, { recursive: true });
for (const [path, buffer] of files) {
  const file = new URL(folder + path, dir);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, buffer);
}
for (const path of assets)
  await cp(new URL('../public/' + path, import.meta.url), new URL(path, dir));
const html = source
  .replace('./style.css', './' + folder + 'style.css')
  .replace('./src/app.mjs', './' + folder + 'src/app.js');
await writeFile(new URL('index.html', dir), html);
await writeFile(
  new URL('sw.js', dir),
  worker
    .replace('__VERSION__', version)
    .replace(
      '__FILES__',
      JSON.stringify([
        './',
        './index.html',
        ...assets.map((p) => './' + p),
        ...[...files.keys()].map((p) => './' + folder + p),
      ]),
    ),
);
await writeFile(new URL('.nojekyll', dir), '');
console.log(
  `Built ${campaign.length} validated campaign cases and offline assets (${version})`,
);
