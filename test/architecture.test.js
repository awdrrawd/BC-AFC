import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFeatures } from '../scripts/build-architecture.mjs';

const map = [
    { group: 'g', name: 'A', desc: '', rest: 'src/a/*.js', branches: [['one', '', 'src/a/one.js'], ['gone', '', 'src/a/gone.js']] },
    { group: 'g', name: 'B', desc: '', branches: [['tabs', '', 'src/a/tabs/*.js']] },
];

test('architecture map follows added and removed files', () => {
    const { features, stale } = buildFeatures(map, ['src/a/new.js', 'src/a/one.js', 'src/a/tabs/x.js', 'src/b/other.js']);
    assert.deepEqual(features[0].branches.map(b => [b[0], b[2]]), [['one', 'src/a/one.js'], ['其他檔案', 'src/a/new.js']]);
    assert.equal(features[1].branches[0][2], 'src/a/tabs/x.js');
    assert.equal(features[2].branches[0][2], 'src/b/other.js');
    assert.deepEqual(stale, ['src/a/gone.js']);
});
