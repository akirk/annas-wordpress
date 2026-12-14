import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Build and verify this invocation's entry point before sending anything.
import './build.mjs';

const content = readFileSync('dist/blueprint.json', 'utf8');
const response = execFileSync('gh', [
    'api', '--hostname', 'github.com', '--method', 'POST', 'gists',
    '--input', '-', '--jq', '[.html_url, .files["blueprint.json"].raw_url] | @tsv',
], {
    encoding: 'utf8',
    input: JSON.stringify({
        description: 'Anna’s WordPress Playground demo',
        public: false,
        files: { 'blueprint.json': { content } },
    }),
});
const [gist, raw] = response.trim().split('\t');
console.log('Gist:', gist);
if (!raw || new URL(raw).protocol !== 'https:') {
    throw new Error('GitHub did not return a raw HTTPS URL for blueprint.json');
}
const playground = new URL('https://playground.wordpress.net/');
playground.searchParams.set('blueprint-url', raw);
console.log('Playground:', playground.href);
