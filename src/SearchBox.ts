/**
 * @file SearchBox component for Ctrl/Cmd+P file search
 * @author github1s
 */

import './SearchBox.css';
import { searchFiles, highlightMatch, FuzzyMatchResult } from './search-utils';

const SEARCH_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Zm-.82 4.74a6 6 0 1 1 1.06-1.06l3.04 3.04a.75.75 0 1 1-1.06 1.06l-3.04-3.04Z"/></svg>`;
const FILE_ICON_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M6 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V5.628a2 2 0 0 0-.586-1.414L9.786 1.586A2 2 0 0 0 8.372 1H6Zm-.5 2a.5.5 0 0 1 .5-.5h2v2a1 1 0 0 0 1 1h2.5v7a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V3Z"/></svg>`;

export class SearchBox {
	private visible = false;
	private files: string[] = [];
	private filesLoaded = false;
	private filesLoading = false;
	private selectedIndex = 0;
	private currentResults: FuzzyMatchResult[] = [];
	private overlayEl: HTMLDivElement;
	private containerEl: HTMLDivElement;
	private inputEl: HTMLInputElement;
	private resultsEl: HTMLDivElement;

	constructor(
		private scheme: string,
		private repository: string,
	) {
		const { overlayEl, containerEl, inputEl, resultsEl } = this.createDOM();
		this.overlayEl = overlayEl;
		this.containerEl = containerEl;
		this.inputEl = inputEl;
		this.resultsEl = resultsEl;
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

		const resultsEl = document.createElement('div');
		resultsEl.className = 'search-box-results';

		containerEl.appendChild(inputWrapper);
		containerEl.appendChild(resultsEl);

		return { overlayEl, containerEl, inputEl, resultsEl };
	}

	private bindEvents() {
		document.addEventListener('keydown', this.handleKeyDown);

		this.inputEl.addEventListener('input', () => {
			this.onInput();
		});

		this.containerEl.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				this.hide();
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
				this.selectedIndex = Array.from(items).indexOf(target);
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

	private async loadFileTree() {
		this.filesLoading = true;
		this.resultsEl.innerHTML = '<div class="search-box-loading">Loading file tree...</div>';

		try {
			const files = await this.fetchFileTree();
			this.files = files;
			this.filesLoaded = true;
			this.filesLoading = false;
			this.onInput();
		} catch {
			this.filesLoading = false;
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

		this.selectedIndex = 0;
		this.renderResults();
	}

	private renderResults() {
		if (this.currentResults.length === 0) {
			const query = this.inputEl.value.trim();
			this.resultsEl.innerHTML = query
				? '<div class="search-box-empty">No matching files</div>'
				: '<div class="search-box-empty">No files found</div>';
			return;
		}

		this.resultsEl.innerHTML = this.currentResults
			.map((result, index) => {
				const isSelected = index === this.selectedIndex ? ' selected' : '';
				const dirPath = result.path.includes('/') ? result.path.slice(0, result.path.lastIndexOf('/')) : '';
				const basename = result.path.slice(Math.max(result.path.lastIndexOf('/') + 1, 0));
				const highlightedPath = highlightMatch(basename, this.getMatchIndicesForBasename(result));
				const dirHtml = dirPath ? `<span class="search-box-file-dir">${escapeHtml(dirPath)}</span>` : '';

				return `<div class="search-box-result-item${isSelected}" data-path="${escapeHtml(result.path)}"><span class="search-box-file-icon">${FILE_ICON_SVG}</span><span class="search-box-file-path">${highlightedPath}</span>${dirHtml}</div>`;
			})
			.join('');
	}

	private getMatchIndicesForBasename(result: FuzzyMatchResult): number[] {
		if (!result.matchIndices.length) {
			return [];
		}

		const basenameStart = Math.max(result.path.lastIndexOf('/') + 1, 0);
		return result.matchIndices.filter((idx) => idx >= basenameStart).map((idx) => idx - basenameStart);
	}

	private selectNext() {
		if (this.currentResults.length === 0) {
			return;
		}
		this.selectedIndex = (this.selectedIndex + 1) % this.currentResults.length;
		this.renderResults();
		this.scrollToSelected();
	}

	private selectPrevious() {
		if (this.currentResults.length === 0) {
			return;
		}
		this.selectedIndex = (this.selectedIndex - 1 + this.currentResults.length) % this.currentResults.length;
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
		if (this.currentResults.length === 0 || this.selectedIndex >= this.currentResults.length) {
			return;
		}
		const filePath = this.currentResults[this.selectedIndex].path;
		this.openFile(filePath);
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
