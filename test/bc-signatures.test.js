import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSignatures, diffSignatures } from '../scripts/check-bc-compat.mjs';

const bc = `
function InventoryWear(C, AssetName, AssetGroup, ItemColor=null, Refresh=true) {}
async function ChatRoomSync(data) {}
const ElementButton = {
\tCreateForAsset: function CreateForAsset(idPrefix, asset,
\t\tC) {},
\t_ParseIcons: function _ParseIcons(id, icons) {},
};
`;

test('extractSignatures reads plain, async, namespaced and multi-line declarations', () => {
    const sig = extractSignatures(['InventoryWear', 'ChatRoomSync', 'ElementButton.CreateForAsset', 'ElementButton._ParseIcons', 'Missing'], bc);
    assert.equal(sig.InventoryWear, 'C, AssetName, AssetGroup, ItemColor=null, Refresh=true');
    assert.equal(sig.ChatRoomSync, 'data');
    assert.equal(sig['ElementButton.CreateForAsset'], 'idPrefix, asset, C');
    assert.equal(sig['ElementButton._ParseIcons'], 'id, icons');
    assert.equal(sig.Missing, null);
});

test('diffSignatures reports changed parameter lists and new targets only', () => {
    const baseline = { A: 'x, y', B: 'x', C: null, D: 'q' };
    const current = { A: 'x, y, z', B: 'x', C: 'k', D: null, E: 'n' };
    const { changed, added } = diffSignatures(baseline, current);
    assert.deepEqual(changed, [{ name: 'A', before: 'x, y', now: 'x, y, z' }]);
    assert.deepEqual(added, ['E']);
});
