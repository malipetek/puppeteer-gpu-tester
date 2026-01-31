import express, { Request, Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { runAllTests, getSystemInfo, runTest, TestResult } from './tester';
import { GPU_CONFIGS } from './configs';

const app = express();
const PORT = process.env.PORT || 3000;
const REPORTS_DIR = path.join(process.cwd(), 'reports');

// Ensure reports directory exists
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

// Serve static files from reports directory
app.use('/screenshots', express.static(path.join(REPORTS_DIR, 'screenshots')));

// Home page with HTML report
app.get('/', async (req: Request, res: Response) => {
  const latestPath = path.join(REPORTS_DIR, 'latest.json');

  let report = null;
  if (fs.existsSync(latestPath)) {
    report = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
  }

  res.send(generateHtml(report));
});

// API: Get latest report
app.get('/api/report', (req: Request, res: Response) => {
  const latestPath = path.join(REPORTS_DIR, 'latest.json');

  if (fs.existsSync(latestPath)) {
    const report = JSON.parse(fs.readFileSync(latestPath, 'utf-8'));
    res.json(report);
  } else {
    res.status(404).json({ error: 'No report found. Run /api/test first.' });
  }
});

// API: Run all tests
app.get('/api/test', async (req: Request, res: Response) => {
  try {
    res.setHeader('Content-Type', 'text/plain');
    res.write('Starting GPU tests...\n\n');

    const report = await runAllTests();

    res.write('\nTests complete!\n');
    res.write(`Passed: ${report.summary.passed}/${report.summary.total}\n`);
    if (report.summary.bestConfig) {
      res.write(`Best: ${report.summary.bestConfig} (${report.summary.bestFps} FPS)\n`);
    }
    res.write('\nView results at: /\n');
    res.end();
  } catch (e: any) {
    res.write(`\nError: ${e.message}\n`);
    res.end();
  }
});

// API: Get system info
app.get('/api/system', async (req: Request, res: Response) => {
  try {
    const info = await getSystemInfo();
    res.json(info);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// API: Test a single config
app.get('/api/test/:config', async (req: Request, res: Response) => {
  const configName = req.params.config;
  const config = GPU_CONFIGS.find(c => c.name === configName);

  if (!config) {
    return res.status(404).json({ error: `Config not found: ${configName}` });
  }

  try {
    const systemInfo = await getSystemInfo();
    const result = await runTest(config, systemInfo.chromePath);
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

function generateHtml(report: any): string {
  const noReport = !report;

  return `
<!DOCTYPE html>
<html>
<head>
  <title>Puppeteer GPU Tester</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      margin: 0;
      padding: 20px;
      background: #0d1117;
      color: #c9d1d9;
    }
    h1, h2, h3 { color: #58a6ff; margin-top: 0; }
    .container { max-width: 1400px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      flex-wrap: wrap;
      gap: 10px;
    }
    .btn {
      background: #238636;
      color: white;
      border: none;
      padding: 10px 20px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      text-decoration: none;
    }
    .btn:hover { background: #2ea043; }
    .btn.danger { background: #da3633; }
    .btn.danger:hover { background: #f85149; }
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 15px;
      margin-bottom: 30px;
    }
    .summary-card {
      background: #161b22;
      padding: 20px;
      border-radius: 8px;
      border: 1px solid #30363d;
    }
    .summary-card h3 { margin-bottom: 10px; font-size: 14px; color: #8b949e; }
    .summary-card .value { font-size: 32px; font-weight: bold; }
    .summary-card .value.success { color: #3fb950; }
    .summary-card .value.fail { color: #f85149; }
    .summary-card .value.info { color: #58a6ff; }
    .system-info {
      background: #161b22;
      padding: 15px 20px;
      border-radius: 8px;
      margin-bottom: 30px;
      border: 1px solid #30363d;
    }
    .system-info code { color: #79c0ff; }
    .results { display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 20px; }
    .result-card {
      background: #161b22;
      border-radius: 8px;
      border: 1px solid #30363d;
      overflow: hidden;
    }
    .result-header {
      padding: 15px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #30363d;
    }
    .result-header h3 { margin: 0; }
    .badge {
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: bold;
    }
    .badge.pass { background: #238636; color: white; }
    .badge.fail { background: #da3633; color: white; }
    .result-body { padding: 15px 20px; }
    .result-body p { margin: 8px 0; font-size: 14px; }
    .result-body .label { color: #8b949e; }
    .result-body .value { color: #c9d1d9; }
    .result-body .value.good { color: #3fb950; }
    .result-body .value.bad { color: #f85149; }
    .screenshots {
      display: flex;
      gap: 10px;
      margin-top: 15px;
      flex-wrap: wrap;
    }
    .screenshots a {
      color: #58a6ff;
      font-size: 13px;
      text-decoration: none;
    }
    .screenshots a:hover { text-decoration: underline; }
    .no-report {
      text-align: center;
      padding: 60px 20px;
      background: #161b22;
      border-radius: 8px;
      border: 1px solid #30363d;
    }
    .no-report p { color: #8b949e; margin: 20px 0; }
    .gpu-features {
      font-size: 12px;
      max-height: 150px;
      overflow-y: auto;
      background: #0d1117;
      padding: 10px;
      border-radius: 4px;
      margin-top: 10px;
    }
    .gpu-features div { padding: 2px 0; }
    .gpu-features .enabled { color: #3fb950; }
    .gpu-features .disabled { color: #f85149; }
    .gpu-features .software { color: #d29922; }
    pre {
      background: #0d1117;
      padding: 10px;
      border-radius: 4px;
      overflow-x: auto;
      font-size: 12px;
    }
    .loading {
      text-align: center;
      padding: 20px;
      color: #8b949e;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Puppeteer GPU Tester</h1>
      <div>
        <a href="/api/test" class="btn" onclick="return confirm('Run all GPU tests? This may take a few minutes.')">Run All Tests</a>
        <a href="/" class="btn" style="background:#30363d;">Refresh</a>
      </div>
    </div>

    ${noReport ? `
      <div class="no-report">
        <h2>No Test Results Yet</h2>
        <p>Click "Run All Tests" to start testing GPU configurations.</p>
        <a href="/api/test" class="btn">Run All Tests</a>
      </div>
    ` : `
      <div class="system-info">
        <strong>System Info:</strong>
        <code>${report.systemInfo.chromeVersion}</code> |
        GPU: <code>${report.systemInfo.hasGpu ? report.systemInfo.gpuDevices.join(', ') : 'Not detected'}</code> |
        Platform: <code>${report.systemInfo.platform}</code> |
        Node: <code>${report.systemInfo.nodeVersion}</code>
        <br>
        <small style="color:#8b949e;">Generated: ${new Date(report.generatedAt).toLocaleString()}</small>
      </div>

      <div class="summary">
        <div class="summary-card">
          <h3>TOTAL CONFIGS</h3>
          <div class="value info">${report.summary.total}</div>
        </div>
        <div class="summary-card">
          <h3>PASSED</h3>
          <div class="value success">${report.summary.passed}</div>
        </div>
        <div class="summary-card">
          <h3>FAILED</h3>
          <div class="value fail">${report.summary.failed}</div>
        </div>
        <div class="summary-card">
          <h3>BEST CONFIG</h3>
          <div class="value info" style="font-size:20px;">${report.summary.bestConfig || 'N/A'}</div>
          <div style="color:#8b949e;font-size:14px;">${report.summary.bestFps ? report.summary.bestFps + ' FPS' : ''}</div>
        </div>
      </div>

      <h2>Test Results</h2>
      <div class="results">
        ${report.results.map((r: TestResult) => `
          <div class="result-card">
            <div class="result-header">
              <h3>${r.config}</h3>
              <span class="badge ${r.success ? 'pass' : 'fail'}">${r.success ? 'PASS' : 'FAIL'}</span>
            </div>
            <div class="result-body">
              <p><span class="label">Description:</span> <span class="value">${r.description}</span></p>
              <p><span class="label">WebGL 1:</span> <span class="value ${r.webgl?.webgl1 === 'OK' ? 'good' : 'bad'}">${r.webgl?.webgl1 || 'N/A'}</span></p>
              <p><span class="label">WebGL 2:</span> <span class="value ${r.webgl?.webgl2 === 'OK' ? 'good' : 'bad'}">${r.webgl?.webgl2 || 'N/A'}</span></p>
              <p><span class="label">Renderer:</span> <span class="value">${r.webgl?.renderer || 'N/A'}</span></p>
              <p><span class="label">Vendor:</span> <span class="value">${r.webgl?.vendor || 'N/A'}</span></p>
              ${r.performance ? `
                <p><span class="label">FPS:</span> <span class="value ${(r.performance.fps || 0) > 30 ? 'good' : 'bad'}">${r.performance.fps || 'N/A'}</span></p>
                <p><span class="label">Frame Time:</span> <span class="value">${r.performance.frameTime ? r.performance.frameTime + 'ms' : 'N/A'}</span></p>
              ` : ''}
              ${r.error ? `<p><span class="label">Error:</span> <span class="value bad">${r.error}</span></p>` : ''}
              <p><span class="label">Duration:</span> <span class="value">${r.duration}ms</span></p>

              ${r.gpu?.featureStatus?.length ? `
                <div class="gpu-features">
                  ${r.gpu.featureStatus.slice(0, 10).map(f => {
                    const isEnabled = f.toLowerCase().includes('hardware') || f.toLowerCase().includes('enabled');
                    const isDisabled = f.toLowerCase().includes('disabled') || f.toLowerCase().includes('unavailable');
                    const isSoftware = f.toLowerCase().includes('software');
                    const cls = isEnabled ? 'enabled' : isDisabled ? 'disabled' : isSoftware ? 'software' : '';
                    return `<div class="${cls}">${f}</div>`;
                  }).join('')}
                </div>
              ` : ''}

              <div class="screenshots">
                ${r.screenshots.gpu ? `<a href="/${r.screenshots.gpu}" target="_blank">GPU Info</a>` : ''}
                ${r.screenshots.webgl ? `<a href="/${r.screenshots.webgl}" target="_blank">WebGL Test</a>` : ''}
                ${r.screenshots.animation ? `<a href="/${r.screenshots.animation}" target="_blank">Animation</a>` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  </div>

  <script>
    // Auto-refresh if tests are running
    if (window.location.pathname === '/api/test') {
      // Streaming response, don't do anything
    }
  </script>
</body>
</html>
  `;
}

app.listen(PORT, () => {
  console.log(`
  ========================================
  Puppeteer GPU Tester
  ========================================
  Server running at: http://localhost:${PORT}

  Endpoints:
    GET /           - View HTML report
    GET /api/test   - Run all GPU tests
    GET /api/report - Get JSON report
    GET /api/system - Get system info
    GET /api/test/:config - Test single config

  Available configs: ${GPU_CONFIGS.map(c => c.name).join(', ')}
  ========================================
  `);
});
