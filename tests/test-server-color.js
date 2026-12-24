const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`
<!DOCTYPE html>
<html>
<head>
    <title>Pretty Mermaid - Color Override Test</title>
    <script src="https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js"></script>
    <link rel="stylesheet" href="/styles.css">
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .mermaid { border: 1px solid #ccc; margin: 20px 0; max-width: 800px; }
    </style>
</head>
<body>
    <h1>Color Override & Sizing Test</h1>

    <div class="test-section">
        <h2>Flowchart (multi-node for palette rotation)</h2>
        <div class="mermaid" id="flowchart">
graph TD
    A[Start] --> B[Process]
    B --> C{Decision}
    C -->|Yes| D[Action A]
    C -->|No| E[Action B]
    D --> F[End]
    E --> F
        </div>
    </div>

    <div class="test-section">
        <h2>Sequence Diagram (actors)</h2>
        <div class="mermaid" id="sequence">
sequenceDiagram
    Alice->>Bob: Hello
    Bob->>Charlie: Hi there
    Charlie-->>Alice: Hey!
        </div>
    </div>

    <div class="test-section">
        <h2>Subgraph Diagram</h2>
        <div class="mermaid" id="subgraph">
graph TB
    subgraph "Frontend"
        A[React App]
        B[State]
    end
    subgraph "Backend"
        C[API]
        D[DB]
    end
    A --> C
        </div>
    </div>

    <script>
        mermaid.initialize({
            startOnLoad: true,
            theme: 'default'
        });

        // Classic theme palette (matches src/themes.ts)
        const CLASSIC_PALETTE = [
            ['#ECECFF', '#9370DB'],
            ['#ffffde', '#aaaa33'],
            ['#E8F5E9', '#4CAF50'],
            ['#FFF3E0', '#FF9800'],
            ['#FCE4EC', '#E91E63'],
            ['#E3F2FD', '#2196F3'],
            ['#FFF8E1', '#FFC107'],
            ['#F3E5F5', '#9C27B0'],
        ];

        // Mirrors applyMultiColorElements from main.ts
        function colorFlowchartNodes(svg, palette) {
            const nodes = svg.querySelectorAll('.node');
            nodes.forEach((node, index) => {
                const colorIndex = index % palette.length;
                const [fill, stroke] = palette[colorIndex];
                const shapes = node.querySelectorAll('rect, circle, ellipse, polygon');
                shapes.forEach((shape) => {
                    shape.style.setProperty('fill', fill, 'important');
                    shape.style.setProperty('stroke', stroke, 'important');
                });
            });
        }

        function colorElements(svg, selector, palette, hasTopBottom) {
            const elements = svg.querySelectorAll(selector);
            if (elements.length === 0) return;
            const count = hasTopBottom ? Math.ceil(elements.length / 2) : elements.length;
            elements.forEach((el, index) => {
                const itemIndex = hasTopBottom ? (index % count) : index;
                const colorIndex = itemIndex % palette.length;
                const [fill, stroke] = palette[colorIndex];
                el.style.setProperty('fill', fill, 'important');
                el.style.setProperty('stroke', stroke, 'important');
            });
        }

        function applyMultiColorElements(mermaidEl, palette) {
            const svg = mermaidEl.querySelector('svg');
            if (!svg) return;

            colorElements(svg, 'rect.actor', palette, true);

            const actorLines = svg.querySelectorAll('line.actor-line');
            actorLines.forEach((line, index) => {
                const colorIndex = index % palette.length;
                const [, stroke] = palette[colorIndex];
                line.style.setProperty('stroke', stroke, 'important');
                line.style.setProperty('stroke-width', '1.5px', 'important');
                line.style.setProperty('stroke-dasharray', '4,4', 'important');
            });

            colorFlowchartNodes(svg, palette);
            colorElements(svg, '.classGroup rect', palette, false);
            colorElements(svg, '.statediagram-state rect', palette, false);
            colorElements(svg, '.cluster rect', palette, false);
        }

        // Simulate enhanceMermaidDiagram (no markUserStyledElements, no expandSvgViewBox)
        window.__applyPluginStyles = function() {
            const mermaidElements = document.querySelectorAll('.mermaid');
            mermaidElements.forEach(el => {
                if (el.classList.contains('pretty-mermaid-enhanced')) return;
                const svg = el.querySelector('svg');
                if (!svg || svg.childElementCount === 0) return;

                el.classList.add('pretty-mermaid-enhanced');
                el.classList.add('pretty-mermaid-classic');
                applyMultiColorElements(el, CLASSIC_PALETTE);
            });
        };

        // Simulate refreshAllMermaidDiagrams
        window.__refreshPluginStyles = function() {
            const enhanced = document.querySelectorAll('.pretty-mermaid-enhanced');
            enhanced.forEach(el => {
                el.classList.remove('pretty-mermaid-enhanced');
                el.classList.remove('pretty-mermaid-classic');
                el.classList.remove('pretty-mermaid-monochrome');
            });

            const mermaidElements = document.querySelectorAll('.mermaid');
            mermaidElements.forEach(el => {
                if (el.classList.contains('pretty-mermaid-enhanced')) return;
                const svg = el.querySelector('svg');
                if (!svg || svg.childElementCount === 0) return;

                el.classList.add('pretty-mermaid-enhanced');
                el.classList.add('pretty-mermaid-classic');
                applyMultiColorElements(el, CLASSIC_PALETTE);
            });
        };
    </script>
</body>
</html>
    `);
  } else if (req.url === '/styles.css') {
    const cssPath = path.join(root, 'src/styles.css');
    if (fs.existsSync(cssPath)) {
      res.writeHead(200, { 'Content-Type': 'text/css' });
      res.end(fs.readFileSync(cssPath));
    } else {
      res.writeHead(404);
      res.end('CSS not found');
    }
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(3001, 'localhost', () => {
  console.log('Color override test server at http://localhost:3001');
});
