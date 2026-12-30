"""Anonymous checks for the public site. Never use cookies or create records."""
from http.client import HTTPSConnection
import json
import math
import os
import time

HOST = "my-ear-access.vercel.app"


def probe(conn, path):
    start = time.monotonic()
    conn.request("GET", path, headers={"Accept-Encoding": "identity"})
    res = conn.getresponse()
    body = res.read()
    ms = (time.monotonic() - start) * 1000
    if path == "/api/me":
        valid = res.status == 401  # exercises the shared session store
    elif path == "/api/config":
        valid = res.status == 200 and json.loads(body).get("demo") is False
    else:
        valid = res.status == 200 and b'id="askMitra"' in body
    if path.startswith("/api/"):
        valid = valid and bool(res.getheader("x-request-id")) and "no-store" in res.getheader("cache-control", "")
    if not valid:
        raise RuntimeError(f"{path} failed its response contract ({res.status})")
    return ms


def smoke():
    conn = HTTPSConnection(HOST, timeout=15)
    try:
        for path in ("/", "/api/config", "/api/me"):
            probe(conn, path)
    finally:
        conn.close()


def summarize(samples, limit):
    if not samples:
        raise ValueError("No latency samples")
    p95 = sorted(samples)[math.ceil(.95 * len(samples)) - 1]
    print(json.dumps({"route": "/api/config", "samples": len(samples),
                      "p95_ms": round(p95, 1), "threshold_ms": limit}))
    if p95 > limit:
        raise RuntimeError("Public API probe exceeded P95_MS")


if __name__ == "__main__":
    smoke()
    connection = HTTPSConnection(HOST, timeout=15)
    try:
        samples = []
        for _ in range(20):
            samples.append(probe(connection, "/api/config"))
            time.sleep(.5)
        summarize(samples, int(os.getenv("P95_MS", "1500")))
    finally:
        connection.close()
