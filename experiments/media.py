"""Generate synthetic, silent codec fixtures. Run from the repository root."""
from pathlib import Path
from subprocess import run
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path("build/media")
root.mkdir(parents=True, exist_ok=True)
for name, frames, codec in [("chart.jpg", 1, "mjpeg"), ("chart.png", 1, "png"),
                            ("clip.mp4", 24, "libx264")]:
    run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
         "testsrc2=size=480x320:rate=12", "-vf", "noise=alls=12:all_seed=57",
         "-an", "-frames:v", str(frames), "-c:v", codec, "-threads", "1",
         str(root / name)], check=True)

for name, members in [("bundle.zip", ["chart.jpg", "chart.png", "clip.mp4"]),
                      ("duplicate.zip", ["chart.png", "chart.png"])]:
    with ZipFile(root / name, "w") as archive:
        for i, member in enumerate(members):
            archive.writestr(ZipInfo(str(i) + member), (root / member).read_bytes(),
                             compress_type=ZIP_DEFLATED)
(root / "ramp.bin").write_bytes(bytes(range(256)) * 512)
(root / "note.html").write_bytes(
    b'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
    b'<title>Cauli</title></head><body>hello</body></html>')
