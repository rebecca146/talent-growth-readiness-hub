"""
Leadership Edge Profile: scale reliability and norms report
============================================================

What it does
------------
Reads the CSV you export from /leadership/admin ("Export CSV") and reports,
for each of the 17 scales (4 behavioral, 7 motivational, 6 capability):

  * Cronbach's alpha: do the statements in a scale hang together?
  * Corrected item-total correlation for every statement, flagging weak ones
  * Norms: mean, SD, and percentiles of each scale score in your sample

This is the first step toward being able to say the assessment measures
something consistent, which is what makes tools like DISC and PI credible.

Dependencies
------------
  * Python 3.9+ and the standard library only. Nothing to pip install.
  * No API keys, no database access: it works from the exported CSV.

Usage
-----
  python scripts/reporting/scale_reliability.py path/to/export.csv
  python scripts/reporting/scale_reliability.py path/to/export.csv --program "Acme Health: 2027 High Potentials"
  python scripts/reporting/scale_reliability.py --demo          # simulated data, to see the output

Output goes to scripts/reporting/output/ (git-ignored, because it holds client data):
  * reliability_report_<date>.md   readable summary
  * item_statistics_<date>.csv     one row per statement, for deeper analysis

Keep in sync
------------
SCALES below must match src/leadership/lepData.ts for INSTRUMENT_VERSION
"lep-1.0". If statements are added, removed, reordered, or re-keyed, bump the
version in the app AND update SCALES here.
"""

from __future__ import annotations

import argparse
import csv
import math
import random
import statistics
import sys
from datetime import date
from pathlib import Path

INSTRUMENT_VERSION = "lep-1.0"
DEFAULT_OUT_DIR = Path(__file__).parent / "output"

# Minimum sample sizes. Alpha on a handful of people is noise.
MIN_N = 10            # below this, skip the scale entirely
PRELIMINARY_N = 30    # below this, label results as preliminary
WEAK_ITEM_R = 0.30    # corrected item-total correlation below this = weak statement

# ---------------------------------------------------------------------------
# Scale definitions (instrument version lep-1.0)
# Each item is (item_id, reverse_scored). Item ids match the CSV columns.
# ---------------------------------------------------------------------------
_BEHAVIOR_KEYS = ["command", "connection", "pace", "structure"]
_MOTIVATOR_KEYS = ["achievement", "autonomy", "influence", "mastery", "stability", "purpose", "connection"]
_CAPABILITY_KEYS = ["strategic", "decisive", "developing", "influence", "execution", "selfAwareness"]

SCALES: list[dict] = (
    [
        {
            "layer": "Behavioral style",
            "name": key.capitalize(),
            "score_column": f"behavior_{key}",
            # Statements 3 and 5 of every behavioral scale are reverse-scored
            "items": [(f"b{di}_{i}", i in (2, 4)) for i in range(5)],
        }
        for di, key in enumerate(_BEHAVIOR_KEYS)
    ]
    + [
        {
            "layer": "Motivational drivers",
            "name": key.capitalize(),
            "score_column": f"driver_{key}",
            "items": [(f"m{mi}_{i}", False) for i in range(3)],
        }
        for mi, key in enumerate(_MOTIVATOR_KEYS)
    ]
    + [
        {
            "layer": "Leadership capabilities",
            "name": {"selfAwareness": "Self-Awareness & Composure", "strategic": "Strategic Thinking",
                     "decisive": "Decisive Judgment", "developing": "Developing Others",
                     "influence": "Influence & Communication", "execution": "Execution & Accountability"}[key],
            "score_column": f"capability_{key}",
            "items": [(f"c{ci}_{i}", False) for i in range(3)],
        }
        for ci, key in enumerate(_CAPABILITY_KEYS)
    ]
)


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------
def load_responses(path: Path, version: str, program: str | None) -> list[dict]:
    """Read the dashboard CSV export and keep rows for one instrument version (and optionally one program)."""
    try:
        # utf-8-sig strips the byte-order mark the dashboard adds for Excel
        with path.open(newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
    except FileNotFoundError:
        sys.exit(f"Can't find {path}. Export a CSV from /leadership/admin and pass its path.")
    except (OSError, csv.Error) as e:
        sys.exit(f"Couldn't read {path}: {e}")

    if not rows:
        sys.exit(f"{path} has no responses in it.")
    missing_cols = [c for c in ("instrument_version", "program", "b0_0", "c5_2") if c not in rows[0]]
    if missing_cols:
        sys.exit(f"{path} doesn't look like a Leadership Edge Profile export (missing columns: {', '.join(missing_cols)}).")

    versions = {r["instrument_version"] for r in rows}
    kept = [r for r in rows if r["instrument_version"] == version]
    if program:
        kept = [r for r in kept if r["program"] == program]
        if not kept:
            programs = sorted({r["program"] for r in rows})
            sys.exit(f'No responses for program "{program}". Programs in this file: {", ".join(programs)}')
    if len(kept) < len(rows):
        print(f"Note: using {len(kept)} of {len(rows)} rows (version {version}"
              f"{', program ' + program if program else ''}). Versions in file: {', '.join(sorted(versions))}.")
    return kept


def _num(value: str) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def item_matrix(rows: list[dict], scale: dict) -> list[list[float]]:
    """One list per person with that scale's item scores (reverse-scored items flipped). Skips incomplete rows."""
    matrix = []
    for r in rows:
        vals = [_num(r.get(item_id)) for item_id, _ in scale["items"]]
        if any(v is None or not 1 <= v <= 5 for v in vals):
            continue
        matrix.append([6 - v if rev else v for v, (_, rev) in zip(vals, scale["items"])])
    return matrix


# ---------------------------------------------------------------------------
# Statistics
# ---------------------------------------------------------------------------
def cronbach_alpha(matrix: list[list[float]]) -> float | None:
    """alpha = k/(k-1) * (1 - sum(item variances) / variance(total)). None if it can't be computed."""
    k = len(matrix[0])
    items = list(zip(*matrix))
    totals = [sum(person) for person in matrix]
    total_var = statistics.variance(totals)
    if total_var == 0:
        return None
    return (k / (k - 1)) * (1 - sum(statistics.variance(col) for col in items) / total_var)


def pearson(x: list[float], y: list[float]) -> float | None:
    try:
        return statistics.correlation(x, y)
    except statistics.StatisticsError:  # one of the columns has no variation
        return None


def item_statistics(matrix: list[list[float]], scale: dict) -> list[dict]:
    """Per statement: mean, SD, corrected item-total r, and alpha if the statement were removed."""
    items = [list(col) for col in zip(*matrix)]
    out = []
    for idx, (item_id, reverse) in enumerate(scale["items"]):
        rest_total = [sum(p) - p[idx] for p in matrix]
        reduced = [[v for j, v in enumerate(p) if j != idx] for p in matrix]
        out.append({
            "item_id": item_id,
            "reverse_scored": reverse,
            "mean": statistics.fmean(items[idx]),
            "sd": statistics.stdev(items[idx]),
            "item_total_r": pearson(items[idx], rest_total),
            "alpha_if_removed": cronbach_alpha(reduced) if len(reduced[0]) > 1 else None,
        })
    return out


def interpret_alpha(a: float | None, k: int) -> str:
    if a is None:
        return "Not computable (no variation)"
    a = round(a, 2)  # judge the value people see, so "0.70" never reads as below 0.70
    if a >= 0.80:
        return "Good"
    if a >= 0.70:
        return "Acceptable"
    if a >= 0.60:
        # Short scales naturally have lower alpha
        return "Questionable" + (" (common for 3-item scales)" if k <= 3 else "")
    return "Poor: review the statements"


def norms(rows: list[dict], column: str) -> dict | None:
    vals = [v for v in (_num(r.get(column)) for r in rows) if v is not None]
    if len(vals) < 2:
        return None
    q1, med, q3 = statistics.quantiles(vals, n=4, method="inclusive")
    return {"n": len(vals), "mean": statistics.fmean(vals), "sd": statistics.stdev(vals),
            "min": min(vals), "p25": q1, "median": med, "p75": q3, "max": max(vals)}


def analyze(rows: list[dict]) -> list[dict]:
    results = []
    for scale in SCALES:
        matrix = item_matrix(rows, scale)
        res = {"scale": scale, "n": len(matrix), "alpha": None, "items": [], "norms": norms(rows, scale["score_column"])}
        if len(matrix) >= MIN_N:
            res["alpha"] = cronbach_alpha(matrix)
            res["items"] = item_statistics(matrix, scale)
        results.append(res)
    return results


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------
def _f(v: float | None, digits: int = 2) -> str:
    return "n/a" if v is None or (isinstance(v, float) and math.isnan(v)) else f"{v:.{digits}f}"


def write_markdown(results: list[dict], n_total: int, source: str, path: Path) -> None:
    lines = [
        "# Leadership Edge Profile: reliability and norms",
        "",
        f"- Source: {source}",
        f"- Instrument version: {INSTRUMENT_VERSION}",
        f"- Responses analyzed: {n_total}",
        f"- Generated: {date.today().isoformat()}",
        "",
    ]
    if n_total < PRELIMINARY_N:
        lines += [f"> **Preliminary.** With fewer than {PRELIMINARY_N} responses these numbers will move a lot. "
                  "Aim for 50 or more before drawing conclusions.", ""]
    lines += [
        "## How to read this",
        "",
        "- **Alpha** (Cronbach's alpha) shows whether a scale's statements measure the same thing. "
        "0.70 or higher is acceptable for development use; 0.80 or higher is good. "
        "Three-statement scales (drivers, capabilities) tend to run lower.",
        f"- **Weak statements** have a corrected item-total correlation below {WEAK_ITEM_R:.2f}: "
        "they don't move with the rest of their scale. Consider rewording them in the next version.",
        "- **Norms** describe this sample only. Behavioral scores are 0–100; drivers and capabilities are 1–5 averages.",
        "",
        "## Scale reliability",
        "",
        "| Layer | Scale | n | Statements | Alpha | Reading | Weak statements |",
        "|---|---|---:|---:|---:|---|---|",
    ]
    for r in results:
        s = r["scale"]
        k = len(s["items"])
        weak = [i["item_id"] for i in r["items"] if i["item_total_r"] is not None and i["item_total_r"] < WEAK_ITEM_R]
        reading = interpret_alpha(r["alpha"], k) if r["n"] >= MIN_N else f"Needs {MIN_N}+ responses"
        lines.append(f"| {s['layer']} | {s['name']} | {r['n']} | {k} | {_f(r['alpha'])} | {reading} | {', '.join(weak) or '—'} |")

    lines += ["", "## Norms (scale scores)", "",
              "| Layer | Scale | n | Mean | SD | Min | 25th | Median | 75th | Max |",
              "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for r in results:
        s, nm = r["scale"], r["norms"]
        if nm is None:
            lines.append(f"| {s['layer']} | {s['name']} | 0 | | | | | | | |")
            continue
        d = 0 if s["layer"] == "Behavioral style" else 2
        lines.append(f"| {s['layer']} | {s['name']} | {nm['n']} | {_f(nm['mean'], 1 if d == 0 else 2)} | {_f(nm['sd'], 1 if d == 0 else 2)} | "
                     f"{_f(nm['min'], d)} | {_f(nm['p25'], d)} | {_f(nm['median'], d)} | {_f(nm['p75'], d)} | {_f(nm['max'], d)} |")

    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_item_csv(results: list[dict], path: Path) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["layer", "scale", "item_id", "reverse_scored", "n", "mean", "sd", "item_total_r", "alpha_if_removed", "scale_alpha", "weak"])
        for r in results:
            for i in r["items"]:
                weak = i["item_total_r"] is not None and i["item_total_r"] < WEAK_ITEM_R
                w.writerow([r["scale"]["layer"], r["scale"]["name"], i["item_id"], i["reverse_scored"], r["n"],
                            _f(i["mean"]), _f(i["sd"]), _f(i["item_total_r"]), _f(i["alpha_if_removed"]), _f(r["alpha"]), weak])


def print_summary(results: list[dict], n_total: int) -> None:
    print(f"\nLeadership Edge Profile reliability ({n_total} responses, version {INSTRUMENT_VERSION})")
    print("-" * 78)
    print(f"{'Scale':<42}{'n':>5}{'Alpha':>8}  Reading")
    for r in results:
        s = r["scale"]
        reading = interpret_alpha(r["alpha"], len(s["items"])) if r["n"] >= MIN_N else f"needs {MIN_N}+ responses"
        print(f"{(s['layer'].split()[0] + ': ' + s['name']):<42}{r['n']:>5}{_f(r['alpha']):>8}  {reading}")
    weak = [(r["scale"]["name"], i["item_id"], i["item_total_r"]) for r in results for i in r["items"]
            if i["item_total_r"] is not None and i["item_total_r"] < WEAK_ITEM_R]
    print("-" * 78)
    print("Weak statements: " + (", ".join(f"{iid} in {name} (r={_f(rv)})" for name, iid, rv in weak) or "none"))


# ---------------------------------------------------------------------------
# Demo data
# ---------------------------------------------------------------------------
def simulate_responses(n: int = 120, seed: int = 7) -> list[dict]:
    """Fake respondents in the export format, so you can see the report without client data.
    Each person gets a hidden trait level per scale; their answers follow it, plus noise."""
    rng = random.Random(seed)
    rows = []
    for p in range(n):
        row = {"name": f"Simulated {p + 1:03d}", "program": "Simulated demo", "instrument_version": INSTRUMENT_VERSION}
        for scale in SCALES:
            trait = rng.gauss(0, 1)
            scored = []
            for item_id, reverse in scale["items"]:
                raw = 3 + 0.9 * (-trait if reverse else trait) + rng.gauss(0, 0.85)
                ans = max(1, min(5, round(raw)))
                row[item_id] = str(ans)
                scored.append(6 - ans if reverse else ans)
            avg = statistics.fmean(scored)
            # Same scoring rules as the app (lepScoring.ts)
            row[scale["score_column"]] = str(round((avg - 1) / 4 * 100) if scale["layer"] == "Behavioral style" else round(avg, 2))
        rows.append(row)
    return rows


# ---------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Reliability and norms for Leadership Edge Profile exports.")
    parser.add_argument("csv", nargs="?", type=Path, help="CSV exported from /leadership/admin")
    parser.add_argument("--demo", action="store_true", help="run on 120 simulated respondents instead of a file")
    parser.add_argument("--program", help='limit to one program, exactly as in the CSV, e.g. "Acme Health: 2027 High Potentials"')
    parser.add_argument("--version", default=INSTRUMENT_VERSION, help=f"instrument version to analyze (default {INSTRUMENT_VERSION})")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_DIR, help="folder for the report files")
    args = parser.parse_args(argv)

    if args.version != INSTRUMENT_VERSION:
        sys.exit(f"This script's scale definitions are for {INSTRUMENT_VERSION}. Update SCALES before analyzing {args.version}.")
    if args.demo:
        rows, source = simulate_responses(), "simulated demo data (not real responses)"
    elif args.csv:
        rows, source = load_responses(args.csv, args.version, args.program), args.csv.name
    else:
        parser.error("pass a CSV file, or --demo to see sample output")

    if len(rows) < MIN_N:
        print(f"Warning: only {len(rows)} responses. Alpha needs at least {MIN_N}; you'll get norms only.")

    results = analyze(rows)

    try:
        args.out.mkdir(parents=True, exist_ok=True)
        stamp = date.today().isoformat() + ("-demo" if args.demo else "")
        md_path = args.out / f"reliability_report_{stamp}.md"
        csv_path = args.out / f"item_statistics_{stamp}.csv"
        write_markdown(results, len(rows), source, md_path)
        write_item_csv(results, csv_path)
    except OSError as e:
        sys.exit(f"Couldn't write the report to {args.out}: {e}")

    print_summary(results, len(rows))
    print(f"\nReport: {md_path}\nItem statistics: {csv_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
