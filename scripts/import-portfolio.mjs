import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const repo = 'alisonchenco/portfolio';
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'public', 'portfolio');
const groups = {
  'work/facebook': 'Facebook',
  'work/pill': 'Pill reminder',
  'work/dining': 'Dining',
  'work/bd': 'BD',
  'work/cover': 'Covers',
  'work/design': 'Design',
  'img/me': 'About',
  'img/blocks': 'Portfolio',
  img: 'Branding',
};

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${url}`);
  return response.json();
}

const commit = await getJson(`https://api.github.com/repos/${repo}/commits/master`);
const tree = await getJson(`https://api.github.com/repos/${repo}/git/trees/${commit.sha}?recursive=1`);
if (tree.truncated) throw new Error('GitHub returned an incomplete asset list; no manifest was written.');
const sources = tree.tree.filter(entry => entry.type === 'blob' && /^(work|img)\//.test(entry.path) && /\.(png|jpe?g|gif|webp|avif)$/i.test(entry.path));
if (!sources.length) throw new Error('No portfolio image assets were found.');
await mkdir(path.join(output, 'thumbnails'), { recursive: true });
await mkdir(path.join(output, 'stills'), { recursive: true });
const assets = [];
let next = 0;
const run = promisify(execFile);

async function worker() {
  while (next < sources.length) {
    const entry = sources[next++];
    const segments = entry.path.split('/');
    if (segments.some(segment => !segment || segment === '..' || segment === '.') || path.isAbsolute(entry.path)) {
      throw new Error(`Unsafe asset path: ${entry.path}`);
    }
    const encodedPath = segments.map(encodeURIComponent).join('/');
    const sourceUrl = `https://raw.githubusercontent.com/${repo}/${commit.sha}/${encodedPath}`;
    const originalPath = path.join(output, 'originals', ...segments);
    const blobHash = data => createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
    let data;
    try { data = await readFile(originalPath); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!data || blobHash(data) !== entry.sha) {
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error(`Could not download ${entry.path}: HTTP ${response.status}`);
      data = Buffer.from(await response.arrayBuffer());
      if (blobHash(data) !== entry.sha) throw new Error(`The downloaded bytes for ${entry.path} do not match GitHub.`);
      await mkdir(path.dirname(originalPath), { recursive: true });
      await writeFile(originalPath, data);
    }
    const id = createHash('sha256').update(entry.path).digest('hex').slice(0, 16);
    const metadata = await sharp(data).metadata();
    const width = metadata.autoOrient?.width ?? metadata.width;
    const height = metadata.pageHeight ?? metadata.autoOrient?.height ?? metadata.height;
    if (!width || !height) throw new Error(`Could not read the dimensions of ${entry.path}`);
    let input = data;
    const converted = metadata.format === 'heif' && metadata.compression === 'hevc';
    if (converted) {
      if (process.platform !== 'darwin') throw new Error(`${entry.path} is an HEIC image despite its extension. This import requires macOS sips to convert it.`);
      const convertedPath = path.join(output, 'stills', `${id}.png`);
      await run('sips', ['-s', 'format', 'png', originalPath, '--out', convertedPath]);
      input = await readFile(convertedPath);
      console.log(`Converted HEIC ${entry.path} to PNG.`);
    }
    await sharp(input).rotate().resize({ width: 640, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toFile(path.join(output, 'thumbnails', `${id}.webp`));
    const format = converted ? 'heic' : path.extname(entry.path).slice(1).toLowerCase();
    const still = format === 'gif' || width * height > 40_000_000;
    let src = converted ? `/portfolio/stills/${id}.png` : `/portfolio/originals/${encodedPath}`;
    if (still) {
      await sharp(input).rotate().resize({ width: 6144, height: 6144, fit: 'inside', withoutEnlargement: true })
        .png().toFile(path.join(output, 'stills', `${id}.png`));
      src = `/portfolio/stills/${id}.png`;
    }
    const folder = segments.slice(0, -1).join('/');
    const basename = path.basename(entry.path, path.extname(entry.path));
    const name = basename.replace(/[-_]/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
    assets.push({
      id, name, project: groups[folder] ?? folder, sourcePath: entry.path, sourceUrl,
      src, original: `/portfolio/originals/${encodedPath}`,
      thumbnail: `/portfolio/thumbnails/${id}.webp`,
      format, width, height, bytes: data.length, still, converted, animated: format === 'gif',
    });
    console.log(`Imported ${entry.path}`);
  }
}

// Limit simultaneous image decoding to keep memory usage bounded for large screenshots.
await Promise.all([worker(), worker()]);
const projectOrder = new Map(['Facebook', 'Pill reminder', 'Dining', 'BD', 'Portfolio', 'Covers', 'Design', 'Branding', 'About'].map((name, index) => [name, index]));
assets.sort((a, b) => (projectOrder.get(a.project) ?? projectOrder.size) - (projectOrder.get(b.project) ?? projectOrder.size) || a.project.localeCompare(b.project) || a.name.localeCompare(b.name, undefined, { numeric: true }) || a.sourcePath.localeCompare(b.sourcePath));
await writeFile(path.join(root, 'src', 'portfolio-assets.json'), JSON.stringify({
  repository: repo, commit: commit.sha, importedAt: new Date().toISOString(), assets,
}, null, 2) + '\n');
console.log(`Imported all ${assets.length} portfolio images. Font files and resume PDFs are not image assets.`);
