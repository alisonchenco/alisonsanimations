import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import type { PortfolioAsset } from '../src/AssetLibrary';
import publicCatalog from '../src/portfolio-assets.json' with { type: 'json' };

const localCatalog: { repository: string; assets: PortfolioAsset[] } | null = existsSync('.local/portfolio/catalog.json')
  ? JSON.parse(readFileSync('.local/portfolio/catalog.json', 'utf8')) : null;

test('private media is additive, decodes, preserves compositions and exports without entering the build', async ({ page }, testInfo) => {
  test.skip(!localCatalog, 'Run npm run import:local to verify your private media.');
  if (!localCatalog) return;
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  await expect(page.getByLabel('Asset source').locator('option', { hasText: localCatalog.repository })).toHaveCount(1);
  await expect(page.locator('.asset-card')).toHaveCount(publicCatalog.assets.length + localCatalog.assets.length);
  await page.getByLabel('Asset source').selectOption(publicCatalog.repository);
  await page.getByRole('button', { name: 'Use Fb Save asset from Facebook', exact: true }).click();
  await page.getByLabel('Project name').fill('Preserved composition');
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible();
  const original = await page.evaluate(() => JSON.parse(localStorage.getItem('looplab-projects-v1')!)[0]);
  await page.getByRole('button', { name: 'Choose portfolio asset', exact: true }).click();
  await page.getByRole('button', { name: 'New composition', exact: true }).click();
  await page.getByRole('button', { name: 'Choose portfolio asset', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(localCatalog.repository);
  await expect(page.locator('.asset-card')).toHaveCount(localCatalog.assets.length);
  await page.locator('.asset-artwork img').evaluateAll(async elements => {
    const images = elements as HTMLImageElement[];
    images.forEach(image => { image.loading = 'eager'; });
    await Promise.all(images.map(image => image.decode()));
  });
  const failed = await page.evaluate(async assets => {
    const failed: string[] = [];
    for (const asset of assets) {
      try {
        const response = await fetch(asset.src);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const image = await createImageBitmap(await response.blob());
        if (!image.width || !image.height) throw new Error('Empty image');
        image.close();
      } catch (error) { failed.push(`${asset.sourcePath}: ${String(error)}`); }
    }
    return failed;
  }, localCatalog.assets);
  expect(failed).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const movie = localCatalog.assets.find(asset => asset.format === 'mp4')!;
  await expect(page.locator(`[data-asset-id="${movie.id}"]`)).toContainText('MP4 · still frame');
  await page.locator(`[data-asset-id="${movie.id}"] .asset-artwork`).click();
  await expect(page.getByLabel('Layer name')).toHaveValue(movie.name);
  await page.getByRole('button', { name: 'Breathe', exact: true }).click();
  await page.getByLabel('Loop length').selectOption('2');
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue(movie.name);
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem('looplab-projects-v1')!).find((project: { id: string }) => project.id === id), original.id)).toEqual(original);
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  await page.getByLabel('Export resolution').selectOption('720');
  await page.getByRole('button', { name: 'Export looping video', exact: true }).click();
  await expect(page.getByText('Your export is ready', { exact: true })).toBeVisible({ timeout: 150_000 });
  await expect.poll(() => page.getByLabel('Exported looping video').evaluate((video: HTMLVideoElement) => video.videoWidth)).toBe(1280);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download video', exact: true }).click();
  await (await download).saveAs(testInfo.outputPath('private-still-loop.webm'));
  expect(errors).toEqual([]);

  expect(existsSync('dist/local-portfolio')).toBe(false);
  const scripts = readdirSync('dist/assets').filter(name => name.endsWith('.js')).map(name => readFileSync(`dist/assets/${name}`, 'utf8')).join('\n');
  expect(localCatalog.assets.some(asset => scripts.includes(asset.id))).toBe(false);
});

test('a failed local catalog is explicit and existing assets stay usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/local-portfolio/catalog.json', route => route.fulfill({ status: 500, body: 'Unavailable' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not load local assets. HTTP 500.');
  await page.getByLabel('Asset source').selectOption(publicCatalog.repository);
  await expect(page.locator('.asset-card')).toHaveCount(publicCatalog.assets.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('Search assets on mobile').fill('redesign1');
  await page.getByRole('button', { name: 'Use Redesign1 asset from Facebook', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue('Redesign1');
});
