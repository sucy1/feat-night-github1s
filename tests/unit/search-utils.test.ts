import { fuzzyMatch, searchFiles, highlightMatch, groupResultsByDirectory } from '../../src/search-utils';

describe('fuzzyMatch', () => {
	it('should match exact file name', () => {
		const result = fuzzyMatch('extension.ts', 'extension.ts');
		expect(result).not.toBeNull();
		expect(result!.matchIndices.length).toBe('extension.ts'.length);
	});

	it('should match partial query characters in order', () => {
		const result = fuzzyMatch('ext', 'extension.ts');
		expect(result).not.toBeNull();
		expect(result!.matchIndices).toEqual([0, 1, 2]);
	});

	it('should return null when not all characters match', () => {
		const result = fuzzyMatch('xyz', 'extension.ts');
		expect(result).toBeNull();
	});

	it('should match non-consecutive characters', () => {
		const result = fuzzyMatch('ets', 'extension.ts');
		expect(result).not.toBeNull();
	});

	it('should be case insensitive', () => {
		const result = fuzzyMatch('EXT', 'extension.ts');
		expect(result).not.toBeNull();
	});

	it('should handle empty query', () => {
		const result = fuzzyMatch('', 'src/main.ts');
		expect(result).not.toBeNull();
		expect(result!.matchIndices).toEqual([]);
	});

	it('should return null when query is longer than path', () => {
		const result = fuzzyMatch('verylongquerystring', 'a.ts');
		expect(result).toBeNull();
	});

	it('should score path separator matches higher', () => {
		const afterSep = fuzzyMatch('ut', 'src/utils.ts');
		const midWord = fuzzyMatch('ut', 'output.ts');

		expect(afterSep).not.toBeNull();
		expect(midWord).not.toBeNull();
		expect(afterSep!.score).toBeGreaterThan(midWord!.score);
	});

	it('should score consecutive character matches higher', () => {
		const consecutive = fuzzyMatch('ext', 'extension.ts');
		const scattered = fuzzyMatch('etn', 'extension.ts');

		expect(consecutive).not.toBeNull();
		expect(scattered).not.toBeNull();
		expect(consecutive!.score).toBeGreaterThan(scattered!.score);
	});

	it('should score exact basename match highest', () => {
		const exactMatch = fuzzyMatch('extension.ts', 'src/extension.ts');
		const partialMatch = fuzzyMatch('ext', 'src/extension.ts');

		expect(exactMatch!.score).toBeGreaterThan(partialMatch!.score);
	});
});

describe('searchFiles', () => {
	const files = [
		'src/extension.ts',
		'src/config.ts',
		'src/helpers/util.ts',
		'src/providers/file-search.ts',
		'src/providers/text-search.ts',
		'src/commands/editor.ts',
		'src/commands/global.ts',
		'README.md',
		'package.json',
		'tsconfig.json',
		'src/views/commit-list.ts',
		'src/views/code-review-list.ts',
	];

	it('should return empty results for no matches', () => {
		const results = searchFiles('zzzzz', files);
		expect(results).toEqual([]);
	});

	it('should return all files for empty query (up to maxResults)', () => {
		const results = searchFiles('', files);
		expect(results.length).toBe(files.length);
	});

	it('should return matching files sorted by score', () => {
		const results = searchFiles('ext', files);
		const paths = results.map((r) => r.path);

		expect(paths).toContain('src/extension.ts');
		expect(paths.length).toBeGreaterThan(0);
	});

	it('should respect maxResults parameter', () => {
		const results = searchFiles('', files, 3);
		expect(results.length).toBe(3);
	});

	it('should find files by partial path match', () => {
		const results = searchFiles('prov/file', files);
		expect(results.length).toBeGreaterThan(0);
		expect(results[0].path).toContain('providers');
	});

	it('should prefer shorter paths over deeper paths', () => {
		const testFiles = ['ext.ts', 'src/ext.ts', 'src/deep/nested/ext.ts'];
		const r0 = fuzzyMatch('ext', testFiles[0]);
		const r1 = fuzzyMatch('ext', testFiles[1]);
		const r2 = fuzzyMatch('ext', testFiles[2]);
		expect(r0!.score).toBeGreaterThan(r1!.score);
		expect(r1!.score).toBeGreaterThan(r2!.score);
		const results = searchFiles('ext', testFiles);
		expect(results[0].path).toBe('ext.ts');
	});
});

describe('highlightMatch', () => {
	it('should highlight matched characters', () => {
		const result = highlightMatch('extension.ts', [0, 1, 2]);
		expect(result).toBe('<strong>e</strong><strong>x</strong><strong>t</strong>ension.ts');
	});

	it('should return plain text for no matches', () => {
		const result = highlightMatch('extension.ts', []);
		expect(result).toBe('extension.ts');
	});

	it('should escape HTML in file paths', () => {
		const result = highlightMatch('file<1>.ts', [0]);
		expect(result).toContain('&lt;');
		expect(result).toContain('&gt;');
	});

	it('should highlight non-consecutive matches', () => {
		const result = highlightMatch('config.ts', [0, 3]);
		expect(result).toBe('<strong>c</strong>on<strong>f</strong>ig.ts');
	});
});

describe('groupResultsByDirectory', () => {
	it('should group files by directory', () => {
		const results = [
			{ path: 'src/a.ts', score: 10, matchIndices: [] },
			{ path: 'src/b.ts', score: 8, matchIndices: [] },
			{ path: 'README.md', score: 15, matchIndices: [] },
		];

		const grouped = groupResultsByDirectory(results);
		expect(grouped.length).toBe(2);
		expect(grouped[0].directory).toBe('');
		expect(grouped[0].results.length).toBe(1);
		expect(grouped[0].results[0].path).toBe('README.md');
		expect(grouped[1].directory).toBe('src');
		expect(grouped[1].results.length).toBe(2);
		expect(grouped[1].results[0].path).toBe('src/a.ts');
		expect(grouped[1].results[1].path).toBe('src/b.ts');
	});

	it('should sort groups by depth first then alphabetically', () => {
		const results = [
			{ path: 'src/providers/a.ts', score: 5, matchIndices: [] },
			{ path: 'src/a.ts', score: 5, matchIndices: [] },
			{ path: 'test/z.ts', score: 5, matchIndices: [] },
			{ path: 'README.md', score: 5, matchIndices: [] },
		];

		const grouped = groupResultsByDirectory(results);
		expect(grouped.map((g) => g.directory)).toEqual(['', 'src', 'test', 'src/providers']);
	});

	it('should sort results within each group by score descending', () => {
		const results = [
			{ path: 'src/b.ts', score: 3, matchIndices: [] },
			{ path: 'src/a.ts', score: 10, matchIndices: [] },
			{ path: 'src/c.ts', score: 7, matchIndices: [] },
		];

		const grouped = groupResultsByDirectory(results);
		expect(grouped.length).toBe(1);
		expect(grouped[0].results.map((r) => r.path)).toEqual(['src/a.ts', 'src/c.ts', 'src/b.ts']);
	});

	it('should handle empty input', () => {
		expect(groupResultsByDirectory([])).toEqual([]);
	});

	it('should handle root-level files with no directories', () => {
		const results = [
			{ path: 'a.ts', score: 1, matchIndices: [] },
			{ path: 'b.ts', score: 2, matchIndices: [] },
		];
		const grouped = groupResultsByDirectory(results);
		expect(grouped.length).toBe(1);
		expect(grouped[0].directory).toBe('');
		expect(grouped[0].results.map((r) => r.path)).toEqual(['b.ts', 'a.ts']);
	});

	it('should handle deeply nested files', () => {
		const results = [
			{ path: 'a/b/c/d.ts', score: 1, matchIndices: [] },
			{ path: 'a/b/x.ts', score: 2, matchIndices: [] },
		];

		const grouped = groupResultsByDirectory(results);
		expect(grouped.length).toBe(2);
		expect(grouped[0].directory).toBe('a/b');
		expect(grouped[1].directory).toBe('a/b/c');
	});
});
