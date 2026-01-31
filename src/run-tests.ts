#!/usr/bin/env ts-node
/**
 * Standalone test runner - run tests without starting the server
 * Usage: npx ts-node src/run-tests.ts
 */

import { runAllTests } from './tester';

async function main() {
  console.log('='.repeat(60));
  console.log('Puppeteer GPU Tester - Standalone Mode');
  console.log('='.repeat(60));
  console.log('');

  try {
    const report = await runAllTests();

    console.log('\n' + '='.repeat(60));
    console.log('FINAL RESULTS');
    console.log('='.repeat(60));

    // Print detailed results
    for (const result of report.results) {
      const status = result.success ? '✓' : '✗';
      const fps = result.performance?.fps ? `${result.performance.fps} FPS` : '';
      console.log(`\n${status} ${result.config}`);
      console.log(`  Description: ${result.description}`);
      console.log(`  WebGL 1: ${result.webgl?.webgl1 || 'N/A'}`);
      console.log(`  Renderer: ${result.webgl?.renderer || 'N/A'}`);
      if (fps) console.log(`  Performance: ${fps}`);
      if (result.error) console.log(`  Error: ${result.error}`);
    }

    console.log('\n' + '='.repeat(60));
    console.log('RECOMMENDATIONS');
    console.log('='.repeat(60));

    const working = report.results.filter(r => r.success);

    if (working.length === 0) {
      console.log('\n❌ No configurations worked!');
      console.log('\nPossible issues:');
      console.log('  1. Chrome/Chromium not installed correctly');
      console.log('  2. Missing GPU drivers or libraries');
      console.log('  3. GPU not passed through to Docker (--device=/dev/dri)');
      console.log('\nTry:');
      console.log('  - Install Google Chrome instead of Chromium');
      console.log('  - Run with GPU passthrough: --device=/dev/dri:/dev/dri');
      console.log('  - Check GPU drivers: ls -la /dev/dri/');
    } else {
      const hardwareAccelerated = working.filter(r =>
        r.webgl?.renderer &&
        !r.webgl.renderer.toLowerCase().includes('swiftshader') &&
        !r.webgl.renderer.toLowerCase().includes('llvmpipe')
      );

      if (hardwareAccelerated.length > 0) {
        console.log('\n✓ Hardware acceleration is working!');
        console.log('\nBest hardware-accelerated configs:');
        hardwareAccelerated
          .sort((a, b) => (b.performance?.fps || 0) - (a.performance?.fps || 0))
          .slice(0, 3)
          .forEach(r => {
            console.log(`  - ${r.config}: ${r.webgl?.renderer} (${r.performance?.fps || '?'} FPS)`);
          });
      } else {
        console.log('\n⚠ Only software rendering is working');
        console.log('\nWorking software configs:');
        working.forEach(r => {
          console.log(`  - ${r.config}: ${r.webgl?.renderer}`);
        });

        console.log('\nTo enable hardware acceleration:');
        console.log('  1. Ensure GPU is passed through: --device=/dev/dri:/dev/dri');
        console.log('  2. Use Google Chrome instead of Chromium');
        console.log('  3. Check if Mesa drivers are installed');
        console.log('  4. Try --use-gl=egl for headless hardware rendering');
      }

      // Recommended config
      console.log('\n' + '-'.repeat(40));
      console.log('RECOMMENDED CONFIGURATION:');
      console.log('-'.repeat(40));

      const best = hardwareAccelerated[0] || working[0];
      console.log(`\nUse config: ${best.config}`);
      console.log(`Renderer: ${best.webgl?.renderer}`);
      console.log(`FPS: ${best.performance?.fps || 'unknown'}`);
      console.log('\nPuppeteer launch args:');
      console.log('```');

      const { GPU_CONFIGS, COMMON_ARGS } = require('./configs');
      const configDef = GPU_CONFIGS.find((c: any) => c.name === best.config);
      const args = [...COMMON_ARGS, ...(configDef?.args || [])];

      console.log(`args: [`);
      args.forEach((arg: string) => console.log(`  '${arg}',`));
      console.log(`]`);
      console.log('```');
    }

    console.log('\n' + '='.repeat(60));
    console.log(`Reports saved to: ./reports/`);
    console.log('='.repeat(60));

  } catch (e: any) {
    console.error('Failed to run tests:', e.message);
    process.exit(1);
  }
}

main();
