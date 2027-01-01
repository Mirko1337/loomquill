# LoomQuill

A bead loom pattern editor for designing bracelets and other woven beadwork.

Create patterns, customize color palettes, estimate finished dimensions and export printable PDF charts.

[Open online](https://mirko1337.github.io/loomquill/) · [Download latest release](https://github.com/Mirko1337/loomquill/releases/latest)

## Features

- Loom grid, image tracing and custom shortcuts
- PRECIOSA Czech Rocailles sizes 1/0 through 15/0
- Custom palettes, tapered ends and blank bead positions
- Finished size estimates and printable PDF charts
- Editable .loomly projects and local storage

## Online version

Projects are saved in this browser on this device. Use Storage and backups to download a ZIP before clearing site data or changing devices. Recovery and recently deleted projects stay in this browser. Backups support 500 active projects and 160 MB. Individual projects support 112 MB and two million positions.

## Local version

Extract the portable ZIP and open LoomQuill.html in a regular browser. No installation or internet connection is required. Transfer editable projects using Download .loomly and Import project.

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

Use the application free of charge for your own beadwork. Rights to the original software are reserved. You retain your designs. See the [license](LICENSE.md) and [third-party notices](src/notices.txt).
