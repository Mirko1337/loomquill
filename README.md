# LoomQuill

A bead loom pattern editor for designing bracelets and other woven beadwork.

Create patterns, customize color palettes, estimate finished dimensions and export printable PDF charts.

[Open online](https://mirko1337.github.io/loomquill/) · [Download latest release](https://github.com/Mirko1337/loomquill/releases/latest)

## Features

- Loom grid, image tracing and custom shortcuts
- PRECIOSA Czech Rocailles sizes 1/0 through 15/0
- Custom palettes, tapered ends and blank bead positions
- Finished size estimates and printable PDF charts
- Editable .loomquill projects and local storage

## Online version

Projects are saved in this browser on this device. Use Storage and backups to download a ZIP before clearing site data or changing devices. Recovery and recently deleted projects stay in this browser. Backups support 500 active projects and 160 MB. Individual projects support 112 MB and two million positions.

## Local version

Extract the portable ZIP and open LoomQuill.html in a regular browser. No installation or internet connection is required. Transfer editable projects using **Download .loomquill** and **Import project**.

Version 2 uses the .loomquill format in both editions and in ZIP backups. Projects saved in the online library remain available. Download fresh copies from the updated site. The portable edition uses a new library. Keep version 1 for its local projects, older downloads and backups.

## Development

Use Node.js 24 and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
pnpm package
```

The build produces dist/online and dist/portable. A main branch push deploys the online build. A matching version tag packages the portable release.

## Privacy

The editor keeps designs on your device and uses no analytics or advertising. See the [privacy notice](PRIVACY.md), [terms](TERMS.md) and [security policy](SECURITY.md).

## License

LoomQuill is free and open source. You can use, share, promote, modify and redistribute it for personal, educational or commercial purposes under the [MIT License](LICENSE.md). If you distribute copies or substantial portions of the software, include the copyright and license notices.

Your original designs belong to you. You can share, publish or sell your original patterns, charts and finished jewelry without paying royalties to LoomQuill or giving LoomQuill credit.

Third-party libraries, fonts and icons retain their own licenses. See the [third-party notices](src/notices.txt).
