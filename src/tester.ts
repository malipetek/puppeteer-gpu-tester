import puppeteer, { Browser, Page } from 'puppeteer-core';
import * as fs from 'fs';
import * as path from 'path';
import { GpuConfig, COMMON_ARGS, GPU_CONFIGS, CHROME_PATHS } from './configs';

export interface TestResult {
  config: string;
  description: string;
  timestamp: string;
  duration: number;
  success: boolean;
  error?: string;
  webgl: {
    webgl1: string;
    webgl2: string;
    renderer: string | null;
    vendor: string | null;
    version: string | null;
    maxTextureSize: number | null;
  } | null;
  gpu: {
    featureStatus: string[];
    driverInfo: string[];
    problems: string[];
  } | null;
  performance: {
    fps: number | null;
    frameTime: number | null;
  } | null;
  screenshots: {
    gpu: string | null;
    webgl: string | null;
    animation: string | null;
  };
}

export interface SystemInfo {
  chromePath: string;
  chromeVersion: string;
  platform: string;
  nodeVersion: string;
  hasGpu: boolean;
  gpuDevices: string[];
}

const REPORTS_DIR = path.join(process.cwd(), 'reports');
const SCREENSHOTS_DIR = path.join(REPORTS_DIR, 'screenshots');

function ensureDirectories() {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }
}

async function findChrome(): Promise<string> {
  for (const chromePath of CHROME_PATHS) {
    if (fs.existsSync(chromePath)) {
      return chromePath;
    }
  }
  throw new Error('Chrome not found. Install Google Chrome or Chromium.');
}

export async function getSystemInfo(): Promise<SystemInfo> {
  const chromePath = await findChrome();

  // Get Chrome version
  let chromeVersion = 'unknown';
  try {
    const { execSync } = require('child_process');
    chromeVersion = execSync(`"${chromePath}" --version`).toString().trim();
  } catch (e) {
    // ignore
  }

  // Check for GPU devices
  let gpuDevices: string[] = [];
  let hasGpu = false;
  try {
    const { execSync } = require('child_process');
    if (fs.existsSync('/dev/dri')) {
      gpuDevices = fs.readdirSync('/dev/dri');
      hasGpu = gpuDevices.length > 0;
    }
  } catch (e) {
    // ignore
  }

  return {
    chromePath,
    chromeVersion,
    platform: process.platform,
    nodeVersion: process.version,
    hasGpu,
    gpuDevices,
  };
}

async function testWebGL(page: Page): Promise<TestResult['webgl']> {
  try {
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <body>
        <canvas id="c" width="800" height="600"></canvas>
        <script>
          const canvas = document.getElementById('c');
          window.webglResult = { webgl1: null, webgl2: null, renderer: null, vendor: null, version: null, maxTextureSize: null };

          // Test WebGL 1
          try {
            const gl1 = canvas.getContext('webgl');
            if (gl1) {
              window.webglResult.webgl1 = 'OK';
              const dbg = gl1.getExtension('WEBGL_debug_renderer_info');
              if (dbg) {
                window.webglResult.renderer = gl1.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
                window.webglResult.vendor = gl1.getParameter(dbg.UNMASKED_VENDOR_WEBGL);
              }
              window.webglResult.version = gl1.getParameter(gl1.VERSION);
              window.webglResult.maxTextureSize = gl1.getParameter(gl1.MAX_TEXTURE_SIZE);
            } else {
              window.webglResult.webgl1 = 'FAILED - null context';
            }
          } catch (e) {
            window.webglResult.webgl1 = 'FAILED - ' + e.message;
          }

          // Test WebGL 2
          try {
            const gl2 = canvas.getContext('webgl2');
            window.webglResult.webgl2 = gl2 ? 'OK' : 'FAILED - null context';
          } catch (e) {
            window.webglResult.webgl2 = 'FAILED - ' + e.message;
          }
        </script>
      </body>
      </html>
    `);

    await page.waitForFunction('window.webglResult.webgl1 !== null');
    return await page.evaluate(() => (window as any).webglResult);
  } catch (e: any) {
    return {
      webgl1: `ERROR - ${e.message}`,
      webgl2: 'NOT_TESTED',
      renderer: null,
      vendor: null,
      version: null,
      maxTextureSize: null,
    };
  }
}

async function testGpuPage(page: Page): Promise<TestResult['gpu']> {
  try {
    await page.goto('chrome://gpu', { waitUntil: 'networkidle2', timeout: 30000 });

    return await page.evaluate(() => {
      const getSection = (title: string): string[] => {
        const h3s = Array.from(document.querySelectorAll('h3'));
        for (const h3 of h3s) {
          if (h3.textContent?.includes(title)) {
            const ul = h3.nextElementSibling;
            if (ul) {
              return Array.from(ul.querySelectorAll('li')).map((li: Element) => li.textContent?.trim() || '');
            }
          }
        }
        return [];
      };

      return {
        featureStatus: getSection('Graphics Feature Status'),
        driverInfo: getSection('Driver Information'),
        problems: getSection('Problems Detected'),
      };
    });
  } catch (e: any) {
    return {
      featureStatus: [`ERROR: ${e.message}`],
      driverInfo: [],
      problems: [],
    };
  }
}

async function testPerformance(page: Page): Promise<TestResult['performance']> {
  try {
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <body style="margin:0">
        <canvas id="c" width="800" height="600"></canvas>
        <script>
          const canvas = document.getElementById('c');
          const gl = canvas.getContext('webgl');

          if (!gl) {
            window.perfResult = { fps: 0, frameTime: 0 };
          } else {
            let frames = 0;
            let startTime = performance.now();
            let frameTimes = [];
            let lastFrame = startTime;

            function render() {
              const now = performance.now();
              frameTimes.push(now - lastFrame);
              lastFrame = now;

              gl.clearColor(Math.random(), Math.random(), Math.random(), 1);
              gl.clear(gl.COLOR_BUFFER_BIT);

              // Draw something
              frames++;

              if (now - startTime < 3000) {
                requestAnimationFrame(render);
              } else {
                const elapsed = (now - startTime) / 1000;
                const avgFrameTime = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
                window.perfResult = {
                  fps: Math.round(frames / elapsed * 10) / 10,
                  frameTime: Math.round(avgFrameTime * 100) / 100,
                };
              }
            }

            requestAnimationFrame(render);
          }
        </script>
      </body>
      </html>
    `);

    await page.waitForFunction('window.perfResult', { timeout: 10000 });
    return await page.evaluate(() => (window as any).perfResult);
  } catch (e: any) {
    return { fps: null, frameTime: null };
  }
}

export async function runTest(config: GpuConfig, chromePath: string): Promise<TestResult> {
  ensureDirectories();

  const startTime = Date.now();
  const timestamp = new Date().toISOString();
  const args = [...COMMON_ARGS, ...config.args];

  const result: TestResult = {
    config: config.name,
    description: config.description,
    timestamp,
    duration: 0,
    success: false,
    webgl: null,
    gpu: null,
    performance: null,
    screenshots: {
      gpu: null,
      webgl: null,
      animation: null,
    },
  };

  let browser: Browser | null = null;

  try {
    console.log(`  Testing ${config.name}...`);

    browser = await puppeteer.launch({
      executablePath: chromePath,
      headless: true,
      args,
      defaultViewport: { width: 1280, height: 720 },
    });

    const page = await browser.newPage();

    // Test WebGL
    result.webgl = await testWebGL(page);
    console.log(`    WebGL1: ${result.webgl?.webgl1 || 'N/A'}`);
    console.log(`    Renderer: ${result.webgl?.renderer || 'N/A'}`);

    // Take WebGL screenshot
    const webglScreenshot = path.join(SCREENSHOTS_DIR, `${config.name}-webgl.png`);
    await page.screenshot({ path: webglScreenshot });
    result.screenshots.webgl = `screenshots/${config.name}-webgl.png`;

    // Test chrome://gpu
    const gpuPage = await browser.newPage();
    result.gpu = await testGpuPage(gpuPage);

    // Take GPU page screenshot
    const gpuScreenshot = path.join(SCREENSHOTS_DIR, `${config.name}-gpu.png`);
    await gpuPage.screenshot({ path: gpuScreenshot, fullPage: true });
    result.screenshots.gpu = `screenshots/${config.name}-gpu.png`;
    await gpuPage.close();

    // Test performance (only if WebGL works)
    if (result.webgl?.webgl1 === 'OK') {
      const perfPage = await browser.newPage();
      result.performance = await testPerformance(perfPage);
      console.log(`    FPS: ${result.performance?.fps || 'N/A'}`);

      // Take animation screenshot
      const animScreenshot = path.join(SCREENSHOTS_DIR, `${config.name}-animation.png`);
      await perfPage.screenshot({ path: animScreenshot });
      result.screenshots.animation = `screenshots/${config.name}-animation.png`;
      await perfPage.close();
    }

    result.success = result.webgl?.webgl1 === 'OK';

  } catch (e: any) {
    console.log(`    ERROR: ${e.message}`);
    result.error = e.message;
  } finally {
    if (browser) {
      await browser.close();
    }
  }

  result.duration = Date.now() - startTime;
  return result;
}

export async function runAllTests(): Promise<{
  systemInfo: SystemInfo;
  results: TestResult[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    bestConfig: string | null;
    bestFps: number;
  };
}> {
  console.log('Starting GPU/WebGL tests...\n');

  const systemInfo = await getSystemInfo();
  console.log('System Info:');
  console.log(`  Chrome: ${systemInfo.chromeVersion}`);
  console.log(`  Path: ${systemInfo.chromePath}`);
  console.log(`  GPU available: ${systemInfo.hasGpu}`);
  console.log(`  GPU devices: ${systemInfo.gpuDevices.join(', ') || 'none'}`);
  console.log('');

  const results: TestResult[] = [];

  for (const config of GPU_CONFIGS) {
    const result = await runTest(config, systemInfo.chromePath);
    results.push(result);
  }

  // Calculate summary
  const passed = results.filter(r => r.success);
  const bestResult = passed.reduce((best, curr) => {
    const currFps = curr.performance?.fps || 0;
    const bestFps = best?.performance?.fps || 0;
    return currFps > bestFps ? curr : best;
  }, passed[0]);

  const summary = {
    total: results.length,
    passed: passed.length,
    failed: results.length - passed.length,
    bestConfig: bestResult?.config || null,
    bestFps: bestResult?.performance?.fps || 0,
  };

  // Save report
  const report = {
    generatedAt: new Date().toISOString(),
    systemInfo,
    results,
    summary,
  };

  const reportPath = path.join(REPORTS_DIR, 'latest.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  // Also save timestamped report
  const timestampedPath = path.join(REPORTS_DIR, `report-${Date.now()}.json`);
  fs.writeFileSync(timestampedPath, JSON.stringify(report, null, 2));

  console.log('\n=== SUMMARY ===');
  console.log(`Total: ${summary.total}`);
  console.log(`Passed: ${summary.passed}`);
  console.log(`Failed: ${summary.failed}`);
  if (summary.bestConfig) {
    console.log(`Best config: ${summary.bestConfig} (${summary.bestFps} FPS)`);
  }
  console.log(`\nReport saved to: ${reportPath}`);

  return report;
}
