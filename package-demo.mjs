import { readFileSync } from 'node:fs';
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';

export function installPlugin(app, name, activate) {
    return {
        step: 'installPlugin',
        pluginData: {
            resource: 'url',
            caption: `Downloading ${name}`,
            url: `https://codeload.github.com/akirk/${app}/zip/refs/heads/dist/main`,
        },
        options: { activate, targetFolderName: app, humanReadableName: name },
    };
}

export function locateDatabase() {
    return { step: 'runPHP', code: readFileSync('locate-database.php', 'utf8') };
}

function restoreDatabaseSteps() {
    return [
        {
            step: 'writeFile',
            path: '/tmp/anna.sqlite',
            data: { resource: 'bundled', path: '/database.sqlite' },
        },
        locateDatabase(),
        {
            step: 'runPHP',
            code: `<?php
$path = file_get_contents('/tmp/anna-db-path');
if (!copy('/tmp/anna.sqlite', $path)) {
    throw new RuntimeException('Could not restore Anna’s database.');
}
unlink('/tmp/anna.sqlite');
unlink('/tmp/anna-db-path');`,
        },
    ];
}

export const wp = '7.1.3';

export async function packageDemo(apps, landingPage, { checks = [], beforeInstall = false } = {}) {
    const database = beforeInstall ? 'wp-content/database/.ht.sqlite' : 'database.sqlite';
    const origin = readFileSync('cache/origin', 'utf8');
    const blueprint = {
        $schema: 'https://playground.wordpress.net/blueprint-schema.json',
        meta: {
            title: 'Anna’s WordPress',
            author: 'WP Apps',
            description: 'Explore Anna’s cookbook, family history and upcoming trip to London.',
        },
        preferredVersions: { wp, php: '8.3' },
        login: true,
        landingPage,
        steps: [
            // The restored database already has these plugins active.
            ...Object.entries(apps).map(([app, name]) => installPlugin(app, name, false)),
            ...(beforeInstall ? [] : restoreDatabaseSteps()),
            {
                step: 'writeFile',
                path: '/tmp/restore.php',
                data: { resource: 'bundled', path: '/restore.php' },
            },
            { step: 'runPHP', code: "<?php require '/tmp/restore.php'; unlink('/tmp/restore.php');" },
            ...checks,
        ],
    };

    if (beforeInstall) blueprint.filesBeforeInstall = [database];

    const zip = new ZipWriter(new Uint8ArrayWriter());
    const files = {
        'blueprint.json': Buffer.from(JSON.stringify(blueprint, null, 2)),
        [database]: readFileSync('cache/site.sqlite'),
        'restore.php': Buffer.from(readFileSync('restore.php', 'utf8').replace('OLD_ORIGIN', JSON.stringify(origin))),
    };
    for (const [name, data] of Object.entries(files)) {
        await zip.add(name, new Uint8ArrayReader(data));
    }
    return zip.close();
}
