import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CirclePlus, Film, LayoutGrid, Play, Plus, Repeat2, Search, Shapes, X } from 'lucide-react';
import { CanvasPreview } from './CanvasPreview';
import { projectFromScene, scenes, type Project, type Scene } from './model';
import type { ImageCache } from './renderer';

const previews = new Map(scenes.map(scene => [scene.id, { ...projectFromScene(scene), id: scene.id }]));
const noImages: ImageCache = new Map();

function SceneCard({ scene, project, images, current, imageVersion, onOpen }: {
  scene?: Scene; project: Project; images: ImageCache; current: boolean; imageVersion?: number; onOpen: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [time, setTime] = useState(0.6);
  const previous = useRef(0);
  useEffect(() => {
    if (!hovered || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    previous.current = performance.now();
    const tick = (now: number) => {
      const delta = Math.min((now - previous.current) / 1000, 0.1);
      previous.current = now;
      setTime(t => (t + delta) % project.duration);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hovered, project.duration]);
  return <button className="browse-card" onClick={onOpen} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)} aria-label={scene ? `Use ${scene.name} scene` : `Open ${project.name} project`}>
    <div className={`browse-artwork ${scene?.category === 'Mobile' ? 'mobile-artwork' : ''}`}>
      <CanvasPreview project={project} time={time} images={images} imageVersion={imageVersion} thumbnail />
      <span className="artwork-caption"><Repeat2 size={11} /> {project.duration}s seamless loop</span>
      <span className="artwork-action">{hovered ? <Play size={11} fill="currentColor" /> : <ArrowRight size={13} />}<span>{hovered ? 'Open in editor' : 'Make it yours'}</span></span>
    </div>
    <div className="browse-card-info">
      <span className={`scene-identity identity-${scene?.category.toLowerCase() ?? 'project'}`}>{scene?.category === 'Editorial' ? <Shapes size={20} /> : scene?.category === 'Mobile' ? <Film size={20} /> : <LayoutGrid size={20} />}</span>
      <div><strong>{scene?.name ?? (project.name || 'Untitled composition')}</strong><span>{scene ? scene.category : `${project.layers.length} layers`} <span>·</span> {scene ? 'Reusable scene' : 'Saved locally'}</span></div>
      {current && <span className="current-indicator" title="Current project"><Check size={11} /></span>}
    </div>
  </button>;
}

interface Props {
  tab: 'scenes' | 'projects';
  projects: Project[];
  active: string;
  search: string;
  onSearch: (search: string) => void;
  category: string;
  onCategory: (category: string) => void;
  images: ImageCache;
  imageVersion: number;
  onScene: (scene: Scene) => void;
  onProject: (project: Project) => void;
  onBlank: () => void;
}

export function BrowseLibrary({ tab, projects, active, search, onSearch, category, onCategory, images, imageVersion, onScene, onProject, onBlank }: Props) {
  const [sort, setSort] = useState('recommended');
  const filteredScenes = scenes.filter(scene => (category === 'All' || scene.category === category) && `${scene.name} ${scene.category} ${scene.description}`.toLowerCase().includes(search.toLowerCase()));
  const filteredProjects = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  if (sort === 'name') {
    filteredScenes.sort((a, b) => a.name.localeCompare(b.name));
    filteredProjects.sort((a, b) => a.name.localeCompare(b.name));
  }
  const count = tab === 'scenes' ? filteredScenes.length : filteredProjects.length;
  return <main className="browse-page">
    <div className="browse-heading"><div><div className="browse-eyebrow"><span /> YOUR DESIGN, IN MOTION</div><h1>{tab === 'scenes' ? 'Discover scenes' : 'Your projects'}</h1><p>{tab === 'scenes' ? 'A starting point for the work you’re proud of. Make it yours.' : 'A little space for your next big idea. Saved on this device.'}</p></div><button className="new-composition-button" onClick={onBlank}><Plus size={16} /> New composition</button></div>
    <div className="browse-controls">
      <div className="browse-tabs" aria-label="Scene categories">{(tab === 'scenes' ? ['All', 'Interface', 'Mobile', 'Editorial'] : ['All']).map(item => <button key={item} className={category === item || tab === 'projects' ? 'active' : ''} onClick={() => onCategory(item)}>{item === 'All' ? tab === 'scenes' ? 'All scenes' : 'All projects' : item}{item === 'All' && <span>{tab === 'scenes' ? scenes.length : projects.length}</span>}</button>)}</div>
      <div className="browse-sort"><span>{count} {count === 1 ? 'result' : 'results'}</span><select aria-label="Sort library" value={sort} onChange={e => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="name">Name A–Z</option></select></div>
    </div>
    <label className="browse-mobile-search"><Search size={17} /><input aria-label="Search library on mobile" placeholder="Search your next starting point…" value={search} onChange={e => onSearch(e.target.value)} />{search && <button aria-label="Clear mobile search" onClick={() => onSearch('')}><X size={15} /></button>}</label>
    <div className="browse-grid">
      {tab === 'scenes' ? filteredScenes.map(scene => <SceneCard key={scene.id} scene={scene} project={previews.get(scene.id)!} images={noImages} current={false} onOpen={() => onScene(scene)} />)
        : filteredProjects.map(project => <SceneCard key={project.id} project={project} images={images} imageVersion={imageVersion} current={project.id === active} onOpen={() => onProject(project)} />)}
    </div>
    {count === 0 && <div className="browse-empty"><Search size={26} /><h2>No matches just yet.</h2><p>Try a different search or explore all the scenes.</p><button className="secondary-button" onClick={() => { onSearch(''); onCategory('All'); }}>Clear filters</button></div>}
    <button className="freeform-banner" onClick={onBlank}><span className="freeform-icon"><CirclePlus size={25} /></span><span><strong>Have something else in mind?</strong><span>Start with a blank canvas. Add your screens, your words, your motion.</span></span><span className="freeform-link">Create a freeform composition <ArrowRight size={16} /></span></button>
    <footer className="browse-footer"><span><span className="local-dot" /> Local-first. Your files never leave your device.</span><span>Built for product designers. Made to be yours.</span></footer>
  </main>;
}
