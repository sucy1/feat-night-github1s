/**
 * @file SearchBox component for Ctrl/Cmd+P file search
 * @author github1s
 */

import './SearchBox.css';
import { searchFiles, highlightMatch, FuzzyMatchResult, groupResultsByDirectory, GroupedResult } from './search-utils';

const SEARCH_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Zm-.82 4.74a6 6 0 1 1 1.06-1.06l3.04 3.04a.75.75 0 1 1-1.06 1.06l-3.04-3.04Z"/></svg>`;
const FILE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M6 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V5.628a2 2 0 0 0-.586-1.414L9.786 1.586A2 2 0 0 0 8.372 1H6Zm-.5 2a.5.5 0 0 1 .5-.5h2v2a1 1 0 0 0 1 1h2.5v7a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V3Z"/></svg>`;
const FOLDER_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M1 3.5A1.5 1.5 0 0 1 2.5 2h3.382a.5.5 0 0 1 .384.176L7.555 3.5h5.945a.5.5 0 0 1 .5.5v7.5A1.5 1.5 0 0 1 12.5 13h-10A1.5 1.5 0 0 1 1 11.5v-8Zm1.5-.5a.5.5 0 0 0-.5.5v1h4.098L5.118 3.176A.5.5 0 0 0 4.882 3H2.5Z"/></svg>`;
const REFRESH_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor" title="Refresh"><path d="M8 2a6 6 0 0 0-4.95 9.293.75.75 0 0 0 1.154-.96A4.5 4.5 0 1 1 8 12.5a4.48 4.48 0 0 1-3.182-1.318l.572-.572a.75.75 0 1 0-1.06-1.06L2.25 10.64V13a.75.75 0 0 0 1.5 0v-1.327A6 6 0 0 0 8 14 6 6 0 1 0 8 2Z"/></svg>`;

export class SearchBox {
	private visible = false;
	private files: string[] = [];
	private filesLoaded = false;
	private filesLoading = false;
	private selectedIndex = 0;
	private currentResults: FuzzyMatchResult[] = [];
	private currentGrouped: GroupedResult[] = [];
	private flatItems: { type: 'group' | 'item'; groupIdx?: number; itemIdx?: number; path?: string }[] = [];
	private overlayEl: HTMLDivElement;
	private containerEl: HTMLDivElement;
	private inputEl: HTMLInputElement;
	private resultsEl: HTMLDivElement;
	private refreshBtnEl: HTMLButtonElement;
	private fileTreeListener?: () => void;

	constructor(
		private scheme: string,
		private repository: string,
	) {
		const { overlayEl, containerEl, inputEl, resultsEl, refreshBtnEl } = this.createDOM();
		this.overlayEl = overlayEl;
		this.containerEl = containerEl;
		this.inputEl = inputEl;
		this.resultsEl = resultsEl;
		this.refreshBtnEl = refreshBtnEl;
		document.body.appendChild(this.overlayEl);
		document.body.appendChild(this.containerEl);
		this.bindEvents();
	}

	private createDOM() {
		const overlayEl = document.createElement('div');
		overlayEl.className = 'search-box-overlay';
		overlayEl.addEventListener('click', () => this.hide());

		const containerEl = document.createElement('div');
		containerEl.className = 'search-box-container';
		containerEl.setAttribute('role', 'dialog');
		containerEl.setAttribute('aria-label', 'Search files by name');

		const inputWrapper = document.createElement('div');
		inputWrapper.className = 'search-box-input-wrapper';

		const iconEl = document.createElement('span');
		iconEl.className = 'search-box-icon';
		iconEl.innerHTML = SEARCH_ICON_SVG;
		inputWrapper.appendChild(iconEl);

		const inputEl = document.createElement('input');
		inputEl.className = 'search-box-input';
		inputEl.type = 'text';
		inputEl.placeholder = 'Search files by name (type to search)';
		inputEl.autocomplete = 'off';
		inputEl.autocapitalize = 'off';
		inputEl.spellcheck = false;
		inputWrapper.appendChild(inputEl);

		const refreshBtnEl = document.createElement('button');
		refreshBtnEl.className = 'search-box-refresh-btn';
		refreshBtnEl.type = 'button';
		refreshBtnEl.title = 'Refresh file tree (Ctrl/Cmd+R)';
		refreshBtnEl.innerHTML = REFRESH_ICON_SVG;
		inputWrapper.appendChild(refreshBtnEl);

		const resultsEl = document.createElement('div');
		resultsEl.className = 'search-box-results';

		containerEl.appendChild(inputWrapper);
		containerEl.appendChild(resultsEl);

		return { overlayEl, containerEl, inputEl, resultsEl, refreshBtnEl };
	}

	private bindEvents() {
		document.addEventListener('keydown', this.handleKeyDown);

		this.inputEl.addEventListener('input', () => {
			this.onInput();
		});

		this.refreshBtnEl.addEventListener('click', (e) => {
			e.preventDefault();
			e.stopPropagation();
			this.refreshFileTree();
		});

		this.containerEl.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				this.hide();
				return;
			}
			if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
				e.preventDefault();
				e.stopPropagation();
				this.refreshFileTree();
				return;
			}
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				this.selectNext();
				return;
			}
			if (e.key === 'ArrowUp') {
				e.preventDefault();
				this.selectPrevious();
				return;
			}
			if (e.key === 'Enter') {
				e.preventDefault();
				this.openSelectedFile();
				return;
			}
		});

		this.resultsEl.addEventListener('click', (e) => {
			const target = (e.target as HTMLElement).closest('.search-box-result-item') as HTMLElement | null;
			if (target?.dataset.path) {
				this.openFile(target.dataset.path);
			}
		});

		this.resultsEl.addEventListener('mousemove', (e) => {
			const target = (e.target as HTMLElement).closest('.search-box-result-item') as HTMLElement | null;
			if (target) {
				const items = this.resultsEl.querySelectorAll('.search-box-result-item');
				items.forEach((item) => item.classList.remove('selected'));
				target.classList.add('selected');
				const flatIdx = this.flatItems.findIndex((item) => item.type === 'item' && item.path === target.dataset.path);
				if (flatIdx >= 0) {
					this.selectedIndex = flatIdx;
				}
			}
		});
	}

	private handleKeyDown = (e: KeyboardEvent) => {
		if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
			e.preventDefault();
			e.stopPropagation();
			if (this.visible) {
				this.hide();
			} else {
				this.show();
			}
		}
	};

	private show() {
		this.visible = true;
		this.overlayEl.classList.add('visible');
		this.containerEl.style.display = 'block';
		this.inputEl.value = '';
		this.selectedIndex = 0;
		this.currentResults = [];
		this.currentGrouped = [];
		this.flatItems = [];
		this.resultsEl.innerHTML = '';

		if (!this.filesLoaded && !this.filesLoading) {
			this.loadFileTree();
		} else if (this.filesLoaded) {
			this.onInput();
		}

		requestAnimationFrame(() => {
			this.inputEl.focus();
		});
	}

	private hide() {
		this.visible = false;
		this.overlayEl.classList.remove('visible');
		this.containerEl.style.display = 'none';
		this.inputEl.value = '';
	}

	/**
	 *
	 */
	public refreshFileTree() {
		this.filesLoaded = false;
		this.files = [];
		this.loadFileTree();
	}

	/**
	 *
	 * @param listener
	 */
	public onFileTreeChange(listener: () => void) {
		this.fileTreeListener = listener;
	}

	private async loadFileTree() {
		this.filesLoading = true;
		this.resultsEl.innerHTML = '<div class="search-box-loading">Loading file tree...</div>';
		this.refreshBtnEl.style.opacity = this.filesLoading ? '0.4' : '0.6';
		(this.refreshBtnEl as HTMLButtonElement).disabled = this.filesLoading;

		try {
			const files = await this.fetchFileTree();
			this.files = files;
			this.filesLoaded = true;
			this.filesLoading = false;
			this.refreshBtnEl.style.opacity = '0.6';
			(this.refreshBtnEl as HTMLButtonElement).disabled = false;
			if (this.fileTreeListener) {
				this.fileTreeListener();
			}
			this.onInput();
		} catch {
			this.filesLoading = false;
			this.refreshBtnEl.style.opacity = '0.6';
			(this.refreshBtnEl as HTMLButtonElement).disabled = false;
			this.resultsEl.innerHTML = '<div class="search-box-empty">Failed to load file tree</div>';
		}
	}

	private async fetchFileTree(): Promise<string[]> {
		const [owner, repo] = this.repository.split('/');

		if (this.scheme === 'gitlab1s') {
			return this.fetchGitLabFileTree(owner, repo);
		}

		return this.fetchGitHubFileTree(owner, repo);
	}

	private async fetchGitHubFileTree(owner: string, repo: string): Promise<string[]> {
		const ref = this.getCurrentRef();
		const apiBase = this.getGitHubApiBase();
		const url = `${apiBase}/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`;

		const headers: Record<string, string> = {
			Accept: 'application/vnd.github.v3+json',
		};

		const response = await fetch(url, { headers });

		if (!response.ok) {
			throw new Error(`GitHub API error: ${response.status}`);
		}

		const data = await response.json();
		return (data.tree || [])
			.filter((item: { type: string }) => item.type === 'blob')
			.map((item: { path: string }) => item.path);
	}

	private async fetchGitLabFileTree(owner: string, repo: string): Promise<string[]> {
		const ref = this.getCurrentRef();
		const projectPath = encodeURIComponent(`${owner}/${repo}`);
		const apiBase = this.getGitLabApiBase();
		const allFiles: string[] = [];
		let page = 1;
		const perPage = 100;

		while (true) {
			const url = `${apiBase}/projects/${projectPath}/repository/tree?ref=${ref}&recursive=true&per_page=${perPage}&page=${page}`;
			const response = await fetch(url);

			if (!response.ok) {
				throw new Error(`GitLab API error: ${response.status}`);
			}

			const data = await response.json();
			for (const item of data) {
				if (item.type === 'blob') {
					allFiles.push(item.path);
				}
			}

			if (data.length < perPage) {
				break;
			}
			page++;
		}

		return allFiles;
	}

	private getGitHubApiBase(): string {
		const origin = GITHUB_ORIGIN || 'https://github.com';
		if (origin === 'https://github.com') {
			return 'https://api.github.com';
		}
		return `${origin}/api/v3`;
	}

	private getGitLabApiBase(): string {
		const origin = GITLAB_ORIGIN || 'https://gitlab.com';
		return `${origin}/api/v4`;
	}

	private getCurrentRef(): string {
		const pathParts = window.location.pathname.split('/').filter(Boolean);
		const blobOrTreeIndex = pathParts.findIndex((p) => p === 'blob' || p === 'tree');

		if (blobOrTreeIndex >= 0 && pathParts[blobOrTreeIndex + 1]) {
			return pathParts[blobOrTreeIndex + 1];
		}

		return 'HEAD';
	}

	private onInput() {
		const query = this.inputEl.value.trim();

		if (!this.filesLoaded) {
			return;
		}

		if (!query && this.files.length > 0) {
			this.currentResults = this.files.slice(0, 50).map((path) => ({ path, score: 0, matchIndices: [] }));
		} else {
			this.currentResults = searchFiles(query, this.files);
		}

		this.currentGrouped = groupResultsByDirectory(this.currentResults);
		this.flatItems = this.buildFlatItems(this.currentGrouped);
		this.selectedIndex = this.findFirstSelectableIndex();
		this.renderResults();
	}

	private buildFlatItems(
		grouped: GroupedResult[],
	): { type: 'group' | 'item'; groupIdx?: number; itemIdx?: number; path?: string }[] {
		const flat: { type: 'group' | 'item'; groupIdx?: number; itemIdx?: number; path?: string }[] = [];
		for (let g = 0; g < grouped.length; g++) {
			flat.push({ type: 'group', groupIdx: g });
			for (let i = 0; i < grouped[g].results.length; i++) {
				flat.push({ type: 'item', groupIdx: g, itemIdx: i, path: grouped[g].results[i].path });
			}
		}
		return flat;
	}

	private findFirstSelectableIndex(): number {
		for (let i = 0; i < this.flatItems.length; i++) {
			if (this.flatItems[i].type === 'item') {
				return i;
			}
		}
		return 0;
	}

	private renderResults() {
		if (this.currentResults.length === 0) {
			const query = this.inputEl.value.trim();
			this.resultsEl.innerHTML = query
				? '<div class="search-box-empty">No matching files</div>'
				: '<div class="search-box-empty">No files found</div>';
			return;
		}

		let html = '';
		for (let g = 0; g < this.currentGrouped.length; g++) {
			const group = this.currentGrouped[g];
			const dirLabel = group.directory || '(root)';
			html += `<div class="search-box-group-header" data-group-idx="${g}"><span class="search-box-folder-icon">${FOLDER_ICON_SVG}</span><span class="search-box-group-label">${escapeHtml(dirLabel)}</span><span class="search-box-group-count">${group.results.length}</span></div>`;

			for (let i = 0; i < group.results.length; i++) {
				const result = group.results[i];
				const flatIdx = this.flatItems.findIndex(
					(item) => item.type === 'item' && item.groupIdx === g && item.itemIdx === i,
				);
				const isSelected = flatIdx === this.selectedIndex ? ' selected' : '';
				const basename = result.path.slice(result.path.lastIndexOf('/') + 1);
				const highlightedPath = highlightMatch(basename, this.getMatchIndicesForBasename(result));
				const fullDir = result.path.includes('/') ? result.path.slice(0, result.path.lastIndexOf('/')) : '';
				const dirHtml = fullDir ? `<span class="search-box-file-dir">${escapeHtml(fullDir)}</span>` : '';

				html += `<div class="search-box-result-item${isSelected}" data-path="${escapeHtml(result.path)}" data-group-idx="${g}" data-item-idx="${i}"><span class="search-box-file-icon">${FILE_ICON_SVG}</span><span class="search-box-file-path">${highlightedPath}</span>${dirHtml}</div>`;
			}
		}

		this.resultsEl.innerHTML = html;
	}

	private getMatchIndicesForBasename(result: FuzzyMatchResult): number[] {
		if (!result.matchIndices.length) {
			return [];
		}

		const basenameStart = result.path.lastIndexOf('/') + 1;
		return result.matchIndices.filter((idx) => idx >= basenameStart).map((idx) => idx - basenameStart);
	}

	private selectNext() {
		if (this.flatItems.length === 0) {
			return;
		}
		for (let i = this.selectedIndex + 1; i < this.flatItems.length; i++) {
			if (this.flatItems[i].type === 'item') {
				this.selectedIndex = i;
				this.renderResults();
				this.scrollToSelected();
				return;
			}
		}
		this.selectedIndex = this.findFirstSelectableIndex();
		this.renderResults();
		this.scrollToSelected();
	}

	private selectPrevious() {
		if (this.flatItems.length === 0) {
			return;
		}
		for (let i = this.selectedIndex - 1; i >= 0; i--) {
			if (this.flatItems[i].type === 'item') {
				this.selectedIndex = i;
				this.renderResults();
				this.scrollToSelected();
				return;
			}
		}
		for (let i = this.flatItems.length - 1; i >= 0; i--) {
			if (this.flatItems[i].type === 'item') {
				this.selectedIndex = i;
				break;
			}
		}
		this.renderResults();
		this.scrollToSelected();
	}

	private scrollToSelected() {
		const selectedEl = this.resultsEl.querySelector('.search-box-result-item.selected') as HTMLElement | null;
		if (selectedEl) {
			selectedEl.scrollIntoView({ block: 'nearest' });
		}
	}

	private openSelectedFile() {
		const flat = this.flatItems[this.selectedIndex];
		if (!flat || flat.type !== 'item' || flat.path === undefined) {
			return;
		}
		this.openFile(flat.path);
	}

	private openFile(filePath: string) {
		this.hide();

		const vscode = globalThis._VSCODE_WEB_SEARCHBOX;
		if (vscode?.commands?.executeCommand) {
			vscode.commands.executeCommand('vscode.open', {
				scheme: this.scheme,
				authority: '',
				path: `/${filePath}`,
			});
		}
	}

	public destroy() {
		document.removeEventListener('keydown', this.handleKeyDown);
		this.overlayEl.remove();
		this.containerEl.remove();
	}
}

/**
 *
 * @param text
 */
function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
