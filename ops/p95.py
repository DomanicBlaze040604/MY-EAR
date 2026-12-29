"""Report route latency from MY-EAR JSON logs. Example: docker compose logs --no-log-prefix api | python ops/p95.py"""

from collections import defaultdict
import json
import math
import os
import sys

latency = defaultdict(list)
for line in sys.stdin:
    try:
        item = json.loads(line)
        if isinstance(item, dict) and "trace" in item:
            latency[item["route"]].append(int(item["ms"]))
    except (ValueError, KeyError, TypeError):
        continue
limit = int(os.environ.get("P95_MS", "1000"))
failed = False
for route, values in sorted(latency.items()):
    p95 = sorted(values)[math.ceil(0.95 * len(values)) - 1]
    print(route, len(values), "requests", p95, "ms p95")
    failed |= p95 > limit
sys.exit(2 if not latency else int(failed))
