"""Package only repository sources plus generated release outputs. Never deploy."""
from pathlib import Path
import hashlib, json, os, re, subprocess, zipfile

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
commit = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
assert re.fullmatch(r"[a-f0-9]{40}", commit)
config_text = (ROOT / "publish/config.js").read_text(encoding="utf-8").strip()
assert config_text.startswith("window.UW_CONFIG = ")
config = json.loads(config_text.removeprefix("window.UW_CONFIG = ").rstrip(";"))
caps = config["release"]["backendCapabilities"]
public_modes = ["publicSocialExplorer", "publicEventsExplorer", "publicFighterDirectory", "showcaseExactDetail"]
assert all(caps.get(k) is True for k in public_modes), "Production public read-only capabilities not enabled"
assert config["release"]["webUrl"] == "https://kombax.es"
assert config["supabase"]["url"] == "https://poggsobhtutbuagjiydc.supabase.co"
assert all(config["features"].get(k) is False for k in ["demoDirectory", "showcaseDemo", "localExamples"])
for path in ["publish/sport-id.html", "publish/js/ui/sport-id-owner.js", "publish/js/ui/public-directory-consent.js", "publish/js/ui/free-event-admissions.js", "supabase/deploy/event_free_admissions_v1_REVIEW.sql", "supabase/deploy/directory_self_consent_v1_REVIEW.sql", "publish/js/ui/sport-id.js", "publish/js/modules/kombax-events.js", "publish/js/modules/training.js", "publish/directorio-deportivo.html", "publish/_headers", "package-lock.json", "supabase/deploy/sport_id_v1_REVIEW.sql", "netlify.toml"]:
    assert (ROOT / path).is_file(), path

out = ROOT / "candidate-output"
out.mkdir(exist_ok=True)
name = f"KOMBAX_ACUMULATIVO_{commit[:12]}.zip"
generated = ("dist/", "publish/", "android/app/src/main/assets/www/")
def included(p):
    parts = Path(p).parts
    if any(x in (".git", "node_modules", "candidate-output", "__pycache__", ".netlify", ".supabase", ".gradle") for x in parts):
        return False
    if any(x == ".env" or x.startswith(".env.") for x in parts):
        return False
    if re.search(r"(?i)(\.(?:jks|keystore|p12|pfx|pem|key)$|(^|/)(?:credentials|service-account[^/]*)\.json$)", p):
        return False
    return True

tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode("utf-8").split("\0")
paths = {p for p in tracked if p and not p.startswith(generated) and included(p) and (ROOT / p).is_file()}
for d in generated:
    for f in (ROOT / d).rglob("*"):
        rel = f.relative_to(ROOT).as_posix()
        if f.is_file() and included(rel):
            paths.add(rel)
required = {"package.json", "package-lock.json", "netlify.toml", "supabase/deploy/sport_id_v1_REVIEW.sql", "publish/sport-id.html"}
assert required <= paths
assert all(not (ROOT / p).is_symlink() for p in paths), "Unexpected symlink in archive input"
with zipfile.ZipFile(out / name, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=3, allowZip64=True) as z:
    for p in sorted(paths):
        z.write(ROOT / p, p)
with zipfile.ZipFile(out / name) as z:
    assert z.testzip() is None, "ZIP integrity failure"
sha = hashlib.sha256()
with (out / name).open("rb") as f:
    for chunk in iter(lambda: f.read(1024 * 1024), b""):
        sha.update(chunk)
(out / "SHA256SUMS.txt").write_text(f"{sha.hexdigest()}  {name}\n", encoding="utf-8")
(out / "CANDIDATE.json").write_text(json.dumps({
    "commit": commit, "archive": name, "files": len(paths), "sha256": sha.hexdigest(),
    "publicCapabilities": {k: caps[k] for k in public_modes},
    "eventWorkspaceMedia": caps.get("eventWorkspaceMedia"),
    "sportIdBackend": "review SQL included; not applied by this workflow",
    "directoryBackend": "consent SQL included; not applied by this workflow",
    "freeAdmissionBackend": "no-payment admission SQL included; not applied by this workflow",
    "deployment": "none; candidate for review",
    "archiveCheck": "zip CRC integrity passed; no untracked environment files included"
}, indent=2) + "\n", encoding="utf-8")
print(f"PASS cumulative candidate: {name}, {len(paths)} files, SHA256 {sha.hexdigest()}")
