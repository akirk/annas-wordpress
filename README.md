# Anna’s WordPress

[Open Anna’s WordPress in Playground](https://playground.wordpress.net/?dock=minimized&blueprint-url=https%3A%2F%2Fwpapps.kirk.at%2Fwp-content%2Fuploads%2Fdemos%2Fanna.zip) · [Download anna.zip](https://wpapps.kirk.at/wp-content/uploads/demos/anna.zip)

[Watch the walkthrough](https://wpapps.kirk.at/wp-content/uploads/demos/anna.mp4) · [Watch at a slower pace](https://wpapps.kirk.at/wp-content/uploads/demos/anna-slower.mp4)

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
│       │   ├── anna-avatar.php Uses Anna’s Familypedia portrait as her WordPress avatar
│       │   └── anna-demo.php   Replaces Feedback with a “Start your own” dialog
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

## Record Anna setting up WordPress

Run from the repository root with Node 24, PHP 8.4 with GD, SQLite3 and
PDO SQLite, unzip, FFmpeg with libx264 and ffprobe. Install the browser
once.

```sh
npm ci
npx playwright install chromium
npm run record
```

This writes one continuous, silent recording at two playback speeds.
`dist/anna.mp4` plays at the captured pace and `dist/anna-slower.mp4` plays
at 75% of that speed. `dist/anna.png` captures the final My Apps view at
twice the recording’s pixel density (2732 × 1536), rendered directly by
the browser for sharp text on high-density screens. The screenshot export hides
the recording cursor and waits for transient notifications to disappear.
The build saves Helga Auer
as the family widget’s starting person, and the recorder selects her through
its Person setting before the closing shot.
Visitors can use “Another person” to explore; reloading returns to Helga.
This requires Familypedia’s saved-person setting from PR #86. Both videos have
a named MP4 chapter for each story, including each entry in a JSON array.
Use the chapter menu in a player such as VLC to jump between stories.

Use `npm run record -- --speed 8` for a time-lapse or `--speed 4` for a
slower walkthrough. The default is 1. Speed changes typing, pointer movement
and pauses. The recorder waits for smooth scrolling to finish at every
speed. Page loads and saves take their usual time, so doubling the speed
doesn't halve the duration. You can also slow playback in a video player.

To record and publish both videos and the PNG alongside the demo ZIP, run
this on the wpapps.kirk.at server:

```sh
npm run deploy:recording -- --speed 8
```

This completes the recording and its checks before uploading the three files,
then verifies each public download. `npm run record` writes the files locally.

The recorder starts one temporary WordPress 7.2 site on localhost. Concurrent
PHP workers let Gutenberg’s link-preview requests fetch pages without blocking
link searches. Anna is signed in with only My Apps installed from the app list.
She customizes the launcher and follows the same [story order](stories.mjs) as
the build in one Chromium tab.
When she first needs an app, she clicks **+ Add**, searches for it, installs
it and opens it. After installing AI Assistant, she clicks the new top latch
and starts chatting directly on the launcher. On return visits Anna also uses
the masterbar to open Recipes, All Notes and Today from another app’s submenu.
Anna adds the recipe widget after saving Oma’s strudel, Family History after
writing the family biographies, and Upcoming after scheduling London. Each
card shows existing content when she adds it. The last shot returns to the
populated launcher.

My Apps normally sends installation requests to a parent Playground window.
Here the local recorder handles those requests, using only the app packages
in `apps.json`. The catalog, icons and plugin ZIPs are cached outside the
temporary site. The recorder unpacks and activates each plugin when Anna
clicks Install. It checks the saved titles before export and discards the
temporary site. The regular demo build and deployment are independent.

The browser uses the apps’ forms and the block editor. During conversations,
Anna types the authored prompts and the local runner executes their tools
against the same database. AI Assistant shows the completed calls in expanded
groups, with raw inputs and results folded. The replies come from the story
files, so no AI key is needed. A recording-only plugin supplies photo credits, note tags
and Anna’s avatar. For Today captures, the recorder supplies the fictional
time in Memex’s startup response. Other edits use the recording session’s
clock. Anna searches by first name in Gutenberg’s link dialog and chooses the
correct full name from the suggested Familypedia pages. This requires
[Familypedia PR #89](https://github.com/akirk/family-wiki/pull/89). She writes each
biography once its linked relatives have pages or stubs, then follows the links
between Helga and Rosa during the family tour. Travel App derives trip dates
from the itinerary.

In Familypedia, Anna starts with her own page. She enters her parents,
children and partner in the same form. Familypedia creates linked stubs
when she saves. She checks **This is me** below her name in the new-person
form before saving, so relatives and the interactive tree use her as their
personal reference point. The creation-form checkbox requires
[Familypedia PR #88](https://github.com/akirk/family-wiki/pull/88). Later visits fill
in selected pages and extend the tree. Biography-only return visits open
Gutenberg directly. Saving a meaningful biography clears its stub marker
automatically, using [Familypedia PR #91](https://github.com/akirk/family-wiki/pull/91);
the recorder never changes the stub checkbox. After filling in her mother’s family,
she opens the tree and follows the connection to Oma Helga through Eva.
When revisiting relatives, Anna keeps the parents, children and partners
already linked by earlier forms. Run `npm run check:family` to check those
visits in the browser without recording a video. `npm run check:family-links`
also checks the biographies, native link suggestions and saved links, rejecting
any typed URLs or full-name searches.

The Playground build includes every person’s recorded facts, even when
the video leaves their page as a stub.

Anna enters Oma’s Apfelstrudel by hand and uploads her photo. For recipes
with a `source_url`, she pastes the link into Cook App’s search box. The recorder serves local Recipe JSON-LD and a JPEG for those
exact `.example` URLs. Cook App imports them and opens the filled editor.
Anna adds the category and saves. The Playground build saves the same recipe
fields, photo and source URL directly. The fictional sites are only available
to the recorder, so the source links won’t open public recipe pages.

Plugin downloads, raw MP4 captures and chapter frame numbers stay in
`cache/record/`. Remove the cached plugin ZIPs to pick up newer app builds.
A failed browser action leaves `cache/record/error.png` for diagnosis.

## Write a story

Each JSON file in `stories/` contains one story or an array of stories.
Give each story a unique title and add it once to [the playback order](stories.mjs).
The build and recorder both follow that order as Anna, the demo administrator.
Keep prerequisites ahead of their use, including the first visit to an app
before a conversation calls its abilities. For example, Anna saves the
Marillenknödel recipe early and returns to it later for the vegan variation.
Dates control the history shown in the imported site independently of playback.
Keep widget additions after the content they show. A widget step’s optional
`recordContent` array lists acceptable text the recorder must find on its card.
Each step uses a registered ability and its normal input schema. Inspect
`cache/abilities.json` for schemas and `cache/log.json` for inputs and results.
Only run trusted stories and plugins. The runner allows write operations.

- `as` stores a result. A whole value like `{{london.trip.id}}` resolves to
  the original type, including integers. Array indices start at zero.
  Embed a scalar reference in text to keep existing content when extending a
  note, for example `{{rosaNote.content}}` followed by a new caption.
- `{{date +14 days}}` resolves relative to the build date in Vienna.
  Rebuild regularly to keep London upcoming. The story date backdates new
  WordPress posts and recorded messages.
- A `familypedia/create-person` step can include a `biography` array alongside
  `input`. Each paragraph becomes an editable WordPress block. Link to a
  relative by slug, for example `[Rosa](rosa-leitner)`. Without a
  biography, the person appears in Familypedia’s Stubs list.
  Set `thisIsMe: true` on Anna’s person step to connect her account to that page.
  In [the family stories](stories/01-family.json), `recordPeople` lists the
  `as` names of people whose forms Anna opens during that chapter. The
  recorder derives children and partners from the full set of family steps.
  Only the first person uses Add Person. Each later visit needs a relative
  created by an earlier form. List aliases in `recordFactsOnly` to save their
  facts and portrait first, then repeat them in a later `recordPeople` visit
  to write their biography once its link targets exist. Portraits are uploaded
  only on the first visit. Keep the build steps in dependency order
  because the creation ability resolves names against existing pages.
- For a dated Travel App activity with a location and time, set `entry` on
  the step to `trip` to type into the trip’s import form or `home` to use
  the front page. The recorder checks the parsed fields and, for `home`,
  the automatically selected trip. Omit `entry` for the structured form.
- `memex/capture` appends to the daily note for the story date.
  Set the story’s optional `time` in Vienna local time, for example `08:15`.
  It defaults to noon.
  Its `daily_date` can be reused by `memex/get-note`.
- `expect` checks for a substring in the JSON result. A failed operation
  or assertion stops the build.

### Assistant conversations

Set a story’s optional `assistantTheme` to `admin-classic`, `floating-button`
or `sidebar`. The build saves Anna’s preference; the recorder visibly uses
`/theme` to switch before that conversation. The last conversation leaves
Sidebar selected for visitors.

To revise a note, read it with `memex/get-note`, then pass its `id` to
`memex/save-note` with the revised content. Content replaces the whole body,
so keep the text and checklist items that should remain. Omit `tags` to
preserve them. The album caption, dumpling shopping list and London lunch
show updates to existing notes. The photo inscription, Rosa’s recollection and
caption share one note; the book club checklist updates its existing note.
Packing reminders stay on the Rovinj packing list, and Dora’s cooking tips
live in the chard recipe.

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
