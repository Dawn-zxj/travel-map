"""Package a ready-to-open map and its usage materials for local sharing."""
from pathlib import Path
import sys
import zipfile
import json

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "examples/tibet-2027/trip.json").read_text(encoding="utf-8"))
PROJECT_ID = CONFIG.get("id", "trip-map")
PROJECT_TITLE = CONFIG.get("title", "旅行地图")
FILES = [
    ("dist/index.html", f"{PROJECT_ID}.html"),
    ("README.md", "README.md"),
    ("examples/tibet-2027/trip.json", "config/trip.json"),
    ("docs/使用说明.md", "使用说明.md"),
    ("docs/图片来源与许可.md", "图片来源与许可.md"),
    ("docs/architecture.md", "architecture.md"),
    ("docs/publication-checklist.md", "发布前检查.md"),
    ("docs/images/preview.png", "preview.png"),
    ("docs/images/preview-shigatse.png", "preview-shigatse.png"),
    ("docs/images/preview-mobile.png", "preview-mobile.png"),
    ("docs/images/preview-route.png", "preview-route.png"),
    ("docs/images/preview-route-map.png", "preview-route-map.png"),
]
FILES.extend(
    (str(path.relative_to(ROOT)).replace("\\", "/"), str(path.relative_to(ROOT / "examples/exports")).replace("\\", "/"))
    for path in sorted((ROOT / "examples/exports").glob("*"))
    if path.is_file() and path.suffix.lower() in {".kml", ".geojson", ".gpx", ".csv", ".json"}
)

OUTPUT = ROOT / f"release/{PROJECT_ID}.zip"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(OUTPUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for source, target in FILES:
        archive.write(ROOT / source, target)
print(f"Wrote {PROJECT_TITLE} to {OUTPUT} ({OUTPUT.stat().st_size} bytes)")
with zipfile.ZipFile(OUTPUT) as archive:
    for info in archive.infolist():
        print(info.file_size, info.filename)
