import { readFileSync } from 'node:fs';
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';

export function installPlugin(app, activate) {
    return {
        step: 'installPlugin',
        pluginData: {
            resource: 'url',
            url: `https://codeload.github.com/akirk/${app}/zip/refs/heads/dist/main`,
        },
        options: { activate, targetFolderName: app },
    };
}

export async function packageDemo(apps, wp, landingPage, checks = []) {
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
            ...apps.map(app => installPlugin(app, false)),
            {
                step: 'writeFile',
                path: '/wordpress/wp-content/database/.ht.sqlite',
                data: { resource: 'bundled', path: '/database.sqlite' },
            },
            {
                step: 'writeFile',
                path: '/tmp/restore.php',
                data: { resource: 'bundled', path: '/restore.php' },
            },
            { step: 'runPHP', code: "<?php require '/tmp/restore.php'; unlink('/tmp/restore.php');" },
            ...checks,
        ],
    };

    const zip = new ZipWriter(new Uint8ArrayWriter());
    const files = {
        'blueprint.json': Buffer.from(JSON.stringify(blueprint, null, 2)),
        'database.sqlite': readFileSync('cache/site.sqlite'),
        'restore.php': Buffer.from(readFileSync('restore.php', 'utf8').replace('OLD_ORIGIN', JSON.stringify(origin))),
    };
    for (const [name, data] of Object.entries(files)) {
        await zip.add(name, new Uint8ArrayReader(data));
    }
    return zip.close();
}
