# Accounting turnover qualification

Run from the evidence checkout root.

```sh
area=sustained-preparation-pilot-20261213
export PYTHONPATH="$PWD/$area/operations:$PWD/timer-liquidity-pilot-20261213/operator"
export PYTHONDONTWRITEBYTECODE=1
python3 -m unittest discover -s "$area/qualification" -v
bash "$area/qualification/run-process-tests.sh" turnover supervisor-loss watchdog-stall watchdog-loss malformed stale reserve malformed-heartbeat
```

Seven tests passed. The saved production series has 42 accepted resource samples, including 30 funded and 12 with timer working capital in use. The replay preserved those 42 verdicts. For 22 samples where adjacent catalogue policy differed it injected the preceding policy before the management observation, then supplied the recorded policy and a stable closing read on retry. The management interface shape was reconstructed from the archived activation gate and recorded stable size, liquid and reserved balances. A separate timed test ensures retries cannot borrow time from the next heartbeat or extend beyond three attempts.

Eight detached process cases passed with a file transport. The turnover case accepted these six pairs after six rejected brackets. The synthetic management samples used the observed order of magnitude for timer and source prepayments. Each settlement released the temporary commitment and applied a two-billion-cycle synthetic debit. The seventh sample injected a breach at 1.6 trillion liquid cycles, below the 1.628-trillion protected reserve. The supervisor stopped with a paused observation for the same deadline. The other seven cases covered loss of the supervisor, loss or stall of the watchdog, a malformed heartbeat, a malformed or stale observation, and a hard reserve breach.

| Event | Liquid cycles | Remaining background allowance | Verdict |
| --- | ---: | ---: | --- |
| First reservation | 3,061,137,000,000 | 250,000,000,000 | Timer working capital in use |
| First settlement | 3,389,600,000,000 | 498,000,000,000 | Funded |
| Second reservation | 3,059,137,000,000 | 248,000,000,000 | Timer working capital in use |
| Second settlement | 3,387,600,000,000 | 496,000,000,000 | Funded |
| Third reservation | 3,057,137,000,000 | 246,000,000,000 | Timer working capital in use |
| Third settlement | 3,385,600,000,000 | 494,000,000,000 | Funded |

Both replays are local. The original [34-node disposable evidence](../../timer-liquidity-pilot-20261213/qualification/REPLAY.md) contains the actual replica measurements and the earlier certified delivery. No source latency or production spend was measured by this qualification.
