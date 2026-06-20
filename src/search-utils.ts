/**
 * @file Fuzzy matching utilities for file search
 * @author github1s
 */

export interface FuzzyMatchResult {
	path: string;
	score: number;
	matchIndices: number[];
}

export interface GroupedResult {
	directory: string;
	results: FuzzyMatchResult[];
}

const CHAR_SCORE_MATCH = 1;
const CHAR_SCORE_CONSECUTIVE = 3;
const CHAR_SCORE_WORD_START = 5;
const CHAR_SCORE_PATH_SEPARATOR = 4;
const CHAR_SCORE_START_OF_STRING = 4;
const CHAR_SCORE_EXACT_BASENAME = 10;
const CHAR_PENALTY_DISTANCE = 0.1;
const PATH_DEPTH_PENALTY = 2;

/**
 *
 * @param char
 */
function isWordStartChar(char: string): boolean {
	return /[A-Z]/.test(char) || /[_\-./]/.test(char);
}

/**
 *
 * @param char
 */
function isPathSeparator(char: string): boolean {
	return char === '/';
}

/**
 *
 * @param query
 * @param filePath
 */
export function fuzzyMatch(query: string, filePath: string): FuzzyMatchResult | null {
	if (!query) {
		return { path: filePath, score: 0, matchIndices: [] };
	}

	const lowerQuery = query.toLowerCase();
	const lowerPath = filePath.toLowerCase();
	const queryLen = lowerQuery.length;
	const pathLen = lowerPath.length;

	if (queryLen > pathLen) {
		return null;
	}

	let qi = 0;
	const matchIndices: number[] = [];
	const matchScores: number[] = [];

	for (let pi = 0; pi < pathLen && qi < queryLen; pi++) {
		if (lowerPath[pi] === lowerQuery[qi]) {
			matchIndices.push(pi);

			let score = CHAR_SCORE_MATCH;

			if (pi === 0) {
				score = CHAR_SCORE_START_OF_STRING;
			} else if (pi > 0) {
				const prevChar = filePath[pi - 1];
				if (isPathSeparator(prevChar)) {
					score = CHAR_SCORE_PATH_SEPARATOR;
				} else if (isWordStartChar(filePath[pi]) && !isWordStartChar(prevChar)) {
					score = CHAR_SCORE_WORD_START;
				} else if (matchIndices.length > 1) {
					const prevMatchIdx = matchIndices[matchIndices.length - 2];
					if (pi === prevMatchIdx + 1) {
						score = CHAR_SCORE_CONSECUTIVE;
					}
				}

				const distance = pi - (matchIndices.length > 1 ? matchIndices[matchIndices.length - 2] : 0);
				score -= distance * CHAR_PENALTY_DISTANCE;
			}

			matchScores.push(score);
			qi++;
		}
	}

	if (qi < queryLen) {
		return null;
	}

	const basename = filePath.slice(filePath.lastIndexOf('/') + 1);
	const lowerBasename = basename.toLowerCase();
	const depth = (filePath.match(/\//g) || []).length;

	let totalScore = matchScores.reduce((sum, s) => sum + s, 0);

	if (lowerBasename === lowerQuery) {
		totalScore += CHAR_SCORE_EXACT_BASENAME * queryLen;
	} else if (lowerBasename.startsWith(lowerQuery)) {
		totalScore += CHAR_SCORE_EXACT_BASENAME * queryLen * 0.7;
	}

	totalScore -= depth * PATH_DEPTH_PENALTY;

	return { path: filePath, score: totalScore, matchIndices };
}

/**
 *
 * @param query
 * @param files
 * @param maxResults
 */
export function searchFiles(query: string, files: string[], maxResults = 50): FuzzyMatchResult[] {
	if (!query) {
		return files.slice(0, maxResults).map((path) => ({ path, score: 0, matchIndices: [] }));
	}

	const results: FuzzyMatchResult[] = [];

	for (const file of files) {
		const result = fuzzyMatch(query, file);
		if (result) {
			results.push(result);
		}
	}

	results.sort((a, b) => b.score - a.score);

	return results.slice(0, maxResults);
}

/**
 *
 * @param results
 */
export function groupResultsByDirectory(results: FuzzyMatchResult[]): GroupedResult[] {
	const groups = new Map<string, FuzzyMatchResult[]>();

	for (const result of results) {
		const dir = getDirname(result.path);
		if (!groups.has(dir)) {
			groups.set(dir, []);
		}
		groups.get(dir)!.push(result);
	}

	const grouped: GroupedResult[] = Array.from(groups.entries()).map(([directory, dirResults]) => ({
		directory,
		results: dirResults.sort((a, b) => b.score - a.score),
	}));

	grouped.sort((a, b) => {
		const depthA = a.directory ? a.directory.split('/').length : 0;
		const depthB = b.directory ? b.directory.split('/').length : 0;
		if (depthA !== depthB) {
			return depthA - depthB;
		}
		return a.directory.localeCompare(b.directory);
	});

	return grouped;
}

/**
 *
 * @param filePath
 */
function getDirname(filePath: string): string {
	const idx = filePath.lastIndexOf('/');
	return idx >= 0 ? filePath.slice(0, idx) : '';
}

/**
 *
 * @param filePath
 * @param matchIndices
 */
export function highlightMatch(filePath: string, matchIndices: number[]): string {
	if (!matchIndices.length) {
		return escapeHtml(filePath);
	}

	let result = '';
	let lastIdx = 0;

	for (const idx of matchIndices) {
		result += escapeHtml(filePath.slice(lastIdx, idx));
		result += '<strong>' + escapeHtml(filePath[idx]) + '</strong>';
		lastIdx = idx + 1;
	}

	result += escapeHtml(filePath.slice(lastIdx));
	return result;
}

/**
 *
 * @param text
 */
function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
