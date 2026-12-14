import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import apps from './apps.json' with { type: 'json' };
import { packageDemo, wp } from './package-demo.mjs';

const { values: { full } } = parseArgs({ options: { full: { type: 'boolean' } } });
if (!existsSync('cache/verified')) throw new Error('Run npm run build first.');

let site;
if (full) {
    // The CLI cannot import across its mounts. Replay setup in an isolated
    // directory so the full export never mutates the verified compact build.
    const build = resolve('cache/full-export');
    mkdirSync(build, { recursive: true });
    cpSync('photos', build + '/photos', { recursive: true });
    for (const file of ['runner.php', 'stories.json']) {
        copyFileSync('cache/' + file, build + '/' + file);
    }
    site = { origin: 'http://anna.test', pathInZip: 'wordpress' };
    const output = resolve('cache/anna-full-site.zip');
    execFileSync('node_modules/.bin/wp-playground-cli', [
        'build-snapshot', '--wp', wp, '--blueprint', 'cache/setup.json',
        '--mount', build + ':/build',
        '--site-url', site.origin, '--outfile', output,
    ], { stdio: 'inherit' });
    site.bytes = readFileSync(output);
}
const file = full ? 'dist/anna-import-full.zip' : 'dist/anna-import.zip';
writeFileSync(file, await packageDemo(full ? {} : apps, '/my-apps/', { site }));
console.log('Created', file);
