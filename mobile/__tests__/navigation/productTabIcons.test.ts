import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const TABS: Array<{ file: string; sizes: [number, number, number]; states: string[] }> = [
  { file: 'today', sizes: [22, 44, 66], states: ['', '-active'] },
  { file: 'discover', sizes: [22, 44, 66], states: ['', '-active'] },
  { file: 'start-ride', sizes: [24, 48, 72], states: [''] },
  { file: 'club', sizes: [22, 44, 66], states: ['', '-active'] },
  { file: 'you', sizes: [22, 44, 66], states: ['', '-active'] },
];

function pngSize(file: string): [number, number] {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe('product tab icons (PNG)', () => {
  it('ships every tab icon at 1x/2x/3x native pixel sizes', () => {
    for (const tab of TABS) {
      for (const state of tab.states) {
        const suffixes = ['', '@2x', '@3x'];
        suffixes.forEach((suffix, i) => {
          const file = path.join(root, 'assets/ui/tabs', `tab-${tab.file}${state}${suffix}.png`);
          expect(pngSize(file)).toEqual([tab.sizes[i], tab.sizes[i]]);
        });
      }
    }
  });

  it('ProductTabIcon uses PNG images and no longer depends on react-native-svg', () => {
    const icon = read('src/navigation/ProductTabIcon.tsx');
    expect(icon).not.toContain('react-native-svg');
    expect(icon).toContain('importantForAccessibility="no"');
    for (const tab of TABS) {
      expect(icon).toContain(`assets/ui/tabs/tab-${tab.file}.png`);
      if (tab.states.length > 1) {
        expect(icon).toContain(`assets/ui/tabs/tab-${tab.file}-active.png`);
      }
    }
  });

  it('tab bar keeps accessible names on the Pressable and passes focus to the icon', () => {
    const bar = read('src/navigation/ProductTabBar.tsx');
    expect(bar).toContain('accessibilityLabel={labels[routeName]}');
    expect(bar).toContain('focused={isFocused}');
  });

  it('package.json has no react-native-svg dependencies', () => {
    const pkg = JSON.parse(read('package.json'));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(Object.keys(all).filter((n) => n.startsWith('react-native-svg'))).toEqual([]);
  });
});
