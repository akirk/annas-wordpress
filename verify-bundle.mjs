import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadNodeRuntime } from '@php-wasm/node';
import { compileBlueprintV1, runBlueprintV1Steps } from '@wp-playground/blueprints';
import { ZipFilesystem } from '@wp-playground/storage';
import { bootWordPressAndRequestHandler } from '@wp-playground/wordpress';

// The CLI mounts /tmp and /wordpress separately. Run the exact public ZIP
// in memory so importWordPressFiles can move wp-content as it does in a browser.
export async function verifyBundle(bundle) {
    const sqlite = new URL('./sqlite-database-integration.zip', import.meta.resolve('@wp-playground/cli'));
    const { wp, phpVersion } = JSON.parse(readFileSync('cache/versions.json', 'utf8'));
    const release = join(homedir(), '.wordpress-playground', wp + '.zip');
    await using handler = await bootWordPressAndRequestHandler({
        createPhpRuntime: () => loadNodeRuntime(phpVersion, { emscriptenOptions: { processId: process.pid } }),
        siteUrl: 'https://playground.test/scope:anna',
        wordPressZip: new File([readFileSync(release)], 'wordpress.zip'),
        sqliteIntegrationPluginZip: new File([readFileSync(sqlite)], 'sqlite.zip'),
    });
    const php = await handler.getPrimaryPhp();
    const blueprint = await compileBlueprintV1(ZipFilesystem.fromArrayBuffer(bundle));
    await runBlueprintV1Steps(blueprint, php);
    php.mkdir('/build');
    for (const file of ['refs.json', 'stories.json']) {
        php.writeFile('/build/' + file, readFileSync('cache/' + file));
    }
    await php.run({ code: readFileSync('verify.php', 'utf8') });
    writeFileSync('cache/launcher.json', php.readFileAsBuffer('/build/launcher.json'));
    writeFileSync('cache/verified', php.readFileAsText('/build/verified'));
}
