"""Stress-test the sign boundary detector on joined, isolated INCLUDE clips.

This is a synthetic composition check only. It cannot measure continuous ISL.
Run from the repo root with the two artifacts specified in SOURCES.md.
"""
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

import numpy as np

data, protocol = map(Path, sys.argv[1:3])
assert hashlib.sha256(data.read_bytes()).hexdigest() == "7a1848bc234442e34f8e23b146f4ff4a0445b54a91626ef29246ae5eaa297952"
assert hashlib.sha256(protocol.read_bytes()).hexdigest() == "de7f9b6071fa012027c89d26a9c551387aa22a3bab778618a0a2bfab2993f78f"
with protocol.open() as f:
    records = {r["key"]: r for r in csv.DictReader(f)}
with np.load(data, allow_pickle=False) as d:
    clips = d["X"][:, :, 13:, :]
    rows = [records[key] for key in d["keys"]]
split = sys.argv[3] if len(sys.argv) > 3 else "test"
assert split in ("val", "test")
indices = [i for i, row in enumerate(rows) if row["p_run_split"] == split]
rng = np.random.default_rng(42)
rng.shuffle(indices)
sessions = []
for start in range(0, len(indices) - 2, 3):
    frames, labels, ends = [], [], []
    for i in indices[start:start+3]:
        label = re.sub(r"^.*/\d+\.\s*", "", rows[i]["word"]).strip()
        labels.append(label.replace("Seasons/Ex. Monsoon", "Monsoon"))
        for t in np.linspace(0, 63, int(rng.integers(8, 17))).round().astype(int):
            frames.append([[{"x":float(x),"y":float(y)} for x,y,_ in h]
                           for h in np.split(clips[i,t], 2) if h[:,2].all()])
        ends.append(len(frames))
    sessions.append(dict(labels=labels,frames=frames,ends=ends))
subprocess.run(["node","tools/eval_sequence.cjs",*sys.argv[4:]],
               input=json.dumps(sessions).encode(),check=True)
