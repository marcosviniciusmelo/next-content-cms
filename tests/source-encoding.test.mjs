import {test} from 'node:test';
import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';

test('package source and CSS are valid UTF-8 for Turbopack source maps', async () => {
  const packages = new URL('../packages/', import.meta.url);
  const decoder = new TextDecoder('utf-8', {fatal: true});
  for (const name of await readdir(packages)) {
    const source = new URL(`${name}/src/`, packages);
    for (const file of await readdir(source, {recursive: true})) {
      if (!/\.(?:tsx?|mjs|css)$/.test(file)) continue;
      try {decoder.decode(await readFile(new URL(file.split(path.sep).join('/'), source)));}
      catch (error) {throw new Error(`Invalid UTF-8 in packages/${name}/src/${file}`, {cause: error});}
    }
  }
});
