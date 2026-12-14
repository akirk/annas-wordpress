import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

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

export function packageDemo(apps, wp, landingPage) {
    const database = gzipSync(readFileSync('cache/site.sqlite'));
    const origin = readFileSync('cache/origin', 'utf8');
    return {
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
            { step: 'writeFile', path: '/tmp/anna.b64', data: database.toString('base64') },
            {
                step: 'runPHP',
                code: `<?php
$db = gzdecode(base64_decode(file_get_contents('/tmp/anna.b64'), true));
if (!$db || file_put_contents('/wordpress/wp-content/database/.ht.sqlite', $db) !== strlen($db)) {
    throw new Exception('Could not restore Anna’s database');
}
unlink('/tmp/anna.b64');`,
            },
            {
                step: 'runPHP',
                code: readFileSync('restore.php', 'utf8').replace('OLD_ORIGIN', JSON.stringify(origin)),
            },
        ],
    };
}
