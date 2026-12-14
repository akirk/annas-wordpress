import base64, json, sqlite3, zipfile
from pathlib import Path


def package(cache, apps, wp):
    db = sqlite3.connect(cache / "site.sqlite")
    origin = db.execute(
        "SELECT option_value FROM wp_options WHERE option_name='siteurl'"
    ).fetchone()[0]
    db.close()
    with zipfile.ZipFile(cache / "site.zip", "w", zipfile.ZIP_DEFLATED) as out:
        out.writestr("wp-content/", b"")
        out.writestr("wp-content/database/", b"")
        out.writestr("wp-content/plugins/", b"")
        out.write(cache / "site.sqlite", "wp-content/database/.ht.sqlite")
        for app in apps:
            with zipfile.ZipFile(cache / (app + ".zip")) as archive:
                for item in archive.infolist():
                    if not item.is_dir():
                        path = item.filename.split("/", 1)[1]
                        out.writestr(
                            "wp-content/plugins/" + app + "/" + path, archive.read(item)
                        )
    return {
        "$schema": "https://playground.wordpress.net/blueprint-schema.json",
        "meta": {
            "title": "Anna’s WordPress",
            "author": "WP Apps",
            "description": "Explore Anna’s cookbook, family history and upcoming trip to London.",
        },
        "preferredVersions": {"wp": wp, "php": "8.3"},
        "login": True,
        "landingPage": "/my-apps/",
        "steps": [
            {
                "step": "writeFile",
                "path": "/tmp/anna.b64",
                "data": base64.b64encode((cache / "site.zip").read_bytes()).decode(),
            },
            {
                "step": "runPHP",
                "code": """<?php
file_put_contents('/tmp/anna.zip', base64_decode(file_get_contents('/tmp/anna.b64'), true));
unlink('/tmp/anna.b64');""",
            },
            {
                "step": "runPHP",
                "code": """<?php
$zip = new ZipArchive;
if ($zip->open('/tmp/anna.zip') !== true || !$zip->extractTo('/wordpress')) {
    throw new Exception('Could not restore Anna’s WordPress');
}
$zip->close();
unlink('/tmp/anna.zip');""",
            },
            {
                "step": "runPHP",
                "code": Path("restore.php")
                .read_text()
                .replace("OLD_ORIGIN", json.dumps(origin)),
            },
        ],
    }
