"""Controller-free survival probe, no production transport."""
import json
from pathlib import Path
import signal
import subprocess
import sys
import time

root = Path(sys.argv[1])
origin = time.monotonic()
child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(345)"],
                         start_new_session=True)
try:
    while time.monotonic() - origin < 315:
        if child.poll() is not None:
            raise RuntimeError("detached watchdog stand-in exited")
        (root/"probe-heartbeat.json").write_text(json.dumps(
            {"elapsed": time.monotonic()-origin, "watchdog": child.pid}))
        time.sleep(1)
    (root/"probe-pass.json").write_text(json.dumps({"elapsed":time.monotonic()-origin}))
finally:
    child.send_signal(signal.SIGTERM)
    child.wait()
