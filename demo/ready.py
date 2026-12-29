"""Wait for live data, then check that 300 simulated seconds of normal traffic raise no alarm."""
import os
import sys
import time
from datetime import datetime

sys.path.insert(0, "/app/scenarios")
from _twin_common import TwinRestClient


def main() -> int:
    twin = TwinRestClient(os.environ["TWIN_API_URL"])
    deadline = time.monotonic() + 120
    start = None
    while time.monotonic() < deadline:
        sim_time = twin.get_status().get("sim_time")
        if sim_time:
            now = datetime.fromisoformat(sim_time.replace("Z", "+00:00")).timestamp()
            start = now if start is None else start
            if now - start >= 300:
                alarms = [e for e in twin.get_journal(limit=1000) if e["source"] == "containment"]
                print(f"Normal traffic for {now - start:g} simulated seconds, {len(alarms)} false alarms.")
                return 1 if alarms else 0
        time.sleep(2)
    print("The Twin sent no live data within two minutes. See ./demo/demo_logs.sh", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
