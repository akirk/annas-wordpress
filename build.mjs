import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import AdmZip from 'adm-zip';
import apps from './apps.json' with { type: 'json' };
import { packageDemo } from './package-demo.mjs';

const wp = '7.1.3';
const { values: { entry } } = parseArgs({
    options: { entry: { type: 'string', default: 'workspace' } },
});
if (!['workspace', 'cook', 'assistant'].includes(entry)) {
    throw new Error('Expected --entry workspace, cook or assistant');
}

async function pluginArchive(app, revision) {
    const path = `cache/${app}.zip`;
    const cached = existsSync(path);
    let bytes;
    if (cached) {
        bytes = readFileSync(path);
    } else {
        const response = await fetch(`https://codeload.github.com/akirk/${app}/zip/${revision}`);
        if (!response.ok) throw new Error(`Downloading ${app} failed with HTTP ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
    }
    const archive = new AdmZip(bytes);
    if (archive.getZipComment() !== revision) {
        throw new Error(`Wrong revision for ${app}. Clear ${path} and retry.`);
    }
    if (!cached) writeFileSync(path, bytes);
    return archive;
}

function runPlayground(name, blueprint) {
    const path = `cache/${name}.json`;
    writeFileSync(path, JSON.stringify(blueprint));
    console.log('Running Playground', name);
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

const archives = new Map();
const steps = [];
for (const [app, revision] of Object.entries(apps)) {
    archives.set(app, await pluginArchive(app, revision));
    steps.push({
        step: 'installPlugin',
        pluginData: { resource: 'vfs', path: `/build/${app}.zip` },
        options: { activate: true, targetFolderName: app },
    });
}
const stories = readdirSync('stories')
    .filter(file => file.endsWith('.json'))
    .sort()
    .map(file => JSON.parse(readFileSync('stories/' + file, 'utf8')));
writeFileSync('cache/stories.json', JSON.stringify(stories));
steps.push(runScript('runner.php'), {
    step: 'runPHP',
    code: "<?php copy('/wordpress/wp-content/database/.ht.sqlite', '/build/site.sqlite');",
});
runPlayground('setup', { steps });

const refs = JSON.parse(readFileSync('cache/refs.json', 'utf8'));
const landingPage = {
    workspace: '/my-apps/',
    cook: `/cook-app/recipe/${refs.strudel.id}`,
    assistant: '/ai-assistant/conversations/',
}[entry];
const blueprint = packageDemo(archives, wp, landingPage);
runPlayground('restore', {
    ...blueprint,
    steps: [...blueprint.steps, runScript('verify.php')],
});
if (!existsSync('cache/verified')) throw new Error('Restore checks did not finish');
writeFileSync('dist/blueprint.json', JSON.stringify(blueprint));
console.log('Verified dist/blueprint.json');
