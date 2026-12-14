import { readFileSync } from 'node:fs';
import photos from './photos/credits.json' with { type: 'json' };
import figures from './photos/figures/credits.json' with { type: 'json' };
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

export const wp = '7.1.3';

export async function packageDemo(apps, landingPage, { beforeInstall = false, site } = {}) {
    const database = 'wp-content/database/.ht.sqlite';
    const files = {};
    if (!site) {
        files[database] = readFileSync('cache/site.sqlite');
        for (const key of Object.keys(photos)) {
            files[`wp-content/uploads/recipes/${key}.jpg`] = readFileSync(`photos/${key}.jpg`);
        }
        for (const key of Object.keys(figures)) {
            files[`wp-content/uploads/figures/${key}.jpg`] = readFileSync(`cache/figure-thumbs/${key}.jpg`);
        }
        if (!beforeInstall) site = { bytes: await zipFiles(files) };
    }
    const origin = site?.origin ?? readFileSync('cache/origin', 'utf8');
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
            // The importer replaces wp-content, so install any external plugins afterwards.
            ...(site ? [{
                step: 'importWordPressFiles',
                wordPressFilesZip: { resource: 'bundled', path: '/site.zip' },
                ...(site.pathInZip ? { pathInZip: site.pathInZip } : {}),
            }] : []),
            // The restored database already has these plugins active.
            ...Object.entries(apps).map(([app, name]) => installPlugin(app, name, false)),
            {
                step: 'writeFile',
                path: '/tmp/restore.php',
                data: { resource: 'bundled', path: '/restore.php' },
            },
            { step: 'runPHP', code: "<?php require '/tmp/restore.php'; unlink('/tmp/restore.php');" },
        ],
    };

    if (beforeInstall) blueprint.filesBeforeInstall = Object.keys(files);

    return zipFiles({
        'blueprint.json': Buffer.from(JSON.stringify(blueprint, null, 2)),
        ...(site ? { 'site.zip': site.bytes } : files),
        'restore.php': Buffer.from(readFileSync('restore.php', 'utf8').replace('OLD_ORIGIN', JSON.stringify(origin))),
    });
}

async function zipFiles(files) {
    const zip = new ZipWriter(new Uint8ArrayWriter());
    for (const [name, data] of Object.entries(files)) {
        await zip.add(name, new Uint8ArrayReader(data), name.endsWith('.zip') ? { level: 0 } : {});
    }
    return zip.close();
}
