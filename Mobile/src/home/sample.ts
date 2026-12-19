/**
 * The sample album someone new can open from Home: which of the bundled pictures (assets/sample, the website's sample
 * photos) came from which camera. No imports here: the tests read this file with plain Node.
 */
export const CAMERAS = [
  { key: 'iphone', short: 'iPhone', name: 'iPhone 17 Pro' },
  { key: 'sony', short: 'Sony', name: 'Sony α7 IV' },
  { key: 'canon', short: 'Canon', name: 'Canon R6 II' },
] as const;

export type Camera = (typeof CAMERAS)[number]['key'];
export type SamplePhoto = { id: number; camera: Camera };

export const SAMPLE: SamplePhoto[] = [
  { id: 1027, camera: 'iphone' }, { id: 1015, camera: 'sony' }, { id: 91, camera: 'canon' }, { id: 1025, camera: 'iphone' },
  { id: 1040, camera: 'sony' }, { id: 64, camera: 'canon' }, { id: 1011, camera: 'iphone' }, { id: 0, camera: 'sony' },
  { id: 1005, camera: 'canon' }, { id: 1062, camera: 'iphone' }, { id: 1047, camera: 'sony' }, { id: 1012, camera: 'canon' },
];

export const fromCamera = (camera: Camera | 'all') => (camera === 'all' ? SAMPLE : SAMPLE.filter((p) => p.camera === camera));
