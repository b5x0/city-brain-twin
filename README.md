# City Brain Twin

**A simulated smart city you can attack.** 42 signed sensors stream live data, a red-team API makes them lie, and a hidden ledger remembers the truth, so you can measure whether your defences noticed.

![The operations console: attacks and incidents on a timeline, with what the mock Guardian and Brain did about each one](twin/docs/images/timeline_view.png)

I built this for the TSYP 14 Computer Society challenge, where our group reached the final phase (top 4). The challenge had three layers, one per team:

| Layer | Job | In this repository |
|---|---|---|
| **Twin** | Simulate the city, its incidents and its attackers | Yes, this is my part |
| **Guardian** | Spot lying sensors and isolate them | A small mock |
| **City Brain** | Respond to incidents | A small mock |

The real Guardian and City Brain belong to the two other teams and are not included. The mocks are simple rule-based clients I wrote to test the Twin, not versions of their work.

## Try it

You need Docker (Compose 2.24.4 or newer) and bash. The first run creates its own passwords and certificates.

```bash
./demo/demo_up.sh          # build and start everything
./demo/demo_attack.sh t6   # one water sensor fakes a flood
./demo/demo_attack.sh t2   # a real traffic accident
./demo/demo_down.sh        # remove it all
```

Then open the console at http://127.0.0.1:8501/. Add `?tour=1` for a guided tour.

**The fake flood (T6).** Sensor `z2-wl1` starts reporting 9.5 m of water. Its signature is valid, because the sensor itself is lying. The mock Guardian sees that the sensor next to it disagrees, isolates it and rolls its readings back. The mock Brain opens no valve and sends nobody.

**The real accident (T2).** Traffic on one camera collapses and emergency calls rise in the same zone. The mock Brain sends help and the accident is resolved.

## What's inside

- **A city with cause and effect.** Traffic, water, power, air quality and emergency calls across 6 zones of Greater Tunis. Open a valve and the water really falls. Ignore a grid overload and it becomes a blackout.
- **Six ways to attack it.** Tampered sensors, stolen keys, a hostile network link, rogue devices, sensor faults and actuators that say "done" and do nothing.
- **Signed data.** About 420 readings a second over Kafka, each signed with that sensor's own Ed25519 key.
- **16 command tools over MCP.** Query devices, dispatch units, move valves, isolate sensors.
- **A ground-truth ledger.** What really happened next to what was broadcast, for every reading.
- **11 scenarios with pass/fail checks**, from normal traffic to link tampering. See [scenarios/](scenarios/).

```mermaid
flowchart LR
    R[Red-team API] -- "attacks, incidents" --> T[Twin<br/>42 signed sensors]
    T -- "twin.sensors (Kafka)" --> G[Guardian<br/>mock or yours]
    T -- "twin.sensors (Kafka)" --> B[City Brain<br/>mock or yours]
    G -- "isolate, roll back (MCP)" --> T
    B -- "dispatch, valves, signals, grid (MCP)" --> T
    T --> L[(Ground truth)]
    L --> C[Console]
```

## Plug in your own

The mocks are ordinary external clients, so you can replace either one. Read `twin.sensors` from Kafka, check signatures with `get_device_key`, and act through MCP. The one-page contract is [twin/INTERFACE.md](twin/INTERFACE.md). The mocks in [twin/mocks/](twin/mocks/) are working examples.

## Security

- **Separate identities.** In the demo, Kafka uses TLS with one login per role, and each role can write only to its own topic.
- **Least privilege for commands.** The Brain can act on the city but cannot release an isolated sensor. The Guardian can isolate sensors but cannot act on the city.
- **Locked-down containers.** Unprivileged users, read-only filesystems, no Linux capabilities, and ports on `127.0.0.1` only.

**Limits.** This is a research prototype: do not connect it to real infrastructure. The console has no login, so keep its port local. Running `docker compose up` directly gives you a plaintext development broker; the demo script uses the secured one.

## Tests

```bash
pip install -r twin/requirements-dev.txt
cd twin && python -m pytest -q
```

Use Python 3.12. CI also runs the secured demo with T6 and T2, and all 11 scenarios against a live stack.

## Repository layout

```
twin/          simulation, MCP server, red-team API, console, mocks and docs
scenarios/     the 11 scenarios
infra/kafka/   the secured broker: users, topics, permissions
demo/          the demo scripts
```

## Credits

Built by **Mohamed Attia**. The later hardening and polish was done with AI assistance (Claude Code). Map in the console: © OpenStreetMap contributors, © CARTO.

There is no open source licence yet: you are welcome to read and run it, but ask before reusing the code.
