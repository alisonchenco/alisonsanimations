import { useState } from 'react';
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
}

export const portfolioAssets: PortfolioAsset[] = manifest.assets;
const groups = [...new Set(portfolioAssets.map(asset => asset.project))].sort();

interface Props {
  search: string;
  onSearch: (value: string) => void;
  onUse: (asset: PortfolioAsset) => void;
  onBlank: () => void;
  busy: boolean;
}

function AssetCard({ asset, onUse, busy }: { asset: PortfolioAsset; onUse: (asset: PortfolioAsset) => void; busy: boolean }) {
  const [failed, setFailed] = useState(false);
  return <article className="asset-card">
    <button className="asset-artwork" aria-label={`Use ${asset.name} asset from ${asset.project}`} onClick={() => onUse(asset)} disabled={busy}>
      {failed ? <span className="asset-preview-error" role="alert">Preview unavailable</span> : <img src={asset.thumbnail} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />}
      <span className="asset-format">{asset.animated ? 'GIF · still frame' : asset.converted ? 'HEIC → PNG' : asset.format.toUpperCase()}</span>
      <span className="artwork-action" aria-hidden="true"><ArrowRight size={13} /></span>
    </button>
    <div className="asset-card-info"><div><strong>{asset.name}</strong><span>{asset.project} · {asset.width} × {asset.height}</span></div><a className="icon-button" href={asset.original} download aria-label={`Download original ${asset.name}`} title="Download original"><ArrowDownToLine size={15} /></a></div>
  </article>;
}

export function AssetLibrary({ search, onSearch, onUse, onBlank, busy }: Props) {
  const [group, setGroup] = useState('All');
  const filtered = portfolioAssets.filter(asset => (group === 'All' || asset.project === group) && `${asset.name} ${asset.project} ${asset.sourcePath} ${asset.format}`.toLowerCase().includes(search.toLowerCase()));
  return <main className="browse-page">
    <div className="browse-heading"><h1>Portfolio assets</h1><div className="asset-heading-actions"><a className="asset-source" href={`https://github.com/${manifest.repository}`} target="_blank" rel="noreferrer"><Github size={13} /> {manifest.repository}</a><button className="new-composition-button" onClick={onBlank}><Plus size={16} /> New composition</button></div></div>
    <div className="browse-controls"><div className="browse-tabs"><button className={group === 'All' ? 'active' : ''} onClick={() => setGroup('All')}>All assets <span>{portfolioAssets.length}</span></button></div><div className="browse-sort"><span>{filtered.length} {filtered.length === 1 ? 'result' : 'results'}</span><select aria-label="Asset project" value={group} onChange={e => setGroup(e.target.value)}><option value="All">All projects</option>{groups.map(name => <option key={name}>{name}</option>)}</select></div></div>
    <label className="browse-mobile-search"><Search size={17} /><input aria-label="Search assets on mobile" placeholder="Search assets…" value={search} onChange={e => onSearch(e.target.value)} /></label>
    <div className="browse-grid asset-grid">{filtered.map(asset => <AssetCard key={asset.id} asset={asset} onUse={onUse} busy={busy} />)}</div>
    {!filtered.length && <div className="browse-empty"><Search size={26} /><h2>No results</h2><button className="secondary-button" onClick={() => { onSearch(''); setGroup('All'); }}>Clear filters</button></div>}
  </main>;
}
