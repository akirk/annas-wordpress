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

The CLI creates the site and exports SQLite. A fresh in-memory Playground
then runs the exact compact bundle and checks the restored content before
replacing the output. This avoids a CLI file-copy error when the importer
moves wp-content between separate mounts. The verifier reuses the WordPress
release cached by the CLI in ~/.wordpress-playground. Allow a few GB of RAM.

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
  WordPress posts and recorded messages.
  Personal CRM groups use the story date. Mark the preferred group with
  `defaultGroup: true` on its creation step.
- `memex/capture` appends to the daily note for the story date.
  Its `daily_date` can be reused by `memex/get-note`.
- On a bulk `personal-crm/add-people` step, `contactDetails` maps each name to
  an `added` date relative to Vienna time and a `birthday` (YYYY-MM-DD or MM-DD).
  The runner updates birthdays by username after the bulk call and backdates
  each new contact, initial note, and memberships together.
- `expect` checks for a substring in the JSON result. A failed operation
  or assertion stops the build.
- For a conversation, use an ordered `turns` array. Each turn has a
  `prompt`, optional `steps` and a `reply`. The prose is authored. The calls
  and results are recorded from WordPress between each prompt and reply.
  Visitors need a provider to ask new questions.

## Bundle and deployment

The build produces a native Playground Blueprint Bundle at `dist/anna.zip`.
Its first step, `importWordPressFiles`, restores a bundled `site.zip` containing
`wp-content/database/.ht.sqlite` and the recipe and figure photos. The importer replaces wp-content,
so use a fresh Playground. Plugins are downloaded after import. The remaining
PHP script updates links, including those in encoded conversations.

Both the build and each fresh launch download the public `dist/main` ZIPs
for the plugins listed in `apps.json`. Launching requires network access.
Plugin updates can affect older demos. Rebuild to test a snapshot against
the latest versions. Recipe photos are stored locally under `photos/` and included
in the bundle under `wp-content/uploads/recipes/`. Set `photo` on a recipe step
to a key in [the credits file](photos/credits.json). Each key names a JPEG
and records its photographer, source page, image URL, and alternative text.
Recipe images default to [Unsplash](https://unsplash.com/license). The
Marillenknödel photo by fotogoocom comes from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Marillenkn%C3%B6del_-_panoramio.jpg)
under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The runner sets
the featured image and includes the credit and any license link in the Media Library caption.

The first story in `stories/02e-figures.json` creates the Ü-Ei collection.
Each `collectibles/add-item` step references a photo in
[the figure credits](photos/figures/credits.json). WordPress crops the
originals using the recorded pixel coordinates. Only the small square JPEGs
go into the ZIP under `wp-content/uploads/figures/`. Personal CRM stays
installed for the London stories but is hidden on Anna’s launcher.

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

## Additional local exports

After a successful build, `npm run bundle:import` repackages the cached
database with the My Apps landing page at `dist/anna-import.zip`.

`npm run bundle:import -- --full` replays the cached setup in a separate CLI
instance and uses `build-snapshot` to produce `cache/anna-full-site.zip` and
`dist/anna-import-full.zip`. These include WordPress core, plugins, themes,
and the generated WordPress configuration. Review before sharing. Neither
command deploys anything.
