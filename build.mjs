import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import apps from './apps.json' with { type: 'json' };
import { installPlugin, locateDatabase, packageDemo } from './package-demo.mjs';

const wp = '7.1.3';
const { values: { entry } } = parseArgs({
    options: { entry: { type: 'string', default: 'workspace' } },
});
if (!['workspace', 'cook', 'assistant'].includes(entry)) {
    throw new Error('Expected --entry workspace, cook or assistant');
}

function runPlayground(path) {
    console.log('Running Playground', path);
    execFileSync('node_modules/.bin/wp-playground-cli', [
        'run-blueprint', '--wp', wp, '--blueprint', path, '--mount', `${resolve('cache')}:/build`,
    ], { stdio: 'inherit' });
}

function runScript(file) {
    copyFileSync(file, 'cache/' + file);
    return {
        step: 'runPHP',
        code: `<?php
try {
    require '/build/${file}';
} catch (Throwable $e) {
    file_put_contents('/build/error', (string) $e);
    throw $e;
}`,
    };
}

mkdirSync('cache', { recursive: true });
mkdirSync('dist', { recursive: true });
for (const file of ['site.sqlite', 'log.json', 'refs.json', 'origin', 'error', 'verified']) {
    rmSync('cache/' + file, { force: true });
}

const steps = Object.entries(apps).map(([app, name]) => installPlugin(app, name, true));
const stories = readdirSync('stories')
    .filter(file => file.endsWith('.json'))
    .sort()
    .flatMap(file => JSON.parse(readFileSync('stories/' + file, 'utf8')));
writeFileSync('cache/stories.json', JSON.stringify(stories));
steps.push(runScript('runner.php'), locateDatabase(), {
    step: 'runPHP',
    code: "<?php if (!copy(file_get_contents('/tmp/anna-db-path'), '/build/site.sqlite')) throw new RuntimeException('Database export failed');",
});
writeFileSync('cache/setup.json', JSON.stringify({ steps }));
runPlayground('cache/setup.json');

const refs = JSON.parse(readFileSync('cache/refs.json', 'utf8'));
const landingPage = {
    workspace: '/my-apps/',
    cook: `/cook-app/recipe/${refs.strudel.id}`,
    assistant: '/ai-assistant/conversations/',
}[entry];
writeFileSync('cache/restore.zip', await packageDemo(apps, wp, landingPage, [runScript('verify.php')]));
runPlayground('cache/restore.zip');
if (!existsSync('cache/verified')) throw new Error('Restore checks did not finish');
writeFileSync('dist/anna.zip', await packageDemo(apps, wp, landingPage));
console.log('Verified dist/anna.zip');
