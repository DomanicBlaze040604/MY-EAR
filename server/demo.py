"""Single-process local demonstration. Run with uvicorn demo:app."""

import os

os.environ["DEMO"] = "1"
if host := os.getenv("CODEX_PREVIEW_HOST"):
    os.environ["PUBLIC_URL"] = f"https://{host}/"
from main import app as app
