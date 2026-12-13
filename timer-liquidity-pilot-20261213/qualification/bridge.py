"""Use the attended policy with the disposable replica's actual running balance."""
import json
import sys
from dataclasses import asdict

from attend import Attendance, stop_reason
from prepared_pilot_reserves import ReserveSample

monitor = Attendance({"timerWorkingCapital": 230_000_000_000})
protected = 1_628_385_296_192
heartbeat = None
for line in sys.stdin:
    obs = json.loads(line)
    now = obs["at"]
    event = obs.get("event")
    if event == "loss":
        verdict = stop_reason(heartbeat, now)
    elif event == "foreground":
        monitor.foreground_started = now
        verdict = "launched"
    else:
        active = obs["active"]
        idle = (15_563_859_500 * max(0, int(obs["deadline"] - now)) + 86_399) // 86_400
        funding = ReserveSample(obs["liquid"], protected,
                                500_000_000_000 - obs["accounted"] if active else 0,
                                925_000_000_000 if active else 0, 100_000_000_000,
                                idle if active else 0, obs["reserved"])
        verdict, _ = monitor.evaluate(funding, active, now)
        if verdict in ("funded", "await-foreground-settlement", "timer-working-capital-in-use"):
            heartbeat = now
        if obs.get("trace"):
            print(json.dumps({"input":obs, "sample":asdict(funding), "verdict":verdict,
                              "timerUntil":monitor.working.timer_until}), file=sys.stderr)
    print(verdict or "no-stop", flush=True)
