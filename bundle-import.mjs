import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import apps from './apps.json' with { type: 'json' };
import { packageDemo, wp, zipFiles } from './package-demo.mjs';

const { values: { full } } = parseArgs({ options: { full: { type: 'boolean' } } });
if (!existsSync('cache/verified')) throw new Error('Run npm run build first.');

const site = {};
if (full) {
    site.origin = 'http://anna.test';
    site.pathInZip = 'wordpress';
    const output = resolve('cache/anna-full-site.zip');
    execFileSync('node_modules/.bin/wp-playground-cli', [
        'build-snapshot', '--wp', wp, '--blueprint', 'dist/anna.zip',
        '--site-url', site.origin, '--outfile', output,
    ], { stdio: 'inherit' });
    site.bytes = readFileSync(output);
} else {
    site.bytes = await zipFiles({ 'wp-content/database/.ht.sqlite': readFileSync('cache/site.sqlite') });
}
const file = full ? 'dist/anna-import-full.zip' : 'dist/anna-import.zip';
writeFileSync(file, await packageDemo(full ? {} : apps, '/my-apps/', { site }));
console.log('Created', file);
