# AmbiBack UI - Local HTTPS Proxy (Nginx)

This folder provides simple scripts to run a local HTTPS reverse proxy so the
GitHub Pages UI can talk to an HTTP-only ESP32 device without mixed-content
blocking.

## Prerequisites

- Install Nginx (Ubuntu/WSL):
  ```
  sudo apt update
  sudo apt install -y nginx openssl
  ```
- Add hosts entries so `ambiback.local` and `ambiback-ui.local` resolve to your proxy machine:
  - Windows: `C:\Windows\System32\drivers\etc\hosts`
  - Linux/WSL: `/etc/hosts`
  - Example line:
    ```
    192.168.0.50 ambiback.local ambiback-ui.local
    ```

## Start the proxy (Windows PowerShell)

```
.\start-proxy.ps1 -DeviceUrl "http://192.168.0.50"
```

## Start the proxy (Linux/WSL)

```
./start-proxy.sh "http://192.168.0.50"
```

This will create self-signed certificates in `dev/certs/` if missing and
start Nginx on:
- `https://ambiback.local` (device proxy)
- `http://ambiback-ui.local` and `https://ambiback-ui.local` (UI mirror)

## Stop the proxy (Linux/WSL)

```
./stop-proxy.sh
```

## Open the UI

```
http://ambiback-ui.local/#/system?device=https://ambiback.local

## Node too old?

If your Node version is too old for Vite (e.g., Node 12), the script will
automatically proxy the GitHub Pages build instead of running `npm run build`.
```

If you use a different host name, update the URL accordingly.

## Mock devices (no hardware)

`dev/mock-device.mjs` simulates AmbiBack devices. Build first, then start it:

```
npm run build
npm run mock
```

Each profile serves the API and `dist/`, so the new UI talks to it from the
same origin:

| Profile | Address |
|---|---|
| Camera | http://127.0.0.1:8088/ |
| LED | http://127.0.0.1:8089/ |
| Bridge | http://127.0.0.1:8090/ |
| Claimed (device key `test-key`) | http://127.0.0.1:8091/ |
| Old firmware without `/camdetect` | http://127.0.0.1:8092/ |
| Slow (1.5 s per answer) | http://127.0.0.1:8093/ |
| Corner detection fails | http://127.0.0.1:8094/ |
| Development build, newer than the latest release | http://127.0.0.1:8096/ |
| Phone with the app "AmbiBack Cam" | http://127.0.0.1:8097/ |
| Phone with a device key (`test1234`) | http://127.0.0.1:8098/ |
| Firmware with Govee support | http://127.0.0.1:8099/ |

The two phone profiles answer like the app "AmbiBack Cam": `"phone": "1"` in
`/getparamatersasjson`, the `phone*` settings, battery, licence and TV state in
`/getstatusasjson`, only `/setcolormode?mode=0|3`, and no firmware endpoints
(restart, WPS, firmware, Hue, DreamScreen answer 404). They have lamps:
`/getreceivers`, `/setreceiver`, `/deletereceiver`, `/searchreceivers` and
`/addreceiver`. A search or an add moves on with every `/getreceivers`:
state 1 (or 4, waiting for a button, for Hue and Nanoleaf) on the first read,
2 on the second. An address ending in `.99` fails with `not_found`.
The phone on 8098 has a device key: every call except
`/getparamatersasjson` and `/getstatusasjson` answers 403 without
`claimkey=test1234`, and `/checkkey` tells whether a key is right. Another key:
`MOCK_PHONE_KEY=secret npm run mock`. Phones are left out of the other mocks'
`/discover`.

A simulated Philips Hue bridge runs on `127.0.0.1:8095` (pair with that
address). It has 20 colour lights and a white one in six rooms, and
`/blinks` lists the lights it was asked to blink. `http://127.0.0.1:8089/ui?ui=http://127.0.0.1:8088` shows the
proposed device loader page (`docs/device-loader.html`) on the LED mock,
loading the UI files from the camera mock.

One profile on another port: `node dev/mock-device.mjs led 9000`.
The parameter names come from `test/fixtures/firmware-params.json`, a snapshot
of the firmware's `/getparamatersasjson`. Update it when the firmware adds
parameters.
