"""Train on the pinned numeric hand landmarks only. See SOURCES.md for credit."""

import json
import hashlib
import pickletools
import sys
from pathlib import Path

import numpy as np
from sklearn.cluster import KMeans

DIGEST = "78049cfa247e90f941c8f222ef0886ea2f5304ef2aa342f07dd6e7b28b327895"


def read(path):
    data = Path(path).read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected source file")
    # Parse numbers and label references only. Never deserialize external objects.
    rows, labels, memo = [], [], {}
    index, label = 0, None
    for op, arg, _ in pickletools.genops(data):
        if op.name == "MEMOIZE":
            if label:
                memo[index] = label
                label = None
            index += 1
        elif op.name == "EMPTY_LIST":
            rows.append([])
        elif op.name == "BINFLOAT":
            rows[-1].append(arg)
        elif op.name == "SHORT_BINUNICODE" and len(arg) == 1:
            label = arg
            labels.append(arg)
        elif op.name == "LONG_BINGET":
            labels.append(memo[arg])
        elif op.name not in {
            "PROTO",
            "FRAME",
            "EMPTY_DICT",
            "SHORT_BINUNICODE",
            "MARK",
            "APPENDS",
            "SETITEMS",
            "STOP",
        }:
            raise ValueError(op.name)
    rows = [r for r in rows if r]
    assert len(rows) == len(labels) == 24031
    return rows, np.array(labels)


def norm(samples):
    a = np.array(samples).reshape(len(samples), -1, 21, 2)
    a -= a[:, :, :1, :].copy()
    a /= np.sqrt((a * a).sum(axis=3).mean(axis=2))[:, :, None, None]
    return a.reshape(len(a), -1)


def train(path):
    rows, labels = read(path)
    model, tests = {}, []
    for hands in (1, 2):
        centers, keys, holdout, truth = [], [], [], []
        for label in sorted(set(labels)):
            selected = [
                r for r, k in zip(rows, labels) if label == k and len(r) == 42 * hands
            ]
            if len(selected) < 35:
                continue
            x = norm(selected)
            end = int(len(x) * 0.8)
            clusters = KMeans(
                n_clusters=min(12, end // 6), random_state=4, n_init=3
            ).fit(x[:end])
            centers.extend(clusters.cluster_centers_.round(4))
            keys.extend([str(label)] * clusters.n_clusters)
            holdout.extend(x[end:])
            truth.extend([str(label)] * (len(x) - end))
        model[str(hands)] = list(zip(keys, np.array(centers).tolist()))
        y = np.array(holdout)
        c = np.array(centers)
        distances = np.full((len(y), len(c)), np.inf)
        for orient in (1, -1):
            for order in (1, -1) if hands == 2 else (1,):
                z = y.reshape(len(y), hands, 21, 2)[:, ::order] * [orient, 1]
                z = z.reshape(y.shape)
                d = (
                    (z * z).sum(1)[:, None] + (c * c).sum(1)[None, :] - 2 * z @ c.T
                ) / (21 * hands)
                distances = np.minimum(distances, d)
        best = distances.argmin(axis=1)
        pred = np.array(keys)[best]
        other = np.where(
            np.array(keys)[None, :] != pred[:, None], distances, np.inf
        ).min(axis=1)
        first = distances.min(axis=1)
        accept = (first < 0.065) & (first < other * 0.72)
        correct = pred == np.array(truth)
        print(
            hands,
            "".join(sorted(set(keys))),
            "held out",
            len(y),
            "accepted",
            accept.sum(),
            "correct accepted",
            (accept & correct).sum(),
            "top1",
            correct.sum(),
        )
        for k in sorted(set(keys)):
            ix = np.flatnonzero((pred == k) & correct & accept)
            if ix.size:
                tests.append([k, y[ix[0]].reshape(hands, 21, 2).tolist()])
    Path("server/static/fingers.json").write_text(
        json.dumps(model, separators=(",", ":"))
    )
    if len(sys.argv) > 2:
        Path(sys.argv[2]).write_text(json.dumps(tests))


if __name__ == "__main__":
    train(sys.argv[1])
