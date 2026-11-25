import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, Copy,
  Eye, EyeOff, Film, FolderOpen, ImagePlus, Layers3, LayoutGrid, LoaderCircle,
  Maximize2, MousePointer2, Pause, Play, Plus, Redo2, Repeat2, Search, Settings2,
  Shapes, SlidersHorizontal, Sparkles, Trash2, Type, Undo2, Upload, X,
} from 'lucide-react';
import { CanvasPreview } from './CanvasPreview';
import { BrowseLibrary } from './BrowseLibrary';
import { ExportDialog } from './ExportDialog';
import { blankProject, makeLayer, motions, projectFromScene, scenes, type Layer, type Motion, type Project, type Ratio } from './model';
import { decodeImage, loadImages, loadProjects, saveAsset, saveProjects } from './storage';
import type { ImageCache } from './renderer';

type Tab = 'scenes' | 'projects';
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
  const [libraryOpen, setLibraryOpen] = useState(false);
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
    setPast([]); setFuture([]); setTime(0); setPlaying(true); setShowAdd(false); setLibraryOpen(false);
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

  async function upload(file: File | undefined) {
    if (!file || !project) return;
    setUploading(true); setError(''); setShowAdd(false);
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG, or WebP image.');
      if (file.size > 20 * 1024 * 1024) throw new Error('Images must be smaller than 20 MB.');
      const image = await decodeImage(file);
      if (image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error('This image is too large. Use an image with fewer than 40 million pixels.');
      const id = crypto.randomUUID();
      await saveAsset(id, file);
      images.current.set(id, image);
      const current = projectRef.current;
      if (!current) return;
      const old = current.layers.find(l => l.id === replaceId.current);
      if (!old && current.layers.length >= 40) throw new Error('A composition can contain up to 40 layers.');
      const canvasAspect = current.ratio === '16:9' ? 16 / 9 : current.ratio === '9:16' ? 9 / 16 : 1;
      const aspect = image.naturalWidth / image.naturalHeight;
      const width = Math.min(0.72, 0.78 * aspect / canvasAspect);
      const height = Math.max(0.02, width * canvasAspect / aspect);
      const next = makeLayer('image', { ...old, id: old?.id ?? crypto.randomUUID(), kind: 'image', name: file.name.replace(/\.[^.]+$/, '').slice(0, 50), assetId: id, ...(old ? {} : { width, height }) });
      edit({ ...current, layers: old ? current.layers.map(l => l.id === old.id ? next : l) : [...current.layers, next] });
      setSelected(next.id);
      setImageVersion(v => v + 1);
    } catch (error) { setError(errorMessage(error)); }
    finally { setUploading(false); replaceId.current = null; if (fileInput.current) fileInput.current.value = ''; }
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

  if (!ready) return <div className="loading-screen"><LoaderCircle className="spin" size={30} /><p>Making room for your next great idea.</p></div>;
  if (!project) return <div className="loading-screen"><h1>Your saved work needs attention.</h1><p role="alert">{error}</p><p>Your existing local data has not been changed. Clear only this site's project data in your browser to start fresh, or restore a valid local backup.</p></div>;

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => { setView('library'); setTab('scenes'); }} aria-label="Looplab home"><span className="brand-symbol"><Repeat2 size={23} strokeWidth={2.5} /></span>looplab<span className="beta">BETA</span></button>
      <nav className="header-nav" aria-label="Workspace navigation"><button className={view === 'library' && tab === 'scenes' ? 'active' : ''} aria-label="Scene library" onClick={() => { setView('library'); setTab('scenes'); setSearch(''); }}>Discover</button><button className={view === 'library' && tab === 'projects' ? 'active' : ''} aria-label="My projects" onClick={() => { setView('library'); setTab('projects'); setSearch(''); }}>My projects</button></nav>
      {view === 'editor' ? <div className="project-heading"><span className="breadcrumb">Editor <span>/</span></span><input aria-label="Project name" value={project.name} maxLength={70} onChange={e => patchProject({ name: e.target.value })} /><ChevronDown size={13} /></div>
        : <label className="header-search"><Search size={17} /><input aria-label="Search library" placeholder={tab === 'scenes' ? 'Search scenes, styles, and ideas…' : 'Search your projects…'} value={search} onChange={e => setSearch(e.target.value)} />{search ? <button className="icon-button" aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button> : <span>⌕</span>}</label>}
      <div className="topbar-actions"><span className={`save-status ${saveState === 'Not saved' ? 'unsaved' : ''}`}>{saveState === 'Saving…' ? <LoaderCircle size={13} className="spin" /> : <Check size={13} />}{saveState}</span><button className="icon-button help-button" aria-label="Help and keyboard tips" onClick={() => setShowHelp(true)}><CircleHelp size={18} /></button>{view === 'editor' ? <button className="primary-button export-button" onClick={() => { setShowExport(true); setPlaying(false); }}><ArrowDownToLine size={16} /> Export <span>↗</span></button> : <button className="primary-button open-editor-button" onClick={() => setView('editor')}>Open editor <ArrowRight size={15} /></button>}</div>
    </header>
    {view === 'library' ? <><BrowseLibrary tab={tab} projects={projects} active={active} search={search} onSearch={setSearch} category={category} onCategory={setCategory} images={images.current} imageVersion={imageVersion} onScene={scene => openProject(projectFromScene(scene), true)} onProject={p => openProject(p)} onBlank={() => openProject(blankProject(), true)} />{error && <div className="browse-error error-banner" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}</> : <div className="workspace">
      <nav className="nav-rail" aria-label="Workspace navigation">
        <div className="rail-top"><button className={tab === 'scenes' ? 'rail-button active' : 'rail-button'} onClick={() => { setTab('scenes'); setLibraryOpen(true); }} aria-label="Scene library"><LayoutGrid size={21} /><span>Library</span></button><button className={tab === 'projects' ? 'rail-button active' : 'rail-button'} onClick={() => { setTab('projects'); setLibraryOpen(true); }} aria-label="My projects"><FolderOpen size={21} /><span>Projects</span></button><button className="rail-button" onClick={() => chooseUpload()} aria-label="Upload an image"><ImagePlus size={21} /><span>Upload</span></button></div>
        <div className="rail-bottom"><span className="rail-line" /><button className="rail-button" onClick={() => setShowHelp(true)} aria-label="About Looplab"><Sparkles size={20} /><span>Made for you</span></button><div className="avatar" aria-label="Local workspace">L</div></div>
      </nav>
      <aside className={`library-panel ${libraryOpen ? 'mobile-open' : ''}`}>
        <div className="library-heading"><div><h2>{tab === 'scenes' ? 'Scene library' : 'Your projects'}</h2><p>{tab === 'scenes' ? 'A starting point. Make it yours.' : 'Your ideas, saved on this device.'}</p></div><button className="icon-button mobile-close" aria-label="Close library" onClick={() => setLibraryOpen(false)}><X size={16} /></button></div>
        <label className="search-field"><Search size={15} /><input aria-label={tab === 'scenes' ? 'Search scenes' : 'Search projects'} placeholder={tab === 'scenes' ? 'Find your next scene…' : 'Find a project…'} value={search} onChange={e => setSearch(e.target.value)} /><span>⌕</span></label>
        {tab === 'scenes' && <div className="category-tabs" aria-label="Scene categories">{['All', 'Interface', 'Mobile', 'Editorial'].map(item => <button key={item} onClick={() => setCategory(item)} className={category === item ? 'active' : ''}>{item}</button>)}</div>}
        <div className="library-list">
          <div className="section-kicker"><span>{tab === 'scenes' ? 'THE COLLECTION' : 'SAVED COMPOSITIONS'}</span><span>{tab === 'scenes' ? visibleScenes.length : projects.length}</span></div>
          {tab === 'scenes' ? visibleScenes.map(scene => <button className={`scene-card ${project.sceneId === scene.id ? 'selected' : ''}`} key={scene.id} onClick={() => openProject(projectFromScene(scene), true)}>
            <div className="scene-thumbnail"><CanvasPreview project={sceneProjects.find(p => p.id === scene.id)!} time={0.8} images={emptyImages} thumbnail /><span className="scene-tag">{scene.tag}</span>{project.sceneId === scene.id && <span className="scene-check"><Check size={12} /></span>}</div>
            <div className="scene-card-title"><strong>{scene.name}</strong><ArrowRight size={14} /></div><span className="scene-meta">{scene.category}<span>·</span>Seamless loop</span>
          </button>) : projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).map(p => <button className={`scene-card ${p.id === active ? 'selected' : ''}`} key={p.id} onClick={() => openProject(p)}>
            <div className="scene-thumbnail"><CanvasPreview project={p} time={0} images={images.current} imageVersion={imageVersion} thumbnail />{p.id === active && <span className="scene-check"><Check size={12} /></span>}</div>
            <div className="scene-card-title"><strong>{p.name || 'Untitled composition'}</strong><ArrowRight size={14} /></div><span className="scene-meta">{p.layers.length} layers<span>·</span>{p.duration}s loop</span>
          </button>)}
          {tab === 'scenes' && !visibleScenes.length && <p className="empty-search">No scenes found. Try another search or category.</p>}
          {tab === 'projects' && !projects.some(p => p.name.toLowerCase().includes(search.toLowerCase())) && <p className="empty-search">No projects match this search.</p>}
        </div>
        <button className="blank-composition" onClick={() => openProject(blankProject(), true)}><span><Plus size={19} /></span><div><strong>Start from a blank canvas</strong><p>A little freedom to experiment.</p></div><ArrowRight size={14} /></button>
        <div className="library-footer"><span className="green-dot" /> Local-first. No uploads to a server.</div>
      </aside>
      <main className="studio">
        <div className="studio-intro"><div><button className="back-to-library" onClick={() => { setView('library'); setTab('scenes'); }}><ArrowLeft size={13} /> Back to library</button><h1>Make your work <em>move.</em></h1><p>A little motion. A lasting impression.</p></div><div className="intro-stamp"><Sparkles size={15} /><span>Designed to<br /><strong>show your design.</strong></span></div></div>
        {error && <div className="error-banner" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15} /></button></div>}
        <section className="editor-card" aria-label="Animation editor">
          <div className="canvas-toolbar"><div className="canvas-title"><MousePointer2 size={15} /><strong>Canvas</strong><span className="toolbar-divider" /><span>{project.sceneId === 'freeform' ? 'Freeform composition' : scenes.find(s => s.id === project.sceneId)?.name}</span></div><div className="canvas-tools"><button className="icon-button" onClick={undo} disabled={!past.length} aria-label="Undo"><Undo2 size={16} /></button><button className="icon-button" onClick={redo} disabled={!future.length} aria-label="Redo"><Redo2 size={16} /></button><span className="toolbar-divider" /><label className="ratio-select"><Maximize2 size={13} /><select aria-label="Canvas aspect ratio" value={project.ratio} onChange={e => patchProject({ ratio: e.target.value as Ratio })}><option>16:9</option><option>1:1</option><option>9:16</option></select></label><span className="fit-label">Fit</span></div></div>
          <div className="canvas-well">
            <div className={`canvas-frame ratio-${project.ratio.replace(':', '-')}`}><CanvasPreview project={project} time={time} images={images.current} imageVersion={imageVersion} selected={selected} onSelect={setSelected} onChange={patchLayer} onPause={pause} onError={reportRenderError} /></div>
            {!project.layers.length && <div className="empty-canvas"><Shapes size={30} /><h3>A blank canvas. Endless possibilities.</h3><p>Add a screenshot, a headline, or a shape to begin.</p><button className="primary-button" onClick={() => chooseUpload()}><Upload size={15} /> Add your screenshot</button></div>}
            <div className="canvas-bottom-note"><span><MousePointer2 size={11} /> Click to select · drag to compose</span><span><Repeat2 size={12} /> Loop-ready</span></div>
          </div>
          <div className="playback-bar"><div className="playback-left"><button className="play-button" aria-label={playing ? 'Pause animation' : 'Play animation'} onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}</button><span className="timecode">{time.toFixed(1).padStart(4, '0')}<span>/</span>{project.duration.toFixed(1)}s</span><span className="loop-pill"><Repeat2 size={12} /> Loop</span></div><div className="playback-right"><span className="fps-label">LIVE PREVIEW</span><button className="text-button" onClick={() => { setPlaying(false); setTime(0); }} aria-label="Restart animation">↺ <span>Restart</span></button></div></div>
          <div className="timeline">
            <div className="timeline-ruler"><span>LAYERS</span><div>{Array.from({ length: 7 }, (_, i) => <span key={i}>{(project.duration * i / 6).toFixed(i === 0 || i === 6 ? 0 : 1)}s</span>)}</div></div>
            <div className="timeline-tracks">
              {[...project.layers].reverse().map((l, i) => <button key={l.id} className={`timeline-row ${selected === l.id ? 'active' : ''} ${!l.visible ? 'hidden-layer' : ''}`} onClick={() => setSelected(l.id)}><span className="track-name">{l.kind === 'text' ? <Type size={12} /> : l.kind === 'shape' ? <Shapes size={12} /> : <ImagePlus size={12} />}<span>{l.name}</span></span><span className={`track-block track-color-${i % 3}`}><span>{motions.find(m => m.value === l.motion)?.label}</span><Repeat2 size={12} /></span></button>)}
              {!project.layers.length && <div className="empty-tracks">Your layers will appear here.</div>}
              <div className="playhead-track" style={{ left: `calc(126px + (100% - 138px) * ${time / project.duration})` }}><span /></div>
            </div>
            <input className="timeline-scrubber" type="range" min={0} max={project.duration} step={0.01} value={time} aria-label="Scrub animation" onChange={e => { setPlaying(false); setTime(Number(e.target.value)); }} />
          </div>
          <div className="timeline-footer"><span><Repeat2 size={12} /> Every motion comes back to where it started.</span><label>Loop length<select aria-label="Loop length" value={project.duration} onChange={e => { setTime(0); patchProject({ duration: Number(e.target.value) }); }}>{[2, 4, 6, 8, 10, 12, 20].map(n => <option value={n} key={n}>{n}s</option>)}</select></label></div>
        </section>
        <div className="studio-footer"><span><Film size={13} /> From work-in-progress to portfolio-worthy.</span><span>100% your design. A little extra movement.</span></div>
      </main>
      <aside className="inspector">
        <div className="inspector-heading"><SlidersHorizontal size={16} /><h2>Make it yours</h2><span className="tiny-badge">EDIT</span></div>
        <section className="inspector-section layer-section">
          <div className="section-heading"><h3><Layers3 size={13} /> Layers <span>{project.layers.length}</span></h3><div className="add-layer-wrap"><button className="icon-button" aria-label="Add layer" onClick={() => setShowAdd(!showAdd)}><Plus size={17} /></button>{showAdd && <div className="add-menu"><button onClick={() => chooseUpload()}><ImagePlus size={15} /> Upload image</button><button onClick={() => addLayer('product')}><LayoutGrid size={15} /> Sample interface</button><button onClick={() => addLayer('text')}><Type size={15} /> Text</button><button onClick={() => addLayer('shape')}><Shapes size={15} /> Shape</button></div>}</div></div>
          <div className="layer-list">{[...project.layers].reverse().map(l => <div className={`layer-item ${selected === l.id ? 'selected' : ''}`} key={l.id}><button className="layer-select" onClick={() => setSelected(l.id)}>{l.kind === 'shape' ? <span className="shape-swatch" style={{ background: l.color }} /> : l.kind === 'text' ? <Type size={15} /> : <ImagePlus size={15} />}<span>{l.name}</span></button><button className="icon-button" aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => edit({ ...project, layers: project.layers.map(item => item.id === l.id ? { ...item, visible: !item.visible } : item) })}>{l.visible ? <Eye size={13} /> : <EyeOff size={13} />}</button></div>)}</div>
          <button className="upload-button" onClick={() => chooseUpload(layer?.kind === 'product' || layer?.kind === 'image' ? layer.id : null)} disabled={uploading}>{uploading ? <LoaderCircle size={15} className="spin" /> : <Upload size={15} />}{layer?.kind === 'product' || layer?.kind === 'image' ? 'Replace with your screenshot' : 'Upload your screenshot'}<span>↗</span></button>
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
          <section className="inspector-section motion-section"><div className="section-heading"><h3><Sparkles size={13} /> Motion</h3><span className="loop-label"><Repeat2 size={11} /> Seamless</span></div>
            <div className="motion-options">{motions.map(m => <button key={m.value} aria-label={m.label} title={m.description} className={layer.motion === m.value ? 'active' : ''} onClick={() => patchLayer({ motion: m.value as Motion })}>{m.value === 'none' ? '—' : m.value === 'float' ? '↕' : m.value === 'orbit' ? '◌' : m.value === 'breathe' ? '↗' : '〰'}<span>{m.label}</span></button>)}</div>
            {layer.motion !== 'none' && <><RangeField label="Intensity" value={Math.round(layer.amount * 1000)} min={0} max={150} suffix="" onChange={v => patchLayer({ amount: v / 1000 })} /><div className="two-fields"><label>Cycles<select aria-label="Motion cycles" value={layer.cycles} onChange={e => patchLayer({ cycles: Number(e.target.value) })}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} per loop</option>)}</select></label><label>Phase<select aria-label="Motion phase" value={layer.phase} onChange={e => patchLayer({ phase: Number(e.target.value) })}><option value={0}>0°</option><option value={0.25}>90°</option><option value={0.5}>180°</option><option value={0.75}>270°</option></select></label></div></>}
          </section>
        </> : <div className="selection-hint"><MousePointer2 size={21} /><p>Select a layer on the canvas<br />to fine-tune the details.</p></div>}
        <section className="inspector-section background-section"><div className="section-heading"><h3>Background</h3><button className="text-button" onClick={() => setSelected(null)}>Canvas</button></div><div className="background-swatches">{backgrounds.map(color => <button key={color} className={project.background === color ? 'active' : ''} style={{ background: color }} aria-label={`Background ${color}`} onClick={() => patchProject({ background: color })}>{project.background === color && <Check size={13} />}</button>)}<label className="custom-swatch" title="Custom background color"><Plus size={15} /><input type="color" aria-label="Custom background color" value={project.background} onChange={e => patchProject({ background: e.target.value })} /></label></div><label className="switch-label"><input type="checkbox" checked={project.glow} onChange={e => patchProject({ glow: e.target.checked })} /><span>Soft ambient light</span></label></section>
        <div className="inspector-end"><span>GOOD DESIGN DESERVES TO BE SEEN.</span><Sparkles size={15} /></div>
        {tab === 'projects' && projects.length > 1 && <button className="delete-project text-button" onClick={() => setConfirmDelete(true)}><Trash2 size={13} /> Delete this project</button>}
      </aside>
    </div>}
    <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload product screenshot" onChange={e => void upload(e.target.files?.[0])} />
    {showExport && <ExportDialog project={project} images={images.current} time={time} onClose={() => setShowExport(false)} />}
    {showHelp && <dialog ref={helpDialog} className="help-dialog" onCancel={() => setShowHelp(false)}><div className="dialog-heading"><div><span className="eyebrow">A LITTLE GUIDANCE</span><h2>Make something worth showing.</h2></div><button className="icon-button" aria-label="Close help" onClick={() => setShowHelp(false)}><X size={20} /></button></div><p>Start with a scene, or build a freeform composition. Each new scene becomes its own saved project; find your previous work in Projects.</p><ol><li>Replace the sample interface with your own screenshot, or add images, text, and shapes with the + button.</li><li>Click a layer to select it. Drag to position, or focus the canvas and use arrow keys to nudge. Hold Shift for larger steps. Fine-tune size, rotation, color, and motion on the right.</li><li>Preview or scrub your loop, then export a frame-exact VP9 WebM video or a lossless PNG.</li></ol><div className="help-callout"><strong>Your work stays on this device.</strong><p>Projects auto-save in this browser. Images live in IndexedDB. Downloads are your portable exports. Clearing site data removes saved work; private browsing may not keep it. No accounts, servers, tracking, or cloud backup.</p></div><p>Video export needs WebCodecs VP9 support, available in current Chrome and Edge. MP4, audio, custom keyframes, and project-file transfer are not included in this first version. Motion is always periodic, so the first and end states match.</p><button className="primary-button" onClick={() => setShowHelp(false)}>Let's make it move <ArrowRight size={15} /></button></dialog>}
    {confirmDelete && <dialog ref={deleteDialog} className="confirm-dialog" onCancel={() => setConfirmDelete(false)}><h2>Delete “{project.name}”?</h2><p>This removes the saved composition from this browser. It cannot be undone. Your downloaded videos are not affected.</p><div className="confirm-actions"><button className="secondary-button" onClick={() => setConfirmDelete(false)}>Keep project</button><button className="danger-button" onClick={() => { const remaining = projects.filter(p => p.id !== project.id); setProjects(remaining); openProject(remaining[0]); setConfirmDelete(false); }}>Delete project</button></div></dialog>}
  </div>;
}
