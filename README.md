# Anna’s WordPress

A local Playground build. Only distribute `dist/blueprint.json`. All content in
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
- Supply both `prompt` and `reply` to create an AI Assistant conversation.
  The prose is authored. The calls and results are recorded from WordPress.
  Visitors need a provider to ask new questions.

## Distribution

Upload just the generated JSON to a CORS-enabled HTTPS location and pass its
URL, percent encoded, as the `blueprint-url` query parameter to
`https://playground.wordpress.net/`. It opens My Apps. The blueprint replaces
the database in a **fresh, disposable Playground**. Never apply it to a
Playground with data you want to keep.

The JSON embeds only the compressed SQLite database and setup instructions.
Both the build and each fresh launch download the public `dist/main` ZIPs
for the plugins listed in `apps.json`. Launching requires network access.
Plugin updates can affect older demos. Rebuild to test a snapshot against
the latest versions.
WordPress and its default theme come from Playground. The current stories
create no media files. Extend the exporter before adding local uploads or
apps that write other persistent files. The restore step adjusts the launcher
and recorded conversation URLs for the new Playground scope.

To generate the same installation with another landing page, use
`npm run build -- --entry cook` or `npm run build -- --entry assistant`.
Each build replaces the same output file. The cookbook opens the strudel
recipe using its generated post ID.

During initial testing My Apps rejected its own `icon_background` property when
validating the result of `my-apps/get-all`. The restore check uses the
launcher's public PHP method instead. No plugin code is patched.

## Publish a secret Gist

With GitHub CLI authenticated to github.com with the gist scope, run

```sh
npm run publish:gist
```

This builds and verifies the demo, creates a new secret Gist containing only
`blueprint.json`, then prints the Gist and Playground links. Anyone with the
link can read the entire snapshot. Each run creates a separate Gist.
Use `npm run publish:gist -- --entry cook` or `--entry assistant` to change
the landing page. Ordinary `npm run build` stays local.
