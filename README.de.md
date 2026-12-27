# AmbiBack UI

[English](README.md) · **Deutsch**

Weboberfläche für AmbiBack-Geräte, gebaut mit React und Vite. Sie läuft als eigenständige Web-App und spricht über das Netzwerk mit der API der [AmbiBack-Firmware](https://github.com/ambiback/ambiback-firmware).

Sie gehört zum [AmbiBack-Projekt](https://github.com/ambiback). Der [AmbiBack Manager](https://github.com/ambiback/ambiback-manager) bindet diese Oberfläche als Full-Control-Ansicht ein.

<img src="docs/screenshots/next-light-phone-light.jpg" width="200" alt="Seite Licht am Handy"> <img src="docs/screenshots/next-tv-phone-light.jpg" width="200" alt="Seite Fernseher mit LED-Anordnung"> <img src="docs/screenshots/next-light-phone-dark.jpg" width="200" alt="Seite Licht im Dunkelmodus">

## Was sie kann

- **Licht:** Modus, Helligkeit, Ambient-Farben und Szenen, Farbstärke und Bewegung.
- **Fernseher:** LED-Anordnung am gezeichneten TV, Kamerabild mit den Ecken des Fernsehers (mit neuerer Firmware auch automatisch gefunden; eine Lupe hilft beim Verschieben, Live-Video ist zuschaltbar), Bildeinstellungen, wohin die Farben gehen.
- **Gerät:** Name, WLAN, Firmware-Update (alle veröffentlichten Versionen mit ihren Änderungen), Neustart, Geräteschlüssel, Philips Hue, und in Advanced alle weiteren Einstellungen, DreamScreen, Fehlersuche, Parameter setzen und Rohdaten.
- **Lampen:** bei Controllern mit passender Firmware Govee-Leuchten neben Philips Hue: suchen und hinzufügen, Segmente je Seite, zwei Leuchtbalken links und rechts oder eine Farbe, Helligkeit; auf Wunsch Namen und Segmente aus dem Govee-Konto.
- Ein Einrichtungsassistent, ein Geräteumschalter und eine Suche über alle Einstellungen.
- Easy zeigt, was man im Alltag braucht; der Schalter **Advanced** unter Gerät zeigt alle Einstellungen. Deutsch und Englisch, hell und dunkel folgen dem Browser.

## Status

- Gebaut und gegen simulierte Geräte getestet (Unit- und Ende-zu-Ende-Tests laufen bei jedem Pull Request).
- **Noch nicht an echter Hardware getestet.** Bitte melde, was nicht funktioniert.
- AmbiBack-Geräte werden seit rund fünf Jahren nicht mehr verkauft. Dieses Repository dient dem Eigenbau und der Weiterentwicklung, ohne Produktsupport. Mehr auf [ambiback.de](https://www.ambiback.de/).

## Nutzung

Die veröffentlichte Version liegt unter <https://ambiback.github.io/ambiback-ui/>. Ein Gerät wählst du mit der Taste ⇄ oder gibst die Adresse vor, zum Beispiel `?device=192.168.0.50`. Browser können einer über HTTPS geladenen Seite verbieten, mit einem Gerät über HTTP zu sprechen; dann öffne die Oberfläche über das Gerät (`http://<gerät>/ui`, sobald die Firmware die Lader-Seite aus `docs/device-loader.html` ausliefert).

Gekoppelte Geräte fragen nach ihrem Geräteschlüssel, wenn eine geschützte Einstellung geändert wird. Der Schlüssel steht im AmbiBack Manager und wird nur in deinem Browser gespeichert.

## Hardware

Die Bauteile für den Selbstbau stehen auf der [AmbiBack-Teileseite](https://www.ambiback.de/selbstbau/teile/).

## Entwicklung

Benötigt Node.js 20 oder neuer.

```sh
npm ci
npm run dev
```

- `npm run build` erstellt `dist/`, einschließlich `device.js` für Geräteseiten.
- `npm run mock` startet simulierte Geräte (siehe [dev/README.md](dev/README.md)); `npm test` führt die Unit-Tests aus, `npm run e2e` die Playwright-Tests gegen das Mock.
- `npm run lint` und `npm run size` (Budget 130 KB gzip) laufen mit den Tests in der CI.

Jeder Push auf `main` baut die App mit GitHub Actions und veröffentlicht sie auf GitHub Pages.

Dasselbe Deploy veröffentlicht den **Firmware-Katalog** unter `firmware/`: `scripts/firmware-catalog.mjs` nimmt die GitHub-Releases von `ambiback/ambiback-firmware` (ab v0.5.231, die neuesten 12) und schreibt `firmware/esp32/<gerät>/<version>/update.bin`, `firmware/esp32/<gerät>/index.json` und `firmware/releases.json` mit den Release-Notes. Geräte mit Firmware ab 0.5.236 laden ihre Updates von dort. Ein Firmware-Release startet das Deploy (`repository_dispatch` `firmware-release`), sonst holt es ein Zeitplan alle 6 Stunden nach.

<img src="docs/screenshots/firmware-versions-phone-light.png" width="200" alt="Firmware-Versionen auf der Seite Gerät"> <img src="docs/screenshots/firmware-notes-phone-light.png" width="200" alt="Änderungen einer Version">

## Lizenz

Copyright (C) 2026 Andre Lorbach

Dieses Programm ist freie Software und steht unter der [GNU General Public License Version 3](LICENSE). Es wird ohne jede Gewährleistung bereitgestellt. Die über npm eingebundenen Abhängigkeiten behalten ihre eigenen Lizenzen.
