"""Fetch the pinned public upstream files only when retraining locally."""

import argparse
from pathlib import Path
from huggingface_hub import snapshot_download
from prepare import SOURCE, FILES, verify

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base", type=Path)
    args = parser.parse_args()
    snapshot_download(
        "google/t5-efficient-tiny", revision=SOURCE, allow_patterns=list(FILES), local_dir=args.base
    )
    verify(args.base)
