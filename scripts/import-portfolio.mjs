import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const local = process.argv.includes('--local');
const repo = local ? 'alisonchenco/alisonchenco' : 'alisonchenco/portfolio';
const root = path.resolve(import.meta.dirname, '..');
const output = local ? path.join(root, '.local', 'portfolio') : path.join(root, 'public', 'portfolio');
const prefix = local ? '/local-portfolio' : '/portfolio';
const run = promisify(execFile);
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

async function getJson(route) {
  if (local) {
    const { stdout } = await run('gh', ['api', route], { maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(stdout);
  }
  const response = await fetch(`https://api.github.com/${route}`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${route}`);
  return response.json();
}

const repository = await getJson(`repos/${repo}`);
if (repository.private && !local) throw new Error('Private media must use the local importer, not the public asset directory.');
const commit = await getJson(`repos/${repo}/commits/${repository.default_branch}`);
const tree = await getJson(`repos/${repo}/git/trees/${commit.sha}?recursive=1`);
if (tree.truncated) throw new Error('GitHub returned an incomplete asset list; no manifest was written.');
const sources = tree.tree.filter(entry => entry.type === 'blob' && (local || /^(work|img)\//.test(entry.path)) && (local ? /\.(png|jpe?g|gif|webp|avif|svg|mp4|mov|webm|m4v)$/i : /\.(png|jpe?g|gif|webp|avif)$/i).test(entry.path));
if (!sources.length) throw new Error('No portfolio media assets were found.');
await mkdir(path.join(output, 'thumbnails'), { recursive: true });
await mkdir(path.join(output, 'stills'), { recursive: true });
const assets = [];
let next = 0;
const cached = new Map();
const pending = new Map();
const blobHash = data => createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');

async function originalBytes(entry, originalPath, sourceUrl) {
  let data;
  try { data = await readFile(originalPath); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (data && blobHash(data) === entry.sha) {
    cached.set(entry.sha, originalPath);
    return data;
  }
  const existing = cached.get(entry.sha);
  if (existing) data = await readFile(existing);
  else {
    let request = pending.get(entry.sha);
    if (!request) {
      request = (async () => {
        if (local) {
          const { stdout } = await run('gh', ['api', `repos/${repo}/git/blobs/${entry.sha}`, '-H', 'Accept: application/vnd.github.raw+json'], { encoding: 'buffer', maxBuffer: 128 * 1024 * 1024 });
          return stdout;
        }
        const response = await fetch(sourceUrl);
        if (!response.ok) throw new Error(`Could not download ${entry.path}: HTTP ${response.status}`);
        return Buffer.from(await response.arrayBuffer());
      })();
      pending.set(entry.sha, request);
    }
    data = await request;
  }
  if (blobHash(data) !== entry.sha) throw new Error(`The downloaded bytes for ${entry.path} do not match GitHub.`);
  await mkdir(path.dirname(originalPath), { recursive: true });
  await writeFile(originalPath, data);
  cached.set(entry.sha, originalPath);
  pending.delete(entry.sha);
  return data;
}

async function worker() {
  while (next < sources.length) {
    const entry = sources[next++];
    const segments = entry.path.split('/');
    if (segments.some(segment => !segment || segment === '..' || segment === '.') || path.isAbsolute(entry.path)) {
      throw new Error(`Unsafe asset path: ${entry.path}`);
    }
    const encodedPath = segments.map(encodeURIComponent).join('/');
    const sourceUrl = local ? `https://github.com/${repo}/blob/${commit.sha}/${encodedPath}` : `https://raw.githubusercontent.com/${repo}/${commit.sha}/${encodedPath}`;
    const originalPath = path.join(output, 'originals', ...segments);
    const data = await originalBytes(entry, originalPath, sourceUrl);
    const id = createHash('sha256').update(local ? `${repo}\0${entry.path}` : entry.path).digest('hex').slice(0, 16);
    const video = /\.(mp4|mov|webm|m4v)$/i.test(entry.path);
    let input = data;
    let duration;
    if (video) {
      const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', originalPath]);
      duration = Number(JSON.parse(stdout).format.duration);
      if (!Number.isFinite(duration) || duration <= 0) throw new Error(`Could not read the duration of ${entry.path}`);
      const poster = path.join(output, 'stills', `${id}.png`);
      await run('ffmpeg', ['-v', 'error', '-ss', String(Math.min(1, duration / 2)), '-i', originalPath, '-frames:v', '1', '-update', '1', '-y', poster]);
      input = await readFile(poster);
    }
    const metadata = await sharp(input).metadata();
    const width = metadata.autoOrient?.width ?? metadata.width;
    const height = metadata.pageHeight ?? metadata.autoOrient?.height ?? metadata.height;
    if (!width || !height) throw new Error(`Could not read the dimensions of ${entry.path}`);
    const heic = metadata.format === 'heif' && metadata.compression === 'hevc';
    const converted = heic || metadata.format === 'svg';
    if (heic) {
      if (process.platform !== 'darwin') throw new Error(`${entry.path} is an HEIC image despite its extension. This import requires macOS sips to convert it.`);
      const convertedPath = path.join(output, 'stills', `${id}.png`);
      await run('sips', ['-s', 'format', 'png', originalPath, '--out', convertedPath]);
      input = await readFile(convertedPath);
      console.log(`Converted HEIC ${entry.path} to PNG.`);
    }
    await sharp(input).rotate().resize({ width: 640, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toFile(path.join(output, 'thumbnails', `${id}.webp`));
    const format = heic ? 'heic' : path.extname(entry.path).slice(1).toLowerCase();
    const still = video || format === 'gif' || width * height > 40_000_000;
    let src = `${prefix}/originals/${encodedPath}`;
    if (still || converted) {
      await sharp(input).rotate().resize({ width: 6144, height: 6144, fit: 'inside', withoutEnlargement: true })
        .png().toFile(path.join(output, 'stills', `${id}.png`));
      src = `${prefix}/stills/${id}.png`;
    }
    const folder = segments.slice(0, -1).join('/');
    const basename = path.basename(entry.path, path.extname(entry.path));
    const name = basename.replace(/[-_]/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
    assets.push({
      id, name, project: local ? folder.replace(/^projects\//, '').replace(/[-_]/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase()) || 'General' : groups[folder] ?? folder, sourcePath: entry.path, sourceUrl,
      src, original: `${prefix}/originals/${encodedPath}`,
      thumbnail: `${prefix}/thumbnails/${id}.webp`,
      format, width, height, bytes: data.length, still, converted, animated: video || format === 'gif',
      ...(video ? { duration } : {}),
    });
    console.log(`Imported ${entry.path}`);
  }
}

// Limit simultaneous image decoding to keep memory usage bounded for large screenshots.
await Promise.all([worker(), worker()]);
const projectOrder = new Map(['Facebook', 'Pill reminder', 'Dining', 'BD', 'Portfolio', 'Covers', 'Design', 'Branding', 'About'].map((name, index) => [name, index]));
const rank = asset => local ? (/^projects\/(?!about\/|archived\/)/.test(asset.sourcePath) ? 0 : asset.sourcePath.startsWith('ai-lab/') ? 1 : 2) : projectOrder.get(asset.project) ?? projectOrder.size;
assets.sort((a, b) => rank(a) - rank(b) || a.project.localeCompare(b.project) || a.name.localeCompare(b.name, undefined, { numeric: true }) || a.sourcePath.localeCompare(b.sourcePath));
await writeFile(local ? path.join(output, 'catalog.json') : path.join(root, 'src', 'portfolio-assets.json'), JSON.stringify({
  repository: repo, private: repository.private, commit: commit.sha, importedAt: new Date().toISOString(), assets,
}, null, 2) + '\n');
console.log(`Imported all ${assets.length} media assets from ${repo}${local ? ' into ignored local storage; not included in Git or production bundles' : ''}. Video and GIF assets use still frames in the editor.`);
