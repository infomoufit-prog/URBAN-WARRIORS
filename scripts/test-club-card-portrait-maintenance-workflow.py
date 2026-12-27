"""Extract and execute the exact inline runner with a transport MOCK only; NO HTTP."""
from pathlib import Path
import base64
import contextlib
import http.client
import io
import json
import os
import re
import textwrap
import time
from unittest.mock import patch

workflow = (Path(__file__).parent.parent / ".github/workflows/kx-club-card-portrait-maintenance.yml").read_text()
assert re.search(r"^  workflow_dispatch:$", workflow, re.M)
assert not re.search(r"^  (push|pull_request|repository_dispatch|workflow_call):", workflow, re.M)
assert "vars.KX_CC_PHOTO_MAINTENANCE_ENABLED == 'true'" in workflow
assert "github.ref == 'refs/heads/main'" in workflow and "inputs.confirm_cleanup == true" in workflow
assert "17,47 * * * *" in workflow
assert "permissions: {}" in workflow and "cancel-in-progress: false" in workflow and "environment: club-card-maintenance" in workflow
assert not re.search(r"^\s+uses:", workflow, re.M)
script = re.search(r"^          python3 - <<'PY'\n(.*?)^          PY$", workflow, re.M | re.S)
assert script
code = compile(textwrap.dedent(script.group(1)), "maintenance-workflow-inline", "exec")
project = "poggsobhtutbuagjiydc"
fixture_secret = "fixture_" + "Z" * 40
def token(role="anon", ref=project, exp=None):
    raw = json.dumps({"role": role, "ref": ref, "exp": exp if exp is not None else int(time.time()) + 3600}).encode()
    return "a." + base64.urlsafe_b64encode(raw).decode().rstrip("=") + ".b"

def run(secret=fixture_secret, gateway=None, status=200, body=b'{"ok":true,"purged":3,"failed":0}', fail=False):
    gateway = token() if gateway is None else gateway
    calls = []
    class Mock:
        def __init__(self, host, timeout, context):
            assert host == project + ".supabase.co" and timeout == 120
            calls.append("connect")
        def request(self, method, path, body, headers):
            assert method == "POST" and path == "/functions/v1/club-card-portrait-v1"
            assert body == b'{"action":"maintenance"}' and len(headers) == 4
            assert headers["x-kx-cc-photo-maintenance"] == secret
            assert headers["Authorization"] == "Bearer " + gateway and headers["apikey"] == gateway
            calls.append("request")
            if fail:
                raise RuntimeError(fixture_secret)
        def getresponse(self):
            class Response:
                def read(self, n):
                    assert n == 513
                    return body[:n]
            r = Response()
            r.status = status
            return r
        def close(self):
            calls.append("close")
    buffer = io.StringIO()
    outcome = 0
    with patch.dict(os.environ, {"KX_CC_PHOTO_MAINTENANCE_SECRET": secret, "KX_CC_PHOTO_GATEWAY_ANON_JWT": gateway}), patch.object(http.client, "HTTPSConnection", Mock), contextlib.redirect_stdout(buffer):
        try:
            exec(code, {"__name__": "__main__"})
        except SystemExit as exc:
            outcome = exc.code
    text = buffer.getvalue()
    assert fixture_secret not in text and (len(gateway)<20 or gateway not in text)
    return outcome, text, calls

assert run(secret="")[0] == 1 and not run(secret="")[2]
for jwt in (token("service_role"), token(ref="other"), token(exp=1), "invalid"):
    out = run(gateway=jwt)
    assert out[0] == 1 and not out[2]
print("PASS 1 missing secret, service JWT, wrong ref, expired JWT and malformed JWT fail before network")
out = run()
assert out[0] == 0 and "purged=3, failed=0" in out[1] and out[2] == ["connect", "request", "close"]
print("PASS 2 fixed host/path/body and TLS, exact aggregate success")
out = run(status=503, body=b'{"ok":false,"purged":2,"failed":1}')
assert out[0] == 1 and "purged=2, failed=1" in out[1]
print("PASS 3 partial failure exposes aggregate counts only and fails job")
for status, body in ((403, fixture_secret.encode()), (302, b""), (200, b"X"*513), (200, b'{"ok":true,"purged":26,"failed":0}'), (200, b'{"ok":true,"purged":true,"failed":0}'), (200,b'{"ok":true,"purged":0,"failed":0,"id":"sensitive"}'), (200,b'{"ok":false,"purged":0,"failed":0}')):
    out = run(status=status, body=body)
    assert out[0] == 1 and "purged=" not in out[1] and len(out[2]) == 3
print("PASS 4 no redirects/retries, invalid/oversized response never leaks raw body or certifies success")
out = run(fail=True)
assert out[0] == 1 and "no result certified" in out[1] and out[2] == ["connect", "request", "close"]
print("PASS 5 transport exception redacted and connection closed")
print("RESULT 5/5 PASS · exact workflow runner Python, HTTP MOCK only")
