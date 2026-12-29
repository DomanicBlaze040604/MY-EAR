"""Install pinned browser assets. No media or telemetry is sent to these hosts at runtime."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
import tarfile
import urllib.request

target = Path(__file__).parent / "static" / "vendor" / "dist"
target.mkdir(exist_ok=True)


def download(url, digest):
    with urllib.request.urlopen(url, timeout=90) as response:
        content = response.read()
    if sha256(content).hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {url}")
    return content


if __name__ == "__main__":
    package = download(
        "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.21.tgz",
        "343736570f433c0100ffc360dbe70f09cc502a5fc573f5cd95954692edc9cfde",
    )
    with tarfile.open(fileobj=BytesIO(package)) as archive:
        for item in archive:
            if item.isfile() and (
                item.name.startswith("package/wasm/")
                or item.name == "package/vision_bundle.mjs"
            ):
                (target / Path(item.name).name).write_bytes(
                    archive.extractfile(item).read()
                )
    (target / "gesture.task").write_bytes(
        download(
            "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
            "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482",
        )
    )
    (target / "jsQR.js").write_bytes(
        download(
            "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js",
            "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
        )
    )
