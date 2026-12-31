"""Install pinned browser assets. No media or telemetry is sent to these hosts at runtime."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
import tarfile
import urllib.request

target = Path(__file__).parent / "static" / "vendor" / "dist"
target.mkdir(exist_ok=True)


def download(url, digest):
    with urllib.request.urlopen(url, timeout=150) as response:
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
    (target / "pose.task").write_bytes(
        download(
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
        )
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

    # Pin the inference runtime, model revision and all model files.
    runtime = download(
        "https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.7.2.tgz",
        "add151a1e12ef4b08269d705f1132a71ce0a6e0dfe4a5892a62c5b1fd42bc514",
    )
    with tarfile.open(fileobj=BytesIO(runtime)) as archive:
        for name in (
            "transformers.min.js",
            "ort-wasm-simd-threaded.jsep.mjs",
            "ort-wasm-simd-threaded.jsep.wasm",
        ):
            (target / name).write_bytes(archive.extractfile("package/dist/" + name).read())
        (target / "transformers-LICENSE.txt").write_bytes(archive.extractfile("package/LICENSE").read())

    revision = "5332fcc35e32a33b86612b9a57a89be7906102b1"
    parts = {
        "config.json": "2b2e4e519084e0ea028b19b153f95202735a971870d6844aa26e559edd292e94",
        "generation_config.json": "68ac791fcb4999461a313472125042934656240ba1cba7d1c2627fcbb19ac24c",
        "preprocessor_config.json": "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
        "tokenizer.json": "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566",
        "tokenizer_config.json": "2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce",
        "onnx/encoder_model_quantized.onnx": "fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e",
        "onnx/decoder_model_merged_quantized.onnx": "6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0",
    }
    for name, digest in parts.items():
        dest = target / "whisper-tiny" / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists() or sha256(dest.read_bytes()).hexdigest() != digest:
            dest.write_bytes(download(
                f"https://huggingface.co/Xenova/whisper-tiny/resolve/{revision}/{name}",
                digest,
            ))
