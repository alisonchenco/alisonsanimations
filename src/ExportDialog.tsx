import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Check, CircleAlert, Film, Image, LoaderCircle, Repeat2, X } from 'lucide-react';
import { checkVideoSupport, download, exportStill, exportVideo, type ExportSettings } from './export';
import { dimensions, type Project } from './model';
import type { ImageCache } from './renderer';

interface Props {
  project: Project;
  images: ImageCache;
  time: number;
  onClose: () => void;
}

export function ExportDialog({ project, images, time, onClose }: Props) {
  const [format, setFormat] = useState<'video' | 'png'>('video');
  const [settings, setSettings] = useState<ExportSettings>({ resolution: 1080, fps: 30, loops: 1 });
  const [supported, setSupported] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string; filename: string; format: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const size = dimensions(project.ratio, settings.resolution);
  const exporting = progress !== null;

  useEffect(() => {
    dialog.current?.showModal();
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    let cancelled = false;
    setSupported(null);
    checkVideoSupport(project, settings).then(value => { if (!cancelled) setSupported(value); })
      .catch(error => { if (!cancelled) { setSupported(false); setError(error instanceof Error ? error.message : 'Could not check video support.'); } });
    return () => { cancelled = true; };
  }, [project, settings]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  async function start() {
    controller.current = new AbortController();
    setError('');
    setResult(null);
    setProgress(0);
    try {
      const blob = format === 'video'
        ? await exportVideo(project, images, settings, setProgress, controller.current.signal)
        : await exportStill(project, images, settings.resolution, time);
      if (controller.current.signal.aborted) return;
      const name = project.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'composition';
      setResult({ blob, url: URL.createObjectURL(blob), filename: `${name}-${size.width}x${size.height}.${format === 'video' ? 'webm' : 'png'}`, format });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setError(error instanceof Error ? error.message : 'Export failed. Try reducing the resolution.');
      }
    } finally {
      setProgress(null);
    }
  }

  return <dialog className="export-dialog" ref={dialog} onCancel={event => { event.preventDefault(); controller.current?.abort(); onClose(); }}>
    <div className="dialog-heading">
      <div><span className="eyebrow">THE FINISHING TOUCH</span><h2>Ready for the spotlight.</h2></div>
      <button className="icon-button" onClick={() => { controller.current?.abort(); onClose(); }} aria-label="Close export"><X size={20} /></button>
    </div>
    <p className="dialog-description">Your design, in motion. Take it wherever your work lives.</p>
    {result ? <div className="export-result">
      <div className="success-label"><Check size={16} /> Your export is ready</div>
      {result.format === 'video' ? <video src={result.url} controls autoPlay muted loop playsInline aria-label="Exported looping video" /> : <img src={result.url} alt="Exported composition" />}
      <div className="result-details">{result.filename}<span>{(result.blob.size / 1024 / 1024).toFixed(1)} MB</span></div>
      <button className="primary-button full-width" onClick={() => download(result.blob, result.filename)}><ArrowDownToLine size={16} /> Download {result.format === 'video' ? 'video' : 'image'}</button>
      <button className="text-button full-width" onClick={() => setResult(null)}>Back to export settings</button>
    </div> : <>
      <div className="format-options">
        <button className={format === 'video' ? 'format-option active' : 'format-option'} disabled={exporting} onClick={() => setFormat('video')}><Film size={21} /><strong>Looping video</strong><span>WebM · VP9</span>{format === 'video' && <Check size={14} />}</button>
        <button className={format === 'png' ? 'format-option active' : 'format-option'} disabled={exporting} onClick={() => setFormat('png')}><Image size={21} /><strong>Still image</strong><span>PNG · current frame</span>{format === 'png' && <Check size={14} />}</button>
      </div>
      <fieldset disabled={exporting} className="export-settings">
        <label>Resolution<select aria-label="Export resolution" value={settings.resolution} onChange={e => setSettings({ ...settings, resolution: Number(e.target.value) })}>
          <option value={720}>720p · draft</option><option value={1080}>1080p · portfolio</option><option value={2160}>2160p · ultra HD</option>
        </select></label>
        {format === 'video' && <div className="two-fields">
          <label>Frame rate<select aria-label="Frame rate" value={settings.fps} onChange={e => setSettings({ ...settings, fps: Number(e.target.value) })}><option value={30}>30 fps</option><option value={60}>60 fps</option></select></label>
          <label>Repeat cycles<select aria-label="Repeat cycles" value={settings.loops} onChange={e => setSettings({ ...settings, loops: Number(e.target.value) })}><option value={1}>1 loop</option><option value={2}>2 loops</option><option value={3}>3 loops</option></select></label>
        </div>}
      </fieldset>
      <div className="export-summary"><span>{size.width} × {size.height}</span><span>{format === 'video' ? `${project.duration * settings.loops}s · ${settings.fps} fps` : 'Lossless PNG'}</span><span><Repeat2 size={13} /> Seamless motion</span></div>
      <div className="export-note"><CircleAlert size={16} /><p>Video exports use VP9 WebM in supported Chrome / Edge browsers. No MP4 or audio in this version. Set the video to loop on your portfolio; repeat cycles are baked into the file. Large exports can take time and memory.</p></div>
      {format === 'video' && supported === false && <p className="inline-error" role="alert">Your browser cannot encode VP9 at these settings. Try a lower resolution, current Chrome / Edge, or export a PNG.</p>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {exporting ? <div className="progress-section">
        <div><span><LoaderCircle size={15} className="spin" /> Rendering your frames</span><strong>{Math.round((progress ?? 0) * 100)}%</strong></div>
        <progress max={1} value={progress ?? 0} aria-label="Export progress" />
        <button className="text-button full-width" onClick={() => controller.current?.abort()}>Cancel export</button>
      </div> : <button className="primary-button full-width" onClick={start} disabled={format === 'video' && supported !== true}><ArrowDownToLine size={16} /> {format === 'video' ? 'Export looping video' : 'Export current frame'}</button>}
    </>}
    <div className="private-note">Made on your device. Your work stays yours.</div>
  </dialog>;
}
