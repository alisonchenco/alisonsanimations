import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import type { Project } from '../src/model';

async function savedProject(page: Page) {
  return page.evaluate(() => {
    const projects: Project[] = JSON.parse(localStorage.getItem('looplab-projects-v1') ?? '[]');
    const active = localStorage.getItem('looplab-active-v1');
    return projects.find(p => p.id === active)!;
  });
}

async function setRange(locator: Locator, value: number) {
  await locator.evaluate((element, next) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(element, String(next));
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

test('upload, compose, persist and export a frame-exact 1080p looping video', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Make your work move.' })).toBeVisible();
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await page.getByRole('button', { name: 'Restart animation' }).click();

  // Produce an original fixture with fine edges to verify uploaded pixels survive encoding.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 960; canvas.height = 600;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#142e30'; ctx.fillRect(0, 0, 960, 600);
    ctx.fillStyle = '#d6ed9c'; ctx.fillRect(40, 40, 880, 520);
    ctx.fillStyle = '#142e30'; ctx.font = 'bold 62px Arial'; ctx.fillText('YOUR PRODUCT', 80, 160);
    ctx.fillStyle = '#fff'; ctx.fillRect(80, 220, 500, 280);
    ctx.fillStyle = '#e6cfb9'; ctx.fillRect(610, 220, 270, 280);
    return canvas.toDataURL().split(',')[1];
  });
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace with your screenshot', exact: false }).click();
  await (await chooserPromise).setFiles({ name: 'Portfolio dashboard.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByLabel('Layer name')).toHaveValue('Portfolio dashboard');
  await page.getByLabel('Project name', { exact: true }).fill('My portfolio loop');
  await page.getByLabel('X position', { exact: true }).fill('55');
  await setRange(page.getByLabel('Rotation', { exact: true }), 0);
  await page.getByRole('button', { name: 'Orbit', exact: true }).click();
  await page.getByLabel('Motion cycles').selectOption('2');
  await page.getByLabel('Motion phase').selectOption('0.25');
  await page.getByLabel('Loop length').selectOption('2');
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible();
  await expect.poll(async () => (await savedProject(page)).name).toBe('My portfolio loop');
  const before = await savedProject(page);
  expect(before.layers.some(l => l.kind === 'image' && l.x === 0.55 && l.motion === 'orbit')).toBe(true);

  // Dragging has one undo checkpoint, not one checkpoint per pointer event.
  const canvas = page.getByLabel('Composition preview.', { exact: false });
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  const startX = bounds!.x + bounds!.width * 0.55;
  const startY = bounds!.y + bounds!.height * 0.5;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 25, startY + 12, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByLabel('X position', { exact: true })).not.toHaveValue('55');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByLabel('X position', { exact: true })).toHaveValue('55');

  // Create a text layer and retain it across browser reload.
  await page.getByRole('button', { name: 'Add layer', exact: true }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByLabel('Text content').fill('Made with intention.');
  await page.getByLabel('Y position', { exact: true }).fill('91');
  await setRange(page.getByLabel('Width', { exact: true }), 50);
  await setRange(page.getByLabel('Height', { exact: true }), 6);
  await page.getByLabel('Layer color', { exact: true }).fill('#142e30');
  await expect.poll(async () => (await savedProject(page)).layers.length).toBe(3);
  await page.reload();
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await expect(page.getByLabel('Project name', { exact: true })).toHaveValue('My portfolio loop');
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  expect((await savedProject(page)).layers.some(l => l.text === 'Made with intention.')).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);

  const boundary = await page.evaluate(async () => {
    const rendererPath = '/src/renderer.ts';
    const storagePath = '/src/storage.ts';
    const { renderProject }: typeof import('../src/renderer') = await import(rendererPath);
    const { decodeImage, readAsset }: typeof import('../src/storage') = await import(storagePath);
    const projects: Project[] = JSON.parse(localStorage.getItem('looplab-projects-v1')!);
    const project = projects.find(p => p.id === localStorage.getItem('looplab-active-v1'))!;
    const images = new Map<string, HTMLImageElement>();
    for (const l of project.layers) if (l.assetId) images.set(l.assetId, await decodeImage(await readAsset(l.assetId)));
    const canvas = document.createElement('canvas'); canvas.width = 1920; canvas.height = 1080;
    const ctx = canvas.getContext('2d')!;
    renderProject(ctx, project, 0, images);
    const first = canvas.toDataURL();
    renderProject(ctx, project, project.duration, images);
    return { pixelsIdentical: first === canvas.toDataURL(), reference: first.split(',')[1] };
  });
  expect(boundary.pixelsIdentical).toBe(true);
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  await page.getByLabel('Repeat cycles', { exact: true }).selectOption('2');
  await expect(page.getByRole('button', { name: 'Export looping video', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Export looping video', exact: true }).click();
  await expect(page.getByText('Your export is ready', { exact: true })).toBeVisible({ timeout: 150_000 });
  const video = page.getByLabel('Exported looping video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(1920);
  expect(await video.evaluate((v: HTMLVideoElement) => ({ width: v.videoWidth, height: v.videoHeight, duration: v.duration, loop: v.loop }))).toEqual({ width: 1920, height: 1080, duration: 4, loop: true });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download video', exact: true }).click();
  const download = await downloadPromise;
  const videoPath = testInfo.outputPath('portfolio-loop.webm');
  await download.saveAs(videoPath);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,nb_read_frames,r_frame_rate:format=duration', '-of', 'json', videoPath], { encoding: 'utf8' }));
  expect(probe.streams[0]).toMatchObject({ codec_name: 'vp9', width: 1920, height: 1080, nb_read_frames: '120', r_frame_rate: '30/1' });
  expect(Number(probe.format.duration)).toBeCloseTo(4, 3);

  const referencePath = testInfo.outputPath('reference.png');
  const firstFramePath = testInfo.outputPath('first-frame.png');
  const fidelityPath = testInfo.outputPath('fidelity.txt');
  await writeFile(referencePath, Buffer.from(boundary.reference, 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-i', videoPath, '-frames:v', '1', firstFramePath]);
  execFileSync('ffmpeg', ['-v', 'error', '-i', referencePath, '-i', firstFramePath, '-lavfi', `ssim=stats_file=${fidelityPath}`, '-f', 'null', '-']);
  const fidelity = Number((await readFile(fidelityPath, 'utf8')).match(/All:([0-9.]+)/)![1]);
  expect(fidelity).toBeGreaterThan(0.985);

  // Actual decoded pixels: the seam difference must be comparable to adjacent frame motion,
  // and a repeated loop must reproduce its first decoded frame with negligible codec drift.
  const rawPath = testInfo.outputPath('decoded.rgb');
  execFileSync('ffmpeg', ['-v', 'error', '-i', videoPath, '-vf', 'scale=192:108', '-pix_fmt', 'rgb24', '-f', 'rawvideo', rawPath]);
  const raw = await readFile(rawPath);
  const bytes = 192 * 108 * 3;
  const difference = (a: number, b: number) => {
    let sum = 0;
    for (let i = 0; i < bytes; i++) sum += Math.abs(raw[a * bytes + i] - raw[b * bytes + i]);
    return sum / bytes;
  };
  expect(difference(0, 60)).toBeLessThan(1);
  expect(difference(59, 60)).toBeLessThan(Math.max(1, difference(58, 59) * 2));
  await writeFile(testInfo.outputPath('export-verification.json'), JSON.stringify({ probe, endpointPixelsIdentical: boundary.pixelsIdentical, nativeResolutionSSIM: fidelity, repeatedFrameMeanDifference: difference(0, 60), seamMeanDifference: difference(59, 60), adjacentMeanDifference: difference(58, 59) }, null, 2));
  await page.getByRole('button', { name: 'Close export', exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath('uploaded-editor.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('freeform editing, layer ordering, scene preservation and PNG export', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New composition', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A blank canvas. Endless possibilities.' })).toBeVisible();
  await page.getByRole('button', { name: 'Add layer', exact: true }).click();
  await page.getByRole('button', { name: 'Shape', exact: true }).click();
  await page.getByRole('button', { name: 'Add layer', exact: true }).click();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.getByLabel('Text content').fill('A little movement.');
  await page.getByRole('button', { name: 'Duplicate layer', exact: true }).click();
  await expect(page.getByLabel('Layer name')).toHaveValue('Headline copy');
  await page.getByRole('button', { name: 'Send backward', exact: true }).click();
  await page.getByRole('button', { name: 'Delete layer', exact: true }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByLabel('Canvas aspect ratio').selectOption('1:1');
  await expect.poll(async () => (await savedProject(page)).ratio).toBe('1:1');
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  await page.getByRole('button', { name: 'Still image', exact: false }).click();
  await page.getByRole('button', { name: 'Export current frame', exact: true }).click();
  await expect(page.getByText('Your export is ready', { exact: true })).toBeVisible();
  const image = page.getByRole('img', { name: 'Exported composition' });
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1080);
  expect(await image.evaluate((i: HTMLImageElement) => i.naturalHeight)).toBe(1080);
  await page.getByRole('button', { name: 'Close export', exact: true }).click();
  await page.getByRole('button', { name: 'My projects', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Floating interface project', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open Floating interface project', exact: true }).click();
  await expect(page.getByLabel('Project name', { exact: true })).toHaveValue('Floating interface');
});

test('unsupported video encoding is explicit and PNG still works', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await page.getByRole('button', { name: 'Export', exact: false }).first().click();
  await expect(page.getByRole('button', { name: 'Export looping video', exact: true })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('Your browser cannot encode VP9');
  await page.getByRole('button', { name: 'Still image', exact: false }).click();
  await expect(page.getByRole('button', { name: 'Export current frame', exact: true })).toBeEnabled();
});

test('mobile editor fits without horizontal overflow and library opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Discover scenes', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Scene library', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Discover scenes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Use Pocket showcase scene', exact: true }).click();
  await expect(page.getByLabel('Project name', { exact: true })).toHaveValue('Pocket showcase');
  await page.getByLabel('Canvas aspect ratio').selectOption('9:16');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('thumbnail-led discovery filters, searches and opens an editable scene', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Discover scenes', exact: true })).toBeVisible();
  await expect(page.locator('.browse-card')).toHaveCount(6);
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(page.locator('.browse-card')).toHaveCount(2);
  await page.getByLabel('Search library', { exact: true }).fill('pocket');
  await expect(page.locator('.browse-card')).toHaveCount(1);
  await page.getByLabel('Search library', { exact: true }).fill('no such scene');
  await expect(page.getByRole('heading', { name: 'No matches just yet.', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.locator('.browse-card')).toHaveCount(6);
  await page.getByLabel('Sort library').selectOption('name');
  await expect(page.locator('.browse-card').first()).toHaveAccessibleName('Use A new perspective scene');
  await page.getByLabel('Sort library').selectOption('recommended');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('scene-library.png'), fullPage: true });
  await page.getByRole('button', { name: 'Use Floating interface scene', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Make your work move.' })).toBeVisible();
  await expect(page.getByLabel('Layer name')).toHaveValue('Product interface');
});
