# AmbiBack UI

**English** · [Deutsch](README.de.md)

Web interface for AmbiBack devices, built with React and Vite. It runs as a standalone web app and talks to the API of the [AmbiBack firmware](https://github.com/ambiback/ambiback-firmware) over the network.

It is part of the [AmbiBack project](https://github.com/ambiback). [AmbiBack Manager](https://github.com/ambiback/ambiback-manager) embeds this interface as its full-control view.

<img src="docs/screenshots/next-light-phone-light.jpg" width="200" alt="Light page on a phone"> <img src="docs/screenshots/next-tv-phone-light.jpg" width="200" alt="TV page with the LED layout"> <img src="docs/screenshots/next-light-phone-dark.jpg" width="200" alt="Light page in dark mode">

## What it does

- **Light:** mode, brightness, ambient colours and scenes, colour strength and motion.
- **TV:** LED layout on a drawn TV, camera picture with the TV corners (also found automatically on newer firmware; an enlarged view helps while you move them, live video can be switched on), picture settings, where the colours go.
- **Device:** name, Wi-Fi, firmware updates (every published version with its changes), restart, device key, Philips Hue, and in Advanced all other settings, DreamScreen, debugging, a parameter setter and the raw data.
- **Lamps:** on controllers whose firmware supports it, Govee lights next to Philips Hue: search and add them, segments per side, two light bars left and right or one colour, brightness; optionally names and segments from the Govee account.
- A setup wizard, a device switcher, and a search over all settings.
- Easy shows what you need day to day; the **Advanced** switch under Device shows every setting. German and English, light and dark follow the browser.

## Status

- Built and tested against simulated devices (unit and end-to-end tests run on every pull request).
- **Not yet tested on real hardware.** Please report what does not work.
- AmbiBack devices have not been on sale for around five years. This repository is for DIY use and further development, with no product support. More at [ambiback.de](https://www.ambiback.de/).

## Usage

The published version is at <https://ambiback.github.io/ambiback-ui/>. Choose a device with the ⇄ button or pass its address, for example `?device=192.168.0.50`. Browsers may block a page loaded over HTTPS from talking to a device over HTTP; then open the interface from the device (`http://<device>/ui`, once the firmware serves the loader page in `docs/device-loader.html`).

Claimed devices ask for their device key when a protected setting is changed. The key is shown in AmbiBack Manager and is stored only in your browser.

## Hardware

The parts for a DIY build are on the [AmbiBack parts page](https://www.ambiback.de/en/diy/parts/).

## Development

Requires Node.js 20 or newer.

```sh
npm ci
npm run dev
```

- `npm run build` creates `dist/`, including `device.js` for device pages.
- `npm run mock` starts simulated devices (see [dev/README.md](dev/README.md)); `npm test` runs the unit tests, `npm run e2e` the Playwright tests against the mock.
- `npm run lint` and `npm run size` (256 KB gzip budget) run in CI with the tests.

Every push to `main` builds the app with GitHub Actions and publishes it to GitHub Pages.

The same deploy publishes the **firmware catalog** under `firmware/`: `scripts/firmware-catalog.mjs` takes the GitHub releases of `ambiback/ambiback-firmware` (v0.5.231 and later, newest 12), writes `firmware/esp32/<device>/<version>/update.bin`, `firmware/esp32/<device>/index.json` and `firmware/releases.json` with the release notes. Devices with firmware 0.5.236 and later download their updates from there. A firmware release starts the deploy (`repository_dispatch` `firmware-release`); a schedule every 6 hours catches up otherwise.

<img src="docs/screenshots/firmware-versions-phone-light.png" width="200" alt="Firmware versions on the Device page"> <img src="docs/screenshots/firmware-notes-phone-light.png" width="200" alt="Changes of one version">

## License

Copyright (C) 2026 Andre Lorbach

This program is free software under the [GNU General Public License version 3](LICENSE). It comes with no warranty. Dependencies installed through npm keep their own licenses.
