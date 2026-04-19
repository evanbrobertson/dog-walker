# App icons

Drop the following PNGs here. A quick workflow:

```bash
# Generate from a single 1024×1024 source using ImageMagick or any icon tool.
# Required for the PWA manifests to pass the Web App Manifest validator.
```

Required:

- `icon-192.png` — 192×192, owner PWA
- `icon-192-maskable.png` — 192×192 with 10% safe zone, owner PWA maskable
- `icon-512.png` — 512×512, owner PWA
- `icon-512-maskable.png` — 512×512 maskable, owner PWA
- `walker-192.png` — 192×192, walker PWA
- `walker-512.png` — 512×512, walker PWA
- `badge-72.png` — 72×72, monochrome, Android notification badge

Until these exist Lighthouse will complain but the app still runs. Phase 6 includes "favicon, social preview images" as an explicit task.
