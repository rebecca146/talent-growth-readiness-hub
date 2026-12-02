# Reporting scripts

Scripts that analyze Leadership Edge Profile results outside the app. They work from the CSV you export in the coach dashboard, so they need no database access and no API keys.

## `scale_reliability.py`

Checks whether each of the 17 scales measures something consistent, and builds starting norms from your own clients.

| Reports | What it tells you |
|---|---|
| **Cronbach's alpha** per scale | Whether a scale's statements hang together. 0.70+ is acceptable for development use, 0.80+ is good. The 3-statement driver and capability scales tend to run a little lower. |
| **Weak statements** | Any statement whose answers don't move with the rest of its scale (corrected item-total correlation below 0.30). Candidates to reword in the next version. |
| **Norms** | Mean, spread, and percentiles of each scale score in your sample, so you can later say "higher than 75% of leaders we've assessed." |

### Requirements

- Python 3.9 or newer
- Standard library only. Nothing to install, no `.env` needed.

### Run it

1. In `/leadership/admin`, pick **All responses** (or one cohort) and click **Export CSV**.
2. From the repo root:

```bash
python scripts/reporting/scale_reliability.py path/to/leadership-edge-all-responses-2026-12-02.csv
```

Options:

| Option | Use |
|---|---|
| `--program "Acme Health: 2027 High Potentials"` | Analyze one program only, written exactly as in the CSV's `program` column |
| `--demo` | Run on 120 simulated respondents to see what the output looks like |
| `--out some/folder` | Write the report files somewhere else |

### Sample output (`--demo`, simulated data)

```
Leadership Edge Profile reliability (120 responses, version lep-1.0)
------------------------------------------------------------------------------
Scale                                         n   Alpha  Reading
Behavioral: Command                         120    0.86  Good
Behavioral: Pace                            120    0.79  Acceptable
Motivational: Purpose                       120    0.67  Questionable (common for 3-item scales)
Leadership: Strategic Thinking              120    0.70  Acceptable
...
Weak statements: none
```

It also writes two files to `scripts/reporting/output/`:

- `reliability_report_<date>.md`: the full summary, with reliability and norms tables
- `item_statistics_<date>.csv`: one row per statement (mean, SD, item-total correlation, alpha if removed)

### Things to know

- **Sample size matters.** Below 10 responses you get norms only. Below 30, results are marked preliminary. Aim for 50 or more before rewording statements.
- **One version at a time.** Only rows with `instrument_version` `lep-1.0` are analyzed. If you change any statement in `src/leadership/lepData.ts`, bump `INSTRUMENT_VERSION` there and update `SCALES` in this script.
- **Client data stays local.** `scripts/reporting/output/` is git-ignored. Don't commit exported CSVs either: keep them outside the repo or in that folder.
- **Reliability is not validity.** A high alpha means the statements agree with each other. Showing that scores predict real leadership outcomes, such as manager ratings or 360 feedback, is a later step.
