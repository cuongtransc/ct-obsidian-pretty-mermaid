const http = require('http');
const fs = require('fs');
const path = require('path');

const e2eDir = __dirname;
const rootDir = path.resolve(e2eDir, '..', '..');

const server = http.createServer((req, res) => {
  const routes = {
    '/': () => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(fs.readFileSync(path.join(e2eDir, 'test-page.html')));
    },
    '/plugin-bundle.js': () => {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(fs.readFileSync(path.join(e2eDir, 'plugin-bundle.js')));
    },
    '/pele': () => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(fs.readFileSync(path.join(e2eDir, 'pele-page.html')));
    },
    '/pele-bundle.js': () => {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(fs.readFileSync(path.join(e2eDir, 'pele-bundle.js')));
    },
    '/obsidian-mermaid-vars.css': () => {
      res.writeHead(200, { 'Content-Type': 'text/css' });
      res.end(fs.readFileSync(path.join(e2eDir, 'obsidian-mermaid-vars.css')));
    },
    '/obsidian-mock.js': () => {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(fs.readFileSync(path.join(e2eDir, 'obsidian-mock.js')));
    },
    '/styles.css': () => {
      res.writeHead(200, { 'Content-Type': 'text/css' });
      res.end(fs.readFileSync(path.join(rootDir, 'src', 'styles.css')));
    },
  };

  const handler = routes[req.url];
  if (handler) {
    handler();
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

const PORT = process.env.PORT || 3002;
server.listen(PORT, 'localhost', () => {
  console.log('E2E test server at http://localhost:' + PORT);
});
