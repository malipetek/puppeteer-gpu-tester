# Puppeteer GPU Tester

A diagnostic tool for testing Chrome/Puppeteer GPU and WebGL configurations in various environments (local, Docker, with/without GPU).

## Features

- Tests 12 different GPU/WebGL configurations
- Measures FPS and frame times
- Takes screenshots of chrome://gpu and WebGL test pages
- Generates HTML and JSON reports
- Web interface to view results
- Docker support with GPU passthrough

## Quick Start

### Local Development

```bash
# Install dependencies
npm install

# Run the server (port 3000)
npm run dev

# Open http://localhost:3000 and click "Run All Tests"
```

### Docker (without GPU)

```bash
docker build -t puppeteer-gpu-tester .
docker run -p 3000:3000 puppeteer-gpu-tester
```

### Docker (with GPU passthrough)

```bash
docker build -t puppeteer-gpu-tester .
docker run -p 3000:3000 --device=/dev/dri:/dev/dri puppeteer-gpu-tester
```

### Docker Compose (test multiple configs)

```bash
docker-compose up --build
# Access:
#   - No GPU: http://localhost:3001
#   - With GPU: http://localhost:3002
#   - Chromium: http://localhost:3003
```

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /` | HTML report page |
| `GET /api/test` | Run all GPU tests |
| `GET /api/report` | Get latest JSON report |
| `GET /api/system` | Get system info |
| `GET /api/test/:config` | Test single config |

## GPU Configurations Tested

| Config | Description |
|--------|-------------|
| `swiftshader` | CPU-based WebGL (fallback) |
| `egl-hardware` | EGL with hardware acceleration |
| `egl-basic` | EGL minimal flags |
| `desktop-gl` | Desktop OpenGL |
| `angle-gl` | ANGLE with OpenGL ES |
| `angle-gles` | ANGLE with GLES |
| `vulkan` | Vulkan backend |
| `default` | Chrome defaults |
| `gpu-sandbox-disabled` | Hardware GPU, sandbox off |
| `ozone-x11` | Ozone X11 platform |
| `ozone-wayland` | Ozone Wayland platform |
| `ozone-headless` | Ozone headless platform |

## Interpreting Results

### WebGL Status
- `OK` - WebGL context created successfully
- `FAILED - null context` - WebGL not available
- `ERROR - ...` - Exception during test

### Renderer
- **SwiftShader** - CPU software rendering (slow but works everywhere)
- **llvmpipe** - Mesa software rendering (CPU)
- **Intel HD Graphics** - Hardware Intel GPU
- **NVIDIA/AMD** - Dedicated GPU

### FPS
- **>60 FPS** - Hardware accelerated
- **30-60 FPS** - Acceptable performance
- **<10 FPS** - Software rendering or issues

## Troubleshooting

### No configurations work

1. Check Chrome is installed: `which google-chrome-stable`
2. Check GPU device exists: `ls -la /dev/dri/`
3. Check Mesa libraries: `ldconfig -p | grep -i gl`

### Only SwiftShader works

1. GPU not passed through - add `--device=/dev/dri:/dev/dri`
2. Wrong Chrome/Chromium build - use Google Chrome
3. Missing drivers - install mesa-utils, libgl1-mesa-dri

### Hardware GPU detected but slow

1. Try different `--use-gl=` flags
2. Check if GPU driver is loaded: `lsmod | grep i915`
3. Verify render device permissions: `ls -la /dev/dri/renderD*`

## Output Files

Reports are saved to `./reports/`:
- `latest.json` - Most recent test results
- `report-{timestamp}.json` - Historical reports
- `screenshots/` - GPU page and WebGL test screenshots

## License

MIT
