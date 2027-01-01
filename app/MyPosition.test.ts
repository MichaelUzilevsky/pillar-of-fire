import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MyPosition } from './MyPosition';

vi.mock('@maplibre/maplibre-react-native', () => ({ GeoJSONSource: 'source', Images: 'images', Layer: 'layer' }));
vi.mock('../node_modules/@maplibre/maplibre-react-native/src/assets/heading.png', () => ({ default: 1 }));

function layers(node: ReactNode): { key: string | null; id: string }[] {
  if (Array.isArray(node)) return node.flatMap(layers);
  if (!isValidElement<{ id?: string; children?: ReactNode }>(node)) return [];
  const own = node.type === 'layer' ? [{ key: node.key, id: node.props.id! }] : [];
  return [...own, ...layers(node.props.children)];
}

describe('position dot', () => {
  // MapLibre crashes the app if React reuses a layer under another id, which happens to unkeyed
  // layers when the compass wedge appears. Only a device with a compass gets there.
  it.each([null, 90])('keys every layer by its id (heading %s)', (heading) => {
    const found = layers(MyPosition({ point: [35, 31.5], accuracy: 10, heading }));
    expect(found.length).toBeGreaterThan(0);
    for (const layer of found) expect(layer.key).toBe(layer.id);
  });
});
