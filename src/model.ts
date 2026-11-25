export type Motion = 'none' | 'float' | 'orbit' | 'breathe' | 'sway';
export type LayerKind = 'product' | 'image' | 'text' | 'shape';
export type Ratio = '16:9' | '1:1' | '9:16';

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  radius: number;
  motion: Motion;
  amount: number;
  cycles: number;
  phase: number;
  color: string;
  text: string;
  assetId?: string;
  visible: boolean;
  shadow: boolean;
}

export interface Project {
  id: string;
  name: string;
  sceneId: string;
  ratio: Ratio;
  duration: number;
  background: string;
  glow: boolean;
  layers: Layer[];
}

export interface Scene {
  id: string;
  name: string;
  description: string;
  category: 'Interface' | 'Mobile' | 'Editorial';
  tag: string;
  background: string;
  layers: Layer[];
}

export const motions: { value: Motion; label: string; description: string }[] = [
  { value: 'none', label: 'Still', description: 'Keep this layer in place' },
  { value: 'float', label: 'Float', description: 'A gentle rise and fall' },
  { value: 'orbit', label: 'Orbit', description: 'A soft circular movement' },
  { value: 'breathe', label: 'Breathe', description: 'A slow, subtle scale pulse' },
  { value: 'sway', label: 'Sway', description: 'A playful back-and-forth tilt' },
];

export function makeLayer(kind: LayerKind, overrides: Partial<Layer> = {}): Layer {
  return {
    id: crypto.randomUUID(), name: { product: 'Product interface', image: 'Your screenshot', text: 'Headline', shape: 'Accent shape' }[kind],
    kind, x: 0.5, y: 0.5, width: 0.7, height: 0.7, rotation: 0, opacity: 1,
    radius: 18, motion: 'float', amount: 0.018, cycles: 1, phase: 0,
    color: '#283f32', text: 'Thoughtfully designed.', visible: true, shadow: true,
    ...overrides,
  };
}

export const scenes: Scene[] = [
  {
    id: 'floating', name: 'Floating interface', description: 'Give your interface a little room to breathe.',
    category: 'Interface', tag: 'MOST LOVED', background: '#e2e5d5',
    layers: [
      makeLayer('shape', { id: 'floating-accent', name: 'Soft accent', x: 0.78, y: 0.42, width: 0.32, height: 0.54, radius: 240, color: '#c6cdb1', motion: 'breathe', amount: 0.04, shadow: false }),
      makeLayer('product', { id: 'floating-product', width: 0.72, height: 0.76, rotation: -3 }),
    ],
  },
  {
    id: 'duet', name: 'Screen duet', description: 'Two perspectives. One beautiful product.',
    category: 'Interface', tag: 'SIDE BY SIDE', background: '#dedcf0',
    layers: [
      makeLayer('product', { id: 'duet-left', name: 'First screen', x: 0.32, y: 0.47, width: 0.46, height: 0.6, rotation: -8 }),
      makeLayer('product', { id: 'duet-right', name: 'Second screen', x: 0.68, y: 0.53, width: 0.46, height: 0.6, rotation: 6, phase: 0.5 }),
    ],
  },
  {
    id: 'pocket', name: 'Pocket showcase', description: 'Small screen. Big first impression.',
    category: 'Mobile', tag: 'MOBILE READY', background: '#f0dccd',
    layers: [
      makeLayer('shape', { id: 'pocket-circle', name: 'Backdrop circle', width: 0.53, height: 0.91, radius: 400, color: '#e8c4ad', motion: 'breathe', amount: 0.04, shadow: false }),
      makeLayer('product', { id: 'pocket-product', name: 'Mobile interface', width: 0.25, height: 0.85, radius: 30, rotation: 5, motion: 'sway', amount: 0.02 }),
    ],
  },
  {
    id: 'statement', name: 'Design statement', description: 'Let your work do the talking.',
    category: 'Editorial', tag: 'TELL A STORY', background: '#dce7e8',
    layers: [
      makeLayer('text', { id: 'statement-text', text: 'Less friction.\nMore flow.', x: 0.27, y: 0.48, width: 0.39, height: 0.45, motion: 'none', shadow: false }),
      makeLayer('product', { id: 'statement-product', x: 0.72, y: 0.5, width: 0.44, height: 0.68, rotation: 5 }),
    ],
  },
  {
    id: 'spotlight', name: 'After hours', description: 'A quiet spotlight for your next big idea.',
    category: 'Interface', tag: 'DARK CANVAS', background: '#202124',
    layers: [
      makeLayer('shape', { id: 'spotlight-halo', name: 'Spotlight', x: 0.5, y: 0.43, width: 0.57, height: 0.96, radius: 400, color: '#36383e', motion: 'breathe', amount: 0.06, shadow: false }),
      makeLayer('product', { id: 'spotlight-product', width: 0.69, height: 0.71, motion: 'breathe', amount: 0.025 }),
    ],
  },
  {
    id: 'perspective', name: 'A new perspective', description: 'A playful pair of screens, perfectly in sync.',
    category: 'Mobile', tag: 'IN SYNC', background: '#e6e9f2',
    layers: [
      makeLayer('product', { id: 'perspective-left', name: 'First mobile screen', x: 0.37, y: 0.48, width: 0.23, height: 0.79, rotation: -9, motion: 'orbit', amount: 0.025 }),
      makeLayer('product', { id: 'perspective-right', name: 'Second mobile screen', x: 0.63, y: 0.52, width: 0.23, height: 0.79, rotation: 9, motion: 'orbit', amount: 0.025, phase: 0.5 }),
    ],
  },
];

export function projectFromScene(scene: Scene): Project {
  return {
    id: crypto.randomUUID(), name: scene.name, sceneId: scene.id, ratio: '16:9',
    duration: 6, background: scene.background, glow: true,
    layers: scene.layers.map(layer => ({ ...layer, id: crypto.randomUUID() })),
  };
}

export function blankProject(): Project {
  return {
    id: crypto.randomUUID(), name: 'Untitled composition', sceneId: 'freeform', ratio: '16:9',
    duration: 6, background: '#e2e5d5', glow: false, layers: [],
  };
}

export function dimensions(ratio: Ratio, resolution: number) {
  if (ratio === '1:1') return { width: resolution, height: resolution };
  if (ratio === '9:16') return { width: resolution, height: Math.round(resolution * 16 / 9 / 2) * 2 };
  return { width: Math.round(resolution * 16 / 9 / 2) * 2, height: resolution };
}

export function layerPose(layer: Layer, time: number, duration: number) {
  const angle = 2 * Math.PI * (time / duration * layer.cycles + layer.phase);
  const sine = Math.sin(angle);
  let x = layer.x;
  let y = layer.y;
  let scale = 1;
  let rotation = layer.rotation;
  if (layer.motion === 'float') y += sine * layer.amount;
  if (layer.motion === 'orbit') {
    x += Math.cos(angle) * layer.amount;
    y += sine * layer.amount;
  }
  if (layer.motion === 'breathe') scale += sine * layer.amount;
  if (layer.motion === 'sway') rotation += sine * layer.amount * 180;
  return { x, y, scale, rotation };
}

export function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<Project>;
  const finite = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const color = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  return typeof p.id === 'string' && typeof p.name === 'string' && typeof p.sceneId === 'string'
    && ['16:9', '1:1', '9:16'].includes(p.ratio ?? '') && finite(p.duration, 2, 20)
    && color(p.background) && typeof p.glow === 'boolean' && Array.isArray(p.layers) && p.layers.length <= 40
    && p.layers.every(l => l && typeof l.id === 'string' && typeof l.name === 'string'
      && ['product', 'image', 'text', 'shape'].includes(l.kind)
      && finite(l.x, -1, 2) && finite(l.y, -1, 2) && finite(l.width, 0.02, 2) && finite(l.height, 0.02, 2)
      && finite(l.rotation, -180, 180) && finite(l.opacity, 0, 1) && finite(l.radius, 0, 400)
      && motions.some(m => m.value === l.motion) && finite(l.amount, 0, 0.15)
      && finite(l.cycles, 1, 4) && Number.isInteger(l.cycles) && finite(l.phase, 0, 1)
      && color(l.color) && typeof l.text === 'string' && typeof l.visible === 'boolean'
      && typeof l.shadow === 'boolean' && (l.kind !== 'image' || typeof l.assetId === 'string'));
}
