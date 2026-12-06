# Flathub – Checkliste

Flathub verlangt, dass **das Manifest, der Pull Request, seine Beschreibung,
die Commit-Messages und alle Antworten im Review von dir selbst geschrieben
werden**, ohne KI-Hilfe (Requirements → „Generative AI policy“). Diese Datei
enthält deshalb bewusst **kein** Manifest und keine Textvorschläge für den PR,
nur die Vorbereitung im App-Repo und Hinweise, wo du was nachliest.

## Schon im Repo vorbereitet (Upstream-Dateien)

| Datei | Zweck |
|---|---|
| `LICENSE` | MIT-Lizenz (Flathub nimmt nur Apps mit Lizenz) |
| `packaging/linux/io.github.Mtothexmax.paint-svelte.metainfo.xml` | AppStream-Metadaten: Name, Beschreibung, Screenshots, Releases, OARS-Rating. Mit `appstreamcli validate --pedantic` geprüft (nur ein Hinweis: Großbuchstabe im ID wegen des GitHub-Namens, das ist bei `io.github.*` so vorgesehen) |
| `packaging/linux/io.github.Mtothexmax.paint-svelte.desktop` | Menüeintrag mit dem App-ID-Namen, mit `desktop-file-validate` geprüft |
| `src-tauri/icons/icon.png` (512×512), `128x128.png`, `128x128@2x.png` | App-Icons |
| `.github/assets/screenshot-*.png` | Screenshots, auf `main` verlinkt aus der Metainfo |

App-ID: **`io.github.Mtothexmax.paint-svelte`** (GitHub-gehostete Apps müssen
`io.github.<user>.<name>` nutzen). Die Metainfo, das Desktop-File und das
Icon müssen im Flatpak genau unter diesem Namen landen.

## Wo das Manifest hingehört – Schritt für Schritt

Das Manifest gehört **nicht** in dieses Repo, sondern in deinen Fork von
`flathub/flathub`.

1. **Fork anlegen:** https://github.com/flathub/flathub öffnen → „Fork“. Den
   Haken bei „Copy the master branch only“ **entfernen**, sonst fehlt der
   Branch `new-pr`.
2. **Fork klonen** (unter Linux/WSL, wo du auch baust):
   ```bash
   git clone --branch=new-pr https://github.com/Mtothexmax/flathub.git
   ```
3. **Eigenen Branch anlegen:**
   ```bash
   cd flathub
   git checkout -b paint-svelte
   ```
4. **Manifest anlegen** – direkt im Hauptordner des Forks:
   ```
   flathub/io.github.Mtothexmax.paint-svelte.yml
   ```
   Der Dateiname entspricht genau der App-ID. Daneben nur, was das Manifest
   braucht (z. B. die generierten `cargo-sources.json` / `node-sources.json`).
   Das Manifest verweist auf dieses Repo (`https://github.com/Mtothexmax/paint.svelte`)
   mit Tag und Commit-Hash und installiert Metainfo, Desktop-Datei und Icon
   aus `packaging/linux/` bzw. `src-tauri/icons/`.
5. **Commit, Push, Pull Request:** selbst formulierte Commit-Message,
   `git push origin paint-svelte`, dann auf GitHub einen PR von
   `Mtothexmax/flathub:paint-svelte` nach **`flathub/flathub:new-pr`** (nicht
   `master`) öffnen. Titel, Beschreibung und KI-Offenlegung selbst schreiben.

Nach der Annahme legt Flathub ein eigenes Repo
`flathub/io.github.Mtothexmax.paint-svelte` an; Updates passieren dann dort.

**Vorher:** Die Dateien in `packaging/linux/` und `LICENSE` müssen auf GitHub
in einer getaggten Version liegen (z. B. `v0.3.2`), damit das Manifest sie
referenzieren kann.

## Was du dafür brauchst

1. **Linux-Umgebung** mit `flatpak` und `flatpak-builder` (z. B. Ubuntu in WSL
   oder eine VM). Flathub-Builds laufen ohne Netzwerk, alle Quellen müssen im
   Manifest stehen.
2. **Doku lesen:**
   - Einreichung: https://docs.flathub.org/docs/for-app-authors/submission
   - Anforderungen (inkl. KI-Regeln, App-ID): https://docs.flathub.org/docs/for-app-authors/requirements
   - Metainfo-Richtlinien: https://docs.flathub.org/docs/for-app-authors/metainfo-guidelines
   - Tauri-spezifisch: https://v2.tauri.app/distribute/flatpak/
   - Offline-Quellen für Cargo und npm: https://github.com/flatpak/flatpak-builder-tools
     (`flatpak-cargo-generator.py` für `src-tauri/Cargo.lock`,
     `flatpak-node-generator` für `package-lock.json`)
   - Linter: https://docs.flathub.org/docs/for-app-authors/linter
3. **Manifest selbst schreiben** (`io.github.Mtothexmax.paint-svelte.yml`),
   lokal bauen, starten und den Linter laufen lassen.
4. **Einreichen** nach der Submission-Anleitung: `flathub/flathub` forken,
   Branch von `new-pr`, PR gegen `new-pr` – Titel, Beschreibung und Commits
   selbst formulieren.
5. **KI-Offenlegung** (Pflicht) im PR – in deinen eigenen Worten. Fakten dazu:
   - Große Teile des App-Codes (Editor, Effekte, WebGPU-Shader, KI-Anbindung)
     wurden mit Claude (Anthropic) erzeugt bzw. bearbeitet; mindestens 43 der
     ~180 Commits tragen ausdrücklich `Co-Authored-By: Claude`.
   - Ebenfalls KI-erzeugt: README, PRIVACY.md, die CI-Workflows, Snap- und
     MSIX-Packaging sowie Metainfo und Desktop-File in `packaging/linux/`.
   - Das Flathub-Manifest selbst darf **nicht** KI-erzeugt sein.

## Risiken, die du kennen solltest

- **Umfang der KI-Anteile:** Reviewer dürfen Apps mit großem KI-Anteil ohne
  weitere Prüfung ablehnen. Offenlegung garantiert keine Annahme.
- **Kurze Historie:** Das Repo existiert seit September 2026, alle Release-Tags
  stammen vom 5. Dezember 2026. Flathub verlangt eine „meaningful history“.
- **Repo-Name mit Punkt:** Aus der ID wird `github.com/Mtothexmax/paint-svelte`
  abgeleitet, das Repo heißt aber `paint.svelte` (Punkte sind in IDs nicht
  erlaubt). Laut Requirements ist dafür eine manuelle Ausnahme möglich – im PR
  erwähnen, oder vorher bei Flathub (GitHub-Issue / Matrix) nachfragen.
- **Gleicher Name wie andere Apps:** „Paint“ ist sehr generisch; Reviewer
  können einen eindeutigeren Anzeigenamen verlangen.
