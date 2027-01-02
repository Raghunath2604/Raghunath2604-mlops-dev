"""Owner-approved post-release health gate; no deployment change when disabled.

Vercel REST API: GET /v4/aliases/{alias}, POST
/v1/projects/{projectId}/rollback/{deploymentId}. IDs are provided by an owner
after recording a known-good production deployment; never infer a target.
"""
import json
import os
import re
import sys
import time
from urllib.parse import urlencode
from urllib.request import Request, HTTPRedirectHandler, build_opener

DOMAIN = "mlopsde.me"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request_json(url, *, token=None, method="GET"):
    headers = {"Accept": "application/json", "Cache-Control": "no-cache", "User-Agent": "mlops-release-guard"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(url, headers=headers, method=method, data=b"" if method == "POST" else None)
    with build_opener(NoRedirect()).open(req, timeout=8) as response:
        body = response.read(1024 * 1024)
        return json.loads(body) if body else {}


def health_ready():
    try:
        result = request_json(f"https://{DOMAIN}/readyz?probe={time.time_ns()}")
        return result.get("status") == "ok" and result.get("ready") is True and result.get("database") == "postgres" and result.get("database_ok") is True
    except Exception:
        return False


def guarded_rollback(*, project, candidate, previous, api, health, sleep=time.sleep):
    """Returns 'healthy' or 'rolled_back'; raises on uncertainty or failed recovery.

    A release must be the one currently serving the alias before any rollback.
    Three consecutive failed checks are required. This never rewinds database
    migrations, edge OTA state, billing events or other external side effects.
    """
    def assert_alias(expected):
        alias = api("GET", f"/v4/aliases/{DOMAIN}")
        if alias.get("projectId") != project or alias.get("deploymentId") != expected or alias.get("deletedAt"):
            raise RuntimeError("Production alias no longer matches the approved project and release")

    if previous == candidate:
        raise ValueError("Rollback target must differ from the new deployment")
    assert_alias(candidate)
    for attempt in range(3):
        if health():
            return "healthy"
        if attempt < 2:
            sleep(10)
    # Recheck immediately before mutation to avoid reverting an unrelated deploy.
    assert_alias(candidate)
    api("POST", f"/v1/projects/{project}/rollback/{previous}")
    for _ in range(8):
        sleep(8)
        try:
            assert_alias(previous)
        except RuntimeError:
            continue
        if health():
            return "rolled_back"
    raise RuntimeError("Rollback recovery was not verified; owner intervention required")


def main():
    if os.environ.get("VERCEL_ROLLBACK_ENABLED") != "true":
        raise RuntimeError("Guard disabled: owner must enable protected production environment")
    project = os.environ.get("VERCEL_PROJECT_ID", "")
    team = os.environ.get("VERCEL_TEAM_ID", "")
    token = os.environ.get("VERCEL_TOKEN", "")
    candidate = os.environ.get("CANDIDATE_DEPLOYMENT_ID", "")
    previous = os.environ.get("PREVIOUS_DEPLOYMENT_ID", "")
    # Validate all URL components and do not log tokens or provider response bodies.
    for value, pattern in ((project, r"prj_[A-Za-z0-9_-]+"), (team, r"team_[A-Za-z0-9_-]+"),
                           (candidate, r"dpl_[A-Za-z0-9_-]+"), (previous, r"dpl_[A-Za-z0-9_-]+")):
        if not re.fullmatch(pattern, value):
            raise ValueError("Missing or malformed Vercel project, team, or deployment ID")
    if not token:
        raise ValueError("VERCEL_TOKEN is required")

    def api(method, path):
        return request_json("https://api.vercel.com" + path + "?" + urlencode({"teamId": team}), token=token, method=method)

    result = guarded_rollback(project=project, candidate=candidate, previous=previous, api=api, health=health_ready)
    print("Release gate:", result)
    # If rollback was necessary, don't mark the failed candidate successful.
    return 0 if result == "healthy" else 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print("Release guard stopped:", type(exc).__name__, file=sys.stderr)
        sys.exit(1)
