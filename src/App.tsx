import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, Copy,
  Eye, EyeOff, ImagePlus, Layers3, LayoutGrid, LoaderCircle,
  Maximize2, MousePointer2, Pause, Play, Plus, Redo2, Repeat2, Search, Settings2,
  Shapes, SlidersHorizontal, Sparkles, Trash2, Type, Undo2, Upload, X,
} from 'lucide-react';
import { CanvasPreview } from './CanvasPreview';
import { AssetLibrary, type PortfolioAsset } from './AssetLibrary';
import { BrowseLibrary } from './BrowseLibrary';
import { ExportDialog } from './ExportDialog';
import { blankProject, makeLayer, motions, projectFromScene, scenes, type Layer, type Motion, type Project, type Ratio } from './model';
import { decodeImage, loadImages, loadProjects, saveAsset, saveProjects } from './storage';
import type { ImageCache } from './renderer';

type Tab = 'scenes' | 'projects' | 'assets';
const emptyImages: ImageCache = new Map();
const sceneProjects = scenes.map(scene => ({ ...projectFromScene(scene), id: scene.id }));
const backgrounds = ['#e2e5d5', '#dedcf0', '#f0dccd', '#dce7e8', '#eee9e2', '#243b31'];

function errorMessage(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function RangeField({ label, value, min, max, step = 1, suffix = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (value: number) => void }) {
  return <label className="range-field"><span>{label}<output>{Math.round(value * 100) / 100}{suffix}</output></span><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} /></label>;
}

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState('');
  const [ready, setReady] = useState(false);
  const [storageSafe, setStorageSafe] = useState(true);
  const [tab, setTab] = useState<Tab>('scenes');
  const [view, setView] = useState<'library' | 'editor'>('library');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [imageVersion, setImageVersion] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [saveState, setSaveState] = useState('Saved locally');
  const [error, setError] = useState('');
  const [showExport, setShowExport] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const images = useRef<ImageCache>(new Map());
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceId = useRef<string | null>(null);
  const project = projects.find(p => p.id === active) ?? projects[0];
  const projectRef = useRef(project);
  projectRef.current = project;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const stateRef = useRef({ projects, active, storageSafe });
  stateRef.current = { projects, active, storageSafe };
  const layer = project?.layers.find(l => l.id === selected);
  const helpDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      let saved: ReturnType<typeof loadProjects>;
      try { saved = loadProjects(); }
      catch (error) {
        if (!cancelled) { setError(errorMessage(error)); setStorageSafe(false); setReady(true); }
        return;
      }
      const initial = saved.projects.length ? saved.projects : [projectFromScene(scenes[0])];
      try { await loadImages(initial, images.current); }
      catch (error) { if (!cancelled) { setError(errorMessage(error)); setPlaying(false); } }
      if (cancelled) return;
      const current = initial.find(p => p.id === saved.active) ?? initial[0];
      setProjects(initial);
      setActive(current.id);
      setSelected(current.layers.find(l => l.kind === 'product' || l.kind === 'image')?.id ?? null);
      setImageVersion(v => v + 1);
      setReady(true);
    }
    void init();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready || !project || !storageSafe) return;
    setSaveState('Saving…');
    const timer = setTimeout(() => {
      try { saveProjects(projects, active); setSaveState('Saved locally'); }
      catch (error) { setSaveState('Not saved'); setError(`Your latest changes are not saved. ${errorMessage(error)}`); }
    }, 350);
    return () => clearTimeout(timer);
  }, [projects, active, ready, project, storageSafe]);

  useEffect(() => {
    const save = () => {
      const state = stateRef.current;
      if (state.storageSafe && state.projects.length) {
        try { saveProjects(state.projects, state.active); }
        catch (error) { setSaveState('Not saved'); setError(errorMessage(error)); }
      }
    };
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, []);

  useEffect(() => {
    if (!playing || !project || showExport || view !== 'editor') return;
    let raf = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.min((now - previous) / 1000, 0.1);
      previous = now;
      setTime(t => (t + delta) % project.duration);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, project?.duration, !!project, showExport, view]);

  useEffect(() => { if (showHelp) helpDialog.current?.showModal(); }, [showHelp]);
  useEffect(() => { if (confirmDelete) deleteDialog.current?.showModal(); }, [confirmDelete]);

  const reportRenderError = useCallback((message: string) => { setError(message); setPlaying(false); }, []);
  const pause = useCallback(() => setPlaying(false), []);

  function edit(next: Project, record = true) {
    const current = projectRef.current;
    if (!current) return;
    if (record) { setPast(p => [...p.slice(-49), current]); setFuture([]); }
    projectRef.current = next;
    setProjects(all => all.map(p => p.id === next.id ? next : p));
  }

  function patchProject(patch: Partial<Project>) {
    const current = projectRef.current;
    if (current) edit({ ...current, ...patch });
  }

  const patchLayer = useCallback((patch: Partial<Layer>, record = true) => {
    const current = projectRef.current;
    if (!current) return;
    edit({ ...current, layers: current.layers.map(l => l.id === selectedRef.current ? { ...l, ...patch } : l) }, record);
  }, []);

  function openProject(next: Project, add = false) {
    if (add) setProjects(all => [...all, next]);
    setActive(next.id);
    projectRef.current = next;
    setSelected(next.layers.find(l => l.kind === 'product' || l.kind === 'image')?.id ?? next.layers[0]?.id ?? null);
    setPast([]); setFuture([]); setTime(0); setPlaying(true); setShowAdd(false);
    setView('editor');
  }

  function addLayer(kind: Layer['kind']) {
    if (!project) return;
    if (project.layers.length >= 40) { setError('A composition can contain up to 40 layers. Remove a layer before adding another.'); return; }
    const next = makeLayer(kind, kind === 'text' ? { width: 0.5, height: 0.15, motion: 'none', shadow: false } : kind === 'shape' ? { width: 0.18, height: 0.32, color: '#c5ceaf', radius: 200, shadow: false } : {});
    edit({ ...project, layers: [...project.layers, next] });
    setSelected(next.id);
    setShowAdd(false);
  }

  function chooseUpload(id: string | null = null) {
    replaceId.current = id;
    fileInput.current?.click();
  }

  async function placeImage(blob: Blob, name: string, targetId: string | null) {
    const targetProject = projectRef.current;
    if (!targetProject) throw new Error('Open a composition before adding an image.');
    const image = await decodeImage(blob);
    if (image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error('This image is too large. Use an image with fewer than 40 million pixels.');
    const id = crypto.randomUUID();
    await saveAsset(id, blob);
    const current = projectRef.current;
    if (!current || current.id !== targetProject.id) throw new Error('The composition changed while loading. Select the image again.');
    const old = current.layers.find(l => l.id === targetId);
    if (!old && current.layers.length >= 40) throw new Error('A composition can contain up to 40 layers.');
    images.current.set(id, image);
    const canvasAspect = current.ratio === '16:9' ? 16 / 9 : current.ratio === '9:16' ? 9 / 16 : 1;
    const aspect = image.naturalWidth / image.naturalHeight;
    const width = Math.max(0.02, Math.min(0.72, 0.78 * aspect / canvasAspect));
    const height = Math.max(0.02, Math.min(2, width * canvasAspect / aspect));
    const next = makeLayer('image', { ...old, id: old?.id ?? crypto.randomUUID(), kind: 'image', name: name.slice(0, 50), assetId: id, ...(old ? {} : { width, height }) });
    edit({ ...current, layers: old ? current.layers.map(l => l.id === old.id ? next : l) : [...current.layers, next] });
    setSelected(next.id);
    setImageVersion(v => v + 1);
  }

  async function upload(file: File | undefined) {
    if (!file || !project) return;
    setUploading(true); setError(''); setShowAdd(false);
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG, or WebP image.');
      if (file.size > 20 * 1024 * 1024) throw new Error('Images must be smaller than 20 MB.');
      await placeImage(file, file.name.replace(/\.[^.]+$/, ''), replaceId.current);
    } catch (error) { setError(errorMessage(error)); }
    finally { setUploading(false); replaceId.current = null; if (fileInput.current) fileInput.current.value = ''; }
  }

  async function usePortfolioAsset(asset: PortfolioAsset) {
    const targetProjectId = projectRef.current?.id;
    const targetId = layer?.kind === 'product' || layer?.kind === 'image' ? layer.id : null;
    setUploading(true);
    setError('');
    try {
      const response = await fetch(asset.src);
      if (!response.ok) throw new Error(`Could not load "${asset.name}". HTTP ${response.status}.`);
      const blob = await response.blob();
      if (projectRef.current?.id !== targetProjectId) throw new Error('The composition changed while loading. Select the asset again.');
      await placeImage(blob, asset.name, targetId);
      setTab('scenes');
      setView('editor');
      setSearch('');
      setPlaying(true);
    } catch (error) { setError(errorMessage(error)); }
    finally { setUploading(false); }
  }

  function undo() {
    if (!past.length || !project) return;
    const previous = past[past.length - 1];
    setFuture(f => [...f, project]);
    setPast(p => p.slice(0, -1));
    edit(previous, false);
    if (!previous.layers.some(l => l.id === selected)) setSelected(null);
  }

  function redo() {
    if (!future.length || !project) return;
    const next = future[future.length - 1];
    setPast(p => [...p, project]);
    setFuture(f => f.slice(0, -1));
    edit(next, false);
  }

  function duplicateLayer() {
    if (!layer || !project) return;
    if (project.layers.length >= 40) { setError('A composition can contain up to 40 layers.'); return; }
    const next = { ...layer, id: crypto.randomUUID(), name: `${layer.name} copy`, x: Math.min(1.5, layer.x + 0.035), y: Math.min(1.5, layer.y + 0.035) };
    edit({ ...project, layers: [...project.layers, next] }); setSelected(next.id);
  }

  function removeLayer() {
    if (!project) return;
    edit({ ...project, layers: project.layers.filter(l => l.id !== selected) }); setSelected(null);
  }

  function moveLayer(direction: number) {
    if (!project || !layer) return;
    const index = project.layers.findIndex(l => l.id === layer.id);
    const target = index + direction;
    if (target < 0 || target >= project.layers.length) return;
    const next = [...project.layers];
    [next[index], next[target]] = [next[target], next[index]];
    edit({ ...project, layers: next });
  }

  const visibleScenes = useMemo(() => scenes.filter(scene => (category === 'All' || scene.category === category) && `${scene.name} ${scene.category}`.toLowerCase().includes(search.toLowerCase())), [category, search]);

  if (!ready) return <div className="loading-screen"><LoaderCircle className="spin" size={30} /><p>Loading…</p></div>;
  if (!project) return <div className="loading-screen"><h1>Your saved work needs attention.</h1><p role="alert">{error}</p><p>Your existing local data has not been changed. Clear only this site's project data in your browser to start fresh, or restore a valid local backup.</p></div>;

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => { setView('library'); setTab('scenes'); }} aria-label="Looplab home"><span className="brand-symbol"><Repeat2 size={23} strokeWidth={2.5} /></span>looplab</button>
      <nav className="header-nav" aria-label="Workspace navigation"><button className={view === 'library' && tab === 'scenes' ? 'active' : ''} aria-label="Scene library" onClick={() => { setView('library'); setTab('scenes'); setSearch(''); }}>Discover</button><button className={view === 'library' && tab === 'assets' ? 'active' : ''} onClick={() => { setView('library'); setTab('assets'); setSearch(''); }}>Assets</button><button className={view === 'library' && tab === 'projects' ? 'active' : ''} aria-label="My projects" onClick={() => { setView('library'); setTab('projects'); setSearch(''); }}>My projects</button></nav>
      {view === 'editor' ? <div className="project-heading"><span className="breadcrumb">Editor <span>/</span></span><input aria-label="Project name" value={project.name} maxLength={70} onChange={e => patchProject({ name: e.target.value })} /><ChevronDown size={13} /></div>
        : <label className="header-search"><Search size={17} /><input aria-label="Search library" placeholder={tab === 'scenes' ? 'Search scenes…' : tab === 'assets' ? 'Search assets…' : 'Search projects…'} value={search} onChange={e => setSearch(e.target.value)} />{search ? <button className="icon-button" aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button> : <span>⌕</span>}</label>}
      <div className="topbar-actions"><span className={`save-status ${saveState === 'Not saved' ? 'unsaved' : ''}`}>{saveState === 'Saving…' ? <LoaderCircle size={13} className="spin" /> : <Check size={13} />}{saveState}</span><button className="icon-button help-button" aria-label="Help and keyboard tips" onClick={() => setShowHelp(true)}><CircleHelp size={18} /></button>{view === 'editor' ? <button className="primary-button export-button" onClick={() => { setShowExport(true); setPlaying(false); }}><ArrowDownToLine size={16} /> Export <span>↗</span></button> : <button className="primary-button open-editor-button" onClick={() => setView('editor')}>Open editor <ArrowRight size={15} /></button>}</div>
    </header>
    {view === 'library' ? <>{error && <div className="browse-error error-banner" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}{tab === 'assets' ? <AssetLibrary search={search} onSearch={setSearch} onUse={asset => void usePortfolioAsset(asset)} onBlank={() => openProject(blankProject(), true)} busy={uploading} /> : <BrowseLibrary tab={tab} projects={projects} active={active} search={search} onSearch={setSearch} category={category} onCategory={setCategory} images={images.current} imageVersion={imageVersion} onScene={scene => openProject(projectFromScene(scene), true)} onProject={p => openProject(p)} onBlank={() => openProject(blankProject(), true)} />}</> : <div className="workspace">
      <aside className="library-panel">
        <div className="library-heading"><h2>{tab === 'scenes' ? 'Scene library' : 'Your projects'}</h2></div>
        <label className="search-field"><Search size={15} /><input aria-label={tab === 'scenes' ? 'Search scenes' : 'Search projects'} placeholder={tab === 'scenes' ? 'Search scenes…' : 'Search projects…'} value={search} onChange={e => setSearch(e.target.value)} /></label>
        {tab === 'scenes' && <div className="category-tabs" aria-label="Scene categories">{['All', 'Interface', 'Mobile', 'Editorial'].map(item => <button key={item} onClick={() => setCategory(item)} className={category === item ? 'active' : ''}>{item}</button>)}</div>}
        <div className="library-list">
          {tab === 'scenes' ? visibleScenes.map(scene => <button className={`scene-card ${project.sceneId === scene.id ? 'selected' : ''}`} key={scene.id} onClick={() => openProject(projectFromScene(scene), true)}>
            <div className="scene-thumbnail"><CanvasPreview project={sceneProjects.find(p => p.id === scene.id)!} time={0.8} images={emptyImages} thumbnail />{project.sceneId === scene.id && <span className="scene-check"><Check size={12} /></span>}</div>
            <div className="scene-card-title"><strong>{scene.name}</strong><ArrowRight size={14} /></div><span className="scene-meta">{scene.category}</span>
          </button>) : projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).map(p => <button className={`scene-card ${p.id === active ? 'selected' : ''}`} key={p.id} onClick={() => openProject(p)}>
            <div className="scene-thumbnail"><CanvasPreview project={p} time={0} images={images.current} imageVersion={imageVersion} thumbnail />{p.id === active && <span className="scene-check"><Check size={12} /></span>}</div>
            <div className="scene-card-title"><strong>{p.name || 'Untitled composition'}</strong><ArrowRight size={14} /></div><span className="scene-meta">{p.layers.length} layers<span>·</span>{p.duration}s loop</span>
          </button>)}
          {tab === 'scenes' && !visibleScenes.length && <p className="empty-search">No scenes found. Try another search or category.</p>}
          {tab === 'projects' && !projects.some(p => p.name.toLowerCase().includes(search.toLowerCase())) && <p className="empty-search">No projects match this search.</p>}
        </div>
        <button className="blank-composition" onClick={() => openProject(blankProject(), true)}><span><Plus size={19} /></span><strong>Blank composition</strong><ArrowRight size={14} /></button>
      </aside>
      <main className="studio">
        <div className="studio-intro"><div><button className="back-to-library" onClick={() => { setView('library'); setTab('scenes'); }}><ArrowLeft size={13} /> Back to library</button><h1>Editor</h1></div></div>
        {error && <div className="error-banner" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}
        <section className="editor-card" aria-label="Animation editor">
          <div className="canvas-toolbar"><div className="canvas-title"><MousePointer2 size={15} /><strong>Canvas</strong><span className="toolbar-divider" /><span>{project.sceneId === 'freeform' ? 'Freeform composition' : scenes.find(s => s.id === project.sceneId)?.name}</span></div><div className="canvas-tools"><button className="icon-button" onClick={undo} disabled={!past.length} aria-label="Undo"><Undo2 size={16} /></button><button className="icon-button" onClick={redo} disabled={!future.length} aria-label="Redo"><Redo2 size={16} /></button><span className="toolbar-divider" /><label className="ratio-select"><Maximize2 size={13} /><select aria-label="Canvas aspect ratio" value={project.ratio} onChange={e => patchProject({ ratio: e.target.value as Ratio })}><option>16:9</option><option>1:1</option><option>9:16</option></select></label><span className="fit-label">Fit</span></div></div>
          <div className="canvas-well">
            <div className={`canvas-frame ratio-${project.ratio.replace(':', '-')}`}><CanvasPreview project={project} time={time} images={images.current} imageVersion={imageVersion} selected={selected} onSelect={setSelected} onChange={patchLayer} onPause={pause} onError={reportRenderError} /></div>
            {!project.layers.length && <div className="empty-canvas"><Shapes size={30} /><h3>Add a layer</h3><button className="primary-button" onClick={() => chooseUpload()}><Upload size={15} /> Add screenshot</button></div>}
          </div>
          <div className="playback-bar"><div className="playback-left"><button className="play-button" aria-label={playing ? 'Pause animation' : 'Play animation'} onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}</button><span className="timecode">{time.toFixed(1).padStart(4, '0')}<span>/</span>{project.duration.toFixed(1)}s</span><span className="loop-pill"><Repeat2 size={12} /> Loop</span></div><div className="playback-right"><button className="text-button" onClick={() => { setPlaying(false); setTime(0); }} aria-label="Restart animation">↺ <span>Restart</span></button></div></div>
          <div className="timeline">
            <div className="timeline-ruler"><span aria-hidden="true" /><div>{Array.from({ length: 7 }, (_, i) => <span key={i}>{(project.duration * i / 6).toFixed(i === 0 || i === 6 ? 0 : 1)}s</span>)}</div></div>
            <div className="timeline-tracks">
              {[...project.layers].reverse().map((l, i) => <button key={l.id} className={`timeline-row ${selected === l.id ? 'active' : ''} ${!l.visible ? 'hidden-layer' : ''}`} onClick={() => setSelected(l.id)}><span className="track-name">{l.kind === 'text' ? <Type size={12} /> : l.kind === 'shape' ? <Shapes size={12} /> : <ImagePlus size={12} />}<span>{l.name}</span></span><span className={`track-block track-color-${i % 3}`}><span>{motions.find(m => m.value === l.motion)?.label}</span><Repeat2 size={12} /></span></button>)}
              {!project.layers.length && <div className="empty-tracks">No layers</div>}
              <div className="playhead-track" style={{ left: `calc(126px + (100% - 138px) * ${time / project.duration})` }}><span /></div>
            </div>
            <input className="timeline-scrubber" type="range" min={0} max={project.duration} step={0.01} value={time} aria-label="Scrub animation" onChange={e => { setPlaying(false); setTime(Number(e.target.value)); }} />
          </div>
          <div className="timeline-footer"><label>Loop length<select aria-label="Loop length" value={project.duration} onChange={e => { setTime(0); patchProject({ duration: Number(e.target.value) }); }}>{[2, 4, 6, 8, 10, 12, 20].map(n => <option value={n} key={n}>{n}s</option>)}</select></label></div>
        </section>
      </main>
      <aside className="inspector">
        <div className="inspector-heading"><SlidersHorizontal size={16} /><h2>Properties</h2></div>
        <section className="inspector-section layer-section">
          <div className="section-heading"><h3><Layers3 size={13} /> Layers <span>{project.layers.length}</span></h3><div className="add-layer-wrap"><button className="icon-button" aria-label="Add layer" onClick={() => setShowAdd(!showAdd)}><Plus size={17} /></button>{showAdd && <div className="add-menu"><button onClick={() => chooseUpload()}><ImagePlus size={15} /> Upload image</button><button onClick={() => addLayer('product')}><LayoutGrid size={15} /> Sample interface</button><button onClick={() => addLayer('text')}><Type size={15} /> Text</button><button onClick={() => addLayer('shape')}><Shapes size={15} /> Shape</button></div>}</div></div>
          <div className="layer-list">{[...project.layers].reverse().map(l => <div className={`layer-item ${selected === l.id ? 'selected' : ''}`} key={l.id}><button className="layer-select" onClick={() => setSelected(l.id)}>{l.kind === 'shape' ? <span className="shape-swatch" style={{ background: l.color }} /> : l.kind === 'text' ? <Type size={15} /> : <ImagePlus size={15} />}<span>{l.name}</span></button><button className="icon-button" aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => edit({ ...project, layers: project.layers.map(item => item.id === l.id ? { ...item, visible: !item.visible } : item) })}>{l.visible ? <Eye size={13} /> : <EyeOff size={13} />}</button></div>)}</div>
          <button className="upload-button" onClick={() => chooseUpload(layer?.kind === 'product' || layer?.kind === 'image' ? layer.id : null)} disabled={uploading}>{uploading ? <LoaderCircle size={15} className="spin" /> : <Upload size={15} />}{layer?.kind === 'product' || layer?.kind === 'image' ? 'Replace with your screenshot' : 'Upload your screenshot'}<span>↗</span></button>
          <button className="choose-asset-button" disabled={uploading} onClick={() => { setTab('assets'); setView('library'); setSearch(''); }}><ImagePlus size={14} /> Choose portfolio asset</button>
          <p className="upload-hint">PNG, JPG, WebP · up to 20 MB</p>
        </section>
        {layer ? <>
          <section className="inspector-section">
            <div className="section-heading"><h3><Settings2 size={13} /> Transform</h3><div className="layer-actions"><button className="icon-button" aria-label="Duplicate layer" onClick={duplicateLayer}><Copy size={13} /></button><button className="icon-button" aria-label="Delete layer" onClick={removeLayer}><Trash2 size={13} /></button></div></div>
            <label className="inspector-field">Layer name<input aria-label="Layer name" value={layer.name} maxLength={50} onChange={e => patchLayer({ name: e.target.value })} /></label>
            {layer.kind === 'text' && <label className="inspector-field">Your words<textarea aria-label="Text content" value={layer.text} maxLength={300} onChange={e => patchLayer({ text: e.target.value })} rows={3} /></label>}
            <div className="two-fields compact-fields"><label>X position<input type="number" aria-label="X position" min={-50} max={150} step={1} value={Math.round(layer.x * 100)} onChange={e => { if (e.target.value !== '') patchLayer({ x: Math.max(-0.5, Math.min(1.5, Number(e.target.value) / 100)) }); }} /><span>%</span></label><label>Y position<input type="number" aria-label="Y position" min={-50} max={150} step={1} value={Math.round(layer.y * 100)} onChange={e => { if (e.target.value !== '') patchLayer({ y: Math.max(-0.5, Math.min(1.5, Number(e.target.value) / 100)) }); }} /><span>%</span></label></div>
            <RangeField label="Width" value={Math.round(layer.width * 100)} min={2} max={150} suffix="%" onChange={v => {
              const width = v / 100;
              const height = layer.kind === 'image' || layer.kind === 'product' ? Math.max(0.02, Math.min(2, layer.height * width / layer.width)) : layer.height;
              patchLayer({ width, height });
            }} />
            <RangeField label="Height" value={Math.round(layer.height * 100)} min={2} max={150} suffix="%" onChange={v => patchLayer({ height: v / 100 })} />
            <RangeField label="Rotation" value={layer.rotation} min={-180} max={180} suffix="°" onChange={v => patchLayer({ rotation: v })} />
            <div className="transform-extras"><label>Corner radius<input type="number" aria-label="Corner radius" value={layer.radius} min={0} max={400} onChange={e => { if (e.target.value !== '') patchLayer({ radius: Math.max(0, Math.min(400, Number(e.target.value))) }); }} /></label><label className="switch-label"><input type="checkbox" checked={layer.shadow} onChange={e => patchLayer({ shadow: e.target.checked })} /><span>Soft shadow</span></label></div>
            {(layer.kind === 'shape' || layer.kind === 'text') && <label className="color-field">Layer color<input type="color" aria-label="Layer color" value={layer.color} onChange={e => patchLayer({ color: e.target.value })} /><span>{layer.color.toUpperCase()}</span></label>}
            <RangeField label="Opacity" value={Math.round(layer.opacity * 100)} min={0} max={100} suffix="%" onChange={v => patchLayer({ opacity: v / 100 })} />
            <div className="layer-order"><button className="text-button" onClick={() => moveLayer(-1)} disabled={project.layers[0]?.id === layer.id}><ArrowLeft size={12} /> Send backward</button><button className="text-button" onClick={() => moveLayer(1)} disabled={project.layers.at(-1)?.id === layer.id}>Bring forward <ArrowRight size={12} /></button></div>
          </section>
          <section className="inspector-section motion-section"><div className="section-heading"><h3><Sparkles size={13} /> Motion</h3></div>
            <div className="motion-options">{motions.map(m => <button key={m.value} aria-label={m.label} title={m.description} className={layer.motion === m.value ? 'active' : ''} onClick={() => patchLayer({ motion: m.value as Motion })}>{m.value === 'none' ? '—' : m.value === 'float' ? '↕' : m.value === 'orbit' ? '◌' : m.value === 'breathe' ? '↗' : '〰'}<span>{m.label}</span></button>)}</div>
            {layer.motion !== 'none' && <><RangeField label="Intensity" value={Math.round(layer.amount * 1000)} min={0} max={150} suffix="" onChange={v => patchLayer({ amount: v / 1000 })} /><div className="two-fields"><label>Cycles<select aria-label="Motion cycles" value={layer.cycles} onChange={e => patchLayer({ cycles: Number(e.target.value) })}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} per loop</option>)}</select></label><label>Phase<select aria-label="Motion phase" value={layer.phase} onChange={e => patchLayer({ phase: Number(e.target.value) })}><option value={0}>0°</option><option value={0.25}>90°</option><option value={0.5}>180°</option><option value={0.75}>270°</option></select></label></div></>}
          </section>
        </> : <div className="selection-hint"><MousePointer2 size={21} /><p>Select a layer to edit.</p></div>}
        <section className="inspector-section background-section"><div className="section-heading"><h3>Background</h3><button className="text-button" onClick={() => setSelected(null)}>Canvas</button></div><div className="background-swatches">{backgrounds.map(color => <button key={color} className={project.background === color ? 'active' : ''} style={{ background: color }} aria-label={`Background ${color}`} onClick={() => patchProject({ background: color })}>{project.background === color && <Check size={13} />}</button>)}<label className="custom-swatch" title="Custom background color"><Plus size={15} /><input type="color" aria-label="Custom background color" value={project.background} onChange={e => patchProject({ background: e.target.value })} /></label></div><label className="switch-label"><input type="checkbox" checked={project.glow} onChange={e => patchProject({ glow: e.target.checked })} /><span>Soft ambient light</span></label></section>
        {tab === 'projects' && projects.length > 1 && <button className="delete-project text-button" onClick={() => setConfirmDelete(true)}><Trash2 size={13} /> Delete this project</button>}
      </aside>
    </div>}
    <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload product screenshot" onChange={e => void upload(e.target.files?.[0])} />
    {showExport && <ExportDialog project={project} images={images.current} time={time} onClose={() => setShowExport(false)} />}
    {showHelp && <dialog ref={helpDialog} className="help-dialog" onCancel={() => setShowHelp(false)}><div className="dialog-heading"><h2>How to use Looplab</h2><button className="icon-button" aria-label="Close help" onClick={() => setShowHelp(false)}><X size={20} /></button></div><ol><li>Choose a scene or a blank composition. Previous compositions are saved in Projects.</li><li>Choose a portfolio asset or upload a screenshot. Add text and shapes with +.</li><li>Select a layer, then drag or use arrow keys to position it. Hold Shift for larger steps. Adjust appearance and motion in Properties.</li><li>Preview your loop and export a WebM video or PNG frame.</li></ol><div className="help-callout"><strong>Local storage</strong><p>Projects and images are saved in this browser. Clearing site data removes them; private browsing may not keep them. Downloads are portable exports, not editable project backups.</p></div><p>Video export requires WebCodecs VP9 support in current Chrome or Edge. MP4, audio, and custom keyframes are not supported.</p><button className="primary-button" onClick={() => setShowHelp(false)}>Done</button></dialog>}
    {confirmDelete && <dialog ref={deleteDialog} className="confirm-dialog" onCancel={() => setConfirmDelete(false)}><h2>Delete “{project.name}”?</h2><p>This removes the saved composition from this browser. It cannot be undone. Your downloaded videos are not affected.</p><div className="confirm-actions"><button className="secondary-button" onClick={() => setConfirmDelete(false)}>Keep project</button><button className="danger-button" onClick={() => { const remaining = projects.filter(p => p.id !== project.id); setProjects(remaining); openProject(remaining[0]); setConfirmDelete(false); }}>Delete project</button></div></dialog>}
  </div>;
}
