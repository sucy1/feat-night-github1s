const { fuzzyMatch, searchFiles } = require('../../src/search-utils');
const r1 = fuzzyMatch('ext', 'ext.ts');
const r2 = fuzzyMatch('ext', 'src/ext.ts');
const r3 = fuzzyMatch('ext', 'src/deep/nested/ext.ts');
console.log('ext.ts:', r1 && r1.score, r1 && r1.matchIndices);
console.log('src/ext.ts:', r2 && r2.score, r2 && r2.matchIndices);
console.log('src/deep/nested/ext.ts:', r3 && r3.score, r3 && r3.matchIndices);
const results = searchFiles('ext', ['ext.ts', 'src/ext.ts', 'src/deep/nested/ext.ts']);
console.log('sorted:', results.map(function(r) { return r.path + ':' + r.score; }));
