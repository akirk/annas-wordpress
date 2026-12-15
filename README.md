# Anna’s WordPress

[Open Anna’s WordPress in Playground](https://playground.wordpress.net/?dock=minimized&blueprint-url=https%3A%2F%2Fwpapps.kirk.at%2Fwp-content%2Fuploads%2Fdemos%2Fanna.zip) · [Download anna.zip](https://wpapps.kirk.at/wp-content/uploads/demos/anna.zip)

Anna’s recipes, trips, notes and conversations come from one fictional
WordPress site. We play through her [stories](stories/) once during the build.
Each visitor gets a fresh copy of the resulting site.

## How the Playground bundle works

```mermaid
flowchart TD
    stories["Stories and photos"] --> cli["Playground CLI runs Anna’s stories"]
    plugins["Public plugin ZIPs on GitHub"] -.-> cli
    cli --> bundle["anna.zip"]
    bundle --> importSite["Playground imports site.zip"]
    importSite --> install["Install the apps"]
    plugins -.-> install
    install --> restore["Update links for this Playground"]
    restore --> launch["Open My Apps, Cook App or AI Assistant"]
```

**Only `dist/anna.zip` needs to be hosted.** The outer ZIP is a
Blueprint Bundle. The inner ZIP is the WordPress site data that the Blueprint
imports. [The packager](package-demo.mjs) creates this layout.

```text
anna.zip
├── blueprint.json              Launch steps and landing page
├── site.zip
│   └── wp-content/
│       ├── database/
│       │   └── .ht.sqlite      Content, settings and active plugin list
│       ├── mu-plugins/
│       │   └── anna-avatar.php Uses Anna’s Familypedia portrait as her WordPress avatar
│       └── uploads/
│           ├── family/         Portraits and the Stein photograph
│           ├── recipes/        Recipe photos
│           └── figures/        Cropped Ü-Ei photos
└── restore.php                 Updates links to the new site URL
```

Playground supplies WordPress. Use a fresh instance because
`importWordPressFiles` replaces `wp-content`. The Blueprint then downloads the
plugins listed in [apps.json](apps.json) into the folders the database expects.
[restore.php](restore.php) updates links in the launcher and saved conversations
before Playground opens the selected app.

Both the build and each launch need network access to GitHub. They use the
latest public `dist/main` builds, so plugin changes can affect an older bundle.
Visitors need no access to this repository.

**Everything in the ZIP is public**, including the database. Use fictional data
only. No API keys, production database or private plugin checkouts are required.

## Build

Use Node 24 and npm. From this directory run

```sh
npm ci
npm run build
```

The CLI creates the site and uses SQLite’s `VACUUM INTO` to export the active
database without depending on its file path. A fresh in-memory Playground
then runs the exact compact bundle and checks the restored content before
replacing the output. This avoids a CLI file-copy error when the importer
moves wp-content between separate mounts. The verifier reuses the WordPress
release cached by the CLI in ~/.wordpress-playground. Allow a few GB of RAM.

## Deployment

On the wpapps.kirk.at server, run `npm run deploy` to build, verify and
publish the ZIP. This replaces the public file at
`/home/kirk.at/wpapps/public/wp-content/uploads/demos/anna.zip`.
The command checks the downloaded bytes and prints the Playground link.
If the server omits CORS headers, it verifies the same ZIP through Playground’s
CORS proxy and uses the proxy URL in the launch link.
Ordinary `npm run build` keeps the result local.

Both commands support `-- --entry cook` or `-- --entry assistant`.
The default is My Apps. All entry points use the same output filename.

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
- A `familypedia/create-person` step can include a `biography` array alongside
  `input`. Each paragraph becomes an editable WordPress block. Link to a
  relative by slug, for example `[Rosa](rosa-leitner)`. Without a
  biography, the person appears in Familypedia’s Stubs list.
- `memex/capture` appends to the daily note for the story date.
  Its `daily_date` can be reused by `memex/get-note`.
- `expect` checks for a substring in the JSON result. A failed operation
  or assertion stops the build.

### Assistant conversations

Each story’s `turns` array pairs Anna’s `prompt` with an authored `reply`.
For a turn with `steps`, add a short `intro` explaining what the assistant
will check or change. The runner uses AI Assistant’s executor to discover
abilities, inspect their schemas and run the calls. Visitors can read the
saved conversation without a provider. They need one to ask new questions.

Link to records returned during the conversation. For example, a step
saved as `loans` makes `[Borrowed and lent]({{loans.view_url}})` available
in the reply. Collectibles returns item URLs at creation time. Reuse those
links in replies and look up the items with `collectibles/get-item`. The
restore check matches each link against the records read in that conversation.

After a write, add `navigate` to the turn with `url` and `link_text`.
The runner calls the navigation tool after saving and records the clickable
suggestion. See [Thursday at ours](stories/03b-books.json) for both patterns.

## Photos

Recipe photos are stored locally under `photos/` and included
in the bundle under `wp-content/uploads/recipes/`. Set `photo` on a recipe step
to a key in [the credits file](photos/credits.json). Each key names a JPEG
and records its alternative text. For sourced photos, include the photographer,
source page and image URL. The AI-generated Birnen-Walnuss-Kuchen image
uses a caption identifying its origin.
Recipe images default to [Unsplash](https://unsplash.com/license). The
Marillenknödel photo by fotogoocom comes from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Marillenkn%C3%B6del_-_panoramio.jpg)
under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The runner sets
the featured image and includes the credit and any license link in the Media Library caption.

Familypedia uses `portrait` for the infobox and `albumPhoto` for a photograph
in the biography. Both reference [the family album](photos/family/credits.json).
Anna’s portrait and the 1958 scene are AI-generated illustrations of fictional
people. WordPress crops Helga and Rosa’s portraits from the same scene.

The first story in `stories/02e-figures.json` creates the Ü-Ei collection.
Each `collectibles/add-item` step references a photo in
[the figure credits](photos/figures/credits.json). WordPress crops the
originals using the recorded pixel coordinates. Only the small square JPEGs
go into the ZIP under `wp-content/uploads/figures/`.

## Launcher verification

During initial testing My Apps rejected its own `icon_background` property when
validating the result of `my-apps/get-all`. The restore check uses the
launcher's public PHP method instead. No plugin code is patched.
