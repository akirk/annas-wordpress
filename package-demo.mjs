import { readFileSync, writeFileSync } from 'node:fs';
import AdmZip from 'adm-zip';

export function packageDemo(archives, wp, landingPage) {
    const site = new AdmZip();
    site.addFile('wp-content/database/.ht.sqlite', readFileSync('cache/site.sqlite'));
    for (const [app, archive] of archives) {
        for (const file of archive.getEntries()) {
            if (file.isDirectory) continue;
            // Replace GitHub's revision-specific root with the installed plugin slug.
            const path = file.entryName.slice(file.entryName.indexOf('/') + 1);
            site.addFile(`wp-content/plugins/${app}/${path}`, file.getData());
        }
    }
    const zip = site.toBuffer();
    writeFileSync('cache/site.zip', zip);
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
            { step: 'writeFile', path: '/tmp/anna.b64', data: zip.toString('base64') },
            {
                step: 'runPHP',
                code: `<?php
file_put_contents('/tmp/anna.zip', base64_decode(file_get_contents('/tmp/anna.b64'), true));
unlink('/tmp/anna.b64');`,
            },
            {
                step: 'runPHP',
                code: `<?php
$zip = new ZipArchive;
if ($zip->open('/tmp/anna.zip') !== true || !$zip->extractTo('/wordpress')) {
    throw new Exception('Could not restore Anna’s WordPress');
}
$zip->close();
unlink('/tmp/anna.zip');`,
            },
            {
                step: 'runPHP',
                code: readFileSync('restore.php', 'utf8').replace('OLD_ORIGIN', JSON.stringify(origin)),
            },
        ],
    };
}
