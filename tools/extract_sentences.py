"""Extract upper body and hand tracks from the CC BY-SA ISL-CSLTR frame archive.

Usage: python tools/extract_sentences.py CORPUS.zip pose.task gesture.task OUTPUT_DIR
The output contains private intermediate recordings. Do not publish or commit it.
"""
import collections
import json
import hashlib
import os
from pathlib import Path
import re
import sys
import time
import zipfile

import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision
import numpy as np

archive, pose_path, gesture_path, output = map(Path, sys.argv[1:])
for path, digest in (
    (pose_path, "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"),
    (gesture_path, "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482"),
):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("Check model revision")

os.umask(0o077)
output.mkdir(exist_ok=True)
cv2.setNumThreads(1)
pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(model_asset_path=str(pose_path)),
    min_pose_detection_confidence=.35, min_pose_presence_confidence=.35))
gesture = vision.GestureRecognizer.create_from_options(vision.GestureRecognizerOptions(
    base_options=mp.tasks.BaseOptions(model_asset_path=str(gesture_path)), num_hands=2,
    min_hand_detection_confidence=.35, min_hand_presence_confidence=.35))


def extract(data):
    image = cv2.imdecode(np.frombuffer(data,dtype=np.uint8), cv2.IMREAD_COLOR)
    h,w = image.shape[:2]
    if w > 512:
        image=cv2.resize(image,(512,round(h*512/w)),interpolation=cv2.INTER_AREA)
    frame=mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(image,cv2.COLOR_BGR2RGB))
    result=pose.detect(frame)
    body=np.zeros((13,2),np.float32)
    if result.pose_landmarks:
        nose=result.pose_landmarks[0][0]
        body[:]=[(nose.x,nose.y*h/w)] + [
            (p.x,p.y*h/w) for p in result.pose_landmarks[0][11:23]]
    hands=np.zeros((2,21,2),np.float32)
    for n,hand in enumerate(gesture.recognize(frame).hand_landmarks):
        hands[n]=[(p.x,p.y*h/w) for p in hand]
    return body,hands


with zipfile.ZipFile(archive) as corpus, pose, gesture:
    groups=collections.defaultdict(list)
    for entry in corpus.infolist():
        pieces=entry.filename.split("/")
        if "Frames_Sentence_Level" in pieces and pieces[-1].lower().endswith((".jpg",".jpeg",".png")):
            label,folder=pieces[-3:-1]
            if folder.isdecimal():
                groups[label,folder].append(entry)
    phrases=json.loads(Path(__file__).with_name("isl_phrases.json").read_text())
    print("Groups",len(groups),flush=True)
    started=time.monotonic()
    for i,((label,folder),files) in enumerate(groups.items()):
        if label not in phrases or len(files)<8:continue
        target=output/f"{i:04d}.npz"
        if target.exists():continue
        files.sort(key=lambda f:[int(x) if x.isdecimal() else x for x in re.split(r"(\d+)",f.filename)])
        sequence=[extract(corpus.read(files[j])) for j in np.linspace(0,len(files)-1,min(10,len(files))).round().astype(int)]
        bodies,hands=map(np.array,zip(*sequence))
        np.savez_compressed(target,label=label,folder=folder,body=bodies,hands=hands)
        if i%3==0:
            print(i,round(time.monotonic()-started,2),np.any(bodies,axis=(1,2)).sum(),
                  np.any(hands,axis=(1,2,3)).sum(), flush=True)
