"""Guard one named release. Never roll back a newer deployment or touch data."""
import argparse
from http.client import HTTPSConnection, HTTPException
import json
import os
import re
import time
from urllib.parse import urlencode

from monitor import HOST, smoke


def vercel(path, method="GET"):
    conn = HTTPSConnection("api.vercel.com", timeout=15)
    try:
        query = urlencode({"teamId": os.environ["VERCEL_ORG_ID"]})
        conn.request(method, path + "?" + query, headers={
            "Authorization": "Bearer " + os.environ["VERCEL_TOKEN"],
        })
        res = conn.getresponse()
        if not 200 <= res.status < 300:
            raise RuntimeError(f"Vercel {method} failed ({res.status})")
        return json.loads(res.read() or b"{}")
    finally:
        conn.close()


def deployment(name, project):
    info = vercel("/v13/deployments/" + name)
    if info.get("projectId") != project or info.get("target") != "production":
        raise ValueError("Wrong project or deployment target")
    return info


def guard(current, previous, project):
    if not all(re.fullmatch(r"dpl_[A-Za-z0-9]+", i) for i in (current, previous)):
        raise ValueError("Expected Vercel deployment IDs")
    if not re.fullmatch(r"prj_[A-Za-z0-9]+", project) or current == previous:
        raise ValueError("Expected distinct releases and a project ID")
    live = deployment(HOST, project)
    prior = deployment(previous, project)
    if (live["id"] != current or prior["id"] != previous or prior["readyState"] != "READY"
            or prior["createdAt"] >= live["createdAt"]):
        raise ValueError("Check the current alias and previous known-good deployment")
    for attempt in range(3):
        try:
            smoke()
            return True
        except (OSError, HTTPException, ValueError, RuntimeError):
            if attempt < 2:
                time.sleep(10)
    if deployment(HOST, project)["id"] != current:
        raise RuntimeError("Production changed during probes. No rollback attempted.")
    vercel(f"/v1/projects/{project}/rollback/{previous}", "POST")
    for _ in range(12):
        time.sleep(5)
        if deployment(HOST, project)["id"] == previous:
            smoke()
            print("Previous release restored and verified")
            return False
    raise RuntimeError("Rollback could not be verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("new")
    parser.add_argument("previous")
    args = parser.parse_args()
    raise SystemExit(0 if guard(args.new, args.previous, os.environ["VERCEL_PROJECT_ID"]) else 1)
