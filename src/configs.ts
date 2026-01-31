/**
 * GPU/WebGL configurations to test
 * Each configuration represents a different way Chrome can handle GPU rendering
 */

export interface GpuConfig {
  name: string;
  description: string;
  args: string[];
  expectedRenderer?: string;
}

// Common Chrome args for all tests
export const COMMON_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--enable-webgl',
  '--enable-webgl2',
  '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
];

export const GPU_CONFIGS: GpuConfig[] = [
  {
    name: 'swiftshader',
    description: 'SwiftShader (CPU-based WebGL fallback)',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-unsafe-swiftshader',
    ],
    expectedRenderer: 'SwiftShader',
  },
  {
    name: 'egl-hardware',
    description: 'EGL with hardware acceleration (headless GPU)',
    args: [
      '--use-gl=egl',
      '--enable-gpu-rasterization',
      '--enable-accelerated-2d-canvas',
    ],
  },
  {
    name: 'egl-basic',
    description: 'EGL basic (minimal flags)',
    args: [
      '--use-gl=egl',
    ],
  },
  {
    name: 'desktop-gl',
    description: 'Desktop OpenGL (requires X11/display)',
    args: [
      '--use-gl=desktop',
    ],
  },
  {
    name: 'angle-gl',
    description: 'ANGLE with OpenGL ES backend',
    args: [
      '--use-gl=angle',
      '--use-angle=gl',
    ],
  },
  {
    name: 'angle-gles',
    description: 'ANGLE with OpenGL ES (mobile-style)',
    args: [
      '--use-gl=angle',
      '--use-angle=gles',
    ],
  },
  {
    name: 'vulkan',
    description: 'Vulkan backend (if available)',
    args: [
      '--use-angle=vulkan',
      '--enable-features=Vulkan',
    ],
  },
  {
    name: 'default',
    description: 'Chrome defaults (no GL flags)',
    args: [],
  },
  {
    name: 'gpu-sandbox-disabled',
    description: 'Hardware GPU with sandbox disabled',
    args: [
      '--use-gl=egl',
      '--disable-gpu-sandbox',
      '--enable-gpu-rasterization',
    ],
  },
  {
    name: 'ozone-x11',
    description: 'Ozone platform X11',
    args: [
      '--ozone-platform=x11',
      '--use-gl=egl',
    ],
  },
  {
    name: 'ozone-wayland',
    description: 'Ozone platform Wayland',
    args: [
      '--ozone-platform=wayland',
      '--use-gl=egl',
    ],
  },
  {
    name: 'ozone-headless',
    description: 'Ozone platform headless',
    args: [
      '--ozone-platform=headless',
      '--use-gl=egl',
    ],
  },
];

// Chrome executable paths to try
export const CHROME_PATHS = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
].filter(Boolean) as string[];
