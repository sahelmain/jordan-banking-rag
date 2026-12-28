"""Fine-tune T5 on two tasks. Train locally, never during page loads or CI."""

import argparse
import json
import math
from pathlib import Path
import random
import re
import time

import torch
from transformers import T5ForConditionalGeneration

from prepare import verify, clean, prepare, excluded


def batch(examples, device):
    def pad(xs, value):
        length = max(map(len, xs))
        return torch.tensor([x + [value] * (length - len(x)) for x in xs], device=device)

    x, y = zip(*examples)
    inputs = pad(x, 0)
    return dict(input_ids=inputs, attention_mask=inputs.ne(0).long(), labels=pad(y, -100))


def train(args):
    base = args.base
    verify(base)
    args.out.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(args.threads)
    torch.manual_seed(8807)
    rng = random.Random(32357)
    ids, table, encode, groups, labels, texts = prepare(base)
    (args.out / "vocab.json").write_text(
        json.dumps([table, labels], ensure_ascii=False, separators=(",", ":"))
    )
    net = T5ForConditionalGeneration.from_pretrained(
        base,
        local_files_only=True,
        use_safetensors=False,
        weights_only=True,
        attn_implementation="eager",
    )
    with torch.no_grad():
        embeddings = net.shared.weight[ids].clone()
        net.resize_token_embeddings(len(ids), mean_resizing=False)
        net.shared.weight.copy_(embeddings)
        net.tie_weights()
    with torch.no_grad():
        for stack in (net.encoder, net.decoder):
            # Retain the first and last blocks, including relative position bias.
            stack.block = torch.nn.ModuleList([stack.block[i] for i in (0, 3)])
            stack.config.num_layers = 2
            for i, block in enumerate(stack.block):
                block.layer[0].SelfAttention.layer_idx = i
                if stack.is_decoder:
                    block.layer[1].EncDecAttention.layer_idx = i
                ff = block.layer[-1].DenseReluDense
                keep = (
                    (ff.wi.weight.norm(dim=1) * ff.wo.weight.norm(dim=0))
                    .topk(256)
                    .indices.sort()
                    .values
                )
                ff.wi.weight = torch.nn.Parameter(ff.wi.weight[keep].clone())
                ff.wo.weight = torch.nn.Parameter(ff.wo.weight[:, keep].clone())
        net.config.num_layers = 2
        net.config.num_decoder_layers = 2
        net.config.d_ff = 256
        # Transfer the strongest residual channels, keeping the attention
        # heads and the shared input and output embedding in the same basis.
        config = net.config
        state = net.state_dict()
        width = 128
        config.d_model = width
        config.d_kv = width // config.num_heads
        indices = state["shared.weight"].norm(dim=0).topk(width).indices.sort().values
        keepheads = torch.arange(256).view(4, 64)[:, : config.d_kv].reshape(-1)
        student = T5ForConditionalGeneration(config)
        shrunk = {}
        for name, values in state.items():
            if name.endswith("relative_attention_bias.weight"):
                part = values
            elif values.ndim == 1:
                part = values[indices]
            elif name.endswith((".q.weight", ".k.weight", ".v.weight")):
                part = values[keepheads][:, indices]
            elif name.endswith(".o.weight"):
                part = values[indices][:, keepheads]
            elif name.endswith(".wo.weight"):
                part = values[indices]
            else:
                part = values[:, indices]
            shrunk[name] = part
        student.load_state_dict(shrunk, strict=True)
        net = student
        net.config.save_pretrained(args.out)
    print(len(ids), "subwords", sum(p.numel() for p in net.parameters()), "parameters", flush=True)
    net.config.use_cache = False
    net.train().to(args.device)
    opt = torch.optim.AdamW(net.parameters(), lr=0.0007, foreach=False)
    # Search rewrites are short phrases, not additional payment facts.
    goals = {k: encode(v) for k, v in labels.items()}
    parts = {k: re.split(r"(?<=[.!?])\s+", t) for k, t in texts.items()}

    exclude = excluded()
    positions = {i: encode(str(i)) for i in range(1, 6)}
    assert all(len(v) == 2 for v in positions.values())
    paired = {}
    for key in texts:
        if len(parts[key]) < 2 or key.startswith("travel") or key in ("cliq-fees", "cliq-limit"):
            continue
        by_index = {}
        for question, index in groups[key]:
            by_index.setdefault(index, []).append(question)
        if len(by_index) > 1:
            paired[key] = by_index
    print("ranked", len(paired), "notes", flush=True)

    def sample(focus):
        if focus:
            key = rng.choice(list(paired))
            index = rng.choice(list(paired[key]))
            question = rng.choice(paired[key][index])
        else:
            key = rng.choice(list(labels))
            question, index = rng.choice(groups[key])
        original = question
        if rng.random() < 0.24:
            question = (
                rng.choice(["hi ", "hey ", "hello ", "please ", "ok ", "quick question "])
                + question
            )
        if rng.random() < 0.17:
            question += rng.choice([" in jordan", " please", " pls", " thx", " help", " now"])
        if rng.random() < 0.35:
            question = re.sub(r"\bcliq\b", rng.choice(["click", "clik", "cli q"]), question)
            question = re.sub(
                r"\bwallet\b", rng.choice(["mobile wallet", "ewallet", "e wallet"]), question
            )
        if rng.random() < 0.20:
            question = re.sub(r"\byou\b", "u", question)
            question = re.sub(r"\byour\b", "ur", question)
            question = re.sub(r"\bwhat is\b", "whats", question)
        if rng.random() < 0.22:
            # Vary word order and include terse, unpunctuated questions.
            words = question.split()
            if len(words) > 4:
                pivot = rng.randint(1, min(len(words) - 1, 4))
                question = " ".join(words[pivot:] + words[:pivot])
        if clean(question) in exclude:
            question = original
        assert clean(question) not in exclude
        if focus:

            # Generate the sentence position given the retrieved passage and
            # the question. The position is bounded by the evidence.
            prompt = "passage " + texts[key] + " question " + question
            return encode(prompt), positions[index]
        return encode("find " + question), goals[key]

    stats = [0.0] * 4
    start = time.monotonic()
    for step in range(1, args.steps + 1):
        answer = step % 2 == 0
        rows = [sample(answer) for _ in range(24)]
        values = batch(rows, args.device)
        rate = (
            0.00135
            * min(1.0, step / 50)
            * (0.15 + 0.85 * math.cos(math.pi * step / (2 * args.steps)) ** 2)
        )
        opt.param_groups[0]["lr"] = rate
        opt.zero_grad(set_to_none=True)
        output = net(**values)
        loss = output.loss
        if not torch.isfinite(loss):
            raise ValueError("Non-finite loss")
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step()
        stats[int(answer)] += loss.item()
        stats[2 + int(answer)] += 1
        if step % 50 == 0 or step == args.steps:
            print(
                "%4d / %d   query %.4f   excerpt %.4f   %.1fs"
                % (
                    step,
                    args.steps,
                    stats[0] / max(1, stats[2]),
                    stats[1] / max(1, stats[3]),
                    time.monotonic() - start,
                ),
                flush=True,
            )
            stats = [0.0] * 4
        if step == args.steps:
            name = args.out / ("step%d.pt" % step)
            torch.save({k: v.cpu() for k, v in net.named_parameters()}, name.with_suffix(".tmp"))
            name.with_suffix(".tmp").replace(name)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("base", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--device", default="cpu")
    cli.add_argument("--threads", type=int, default=3)
    cli.add_argument("--steps", type=int, default=6900)
    train(cli.parse_args())
