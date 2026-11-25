import { dimensions, type Project } from './model';
import { renderProject, type ImageCache } from './renderer';

export interface ExportSettings {
  resolution: number;
  fps: number;
  loops: number;
}

export function encoderConfig(project: Project, settings: ExportSettings): VideoEncoderConfig {
  const size = dimensions(project.ratio, settings.resolution);
  return {
    codec: 'vp09.00.10.08', ...size,
    bitrate: Math.round(size.width * size.height * settings.fps * 0.2),
    framerate: settings.fps,
    latencyMode: 'quality',
  };
}

export async function checkVideoSupport(project: Project, settings: ExportSettings) {
  if (typeof window.VideoEncoder !== 'function' || typeof window.VideoFrame !== 'function') return false;
  return (await VideoEncoder.isConfigSupported(encoderConfig(project, settings))).supported === true;
}

export async function exportVideo(project: Project, images: ImageCache, settings: ExportSettings, onProgress: (progress: number) => void, signal: AbortSignal) {
  if (!await checkVideoSupport(project, settings)) {
    throw new Error('VP9 video export is not supported at these settings. Try a lower resolution or use current Chrome or Edge.');
  }
  const { BufferTarget, CanvasSource, Output, Quality, WebMOutputFormat } = await import('mediabunny');
  const config = encoderConfig(project, settings);
  const canvas = document.createElement('canvas');
  canvas.width = config.width;
  canvas.height = config.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create the export canvas.');
  const output = new Output({ target: new BufferTarget(), format: new WebMOutputFormat() });
  const source = new CanvasSource(canvas, {
    codec: 'vp9',
    fullCodecString: config.codec,
    quality: new Quality({ bitrate: config.bitrate! }),
    latencyMode: 'quality',
    keyFrameInterval: project.duration,
  });
  output.addVideoTrack(source, { frameRate: settings.fps });
  const abort = () => { throw new DOMException('Export cancelled', 'AbortError'); };
  try {
    await output.start();
    const framesPerLoop = Math.round(project.duration * settings.fps);
    const total = framesPerLoop * settings.loops;
    for (let frameIndex = 0; frameIndex < total; frameIndex++) {
      if (signal.aborted) abort();
      // Exclude the duplicate endpoint: the next frame after the last is the first frame.
      const time = (frameIndex % framesPerLoop) / settings.fps;
      renderProject(ctx, project, time, images);
      await source.add(frameIndex / settings.fps, 1 / settings.fps, { keyFrame: frameIndex % framesPerLoop === 0 });
      if (frameIndex % 3 === 0) {
        onProgress((frameIndex + 1) / total * 0.95);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    source.close();
    await output.finalize();
    if (signal.aborted) abort();
    onProgress(1);
    if (!output.target.buffer) throw new Error('The video encoder returned an empty file.');
    return new Blob([output.target.buffer], { type: 'video/webm' });
  } finally {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel();
  }
}

export async function exportStill(project: Project, images: ImageCache, resolution: number, time: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const size = dimensions(project.ratio, resolution);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create the export canvas.');
  renderProject(ctx, project, time, images);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The still image could not be exported.')), 'image/png'));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
