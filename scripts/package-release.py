"""Package a ready-to-open map and its source data for local sharing."""

from pathlib import Path
import json
import os
import sys
import zipfile

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent


def resolve_from_root(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else ROOT / path


config_arg = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TRIP_CONFIG", "examples/tibet-2027/trip.json")
config_path = resolve_from_root(config_arg)
config = json.loads(config_path.read_text(encoding="utf-8"))
project_id = config.get("id", "trip-map")
project_title = config.get("title", "旅行地图")
map_arg = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("TRIP_MAP_OUTPUT", "dist/index.html")
map_path = resolve_from_root(map_arg)
output_arg = sys.argv[2] if len(sys.argv) > 2 else os.environ.get("TRIP_RELEASE_OUTPUT", f"release/{project_id}.zip")
output_path = resolve_from_root(output_arg)
example_dir = config_path.parent

if not map_path.is_file():
    raise SystemExit(f"找不到已构建的地图文件：{map_path}")

files = []


def add_file(source: Path, target: str, required: bool = False) -> None:
    if source.is_file():
        files.append((source, target))
    elif required:
        raise SystemExit(f"找不到发布文件：{source}")


add_file(map_path, f"{project_id}.html", required=True)
add_file(ROOT / "README.md", "README.md")
add_file(ROOT / "README.en.md", "README.en.md")
add_file(ROOT / "CHANGELOG.md", "CHANGELOG.md")
add_file(ROOT / "LICENSE", "LICENSE", required=True)
# Keep relative links between the two guides, examples and preview images intact.
for source in sorted((ROOT / "docs").rglob("*")):
    if source.is_file() and source.suffix.lower() in {".md", ".png"}:
        add_file(source, source.relative_to(ROOT).as_posix())

for source in sorted(example_dir.rglob("*")):
    if source.is_file() and source.name not in {".DS_Store", "Thumbs.db"}:
        add_file(source, f"examples/{example_dir.name}/{source.relative_to(example_dir).as_posix()}")

output_path.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for source, target in files:
        archive.write(source, target)

print(f"Wrote {project_title} to {output_path} ({output_path.stat().st_size} bytes)")
with zipfile.ZipFile(output_path) as archive:
    for info in archive.infolist():
        print(info.file_size, info.filename)
