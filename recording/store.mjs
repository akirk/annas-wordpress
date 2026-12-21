import apps from '../apps.json' with { type: 'json' };
import { installPlugin } from '../package-demo.mjs';

const base = 'https://raw.githubusercontent.com/WordPress/blueprints/trunk/';
const routes = { 'family-wiki': '/familypedia/', 'ai-assistant': '/ai-assistant/conversations/' };

// My Apps normally sends these requests to its parent Playground frame.
// This recording has a local PHP host. Only accept the exact packages we prepared.
export async function connectStore(page, local) {
    const packages = new Map();
    await page.route(base + 'apps.json', (route) => route.fulfill({ json: local.catalog }));
    for (const [slug, name] of Object.entries(apps)) {
        if (slug === 'my-apps') continue;
        const path = 'blueprints/' + slug + '/blueprint.json';
        const blueprint = { meta: { title: name }, steps: [installPlugin(slug, name, true)] };
        const key = 'data:application/json;base64,' + Buffer.from(JSON.stringify(blueprint)).toString('base64');
        packages.set(key, slug);
        await page.route(base + path, (route) =>
            route.fulfill({
                json: { ...blueprint, landingPage: routes[slug] || '/' + slug + '/' },
            }),
        );
    }
    await page.exposeBinding('installRecordingApp', ({ frame }, url) => {
        const slug = packages.get(url);
        if (!slug || frame.url().split('?')[0] !== local.url + '/my-apps/')
            throw Error('Unexpected install request');
        local.install(slug);
    });
    await page.addInitScript(() => {
        if (location.pathname !== '/my-apps/') return;
        window.addEventListener('message', async ({ origin, source, data }) => {
            if (source !== window || origin !== location.origin || data?.relayType !== 'install-blueprint') return;
            const respond = (status, error) =>
                window.postMessage(
                    {
                        type: 'relay',
                        relayType: 'install-blueprint-result',
                        requestId: data.requestId,
                        status,
                        error,
                    },
                    origin,
                );
            respond('started');
            try {
                await window.installRecordingApp(data.blueprintUrl);
                respond('success');
            } catch (error) {
                console.error(error.message);
                respond('error', error.message);
            }
        });
    });
}

export async function addApp({ page, click, field, pause }, path) {
    const slug = Object.keys(apps).find((key) => (routes[key] || '/' + key + '/') === path);
    if (!slug) throw Error('Unknown launcher path ' + path);
    const name = apps[slug];
    if (await page.locator('#ai-assistant-input').isVisible()) {
        await click('#ai-assistant-link, #ai-assistant-standalone-trigger button');
    }
    if (!(await page.locator('#install-software-modal.active').isVisible())) await click('.add-app-btn');
    await field('#app-store-search', name);
    const item = page.locator('.app-store-item').filter({ has: page.getByText(name, { exact: true }) });
    await click(item.locator('button.app-store-install-btn'));
    await page.locator('a.app-link[href$="' + path + '"]').waitFor({ state: 'attached' });
    if (slug === 'ai-assistant') {
        await click('#ai-assistant-link, #ai-assistant-standalone-trigger button');
        await page.locator('#ai-assistant-input').waitFor();
        return true;
    }
    await pause(1800);
    await page.waitForTimeout(700);
    await click('#install-software-modal .modal-close:visible');
    await page.locator('a.app-link[href$="' + path + '"]').waitFor();
}
