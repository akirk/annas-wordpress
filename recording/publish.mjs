import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export async function publishRecording() {
    const directory = '/home/kirk.at/wpapps/public/wp-content/uploads/demos';
    const base = 'https://wpapps.kirk.at/wp-content/uploads/demos/';
    mkdirSync(directory, { recursive: true });
    for (const name of ['anna.mp4', 'anna-slower.mp4', 'anna.png']) {
        const data = readFileSync('dist/' + name);
        const staging = `${directory}/.${name}-${process.pid}`;
        writeFileSync(staging, data, { flag: 'wx', mode: 0o644 });
        renameSync(staging, `${directory}/${name}`);
        const url = new URL(name, base);
        url.searchParams.set('v', Date.now());
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok || !data.equals(Buffer.from(await response.arrayBuffer()))) {
            throw new Error(`Published ${name}, but the download did not verify (HTTP ${response.status})`);
        }
        console.log('Published and verified:', new URL(name, base).href);
    }
}
