import argparse, json, shutil, subprocess, zipfile
from pathlib import Path
from package_demo import package

parser = argparse.ArgumentParser()
parser.add_argument(
    "--entry", choices=["workspace", "cook", "assistant"], default="workspace"
)
args = parser.parse_args()

cache = Path("cache")
cache.mkdir(exist_ok=True)
dist = Path("dist")
dist.mkdir(exist_ok=True)
apps = json.loads(Path("apps.json").read_text())
wp = "7.1.3"


def run(name, blueprint):
    path = cache / (name + ".json")
    path.write_text(json.dumps(blueprint, ensure_ascii=False))
    print("Running Playground", name, flush=True)
    subprocess.run(
        [
            "node_modules/.bin/wp-playground-cli",
            "run-blueprint",
            "--wp",
            wp,
            "--blueprint",
            str(path),
            "--mount",
            f"{cache.resolve()}:/build",
        ],
        check=True,
    )


def php(code):
    return {"step": "runPHP", "code": "<?php " + code}


steps = []
for app, rev in apps.items():
    path = cache / (app + ".zip")
    if not path.exists():
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                f"https://codeload.github.com/akirk/{app}/zip/{rev}",
                "-o",
                str(path),
            ],
            check=True,
        )
    with zipfile.ZipFile(path) as archive:
        if archive.comment.decode() != rev:
            raise ValueError(f"Wrong revision for {app}. Clear {path} and retry.")
    steps.append(
        {
            "step": "installPlugin",
            "pluginData": {"resource": "vfs", "path": "/build/" + path.name},
            "options": {"activate": True, "targetFolderName": app},
        }
    )
stories = [json.loads(p.read_text()) for p in sorted(Path("stories").glob("*.json"))]
(cache / "stories.json").write_text(json.dumps(stories))
shutil.copy("runner.php", cache)
steps.append(
    php(
        "try { require '/build/runner.php'; } catch (Throwable $e) { file_put_contents('/build/error', (string) $e); throw $e; }"
    )
)
steps.append(
    php("copy('/wordpress/wp-content/database/.ht.sqlite','/build/site.sqlite');")
)
for filename in ["site.sqlite", "log.json", "refs.json", "error"]:
    (cache / filename).unlink(missing_ok=True)
run("setup", {"steps": steps})

blueprint = package(cache, apps, wp)
refs = json.loads((cache / "refs.json").read_text())
if args.entry == "cook":
    blueprint["landingPage"] = f"/cook-app/recipe/{refs['strudel']['id']}"
elif args.entry == "assistant":
    blueprint["landingPage"] = "/ai-assistant/conversations/"
shutil.copy("verify.php", cache)
(cache / "verified").unlink(missing_ok=True)
verify = php(
    "try { require '/build/verify.php'; } catch (Throwable $e) { file_put_contents('/build/error', (string) $e); throw $e; }"
)
run("restore", dict(blueprint, steps=blueprint["steps"] + [verify]))
if not (cache / "verified").exists():
    raise RuntimeError("Restore checks did not finish")
(dist / "blueprint.json").write_text(json.dumps(blueprint))
print("Verified", dist / "blueprint.json")
