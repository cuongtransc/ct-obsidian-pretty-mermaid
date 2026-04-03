const EXPAND_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 1 1 1 1 6"/><polyline points="10 15 15 15 15 10"/><line x1="1" y1="1" x2="6.5" y2="6.5"/><line x1="15" y1="15" x2="9.5" y2="9.5"/></svg>`;

export class ZoomModal {
	private overlay: HTMLElement | null = null;
	private scale: number = 1;
	private panX: number = 0;
	private panY: number = 0;
	private isPanning: boolean = false;
	private panStartX: number = 0;
	private panStartY: number = 0;
	private boundCloseOnEscape: ((e: KeyboardEvent) => void) | null = null;

	addExpandButton(element: HTMLElement) {
		element.addClass('pretty-mermaid-zoomable');

		const expandBtn = document.createElement('button');
		expandBtn.addClass('pretty-mermaid-expand-btn');
		expandBtn.setAttribute('aria-label', 'Expand diagram');
		expandBtn.innerHTML = EXPAND_ICON;
		expandBtn.addEventListener('click', (e: MouseEvent) => {
			e.stopPropagation();
			e.preventDefault();
			this.open(element);
		});

		element.style.position = 'relative';
		element.appendChild(expandBtn);
	}

	open(element: HTMLElement) {
		if (this.overlay) return;

		const svg = element.querySelector('svg');
		if (!svg) return;

		this.scale = 1;
		this.panX = 0;
		this.panY = 0;

		const overlay = document.createElement('div');
		overlay.addClass('pretty-mermaid-zoom-overlay');
		this.overlay = overlay;

		const container = document.createElement('div');
		container.addClass('pretty-mermaid-zoom-container');

		const svgClone = svg.cloneNode(true) as SVGElement;
		svgClone.removeAttribute('width');
		svgClone.removeAttribute('height');
		svgClone.style.width = '';
		svgClone.style.height = '';
		svgClone.addClass('pretty-mermaid-zoom-svg');
		container.appendChild(svgClone);

		const closeBtn = document.createElement('button');
		closeBtn.addClass('pretty-mermaid-zoom-close');
		closeBtn.setAttribute('aria-label', 'Close zoom view');
		closeBtn.innerHTML = '&times;';
		closeBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.close();
		});

		const controls = this.createZoomControls(container);

		overlay.appendChild(container);
		overlay.appendChild(closeBtn);
		overlay.appendChild(controls);

		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				this.close();
			}
		});

		container.addEventListener('wheel', (e) => {
			e.preventDefault();
			const delta = e.deltaY > 0 ? -0.1 : 0.1;
			this.zoomBy(delta, container);
		}, { passive: false });

		this.setupPanHandlers(container);

		this.boundCloseOnEscape = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				this.close();
			}
		};
		document.addEventListener('keydown', this.boundCloseOnEscape);

		document.body.appendChild(overlay);

		requestAnimationFrame(() => {
			overlay.addClass('pretty-mermaid-zoom-active');
		});
	}

	close() {
		if (!this.overlay) return;

		if (this.boundCloseOnEscape) {
			document.removeEventListener('keydown', this.boundCloseOnEscape);
			this.boundCloseOnEscape = null;
		}

		this.overlay.removeClass('pretty-mermaid-zoom-active');
		const overlay = this.overlay;
		setTimeout(() => {
			overlay.remove();
		}, 200);
		this.overlay = null;
	}

	private createZoomControls(container: HTMLElement): HTMLElement {
		const controls = document.createElement('div');
		controls.addClass('pretty-mermaid-zoom-controls');

		const zoomInBtn = document.createElement('button');
		zoomInBtn.textContent = '+';
		zoomInBtn.setAttribute('aria-label', 'Zoom in');
		zoomInBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.zoomBy(0.25, container);
		});

		const zoomResetBtn = document.createElement('button');
		zoomResetBtn.textContent = 'Reset';
		zoomResetBtn.setAttribute('aria-label', 'Reset zoom');
		zoomResetBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.scale = 1;
			this.panX = 0;
			this.panY = 0;
			this.applyTransform(container);
		});

		const zoomOutBtn = document.createElement('button');
		zoomOutBtn.textContent = '-';
		zoomOutBtn.setAttribute('aria-label', 'Zoom out');
		zoomOutBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.zoomBy(-0.25, container);
		});

		controls.appendChild(zoomInBtn);
		controls.appendChild(zoomResetBtn);
		controls.appendChild(zoomOutBtn);

		return controls;
	}

	private setupPanHandlers(container: HTMLElement) {
		container.addEventListener('mousedown', (e) => {
			if (e.button !== 0) return;
			this.isPanning = true;
			this.panStartX = e.clientX - this.panX;
			this.panStartY = e.clientY - this.panY;
			container.style.cursor = 'grabbing';
			e.preventDefault();
		});

		container.addEventListener('mousemove', (e) => {
			if (!this.isPanning) return;
			this.panX = e.clientX - this.panStartX;
			this.panY = e.clientY - this.panStartY;
			this.applyTransform(container);
		});

		const stopPan = () => {
			this.isPanning = false;
			container.style.cursor = 'grab';
		};
		container.addEventListener('mouseup', stopPan);
		container.addEventListener('mouseleave', stopPan);
	}

	private zoomBy(delta: number, container: HTMLElement) {
		this.scale = Math.max(0.1, Math.min(10, this.scale + delta));
		this.applyTransform(container);
	}

	private applyTransform(container: HTMLElement) {
		const svg = container.querySelector('svg');
		if (!svg) return;
		svg.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
	}
}
