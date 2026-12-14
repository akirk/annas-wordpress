# Anna’s WordPress

A local Playground build. Only distribute `dist/anna.zip`. All content in
that file, including the SQLite database, is public. Use fictional data only.
No API keys, production database or private plugin checkouts are required.

## Build

Use Node 24 and npm. From this directory run

```sh
npm ci
npm run build
```

The CLI runs twice. The first instance creates the site and the
second restores and checks it before replacing the output. See `cache/error`
for PHP failures. The CLI needs a few GB of free memory.

## Write a story

Files in `stories/` run in filename order as Anna, the demo administrator.
Each file contains one story or an array of stories with individual dates.
Each step uses a registered ability and its normal input schema. Inspect
`cache/abilities.json` for schemas and `cache/log.json` for inputs and results.
Only run trusted stories and plugins. The runner allows write operations.

- `as` stores a result. A whole value like `{{london.trip.id}}` resolves to
  the original type, including integers. Array indices start at zero.
- `{{date +14 days}}` resolves relative to the build date in Vienna.
  Rebuild regularly to keep London upcoming. The story date backdates new
  WordPress posts and recorded messages. It does not change the system clock
  or timestamps in plugin-specific tables.
- `expect` checks for a substring in the JSON result. A failed operation
  or assertion stops the build.
- For a conversation, use an ordered `turns` array. Each turn has a
  `prompt`, optional `steps` and a `reply`. The prose is authored. The calls
  and results are recorded from WordPress between each prompt and reply.
  Visitors need a provider to ask new questions.

## Bundle and deployment

The build produces a native Playground Blueprint Bundle at `dist/anna.zip`.
It contains a readable `blueprint.json`, Anna’s fictional `database.sqlite`
and `restore.php` to update URLs for the new Playground. Use it only with
a fresh Playground because it replaces the WordPress database.
Both export and restore query SQLite for the active database path. The browser
can put it in a different randomized subdirectory for each installation.
The copy runs in a separate request after WordPress closes its connection.

Both the build and each fresh launch download the public `dist/main` ZIPs
for the plugins listed in `apps.json`. Launching requires network access.
Plugin updates can affect older demos. Rebuild to test a snapshot against
the latest versions. The current stories create no media files. Extend the
bundle before adding local uploads or other persistent files.

On the wpapps.kirk.at server, run `npm run deploy` to build, verify and
publish the ZIP. This replaces the public file at
`/home/kirk.at/wpapps/public/wp-content/uploads/demos/anna.zip`.
The command checks the downloaded bytes and prints the Playground link.
If the server omits CORS headers, it verifies the same ZIP through Playground’s
CORS proxy and uses the proxy URL in the launch link.
Ordinary `npm run build` keeps the result local.

Both commands support `-- --entry cook` or `-- --entry assistant`.
The default is My Apps. All entry points use the same output filename.

During initial testing My Apps rejected its own `icon_background` property when
validating the result of `my-apps/get-all`. The restore check uses the
launcher's public PHP method instead. No plugin code is patched.

## Testing Playground's proposed filesBeforeInstall support

After a successful build, run `npm run bundle:preview` to package the cached
site as `dist/anna-before-install.zip`. Use a Playground build that supports
`filesBeforeInstall`. The bundled database starts at
`wp-content/database/.ht.sqlite` and SQLite handles migration on first boot.
The remaining PHP step updates site URLs. The normal deploy command continues
to publish only `dist/anna.zip`.

## Restoring a site export with importWordPressFiles

After `npm run build`, choose one of these local builds for a fresh browser Playground.

- `npm run bundle:import` writes `dist/anna-import.zip`. Its bundled `site.zip`
  contains only `wp-content/database/.ht.sqlite`. Playground imports that directory
  first, then downloads the seven plugins from their public branches.
- `npm run bundle:import -- --full` runs the CLI's `build-snapshot` command
  against the regular demo. It writes the standalone export to
  `cache/anna-full-site.zip` and wraps it in `dist/anna-import-full.zip`.
  This includes WordPress core, themes, and plugins. The CLI snapshot has a
  `wordpress/` wrapper, so the import specifies `pathInZip`.

Both bundles open My Apps and use `restore.php` to update links, including
the ones in encoded conversations. Neither needs `filesBeforeInstall`.
Import replaces existing WordPress directories. Only use these bundles in
a fresh Playground. Treat the full snapshot as private until reviewed, since
it includes the generated WordPress configuration and all installed files.

The browser and the CLI use different filesystems. In local testing the CLI
failed to copy the staged database directory into `wp-content` during import.
The normal build and deployment still use the separate database restore path.
