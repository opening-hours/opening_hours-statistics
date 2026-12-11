#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 8000);
const TYPES = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
};

function proxy(request, response) {
    const upstream = httpsRequest({
        hostname: 'openingh.openstreetmap.de',
        method: request.method,
        path: request.url,
    }, (incoming) => {
        response.writeHead(incoming.statusCode, incoming.headers);
        if (request.method === 'HEAD') {
            incoming.resume();
            response.end();
        } else {
            incoming.pipe(response);
        }
    });
    upstream.on('error', (error) => {
        response.writeHead(502);
        response.end(`Upstream request failed: ${error.message}\n`);
    });
    upstream.end();
}

createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405);
        response.end('Method not allowed\n');
        return;
    }
    if (request.url.startsWith('/stats_data/')) {
        proxy(request, response);
        return;
    }

    try {
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const file = resolve(ROOT, pathname === '/' ? 'index.html' : pathname.slice(1));
        if (file !== ROOT && !file.startsWith(`${ROOT}${sep}`)) throw new Error();
        const content = await readFile(file);
        response.writeHead(200, {
            'Cache-Control': 'no-store',
            'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        });
        response.end(request.method === 'HEAD' ? undefined : content);
    } catch {
        response.writeHead(404);
        response.end('File not found\n');
    }
}).listen(PORT, () => {
    const url = `http://localhost:${PORT}/`;
    console.log(`Serving at ${url}`);
    const browser = spawn('xdg-open', [url], { stdio: 'ignore' });
    browser.on('error', (error) => console.warn(`Could not open browser: ${error.message}`));
});
