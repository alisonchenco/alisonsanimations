import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Github, Plus, Search } from 'lucide-react';
import manifest from './portfolio-assets.json';

export interface PortfolioAsset {
  id: string;
  name: string;
  project: string;
  sourcePath: string;
  sourceUrl: string;
  src: string;
  original: string;
  thumbnail: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  still: boolean;
  converted: boolean;
  animated: boolean;
  sourceRepository?: string;
}

export const portfolioAssets: PortfolioAsset[] = manifest.assets.map(asset => ({ ...asset, sourceRepository: manifest.repository }));

function isLocalCatalog(value: unknown): value is { repository: string; assets: PortfolioAsset[] } {
  if (!value || typeof value !== 'object' || !('repository' in value) || value.repository !== 'alisonchenco/alisonchenco' || !('private' in value) || value.private !== true || !('assets' in value) || !Array.isArray(value.assets)) return false;
  return value.assets.every((asset: unknown) => {
    if (!asset || typeof asset !== 'object') return false;
    const record = asset as Record<string, unknown>;
    return ['id', 'name', 'project', 'sourcePath', 'sourceUrl', 'src', 'original', 'thumbnail', 'format'].every(key => typeof record[key] === 'string')
      && ['width', 'height', 'bytes'].every(key => typeof record[key] === 'number' && Number.isFinite(record[key]) && record[key] > 0)
      && ['still', 'converted', 'animated'].every(key => typeof record[key] === 'boolean')
      && ['src', 'original', 'thumbnail'].every(key => typeof record[key] === 'string' && record[key].startsWith('/local-portfolio/'));
  });
}

interface Props {
  search: string;
  onSearch: (value: string) => void;
  onUse: (asset: PortfolioAsset) => void;
  onBlank: () => void;
  busy: boolean;
}

function AssetCard({ asset, onUse, busy }: { asset: PortfolioAsset; onUse: (asset: PortfolioAsset) => void; busy: boolean }) {
  const [failed, setFailed] = useState(false);
  return <article className="asset-card" data-asset-id={asset.id}>
    <button className="asset-artwork" aria-label={`Use ${asset.name} asset from ${asset.project}`} onClick={() => onUse(asset)} disabled={busy}>
      {failed ? <span className="asset-preview-error" role="alert">Preview unavailable</span> : <img src={asset.thumbnail} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />}
      <span className="asset-format">{asset.animated ? `${asset.format.toUpperCase()} · still frame` : asset.converted ? `${asset.format.toUpperCase()} → PNG` : asset.format.toUpperCase()}</span>
      <span className="artwork-action" aria-hidden="true"><ArrowRight size={13} /></span>
    </button>
    <div className="asset-card-info"><div><strong>{asset.name}</strong><span>{asset.sourceRepository?.split('/')[1]} · {asset.project} · {asset.width} × {asset.height}</span></div><a className="icon-button" href={asset.original} download aria-label={`Download original ${asset.name}`} title="Download original"><ArrowDownToLine size={15} /></a></div>
  </article>;
}

export function AssetLibrary({ search, onSearch, onUse, onBlank, busy }: Props) {
  const [group, setGroup] = useState('All');
  const [source, setSource] = useState('All');
  const [localAssets, setLocalAssets] = useState<PortfolioAsset[]>([]);
  const [localStatus, setLocalStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [localError, setLocalError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/local-portfolio/catalog.json', { signal: controller.signal });
        if (response.status === 404) { setLocalStatus('missing'); return; }
        if (!response.ok) throw new Error(`Could not load local assets. HTTP ${response.status}.`);
        const catalog: unknown = await response.json();
        if (!isLocalCatalog(catalog)) throw new Error('The local asset catalog is invalid. Run npm run import:local again.');
        setLocalAssets(catalog.assets.map(asset => ({ ...asset, sourceRepository: catalog.repository })));
        setLocalStatus('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        setLocalError(error instanceof Error ? error.message : 'Could not load local assets.');
        setLocalStatus('error');
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  const assets = [...localAssets, ...portfolioAssets];
  const sources = [...new Set(assets.map(asset => asset.sourceRepository!))];
  const sourced = assets.filter(asset => source === 'All' || asset.sourceRepository === source);
  const groups = [...new Set(sourced.map(asset => asset.project))].sort();
  const filtered = sourced.filter(asset => (group === 'All' || asset.project === group) && `${asset.name} ${asset.project} ${asset.sourcePath} ${asset.format}`.toLowerCase().includes(search.toLowerCase()));
  const linkedRepository = source === 'All' ? localAssets[0]?.sourceRepository ?? manifest.repository : source;
  return <main className="browse-page">
    <div className="browse-heading"><h1>Portfolio assets</h1><div className="asset-heading-actions"><a className="asset-source" href={`https://github.com/${linkedRepository}`} target="_blank" rel="noreferrer"><Github size={13} /> {linkedRepository}</a><button className="new-composition-button" onClick={onBlank}><Plus size={16} /> New composition</button></div></div>
    <div className="browse-controls asset-controls"><div className="browse-tabs"><button className={group === 'All' && source === 'All' ? 'active' : ''} onClick={() => { setGroup('All'); setSource('All'); }}>All assets <span>{assets.length}</span></button></div><div className="browse-sort asset-filters"><span>{filtered.length} {filtered.length === 1 ? 'result' : 'results'}</span><select aria-label="Asset source" value={source} onChange={e => { setSource(e.target.value); setGroup('All'); }}><option value="All">All sources</option>{sources.map(name => <option key={name}>{name}</option>)}</select><select aria-label="Asset project" value={group} onChange={e => setGroup(e.target.value)}><option value="All">All projects</option>{groups.map(name => <option key={name}>{name}</option>)}</select></div></div>
    {localStatus === 'loading' && <p className="asset-local-status" role="status">Loading local assets…</p>}
    {localStatus === 'ready' && <p className="asset-local-status">Private imports stay local. Videos and GIFs use still frames.</p>}
    {localStatus === 'missing' && <p className="asset-local-status">To add your private repository assets locally, run <code>npm run import:local</code>.</p>}
    {localStatus === 'error' && <p className="error-banner" role="alert">{localError}</p>}
    <label className="browse-mobile-search"><Search size={17} /><input aria-label="Search assets on mobile" placeholder="Search assets…" value={search} onChange={e => onSearch(e.target.value)} /></label>
    <div className="browse-grid asset-grid">{filtered.map(asset => <AssetCard key={asset.id} asset={asset} onUse={onUse} busy={busy} />)}</div>
    {!filtered.length && <div className="browse-empty"><Search size={26} /><h2>No results</h2><button className="secondary-button" onClick={() => { onSearch(''); setGroup('All'); }}>Clear filters</button></div>}
  </main>;
}
