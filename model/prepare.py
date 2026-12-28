"""Prepare a reduced English SentencePiece vocabulary and source-grounded tasks."""

import hashlib
import itertools
import json
from pathlib import Path
import random
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "3441d7e8bf3f89841f366d39452b95200416e4a9"
WEIGHTS = "b840cd5afdcc806b8175fed5a8800a5aa8be1beb60aab8ab7f650728b122dac2"


FILES = {
    "pytorch_model.bin": WEIGHTS,
    "config.json": "d476f0355bb02b6420dd589ba788db8a67f5ebbb4da1ffd020a4b093ece4f403",
    "tokenizer.json": "88fe1105ba0554a7bf747a0da453b6d5d23c31805f915731ddb4f419bdc45e34",
}


def verify(base):
    for name, expected in FILES.items():
        if hashlib.sha256((base / name).read_bytes()).hexdigest() != expected:
            raise ValueError("Unexpected base file: " + name)


def data(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def clean(s):
    s = unicodedata.normalize("NFKD", s).lower()
    s = re.sub("['’‘ʼʻ]", "", s)
    return " ".join(re.findall("[a-z0-9]+", s))


def excluded():
    # Evaluation messages are used only for exclusion. Never train on them.
    exclude = set()
    for name in [
        "eval/everyday",
        "eval/followup",
        "eval/contrast",
        "eval/boundaries",
        "tests/quick-scenarios",
        "tests/payment-scenarios",
        "eval/regression",
    ]:
        for r in data(name + ".json"):
            exclude.update(clean(q) for q in r.get("questions", [r.get("question", "")]))
    return exclude


def examples():
    notes = {r["id"]: r for r in data("docs/knowledge.json")}
    exclude = excluded()
    rng = random.Random(8807)
    samples, labels, seen = [], {}, set()

    def add(q, index):
        q = clean(q)
        if q in seen or q in exclude:
            return
        seen.add(q)
        if note == "other":
            assert index == 0
        else:
            assert 1 <= index <= len(sentences), (note, q, index)
        samples.append((q, note, index))

    lines = (ROOT / "model/examples.txt").read_text().splitlines()
    lines.extend((ROOT / "model/variations.txt").read_text().splitlines())
    lines.extend((ROOT / "model/colloquial.txt").read_text().splitlines())
    for line in lines:
        if not line or line.startswith("#"):
            continue
        if line.startswith("@"):
            if " | " not in line:
                note = line[1:]
                assert note in labels
                if note == "other":
                    continue
                sentences = re.split(r"(?<=[.!?])\s+", notes[note]["text"])
                continue
            fields, title = line[1:].split(" | ")
            note, indices = fields.split()
            labels[note] = title
            if note != "other":
                r = notes[note]
                sentences = re.split(r"(?<=[.!?])\s+", r["text"])
                for q, index in zip(r["queries"], indices, strict=True):
                    add(q, int(index))
            continue
        index, text = line.split(" ", 1)
        parts = re.split(r"\[([^\]]+)\]", text)
        expanded = list(itertools.product(*(v.split("|") for v in parts)))
        for words in rng.sample(expanded, min(16, len(expanded))):
            add("".join(words), int(index))
    assert set(notes) | {"other"} == set(labels)
    assert len(set(labels.values())) == len(labels)
    return samples, labels, notes


def vocab(original, texts):
    # Retain the original segmentation of the guide vocabulary, common
    # English pieces, and character fallbacks for unseen names and typos.
    import tokenizers

    tokenizer = tokenizers.Tokenizer.from_file(str(original))
    raw = json.loads(original.read_text())["model"]["vocab"]
    keep = {0, 1, 2, 3}
    for word in set(" ".join(texts).split()):
        keep.update(tokenizer.encode(word, add_special_tokens=False).ids)
    for i, (token, score) in enumerate(raw):
        if re.fullmatch(r"[▁a-z0-9]+", token) and (len(keep) < 2304 or len(token) == 1):
            keep.add(i)
    ids = sorted(keep)
    if len(ids) != 2304:
        raise ValueError("Vocabulary size changed. Check browser layout before exporting.")
    return ids, [[raw[i][0], round(raw[i][1], 5)] for i in ids]


def codec(table):
    pieces = {piece: (i, score) for i, (piece, score) in enumerate(table)}
    length = max(map(len, pieces))
    cache = {}

    def word(w):
        if w in cache:
            return cache[w]
        text = "▁" + w
        best = [(0, [])] + [(-1e9, []) for _ in text]
        for i in range(len(text)):
            for j in range(i + 1, min(i + length, len(text)) + 1):
                token = pieces.get(text[i:j])
                if token and best[i][0] + token[1] > best[j][0]:
                    best[j] = best[i][0] + token[1], best[i][1] + [token[0]]
        assert best[-1][1], w
        cache[w] = best[-1][1]
        return cache[w]

    def encode(s):
        return [i for w in clean(s).split() for i in word(w)] + [1]

    return encode


def prepare(base):
    items, labels, notes = examples()
    ids, table = vocab(
        base / "tokenizer.json",
        [q for q, _, _ in items]
        + list(labels.values())
        + [clean(n["text"]) for n in notes.values()]
        + ["find question passage hi hello please thanks help me"],
    )
    encode = codec(table)
    grouped = {}
    for q, note, index in items:
        grouped.setdefault(note, []).append((q, index))
    texts = {k: n["text"] for k, n in notes.items()}
    return ids, table, encode, grouped, labels, texts


if __name__ == "__main__":
    items, labels, notes = examples()
    print(len(items), "examples for", len(labels), "targets")
