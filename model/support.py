"""Small lexical check for a proposed sentence. No user data or test labels."""

from collections import Counter
import re
from prepare import clean, examples


def weights():
    data, _, notes = examples()
    # Each word can support only the sentence it distinguishes most clearly.
    # The training examples supply distinct synonyms and common spellings.
    stop = set(
        "a about actually all also am an and an any are as at be been before by can cliq click clik could did do does for from get had has have having help here hey hi how i iban if im in into is it its jordan just me mobile my no of ok on or our please should so someone somebody still that the their them then there they this to up use using wallet wallets was we what whats when where which who why will with would you your".split()
    )
    out = {}
    for key, note in notes.items():
        lines = re.split(r"(?<=[.!?])\s+", note["text"])
        if len(lines) < 2 or key.startswith("travel") or key in ("cliq-limit", "cliq-fees"):
            continue
        groups = [[] for _ in lines]
        for q, k, i in data:
            if k == key:
                groups[i - 1].append(set(q.split()) - stop)
        counts = []
        for line, rows in zip(lines, groups):
            count = Counter(word for row in rows for word in row)
            direct = set(clean(line).split()) - stop
            for word in direct:
                count[word] += 1.25
            counts.append(count)
        terms = [{} for _ in groups]
        for word in sorted(set().union(*counts)):
            rates = [
                (c[word] / (6 + len(group)), i) for i, (c, group) in enumerate(zip(counts, groups))
            ]
            (a, winner), (b, _) = sorted(rates, reverse=True)[:2]
            if a < 1.5 * b or a - b < 0.02:
                continue
            terms[winner][word] = min(12, round(1 + 20 * (a - b)))
        out[key] = [dict(sorted(t.items(), key=lambda p: -p[1])[:24]) for t in terms]
    return out
