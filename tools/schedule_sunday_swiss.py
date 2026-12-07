"""Create only the next Sunday Swiss; safe to run repeatedly."""
import datetime as dt
import json
import os
import sys
import urllib.parse
import urllib.request

TEAM = "chess-anytime"
NAME = "Chess AnyTime Sunday Swiss"
ROOT = "https://lichess.org"

def next_start(now):
    now = now.astimezone(dt.timezone.utc)
    sunday = (now + dt.timedelta(days=(6-now.weekday()) % 7)).replace(hour=14, minute=0, second=0, microsecond=0)
    return sunday if sunday > now else sunday + dt.timedelta(days=7)

def start_ms(row):
    value = row.get("startsAt")
    if isinstance(value, (int, float)):
        return int(value)
    if isinstance(value, str):
        return int(dt.datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()*1000)
    return None

def matching(row, start):
    clock = row.get("clock") or {}
    return (start_ms(row) == start and clock.get("limit") == 900
            and clock.get("increment") == 10 and row.get("nbRounds") == 4
            and row.get("status") == "created")

def request(path, token=None, data=None):
    headers = {"Accept": "application/x-ndjson" if data is None else "application/json", "User-Agent": "ChessAnyTime-SundaySwiss/1.0"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    if body is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    with urllib.request.urlopen(urllib.request.Request(ROOT+path, data=body, headers=headers), timeout=30) as response:
        return response.read().decode()

def main():
    now = dt.datetime.now(dt.timezone.utc)
    start = next_start(now)
    ms = int(start.timestamp()*1000)
    if "--dry-run" in sys.argv:
        print("Next Sunday Swiss:", start.isoformat(), "UTC; 15+10, 4 rounds")
        return
    token = os.environ.get("LICHESS_SWISS_TOKEN")
    if not token:
        raise SystemExit("Missing repository secret LICHESS_SWISS_TOKEN (team leader token with tournament:write).")
    raw = request("/api/team/"+TEAM+"/swiss?status=created&max=100")
    rows = [json.loads(line) for line in raw.splitlines() if line.strip()]
    for row in rows:
        if matching(row, ms):
            print("Already scheduled: https://lichess.org/swiss/"+row["id"])
            return
    data = {"name": NAME, "clock.limit": 900, "clock.increment": 10, "nbRounds": 4,
            "startsAt": ms, "rated": "true", "roundInterval": -1, "variant": "standard",
            "description": "Weekly Chess AnyTime rapid Swiss. Every Sunday at 7:30 PM IST. Four rounds, 15+10."}
    result = json.loads(request("/api/swiss/new/"+TEAM, token=token, data=data))
    if not result.get("id") or not matching(result, ms):
        raise SystemExit("Lichess did not confirm the requested tournament; inspect the team before retrying.")
    print("Created: https://lichess.org/swiss/"+result["id"])

if __name__ == "__main__":
    main()
