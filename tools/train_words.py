"""Train a compact hand-motion classifier on CC BY 4.0 INCLUDE keypoints. See SOURCES.md."""
import base64
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

import numpy as np
from sklearn.neural_network import MLPClassifier

root = Path(__file__).resolve().parents[1]
data, protocol = map(Path, sys.argv[1:3])
for file, expected in (
    (data, "7a1848bc234442e34f8e23b146f4ff4a0445b54a91626ef29246ae5eaa297952"),
    (protocol, "de7f9b6071fa012027c89d26a9c551387aa22a3bab778618a0a2bfab2993f78f"),
):
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError("Unexpected training data revision")
with protocol.open() as f:
    samples = {r["key"]:r for r in csv.DictReader(f)}
with np.load(data,allow_pickle=False) as d:
    hands = d["X"][:,:,13:,:]
    rows = [samples[key] for key in d["keys"]]
y = np.array([re.sub(r"^.*/\d+\.\s*", "", r["word"]).strip().replace("Seasons/Ex. Monsoon", "Monsoon") for r in rows])
split = np.array([r["p_run_split"] for r in rows])
topics = {label:r["word"].split("/")[0].replace("_"," ") for label,r in zip(y,rows)}
features = json.loads(subprocess.check_output(
    ["node", root/"tools/word_features.cjs"], input=hands.astype("<f4").tobytes()))
valid = np.array([row is not None for row in features])
x = np.array([row if row else [0]*534 for row in features],dtype=np.float32)
train = (split=="train") & valid
std = np.maximum(x[train].std(axis=0),.09)
mean = x[train].mean(axis=0)
x = ((x-mean)/std).clip(-4,4)
model = MLPClassifier(hidden_layer_sizes=(512,), random_state=42, batch_size=96,
                      learning_rate_init=.002, max_iter=125, tol=.0001)
model.fit(x[train],y[train])
layers=[]
for i,(w,b) in enumerate(zip(model.coefs_,model.intercepts_)):
    scale = float(np.abs(w).max())/127
    q = np.rint(w/scale).astype(np.int8)
    model.coefs_[i] = q.astype(np.float32)*scale
    layers.append(dict(bias=b.tolist(),scale=scale,relu=i==0,
                       weights=base64.b64encode(q.tobytes()).decode()))
artifact=dict(topics=topics,labels=model.classes_.tolist(),mean=mean.tolist(),std=std.tolist(),layers=layers)
print("classes",len(artifact["labels"]), "usable training examples",int(train.sum()))
(root/"server/static/words.json").write_text(json.dumps(artifact,separators=(",",":")))
probs=model.predict_proba(x)
order=probs.argsort(axis=1)[:,::-1]
top=model.classes_[order[:,:3]]
for part in ("val","test"):
    selection=split==part
    print(part,int(selection.sum()),"no hands",int((selection & ~valid).sum()))
    for threshold in (0,.10,.5,.8,.9,.95):
        accepted=selection & valid & (probs.max(axis=1)>=threshold)
        print(threshold,"shown",int(accepted.sum()),"first",int((accepted & (y==top[:,0])).sum()),
              "top3",int((accepted & (top==y[:,None]).any(axis=1)).sum()))
expected = np.array([topics[label] for label in y])
by_topic = np.array([topics[label] for label in model.classes_])
filtered = probs*(by_topic[None,:]==expected[:,None])
options = model.classes_[filtered.argsort(axis=1)[:,::-1][:,:3]]
test = (split=="test") & valid
print("correct topic supplied",int(test.sum()), "shown",int((test & (filtered.max(axis=1)>=.10)).sum()),
      "top3",int((test & (filtered.max(axis=1)>=.10) & (options==y[:,None]).any(axis=1)).sum()))
if len(sys.argv)>3:
    fixtures=[]
    for i in np.where((split=="test") & valid)[0][:10]:
        frames=[[ [{"x":float(p[0]),"y":float(p[1])} for p in hand]
                    for hand in np.split(frame,2) if hand[:,2].all()] for frame in hands[i]]
        fixtures.append([frames,top[i].tolist(),float(probs[i].max())])
    Path(sys.argv[3]).write_text(json.dumps(fixtures))
