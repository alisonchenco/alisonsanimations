import { expect, test } from '@playwright/test';
import manifest from '../src/portfolio-assets.json' with { type: 'json' };

test('all portfolio assets decode and an imported screenshot can be animated and exported', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(manifest.repository);
  await expect(page.getByRole('heading', { name: 'Portfolio assets', exact: true })).toBeVisible();
  await expect(page.locator('.asset-card')).toHaveCount(manifest.assets.length);
  await page.locator('.asset-artwork img').evaluateAll(async elements => {
    const images = elements as HTMLImageElement[];
    images.forEach(image => { image.loading = 'eager'; });
    await Promise.all(images.map(image => image.decode()));
  });
  const decoded = await page.evaluate(async sources => {
    const failed: string[] = [];
    for (const asset of sources) {
      try {
        const response = await fetch(asset.src);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const image = await createImageBitmap(await response.blob());
        if (!image.width || !image.height) throw new Error('Empty image');
        image.close();
      } catch (error) { failed.push(`${asset.sourcePath}: ${String(error)}`); }
    }
    return { count: sources.length, failed };
  }, manifest.assets);
  expect(decoded.failed).toEqual([]);
  expect(decoded.count).toBe(manifest.assets.length);

  await page.getByLabel('Asset project', { exact: true }).selectOption('Facebook');
  await expect(page.locator('.asset-card')).toHaveCount(manifest.assets.filter(asset => asset.project === 'Facebook').length);
  await page.getByLabel('Search library', { exact: true }).fill('fb-save');
  await expect(page.locator('.asset-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use Fb Save asset from Facebook', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Editor', exact: true })).toBeVisible();
  await expect(page.getByLabel('Layer name')).toHaveValue('Fb Save');
  await page.getByRole('button', { name: 'Breathe', exact: true }).click();
  await page.getByLabel('Loop length').selectOption('2');
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue('Fb Save');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  await page.getByLabel('Export resolution').selectOption('720');
  await expect(page.getByRole('button', { name: 'Export looping video', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Export looping video', exact: true }).click();
  await expect(page.getByText('Your export is ready', { exact: true })).toBeVisible({ timeout: 150_000 });
  const video = page.getByLabel('Exported looping video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(1280);
  expect(await video.evaluate((v: HTMLVideoElement) => ({ width: v.videoWidth, height: v.videoHeight, duration: v.duration }))).toEqual({ width: 1280, height: 720, duration: 2 });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download video', exact: true }).click();
  await (await downloadPromise).saveAs(testInfo.outputPath('portfolio-asset-loop.webm'));
  expect(errors).toEqual([]);
});

test('GIF stills, HEIC conversion and asset failures are explicit', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(manifest.repository);
  await page.getByLabel('Search library', { exact: true }).fill('saving.gif');
  await expect(page.locator('.asset-card')).toHaveCount(1);
  await expect(page.getByText('GIF · still frame', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Use Saving asset from Facebook', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue('Saving');
  await page.getByRole('button', { name: 'Choose portfolio asset', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(manifest.repository);
  await page.getByLabel('Search library', { exact: true }).fill('work/design/google.png');
  await expect(page.getByText('HEIC → PNG', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Use Google asset from Design', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue('Google');
  await page.getByRole('button', { name: 'Choose portfolio asset', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(manifest.repository);
  await page.getByLabel('Search library', { exact: true }).fill('redesign1');
  const asset = manifest.assets.find(asset => asset.sourcePath === 'work/facebook/redesign1.png')!;
  await page.route(`**${asset.src}`, route => route.fulfill({ status: 404, body: 'Missing image' }));
  await page.getByRole('button', { name: 'Use Redesign1 asset from Facebook', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not load "Redesign1". HTTP 404.');
});

test('portfolio assets remain usable on mobile without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Assets', exact: true }).click();
  await page.getByLabel('Asset source').selectOption(manifest.repository);
  await expect(page.getByRole('heading', { name: 'Portfolio assets', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('Search assets on mobile').fill('redesign1');
  await expect(page.locator('.asset-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use Redesign1 asset from Facebook', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Editor', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
