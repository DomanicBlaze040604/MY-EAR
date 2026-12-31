from unittest.mock import Mock
import pytest
import guard
import monitor


def test_latency_threshold():
    monitor.summarize([10] * 19 + [999], 50)
    with pytest.raises(RuntimeError):
        monitor.summarize([10] * 18 + [51, 52], 50)
    with pytest.raises(ValueError):
        monitor.summarize([], 50)


@pytest.mark.parametrize("scenario", ["healthy", "transient", "rollback", "superseded"])
def test_guard(monkeypatch, scenario):
    live = {"id": "dpl_new", "createdAt": 5}
    prior = {"id": "dpl_old", "createdAt": 4, "readyState": "READY"}
    last = {"id": "dpl_other"} if scenario == "superseded" else live
    deploy = Mock(side_effect=[live, prior, last, prior])
    rollback = Mock()
    failures = {"healthy": 0, "transient": 2}.get(scenario, 3)
    smoke = Mock(side_effect=[RuntimeError()] * failures + [None])
    monkeypatch.setattr(guard, "deployment", deploy)
    monkeypatch.setattr(guard, "vercel", rollback)
    monkeypatch.setattr(guard, "smoke", smoke)
    monkeypatch.setattr(guard.time, "sleep", lambda n: None)
    args = ("dpl_new", "dpl_old", "prj_demo")
    if scenario == "superseded":
        with pytest.raises(RuntimeError, match="changed"):
            guard.guard(*args)
    else:
        assert guard.guard(*args) == (scenario != "rollback")
    if scenario == "rollback":
        rollback.assert_called_once_with("/v1/projects/prj_demo/rollback/dpl_old", "POST")
        assert smoke.call_count == 4
    else:
        rollback.assert_not_called()



@pytest.mark.parametrize("path,status,payload,ok", [
    ("/api/ready", 200, b'{"ready": true}', True),
    ("/api/ready", 503, b'{"detail": "unavailable"}', False),
    ("/api/ready", 200, b'{"ready": false}', False),
    ("/api/progress", 401, b'{}', True),
    ("/api/social/inbox", 200, b'[]', False),
])
def test_anonymous_probe(path,status,payload,ok):
    conn=Mock()
    response=conn.getresponse.return_value
    response.status=status
    response.read.return_value=payload
    response.getheader.side_effect=lambda key,*args: {"cache-control":"no-store","x-request-id":"ok"}[key]
    if ok:
        assert monitor.probe(conn,path)>=0
    else:
        with pytest.raises(RuntimeError):
            monitor.probe(conn,path)
