"""Run all seven Part 3 scenarios and save each one's output as evidence.

Usage (from the project root, with the backend running on localhost:8000):
    backend/.venv/bin/python attacks/run_all.py            # all scenarios
    backend/.venv/bin/python attacks/run_all.py 3 7        # only scenarios 3 and 7

Output for each scenario is written to docs/evidence/scenario-N.txt.
"""
import contextlib
import importlib
import io
import sys
from datetime import datetime, timezone

import common

SCENARIOS = {
    1: "s1_unauthorized_access",
    2: "s2_identifier_manipulation",
    3: "s3_storage_exposure",
    4: "s4_document_modification",
    5: "s5_privilege_misuse",
    6: "s6_permission_revocation",
    7: "s7_audit_tampering",
}

EVIDENCE = common.ROOT / "docs" / "evidence"


class Tee(io.TextIOBase):
    def __init__(self, *streams):
        self.streams = streams

    def write(self, s):
        for st in self.streams:
            st.write(s)
        return len(s)


def main() -> int:
    if not common.server_up():
        print("Backend is not running on http://localhost:8000. Start it first (see README).")
        return 2
    wanted = [int(a) for a in sys.argv[1:]] or list(SCENARIOS)
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    results = {}

    for n in wanted:
        buf = io.StringIO()
        common._results.clear()
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        with contextlib.redirect_stdout(Tee(sys.stdout, buf)):
            print(f"[run at {stamp} against {common.API}]")
            try:
                ok = importlib.import_module(SCENARIOS[n]).main()
            except Exception as exc:  # keep going with the other scenarios
                print(f"\n    [ERROR] {type(exc).__name__}: {exc}")
                ok = False
        (EVIDENCE / f"scenario-{n}.txt").write_text(buf.getvalue())
        results[n] = ok
        print()

    print("=" * 78)
    for n, ok in results.items():
        print(f"  Scenario {n}: {'PASS' if ok else 'FAIL'}   ({SCENARIOS[n]})")
    print(f"\nEvidence saved in {EVIDENCE.relative_to(common.ROOT)}/")
    return 0 if all(results.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
