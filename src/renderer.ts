import { layerPose, type Layer, type Project } from './model';

export type ImageCache = Map<string, HTMLImageElement>;
const FONT = 'Arial, Helvetica, sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(radius, w / 2, h / 2)));
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, radius = 7) {
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();
}

function productScreen(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const mobile = width / height < 0.8;
  const designWidth = mobile ? 340 : 1000;
  const designHeight = mobile ? 660 : 610;
  ctx.save();
  ctx.scale(width / designWidth, height / designHeight);
  pill(ctx, 0, 0, designWidth, designHeight, '#fafbf6', 0);
  if (mobile) {
    label(ctx, '9:41', 23, 32, 12, '#283f32', 700);
    label(ctx, '•••', 289, 32, 15, '#283f32', 700);
    label(ctx, 'bloom', 24, 88, 30, '#283f32', 700);
    label(ctx, 'A little room to grow.', 24, 118, 12, '#7b8377');
    pill(ctx, 24, 145, 292, 170, '#e8ecd8', 16);
    label(ctx, 'YOUR DAILY MOMENT', 42, 177, 9, '#647347', 700);
    label(ctx, 'Make space', 42, 215, 29, '#354530', 700);
    label(ctx, 'for yourself.', 42, 248, 29, '#354530', 700);
    pill(ctx, 42, 272, 118, 27, '#354530', 14);
    label(ctx, 'Find your focus  →', 52, 289, 10, '#f9fbe9');
    label(ctx, 'Your week, in balance', 24, 352, 18, '#283f32', 700);
    drawChart(ctx, 24, 372, 292, 135);
    pill(ctx, 24, 530, 292, 66, '#f0f1e9', 12);
    label(ctx, '✦', 42, 570, 24, '#8b9d59');
    label(ctx, 'A fresh start', 82, 557, 14, '#283f32', 700);
    label(ctx, 'Your next chapter starts here.', 82, 577, 11, '#7b8377');
    pill(ctx, 63, 621, 213, 3, '#cfd6c4');
  } else {
    pill(ctx, 0, 0, 188, 610, '#f0f2e9', 0);
    label(ctx, 'bloom', 26, 49, 27, '#283f32', 700);
    label(ctx, 'A little room to grow.', 26, 72, 10, '#7b8377');
    pill(ctx, 18, 108, 152, 39, '#dfe5ce', 8);
    const nav = ['◈  Overview', '◷  My practice', '▤  Journal', '✦  Discover'];
    nav.forEach((text, i) => label(ctx, text, 31, 133 + i * 49, 12, i === 0 ? '#354530' : '#78806e', i === 0 ? 700 : 400));
    pill(ctx, 18, 463, 152, 96, '#e1e7d0', 10);
    label(ctx, 'Keep on growing.', 31, 490, 12, '#354530', 700);
    label(ctx, 'Small steps, big shifts.', 31, 512, 10, '#78806e');
    label(ctx, 'Explore your practice  →', 31, 539, 10, '#354530');
    label(ctx, 'Good morning, Alex', 221, 57, 27, '#283f32', 700);
    label(ctx, 'Let’s make a little space for what matters.', 221, 82, 12, '#7b8377');
    pill(ctx, 920, 30, 39, 39, '#e3e8d4', 20);
    label(ctx, 'A', 933, 56, 17, '#536642', 700);
    pill(ctx, 221, 114, 738, 171, '#e8ecd8', 12);
    label(ctx, 'YOUR DAILY MOMENT', 245, 143, 10, '#647347', 700);
    label(ctx, 'A clearer mind.', 245, 180, 29, '#354530', 700);
    label(ctx, 'A brighter day.', 245, 214, 29, '#354530', 700);
    label(ctx, 'Find your focus, one small moment at a time.', 245, 240, 12, '#647347');
    pill(ctx, 245, 253, 122, 22, '#354530', 12);
    label(ctx, 'Start your moment  →', 256, 268, 9, '#f9fbe9');
    drawLeaves(ctx, 817, 263);
    label(ctx, 'Your week, in balance', 221, 323, 17, '#283f32', 700);
    label(ctx, 'This week  ▾', 873, 322, 11, '#7b8377');
    drawChart(ctx, 221, 339, 460, 160);
    pill(ctx, 700, 339, 259, 160, '#f0f2e9', 10);
    label(ctx, 'MINDFUL MINUTES', 720, 369, 10, '#78806e', 700);
    label(ctx, '128', 720, 416, 40, '#354530', 700);
    label(ctx, '+ 24% this week', 720, 442, 11, '#708842');
    label(ctx, 'You’re making room for you.', 720, 476, 11, '#7b8377');
    label(ctx, 'Made for your everyday', 221, 536, 17, '#283f32', 700);
    ['A fresh start', 'Find your rhythm', 'Rest & recharge'].forEach((text, i) => {
      pill(ctx, 221 + i * 251, 553, 237, 42, ['#eee7db', '#e3e8d4', '#e6e6f0'][i], 8);
      label(ctx, text, 238 + i * 251, 579, 12, '#526048', 700);
      label(ctx, '↗', 423 + i * 251, 579, 16, '#526048');
    });
  }
  ctx.restore();
}

function drawLeaves(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate(-1.2 + i * 0.55);
    ctx.fillStyle = ['#aab786', '#bac59d', '#899d65', '#c3ccaa', '#99aa77'][i];
    ctx.beginPath();
    ctx.ellipse(0, -56, 21, 64, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawChart(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  pill(ctx, x, y, w, h, '#f5f6ef', 10);
  const values = [0.39, 0.62, 0.5, 0.78, 0.59, 0.92, 0.7];
  values.forEach((v, i) => {
    const barW = (w - 40) / 11;
    const bx = x + 22 + i * ((w - 44) / 7);
    pill(ctx, bx, y + h - 32 - v * (h - 52), barW, v * (h - 52), i === 5 ? '#829657' : '#d8e0c5', 5);
    label(ctx, ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i], bx + barW / 2 - 3, y + h - 12, 10, '#87907e');
  });
}

export function renderProject(ctx: CanvasRenderingContext2D, project: Project, time: number, images: ImageCache) {
  const { width, height } = ctx.canvas;
  for (const layer of project.layers) {
    if (layer.visible && layer.kind === 'image' && (!layer.assetId || !images.has(layer.assetId))) {
      throw new Error(`The image for "${layer.name}" is missing. Please upload it again.`);
    }
  }
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, width, height);
  if (project.glow) {
    const gradient = ctx.createRadialGradient(width * 0.35, height * 0.2, 0, width * 0.4, height * 0.3, width * 0.8);
    gradient.addColorStop(0, '#ffffff77');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }
  for (const layer of project.layers) {
    if (!layer.visible) continue;
    const pose = layerPose(layer, time, project.duration);
    const w = layer.width * width;
    const h = layer.height * height;
    ctx.save();
    ctx.translate(pose.x * width, pose.y * height);
    ctx.rotate(pose.rotation * Math.PI / 180);
    ctx.scale(pose.scale, pose.scale);
    ctx.globalAlpha = layer.opacity;
    const radius = layer.radius * Math.min(width, height) / 720;
    if (layer.shadow && layer.kind !== 'text') {
      ctx.shadowColor = '#23312230';
      ctx.shadowBlur = Math.min(width, height) * 0.04;
      ctx.shadowOffsetY = Math.min(width, height) * 0.028;
      ctx.fillStyle = layer.kind === 'shape' ? layer.color : '#fafbf6';
      roundRect(ctx, -w / 2, -h / 2, w, h, radius);
      ctx.fill();
      ctx.shadowColor = 'transparent';
    }
    if (layer.kind === 'shape') {
      ctx.fillStyle = layer.color;
      roundRect(ctx, -w / 2, -h / 2, w, h, radius);
      ctx.fill();
    } else if (layer.kind === 'text') {
      ctx.fillStyle = layer.color;
      const lines = layer.text.split('\n');
      let size = h / Math.max(lines.length * 1.2, 1.2);
      ctx.font = `700 ${size}px ${FONT}`;
      const longest = Math.max(1, ...lines.map(line => ctx.measureText(line).width));
      size *= Math.min(1, w / longest);
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      lines.forEach((line, i) => ctx.fillText(line, -w / 2, (i - (lines.length - 1) / 2) * size * 1.2));
    } else {
      roundRect(ctx, -w / 2, -h / 2, w, h, radius);
      ctx.clip();
      if (layer.kind === 'product') {
        ctx.translate(-w / 2, -h / 2);
        productScreen(ctx, w, h);
      } else {
        const image = layer.assetId ? images.get(layer.assetId) : undefined;
        if (!image) throw new Error(`The image for "${layer.name}" is missing. Please upload it again.`);
        const fit = Math.min(w / image.naturalWidth, h / image.naturalHeight);
        const iw = image.naturalWidth * fit;
        const ih = image.naturalHeight * fit;
        ctx.drawImage(image, -iw / 2, -ih / 2, iw, ih);
      }
    }
    ctx.restore();
  }
}

export function hitTest(layer: Layer, project: Project, time: number, x: number, y: number, aspect: number) {
  if (!layer.visible) return false;
  const pose = layerPose(layer, time, project.duration);
  const dx = (x - pose.x) * aspect;
  const dy = y - pose.y;
  const angle = -pose.rotation * Math.PI / 180;
  const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
  const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
  return Math.abs(lx) <= layer.width * aspect * pose.scale / 2 && Math.abs(ly) <= layer.height * pose.scale / 2;
}
