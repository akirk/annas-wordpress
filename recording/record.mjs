import { screenshotFinalView, showHelga } from './screenshot.mjs';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { capture } from './capture.mjs';
import { loadStories } from '../stories.mjs';
import { parseArgs } from 'node:util';
import { check } from './check.mjs';
import { site } from './site.mjs';
import { familyVisits, familyTour } from './family.mjs';
import { controls } from './browser.mjs';
import { workspace, person, recipe, note, travel, figure, masterbar, captureToday } from './apps.mjs';
import { connectStore, addApp } from './store.mjs';
import { conversation } from './conversation.mjs';

const { values } = parseArgs({ options: { speed: { type: 'string', default: '1' } } });
const speed = Number(values.speed);
if (!(speed > 0 && Number.isFinite(speed))) throw Error('Expected a positive speed');
// Parse each story’s local wall time in the same zone as WordPress.
process.env.TZ = 'Europe/Vienna';
const stories = loadStories();
const today = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date()));
function date(days) {
    return new Date(+today + Number(days) * 86400000).toISOString().slice(0, 10);
}
const local = await site(stories);
let browser, context, page, video;
let videoStopped = false;
try {
    browser = await chromium.launch();
    const viewport = { width: 1366, height: 768 };
    context = await browser.newContext({
        viewport,
        serviceWorkers: 'block',
    });
    await context.route('**/*', (route) =>
        route
            .request()
            .url()
            .startsWith(local.url + '/')
            ? route.continue()
            : route.abort(),
    );
    await context.request.get(local.url + '/wp-login.php');
    await context.request.post(local.url + '/wp-login.php', {
        form: { log: 'anna', pwd: local.password },
        maxRedirects: 0,
    });
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    const ui = await controls(page, speed);
    await connectStore(page, local);
    const refs = {};
    const go = (path) => page.goto(local.url + path);
    const installed = new Set();
    async function launch(path) {
        const atHome = page.url().startsWith(local.url + '/my-apps/');
        if (!atHome && installed.has(path) && path === '/cook-app/') return masterbar(ui, 'cook_app', 'recipes');
        if (!atHome && installed.has(path) && path === '/memex/') return masterbar(ui, 'memex', 'notes');
        if (!atHome) {
            const home = page.locator('a[href$="/my-apps/"]:visible').first();
            if (await home.isVisible()) await ui.click(home);
            else await go('/my-apps/');
        }
        await page.locator('.add-app-btn').waitFor();
        const icon = page.locator('a.app-link[href$="' + path + '"]');
        if (!installed.has(path)) {
            const opened = await addApp(ui, path);
            installed.add(path);
            if (opened) return;
        }
        await ui.click(icon);
        await page.waitForURL(local.url + path);
        await page.waitForLoadState();
    }
    await page.mouse.move(640, 360);
    const start = Date.now();
    await go('/my-apps/');
    video = await capture(page);
    await page.waitForTimeout(1600);
    for (const [index, story] of familyVisits(stories).entries()) {
        video.chapter(story.title);
        console.log(index + 1, story.title, page.url());
        if (story.turns) {
            if (page.url().startsWith(local.url + '/ai-assistant/conversations/')) {
                await ui.click('#ai-assistant-new-chat');
                await page.waitForTimeout(500);
            } else {
                await launch('/ai-assistant/conversations/');
            }
            await conversation(ui, local, story, refs);
            continue;
        }
        const steps = JSON.parse(
            JSON.stringify(story.steps).replace(/{{date ([+-]?\d+) days}}/g, (_, n) => date(n)),
        );
        if (steps[0].ability.startsWith('my-apps/')) {
            if (!page.url().startsWith(local.url + '/my-apps/')) {
                const home = page.locator('a[href$="/my-apps/"]:visible').first();
                if (await home.isVisible()) await ui.click(home);
                else await go('/my-apps/');
            }
            await workspace(ui, steps);
            continue;
        }
        if (steps[0].ability === 'travel-app/create-travel-plan') {
            if (page.url().includes('/travel-app/trip/'))
                await ui.click(page.getByText('Back to Travel App', { exact: true }));
            else await launch('/travel-app/');
            await travel(ui, steps);
            continue;
        }
        for (const step of steps) {
            if (step.ability === 'memex/capture') {
                const day = date(parseInt(story.date, 10));
                await captureToday(ui, day, story.time ?? '12:00', step.input.content);
                if (step.as) refs[step.as] = { daily_date: day };
                continue;
            }
            const app = step.ability.split('/')[0];
            if (!page.url().startsWith(local.url + '/' + app + '/')) await launch('/' + app + '/');
            switch (step.ability) {
                case 'familypedia/create-person': {
                    const id = await person(ui, step);
                    if (step.as) refs[step.as] = { person: { id } };
                    break;
                }
                case 'memex/save-note':
                    await note(ui, step);
                    break;
                case 'cook-app/save-recipe':
                    await recipe(ui, step);
                    break;
                case 'collectibles/add-item':
                    await figure(ui, step, story.collection);
                    break;
                default:
                    throw Error('Unhandled ability ' + step.ability);
            }
        }
        if (story.recordFamilyTour) {
            video.chapter('Anna’s family tree and Oma Helga');
            await familyTour(ui, refs.anna.person.id);
        }
    }
    await go('/my-apps/');
    await showHelga(page);
    await page.waitForTimeout(3500);
    check(local.php, local.root + '/wp-content/database/.ht.sqlite', stories, date);
    mkdirSync('dist', { recursive: true });
    await video.stop();
    videoStopped = true;
    await screenshotFinalView(page);
    console.log('Saved final view in dist/anna.png');
    console.log('Finished in', Math.round((Date.now() - start) / 1000), 'seconds');
} catch (error) {
    if (page && !page.isClosed()) {
        await page.screenshot({ path: 'cache/record/error.png' });
        console.error(page.url(), (await page.locator('body').innerText()).slice(-400));
    }
    throw error;
} finally {
    try {
        if (!videoStopped) await video?.stop();
    } finally {
        local.close();
        await context?.close();
        await browser?.close();
    }
}
video.exportVideo();
