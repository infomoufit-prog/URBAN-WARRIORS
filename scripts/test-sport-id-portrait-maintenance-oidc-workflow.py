"""Extract and execute exact inline OIDC runner with HTTP mocks only. No network."""
from pathlib import Path
import contextlib
import http.client
import io
import json
import os
import re
import textwrap
from urllib.parse import urlsplit, parse_qs
from unittest.mock import patch
workflow = (Path(__file__).parent.parent / ".github/workflows/kx-club-card-portrait-maintenance.yml").read_text()
assert re.search(r"^  push:\n    branches: \[main\]", workflow, re.M)
assert re.search(r"^  workflow_dispatch:$", workflow, re.M)
assert not re.search(r"^  (pull_request|repository_dispatch|workflow_call):", workflow, re.M)
assert "vars.KX_CC_PHOTO_MAINTENANCE_DISABLED != 'true'" in workflow
assert "github.ref == 'refs/heads/main'" in workflow and "inputs.confirm_cleanup == true" in workflow
assert "17,47 * * * *" in workflow and "id-token: write" in workflow and "cancel-in-progress: false" in workflow and "environment: club-card-maintenance" in workflow
assert not re.search(r"^\s+(uses|contents):", workflow, re.M)
assert "secrets." not in workflow
scripts = re.findall(r"^          python3 - <<'PY'\n(.*?)^          PY$", workflow, re.M | re.S)
assert len(scripts)==2 and "sport_id_only" in workflow and "continue-on-error: true" in workflow
assert "vars.KX_SID_PHOTO_MAINTENANCE_ENABLED != 'false'" in workflow
code = compile(textwrap.dedent(scripts[1]), "maintenance-workflow-inline", "exec")
host = "poggsobhtutbuagjiydc.supabase.co"
token_host = "pipelines.actions.githubusercontent.com"
fixture_auth = "fixture_" + "Z" * 40
fixture_oidc = "fixtureHead.fixturePayload.fixtureSignature"
url = "https://" + token_host + "/idtoken?api-version=2.0"
def run(request_url=url, request_token=fixture_auth, issued=fixture_oidc, oidc_status=200, status=200, body=b'{"ok":true,"purged":3,"failed":0}', fail=False):
    calls=[]
    class Mock:
        def __init__(self, h, timeout, context):
            assert h in (host,token_host) and timeout == (20 if h==token_host else 120)
            self.h=h;calls.append((h,"connect"))
        def request(self, method, path, body=None, headers=None):
            calls.append((self.h,"request"))
            if self.h==token_host:
                assert method=="GET" and body is None and headers=={"Authorization":"Bearer "+request_token,"Accept":"application/json"}
                q=parse_qs(urlsplit(path).query)
                assert q=={"api-version":["2.0"],"audience":["urn:kombax:sport-id-portrait-maintenance:production:v2"]}
            else:
                assert method=="POST" and body==b'{"action":"maintenance"}' and path=="/functions/v1/sport-id-portrait-maintenance-v2"
                assert headers=={"Content-Type":"application/json","Authorization":"Bearer "+issued}
                if fail: raise RuntimeError(fixture_auth)
        def getresponse(self):
            h=self.h
            class Response:
                def read(self,n):
                    assert n==(16001 if h==token_host else 513)
                    return (json.dumps({"value":issued}).encode() if h==token_host else body)[:n]
            r=Response();r.status=oidc_status if h==token_host else status;return r
        def close(self):calls.append((self.h,"close"))
    buffer=io.StringIO();outcome=0
    with patch.dict(os.environ,{"ACTIONS_ID_TOKEN_REQUEST_URL":request_url,"ACTIONS_ID_TOKEN_REQUEST_TOKEN":request_token}),patch.object(http.client,"HTTPSConnection",Mock),contextlib.redirect_stdout(buffer):
        try:exec(code,{"__name__":"__main__"})
        except SystemExit as exc:outcome=exc.code
    text=buffer.getvalue();assert fixture_auth not in text and fixture_oidc not in text and url not in text
    return outcome,text,calls
for bad in ("http://"+token_host+"/idtoken","https://evil.invalid/idtoken","https://u@"+token_host+"/idtoken",url+"&audience=evil"):
    o=run(request_url=bad);assert o[0]==1 and not o[2]
assert run(request_token="")[0]==1 and not run(request_token="")[2]
print("PASS 1 missing OIDC credential, wrong host, non-TLS, credentials, duplicate audience rejected before HTTP")
for issued,stat in (("bad",200),(fixture_oidc,302),(fixture_oidc,403)):
    o=run(issued=issued,oidc_status=stat);assert o[0]==1 and all(c[0]==token_host for c in o[2])
print("PASS 2 OIDC error/redirect/malformed token never reaches maintenance endpoint")
o=run();assert o[0]==0 and "purged=3, failed=0" in o[1] and [c[0] for c in o[2]]==[token_host]*3+[host]*3
print("PASS 3 fixed two TLS destinations, custom audience, exact maintenance body and aggregate success")
o=run(status=503,body=b'{"ok":false,"purged":2,"failed":1}');assert o[0]==1 and "purged=2, failed=1" in o[1]
print("PASS 4 partial failure fails job and returns only aggregate")
for status,body in ((403,fixture_auth.encode()),(302,b""),(200,b"X"*513),(200,b'{"ok":true,"purged":26,"failed":0}'),(200,b'{"ok":true,"purged":true,"failed":0}'),(200,b'{"ok":true,"purged":0,"failed":0,"id":"sensitive"}'),(200,b'{"ok":false,"purged":0,"failed":0}')):
    o=run(status=status,body=body);assert o[0]==1 and "purged=" not in o[1] and len(o[2])==6
print("PASS 5 no redirect/retry, invalid response redacted and never certified")
assert run(fail=True)[0]==1 and len(run(fail=True)[2])==6
print("PASS 6 transport error redacted, TLS connections closed")
print("RESULT 6/6 PASS · exact inline GitHub OIDC workflow runner, HTTP MOCK only")
