import { execFileSync, spawn } from 'node:child_process';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    renameSync,
    writeFileSync,
    readFileSync,
    rmSync,
} from 'node:fs';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import apps from '../apps.json' with { type: 'json' };
import { installPlugin } from '../package-demo.mjs';

export async function site(stories) {
    const cache = resolve('cache/record');
    mkdirSync(cache, { recursive: true });
    const tmp = mkdtempSync(join(cache, 'take-'));
    const clean = () => rmSync(tmp, { recursive: true, force: true });
    process.once('exit', clean);
    const root = join(tmp, 'wordpress');
    const content = join(root, 'wp-content');
    const php = [];
    for (const ext of ['pdo_sqlite', 'sqlite3', 'gd']) {
        const path = join(cache, 'ext', ext + '.so');
        if (existsSync(path)) php.push('-d', 'extension=' + path);
    }
    execFileSync('php', [
        ...php,
        '-r',
        `
        foreach (['pdo_sqlite','sqlite3','gd'] as $name) {
            if (!extension_loaded($name)) throw new Exception("Missing PHP extension: $name");
        }
    `,
    ]);
    const photos = {};
    for (const folder of ['family', 'figures', '']) {
        const dir = join('photos', folder);
        for (const [key, photo] of Object.entries(JSON.parse(readFileSync(join(dir, 'credits.json'))))) {
            photos[key] = { source: folder === 'figures' ? 'Pixabay' : 'Unsplash', ...photo };
            if (!photo.crop) continue;
            const target = join('cache', folder === 'family' ? 'family-thumbs' : 'figure-thumbs');
            mkdirSync(target, { recursive: true });
            const file = join(target, key + '.jpg');
            if (!existsSync(file))
                execFileSync('php', [
                    ...php,
                    '-r',
                    `
                $src=imagecreatefromjpeg($argv[1]);
                imagejpeg(imagecrop($src,json_decode($argv[2],true)), $argv[3], 75);
            `,
                    join(dir, (photo.original || key) + '.jpg'),
                    JSON.stringify(photo.crop),
                    file,
                ]);
        }
    }
    const notes = Object.fromEntries(
        stories
            .flatMap((s) => s.steps || [])
            .filter((step) => step.ability === 'memex/save-note')
            .map(({ input }) => [input.title, input.tags]),
    );
    const figures = Object.fromEntries(
        stories
            .flatMap((s) => s.steps || [])
            .filter((step) => step.ability === 'collectibles/add-item' && step.as)
            .map((step) => [step.input.title, step.as]),
    );
    const recipes = {};
    for (const { ability, input, photo } of stories.flatMap((story) => story.steps || [])) {
        if (ability !== 'cook-app/save-recipe' || !input.source_url) continue;
        const url = new URL(input.source_url);
        if (!url.hostname.endsWith('.example')) throw Error('Expected a fictional recipe URL');
        recipes[url.href] = {
            '@context': 'https://schema.org',
            '@type': 'Recipe',
            name: input.title,
            description: input.description,
            recipeYield: String(input.servings),
            recipeIngredient: input.ingredients.map(({ amount, unit, name }) =>
                [amount, unit, name].filter(Boolean).join(' '),
            ),
            recipeInstructions: input.instructions,
            image: url.origin + '/photos/' + photo + '.jpg',
        };
        copyFileSync('photos/' + photo + '.jpg', join(tmp, photo + '.jpg'));
    }
    writeFileSync(join(tmp, 'metadata.json'), JSON.stringify({ photos, notes, figures, recipes }));
    const port = 18000 + Math.floor(Math.random() * 20000);
    const url = 'http://127.0.0.1:' + port;
    const password = randomBytes(20).toString('hex');
    const unzip = (path, dir) => execFileSync('unzip', ['-qo', path, '-d', dir]);
    async function download(path, source) {
        if (existsSync(path)) return;
        const response = await fetch(source);
        if (!response.ok) throw Error(source + ' ' + response.status);
        writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
    }
    const wp = join(homedir(), '.wordpress-playground/7.2.zip');
    const zip = existsSync(wp) ? wp : join(cache, 'wordpress.zip');
    await download(zip, 'https://wordpress.org/wordpress-7.2.zip');
    unzip(zip, tmp);
    unzip('node_modules/@wp-playground/cli/sqlite-database-integration.zip', tmp);
    mkdirSync(join(content, 'mu-plugins'), { recursive: true });
    for (const file of ['anna-avatar.php', 'anna-demo.php', 'recording/metadata.php']) {
        copyFileSync(file, join(content, 'mu-plugins', file.split('/').pop()));
    }
    const sqlite = join(content, 'plugins/sqlite-database-integration');
    renameSync(join(tmp, 'plugin-sqlite-database-integration'), sqlite);
    copyFileSync(join(sqlite, 'db.copy'), join(content, 'db.php'));
    await Promise.all(
        Object.entries(apps).map(async ([app, name]) => {
            const file = join(cache, app + '.zip');
            await download(file, installPlugin(app, name, false).pluginData.url);
        }),
    );
    const index = join(cache, 'apps.json');
    await download(index, 'https://raw.githubusercontent.com/WordPress/blueprints/trunk/apps.json');
    const catalog = JSON.parse(readFileSync(index, 'utf8'));
    for (const [key, entry] of Object.entries(catalog)) {
        if (!entry.icon?.startsWith('https://raw.githubusercontent.com/')) continue;
        const name = /^blueprints\/([a-z0-9-]+)\/blueprint.json$/.exec(key)?.[1];
        if (!name) continue;
        const png = entry.icon.endsWith('.png');
        const icon = join(cache, name + (png ? '.png' : '.svg'));
        await download(icon, entry.icon);
        entry.icon =
            (png ? 'data:image/png;base64,' : 'data:image/svg+xml;base64,') + readFileSync(icon, 'base64');
    }
    writeFileSync(
        join(root, 'wp-config.php'),
        `<?php
define('WP_HOME','${url}');
define('WP_SITEURL','${url}');
define('DB_NAME','anna');
define('DB_HOST','localhost');
define('DB_USER','');
define('DB_PASSWORD','');
if (str_starts_with($_SERVER['REQUEST_URI'] ?? '', '/my-apps/')) define('PLAYGROUND_AUTO_LOGIN_AS_USER','anna');
define('WP_HTTP_BLOCK_EXTERNAL',true);
define('DISABLE_WP_CRON',true);
define('WP_ENVIRONMENT_TYPE','local');
define('WP_DEBUG',false);
define('AUTH_KEY','${randomBytes(32).toString('hex')}');
$table_prefix='wp_';
require __DIR__.'/wp-settings.php';`,
    );
    execFileSync(
        'php',
        [
            ...php,
            '-r',
            `
        $_SERVER['HTTP_HOST']='127.0.0.1:${port}';
        $_SERVER['REQUEST_URI']='/';
        $_SERVER['SCRIPT_NAME']='/wp-admin/install.php';
        $_SERVER['PHP_SELF']='/wp-admin/install.php';
        $_SERVER['SERVER_PROTOCOL']='HTTP/1.1';
        define('WP_INSTALLING',true);
        require 'wp-load.php';
        require_once ABSPATH.'wp-admin/includes/upgrade.php';
        wp_install('Anna’s WordPress','anna','anna@example.test',false,'','${password}');
        update_option('timezone_string','Europe/Vienna');
        update_option('permalink_structure','/%postname%/');
        wp_update_user(['ID'=>1,'display_name'=>'Anna','first_name'=>'Anna','last_name'=>'Berger']);
        foreach ([1,2,3] as $id) wp_delete_post($id,true);
    `,
        ],
        { cwd: root },
    );
    function install(app) {
        console.log('Installing', app);
        unzip(join(cache, app + '.zip'), tmp);
        renameSync(join(tmp, app + '-dist-main'), join(content, 'plugins', app));
        execFileSync(
            'php',
            [
                ...php,
                '-r',
                `
            $_SERVER['HTTP_HOST']='127.0.0.1:${port}';
            $_SERVER['REQUEST_URI']='/my-apps/';
            $_SERVER['SERVER_PROTOCOL']='HTTP/1.1';
            require 'wp-load.php';
            require_once ABSPATH.'wp-admin/includes/plugin.php';
            wp_set_current_user(1);
            $result=activate_plugin($argv[1].'/'.$argv[1].'.php');
            if (is_wp_error($result)) throw new Exception($result->get_error_message());
            flush_rewrite_rules(false);
        `,
                app,
            ],
            { cwd: root },
        );
    }
    install('my-apps');
    const server = spawn(
        'php',
        [
            ...php,
            '-d',
            'display_errors=0',
            '-d',
            'log_errors=1',
            '-d',
            'error_log=' + join(cache, 'php.log'),
            '-d',
            'memory_limit=512M',
            '-d',
            'opcache.enable_cli=1',
            '-S',
            '127.0.0.1:' + port,
        ],
        {
            cwd: root,
            stdio: 'ignore',
            // Gutenberg's link previews fetch this same site while REST searches run.
            env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' },
            detached: true,
        },
    );
    function stopServer() {
        if (!server.pid) return;
        try {
            process.kill(-server.pid, 'SIGTERM');
        } catch (error) {
            if (error.code !== 'ESRCH') throw error;
        }
    }
    process.once('exit', stopServer);
    for (let i = 0; i < 50; i++) {
        if (server.exitCode !== null) throw Error('PHP server failed');
        if (
            await fetch(url + '/wp-login.php').then(
                (r) => r.ok,
                () => false,
            )
        ) {
            return {
                url,
                password,
                install,
                catalog,
                root,
                php,
                close() {
                    stopServer();
                    clean();
                    process.off('exit', clean);
                    process.off('exit', stopServer);
                },
            };
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw Error('WordPress failed to start');
}
