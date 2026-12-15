import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { verifyBundle } from './verify-bundle.mjs';
import apps from './apps.json' with { type: 'json' };
import { installPlugin, packageDemo } from './package-demo.mjs';

const { values: { entry } } = parseArgs({
    options: { entry: { type: 'string', default: 'workspace' } },
});
if (!['workspace', 'cook', 'assistant'].includes(entry)) {
    throw new Error('Expected --entry workspace, cook or assistant');
}

function runPlayground(path) {
    console.log('Running Playground', path);
    execFileSync('node_modules/.bin/wp-playground-cli', [
        'run-blueprint', '--blueprint', path, '--mount', `${resolve('cache')}:/build`,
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
cpSync('photos', 'cache/photos', { recursive: true });
for (const file of ['site.sqlite', 'log.json', 'refs.json', 'origin', 'error', 'verified']) {
    rmSync('cache/' + file, { force: true });
}

const steps = Object.entries(apps).map(([app, name]) => installPlugin(app, name, true));
const stories = readdirSync('stories')
    .filter(file => file.endsWith('.json'))
    .sort()
    .flatMap(file => JSON.parse(readFileSync('stories/' + file, 'utf8')));
writeFileSync('cache/stories.json', JSON.stringify(stories));
steps.push(runScript('runner.php'), {
    step: 'runPHP',
    // Snapshot the active database after the story request finishes, wherever SQLite stores it.
    code: `<?php
require '/wordpress/wp-load.php';
file_put_contents('/build/versions.json', json_encode([
    'wp' => get_bloginfo('version'),
    'phpVersion' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
]));
if ($GLOBALS['@pdo']->exec("VACUUM INTO '/build/site.sqlite'") === false) {
    throw new RuntimeException('Database export failed');
}`,
});
writeFileSync('cache/setup.json', JSON.stringify({ steps }));
runPlayground('cache/setup.json');

const refs = JSON.parse(readFileSync('cache/refs.json', 'utf8'));
const landingPage = {
    workspace: '/my-apps/',
    cook: `/cook-app/recipe/${refs.strudel.id}`,
    assistant: '/ai-assistant/conversations/',
}[entry];
const bundle = await packageDemo(apps, landingPage);
console.log('Verifying compact import in a fresh Playground');
await verifyBundle(bundle);
writeFileSync('dist/anna.zip', bundle);
console.log('Verified dist/anna.zip');
