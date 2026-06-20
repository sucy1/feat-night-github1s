import { fuzzyMatch, searchFiles } from '../../src/search-utils';

console.log('ext.ts:', fuzzyMatch('ext', 'ext.ts'));
console.log('src/ext.ts:', fuzzyMatch('ext', 'src/ext.ts'));
console.log('src/deep/nested/ext.ts:', fuzzyMatch('ext', 'src/deep/nested/ext.ts'));

const results = searchFiles('ext', ['ext.ts', 'src/ext.ts', 'src/deep/nested/ext.ts']);
console.log('sorted:', results.map(r => `${r.path}:${r.score}`));
