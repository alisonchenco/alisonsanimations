import { describe, expect, it } from 'vitest';
import { dimensions, isProject, layerPose, makeLayer, projectFromScene, scenes } from './model';
import { hitTest } from './renderer';

describe('periodic motion', () => {
  for (const motion of ['none', 'float', 'orbit', 'breathe', 'sway'] as const) {
    it(`${motion} matches its start and end, including phase and multiple cycles`, () => {
      const layer = makeLayer('shape', { motion, cycles: 3, phase: 0.25, rotation: 17, amount: 0.08 });
      const start = layerPose(layer, 0, 6);
      const end = layerPose(layer, 6, 6);
      for (const key of ['x', 'y', 'rotation', 'scale'] as const) expect(end[key]).toBeCloseTo(start[key], 12);
      if (motion !== 'none') expect(layerPose(layer, 0.5, 6)).not.toEqual(start);
    });
  }
});

describe('export dimensions', () => {
  it('uses exact even-pixel HD and UHD dimensions for each aspect ratio', () => {
    expect(dimensions('16:9', 1080)).toEqual({ width: 1920, height: 1080 });
    expect(dimensions('16:9', 2160)).toEqual({ width: 3840, height: 2160 });
    expect(dimensions('9:16', 1080)).toEqual({ width: 1080, height: 1920 });
    expect(dimensions('1:1', 1080)).toEqual({ width: 1080, height: 1080 });
  });
});

describe('project integrity', () => {
  it('creates independent scene instances without mutating the library', () => {
    const first = projectFromScene(scenes[0]);
    const second = projectFromScene(scenes[0]);
    first.layers[0].x = 0.9;
    expect(second.layers[0].x).not.toBe(0.9);
    expect(first.layers[0].id).not.toBe(second.layers[0].id);
    expect(isProject(first)).toBe(true);
  });
  it('rejects fractional motion cycles that would break loop continuity', () => {
    const project = projectFromScene(scenes[0]);
    project.layers[0].cycles = 1.5;
    expect(isProject(project)).toBe(false);
  });
  it('rejects missing image references and invalid numeric settings', () => {
    const project = projectFromScene(scenes[0]);
    project.layers = [makeLayer('image')];
    expect(isProject(project)).toBe(false);
    project.layers = [makeLayer('text', { x: NaN })];
    expect(isProject(project)).toBe(false);
  });
});

describe('canvas selection', () => {
  it('hit tests a rotated layer in landscape aspect ratio', () => {
    const project = projectFromScene(scenes[0]);
    const layer = makeLayer('shape', { motion: 'none', rotation: 90, width: 0.1, height: 0.4 });
    expect(hitTest(layer, project, 0, 0.59, 0.5, 16 / 9)).toBe(true);
    expect(hitTest(layer, project, 0, 0.5, 0.7, 16 / 9)).toBe(false);
    layer.visible = false;
    expect(hitTest(layer, project, 0, 0.5, 0.5, 16 / 9)).toBe(false);
  });
});
