import { showExportMenu, type ExportContext } from './export';

const DOWNLOAD_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v9"/><polyline points="4 7 8 11 12 7"/><line x1="2" y1="14" x2="14" y2="14"/></svg>`;

export class DiagramButtons {
	addExportButton(element: HTMLElement, provide: () => ExportContext) {
		element.addClass('pretty-mermaid-zoomable');

		if (element.querySelector('.pretty-mermaid-download-btn')) return;

		const dlBtn = document.createElement('button');
		dlBtn.addClass('pretty-mermaid-download-btn');
		dlBtn.setAttribute('aria-label', 'Export diagram');
		dlBtn.innerHTML = DOWNLOAD_ICON;
		dlBtn.addEventListener('click', (e: MouseEvent) => {
			e.stopPropagation();
			e.preventDefault();
			showExportMenu(e, element, provide);
		});

		element.style.position = 'relative';
		element.appendChild(dlBtn);
	}
}
