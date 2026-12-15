import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import './build.mjs';

const directory = '/home/kirk.at/wpapps/public/wp-content/uploads/demos';
const url = 'https://wpapps.kirk.at/wp-content/uploads/demos/anna.zip';
const bundle = readFileSync('dist/anna.zip');
mkdirSync(directory, { recursive: true });
const staging = `${directory}/.anna-${process.pid}.zip`;
writeFileSync(staging, bundle, { flag: 'wx', mode: 0o644 });
renameSync(staging, `${directory}/anna.zip`);

const playground = new URL('https://playground.wordpress.net/');
playground.searchParams.set('dock', 'minimized');
async function verifyDownload(source) {
    const response = await fetch(source, {
        cache: 'no-store',
        headers: { Origin: playground.origin },
    });
    if (!response.ok || !bundle.equals(Buffer.from(await response.arrayBuffer()))) {
        throw new Error(`The ZIP was copied but the download did not verify at ${source} (HTTP ${response.status})`);
    }
    return ['*', playground.origin].includes(response.headers.get('access-control-allow-origin'));
}

let source = url;
if (!await verifyDownload(url)) {
    source = 'https://wordpress-playground-cors-proxy.net/?' + url;
    if (!await verifyDownload(source)) throw new Error('Playground cannot fetch the bundle across origins');
}
playground.searchParams.set('blueprint-url', source);
console.log('Bundle:', url);
console.log('Playground:', playground.href);
