"""Pack the fine-tuned T5 into a data-only browser asset."""

import argparse
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
import torch
from support import weights as support


def quantize(weight, bits=4, group=32):
    values = weight.detach().cpu().numpy().astype("<f4")
    if values.size < 4096 or bits == 32:
        return 32, values.tobytes(), weight
    chunk = values.reshape(-1, group)
    peak = (1 << (bits - 1)) - 1
    scale = np.maximum(np.abs(chunk).max(1, keepdims=True) / peak, 1.0e-6)
    for _ in range(3):
        q = np.clip(np.round(chunk / scale), -peak, peak)
        optimum = (chunk * q).sum(1, keepdims=True) / np.maximum(1, (q * q).sum(1, keepdims=True))
        scale = np.maximum(optimum, 1.0e-6)
    scale = scale.astype("<f2")
    quant = (q.reshape(-1) + peak).astype("uint8")
    packed = (quant[0::2] | (quant[1::2] << 4)) if bits == 4 else quant
    restored = torch.from_numpy((q * scale.astype("<f4")).reshape(values.shape))
    return bits, scale.tobytes() + packed.tobytes(), restored


def generate(weights, bits=4, group=32):
    vocab, phrases = json.loads((weights.parent / "vocab.json").read_text())
    meta = dict(version=1, vocab=vocab, phrases=phrases, support=support(), group=group, weights={})
    params = torch.load(weights, weights_only=True, map_location="cpu")
    if len(vocab) != 2304 or sum(w.numel() for w in params.values()) != 952064:
        raise ValueError("Unexpected model dimensions")
    blocks, restored = [], {}
    for name, value in params.items():
        b, packed, restored[name] = quantize(value, bits, group)
        meta["weights"][name.removesuffix(".weight")] = [b, value.numel()]
        blocks.append(packed)
    header = json.dumps(meta, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    header += b" " * (-len(header) % 4)
    return b"JPG1" + struct.pack("<I", len(header)) + header + b"".join(blocks), restored


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("weights", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--bits", type=int, choices=(4, 8, 32), default=4)
    parser.add_argument("--group", type=int, choices=(16, 32, 64, 128), default=32)
    args = parser.parse_args()
    blob, _ = generate(args.weights, args.bits, args.group)
    args.output.write_bytes(blob)
    print(len(blob), hashlib.sha256(blob).hexdigest())
