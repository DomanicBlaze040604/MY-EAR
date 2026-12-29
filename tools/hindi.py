"""Extract a small word list from the Aksharantar Hindi training split. See SOURCES.md."""

import collections
import json
import re
import sys
import zipfile

words = dict(
    zip(
        [
            "namaste",
            "dhanyavad",
            "dhanyawaad",
            "kripya",
            "mujhe",
            "paani",
            "pani",
            "chahiye",
            "mera",
            "naam",
            "kya",
            "hai",
            "hain",
            "kaise",
            "aap",
            "madad",
            "haan",
            "nahi",
            "sunai",
            "main",
            "theek",
            "hoon",
            "boliye",
            "likhiye",
            "dheere",
            "se",
            "doctor",
            "kal",
            "aaj",
            "aur",
            "yeh",
            "samajh",
            "mein",
            "aa",
            "raha",
            "ho",
            "achha",
        ],
        [
            "नमस्ते",
            "धन्यवाद",
            "धन्यवाद",
            "कृपया",
            "मुझे",
            "पानी",
            "पानी",
            "चाहिए",
            "मेरा",
            "नाम",
            "क्या",
            "है",
            "हैं",
            "कैसे",
            "आप",
            "मदद",
            "हाँ",
            "नहीं",
            "सुनाई",
            "मैं",
            "ठीक",
            "हूँ",
            "बोलिए",
            "लिखिए",
            "धीरे",
            "से",
            "डॉक्टर",
            "कल",
            "आज",
            "और",
            "यह",
            "समझ",
            "में",
            "आ",
            "रहा",
            "हो",
            "अच्छा",
        ],
        strict=True,
    )
)
sources = collections.Counter()
with zipfile.ZipFile(sys.argv[1]) as archive:
    for row in archive.open("hin_train.json"):
        pair = json.loads(row)
        key = pair["english word"].lower()
        value = pair["native word"]
        sources[pair["source"]] += 1
        if (
            re.fullmatch("[a-z]{2,18}", key)
            and re.fullmatch("[ऀ-ॿ]+", value)
            and pair["source"] == "AK-Freq"
        ):
            words.setdefault(key, value)
print(sources, len(words))
with open("server/static/hindi.json", "w") as f:
    json.dump(words, f, ensure_ascii=False, separators=(",", ":"))
