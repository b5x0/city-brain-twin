"""Regression tests for authorisation, fail-closed configuration and robustness fixes."""

import asyncio
import json
import signal
import types

import pytest
from starlette.testclient import TestClient

import twin.main
import twin.mcp_server as mcp_server
from twin.db_ledger import PRUNE_EVERY_BATCHES, GroundTruthLedger
from twin.keystore import DeviceKeystore
from twin.red_team_api import MAX_BODY_BYTES, build_red_team_app
from twin.simulation import CitySimulator

TOKENS = "brain:tok-b,guardian:tok-g,scenario:tok-s,visitor:tok-v"


@pytest.fixture
def sim(tmp_path):
    ledger = GroundTruthLedger(db_path=str(tmp_path / "t.db"))
    s = CitySimulator(seed=1, ledger=ledger, keystore_path=str(tmp_path / "keys.json"))
    mcp_server.set_active_simulator(s)
    yield s
    s.close()


def _ctx(token):
    return types.SimpleNamespace(headers={"authorization": f"Bearer {token}"})


@pytest.mark.parametrize("token,actuate,contain", [
    ("tok-b", True, False),
    ("tok-g", False, True),
    ("tok-s", True, True),
    ("tok-v", False, False),
    ("wrong", False, False),
])
def test_principals_are_limited_to_their_own_tools(sim, monkeypatch, token, actuate, contain):
    monkeypatch.setenv("MCP_AUTH_TOKENS", TOKENS)
    res = mcp_server.set_valve("z1-wl1", "open", ctx=_ctx(token))
    assert (res["status"] == "ok") is actuate
    res = mcp_server.quarantine_device("z1-tc1", ctx=_ctx(token))
    assert (res["status"] == "ok") is contain
    assert sim.devices["z1-tc1"].status == ("quarantined" if contain else "ok")
    # Read-only tools stay open to every authenticated principal.
    assert mcp_server.get_device_state("z1-tc1", ctx=_ctx(token))["device_id"] == "z1-tc1"


def test_open_mode_still_allows_everything(sim, monkeypatch):
    monkeypatch.delenv("MCP_AUTH_TOKENS", raising=False)
    assert mcp_server.set_valve("z1-wl1", "open")["status"] == "ok"
    assert mcp_server.isolate_device("z1-tc1")["status"] == "ok"


@pytest.mark.parametrize("raw", ["tok-without-principal", "brain:", ":tok", "brain:a,oops", " , "])
def test_malformed_token_config_fails_closed(monkeypatch, raw):
    monkeypatch.setenv("MCP_AUTH_TOKENS", raw)
    with pytest.raises(ValueError) as err:
        mcp_server.build_mcp_app()
    assert "tok-without-principal" not in str(err.value)


def test_rotation_cannot_switch_authentication_off(monkeypatch):
    monkeypatch.setenv("MCP_AUTH_TOKENS", TOKENS)
    mcp_server.build_mcp_app()
    monkeypatch.delenv("MCP_AUTH_TOKENS")
    with pytest.raises(ValueError):
        mcp_server.reload_auth_tokens()
    assert mcp_server.get_active_tokens()


def test_non_ascii_bearer_is_rejected_not_crashed(monkeypatch):
    monkeypatch.setenv("MCP_AUTH_TOKENS", TOKENS)
    client = TestClient(mcp_server.build_mcp_app(), raise_server_exceptions=True)
    assert client.get("/sse", headers={"Authorization": "Bearer é".encode("latin-1")}).status_code == 401


def test_default_bind_is_loopback_without_tokens(monkeypatch):
    monkeypatch.delenv("MCP_HOST", raising=False)
    monkeypatch.delenv("MCP_AUTH_TOKENS", raising=False)
    assert twin.main.default_mcp_host() == "127.0.0.1"
    mcp_server._INITIALIZED_TOKENS = False
    monkeypatch.setenv("MCP_AUTH_TOKENS", TOKENS)
    assert twin.main.default_mcp_host() == "0.0.0.0"
    monkeypatch.setenv("MCP_HOST", "10.0.0.5")
    assert twin.main.default_mcp_host() == "10.0.0.5"


def _red_team(sim):
    return TestClient(build_red_team_app(sim, token="test-token")), {"X-Red-Team-Token": "test-token"}


@pytest.mark.parametrize("capability,params", [
    ("link", {"link_mode": "delay", "delay_ticks": "soon"}),
    ("link", {"link_mode": "replay", "replay_offset": -5}),
    ("sensor_fault", {"fault_mode": "stuck", "stuck_value": "abc"}),
    ("sensor_fault", {"drift_rate": "fast"}),
    ("rogue", {"rogue_device_id": 7}),
])
def test_bad_attack_parameters_are_rejected_and_tick_survives(sim, capability, params):
    client, auth = _red_team(sim)
    body = {"capability": capability, "params": params}
    if capability != "rogue":
        body["target_device_id"] = "z1-wl1"
    res = client.post("/api/attack/inject", json=body, headers=auth)
    assert res.status_code == 400, res.text
    assert len(sim.tick()) == 42


def test_red_team_input_handling(sim):
    client, auth = _red_team(sim)
    assert client.post("/api/attack/inject", json=[1], headers=auth).status_code == 400
    assert client.post("/api/attack/clear", content=b"{nope", headers=auth).status_code == 400
    big = b"x" * (MAX_BODY_BYTES + 1)
    assert client.post("/api/attack/inject", content=big, headers=auth).status_code == 413
    bad = {"X-Red-Team-Token": "é".encode("latin-1")}
    assert client.get("/api/status", headers=bad).status_code == 401


def test_chunked_clear_only_clears_the_named_attack(sim):
    client, auth = _red_team(sim)
    keep = sim.inject_attack("sensor_fault", target_device_id="z1-aq1")
    drop = sim.inject_attack("sensor_fault", target_device_id="z2-aq1")
    body = json.dumps({"attack_id": drop}).encode()
    res = client.post("/api/attack/clear", content=iter([body]), headers=auth)
    assert res.status_code == 200
    assert list(sim.active_attacks) == [keep]


def test_ledger_retention_bounds_truth_rows(tmp_path, monkeypatch):
    monkeypatch.setenv("LEDGER_MAX_READINGS", "200")
    ledger = GroundTruthLedger(db_path=str(tmp_path / "t.db"))
    s = CitySimulator(seed=1, ledger=ledger, keystore_path=str(tmp_path / "keys.json"))
    for _ in range(PRUNE_EVERY_BATCHES):
        s.tick()
    assert ledger.get_ledger_stats(read_only=False)["total_readings"] == 200
    assert ledger.get_max_sequences_per_device()["z1-tc1"] == PRUNE_EVERY_BATCHES
    s.close()


def test_dispatch_history_is_bounded(sim, monkeypatch):
    monkeypatch.setattr(CitySimulator, "MAX_DISPATCH_HISTORY", 3)
    for _ in range(10):
        sim.handle_dispatch("fire", "zone-1")
    assert len(sim.reported_zone_dispatches["zone-1"]) == 3
    assert len(sim.zone_dispatches["zone-1"]) == 3


def test_corrupt_keystore_is_not_silently_overwritten(tmp_path):
    path = tmp_path / "keys.json"
    path.write_text("{truncated")
    with pytest.raises(RuntimeError):
        DeviceKeystore(keystore_path=str(path))
    assert path.read_text() == "{truncated"


@pytest.mark.asyncio
async def test_periodic_secret_reload_runs(tmp_path, monkeypatch):
    """TWIN_SECRET_RELOAD_SECONDS used to raise NameError on every interval."""
    for name, value in {
        "WAIT_FOR_KAFKA": "false", "KAFKA_BOOTSTRAP_SERVERS": "127.0.0.1:9",
        "MCP_PORT": "0", "RED_TEAM_PORT": "0", "MCP_HOST": "127.0.0.1",
        "TWIN_SECRET_RELOAD_SECONDS": "0.05",
        "GROUND_TRUTH_DB_PATH": str(tmp_path / "main.db"),
        "KEYSTORE_PATH": str(tmp_path / "keys.json"),
    }.items():
        monkeypatch.setenv(name, value)
    reloaded = asyncio.Event()
    monkeypatch.setattr(twin.main, "reload_secrets", lambda **_: reloaded.set())
    old = {sig: signal.getsignal(sig) for sig in (signal.SIGINT, signal.SIGTERM)}
    task = asyncio.create_task(twin.main.main())
    try:
        await asyncio.wait_for(reloaded.wait(), timeout=20)
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        for sig, handler in old.items():
            signal.signal(sig, handler)
