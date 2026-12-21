import { site } from './site.mjs';
import { familyVisits } from './family.mjs';
import { controls } from './browser.mjs';
import { loadStories } from '../stories.mjs';
import { person } from './apps.mjs';
import { chromium } from 'playwright';
import { parseArgs } from 'node:util';

// Exercise the real forms and reject needless typing into existing links.
const { values: { biographies } } = parseArgs({ options: { biographies: { type: 'boolean' } } });
const stories = familyVisits(loadStories()).filter((story) => story.recordPeople);
const local = await site([]);
let browser;
try {
    local.install('family-wiki');
    browser = await chromium.launch();
    const context = await browser.newContext();
    await context.request.get(local.url + '/wp-login.php');
    await context.request.post(local.url + '/wp-login.php', {
        form: { log: 'anna', pwd: local.password },
        maxRedirects: 0,
    });
    const page = await context.newPage();
    await page.goto(local.url + '/familypedia/');
    const ui = await controls(page, 1000);
    const fill = ui.field;
    ui.field = async (target, value) => {
        if (biographies && typeof value === 'string' && /^https?:\/\//.test(value)) {
            throw Error('Family linking must search by name instead of typing a URL');
        }
        const field = typeof target === 'string' ? page.locator(target).first() : target;
        if (biographies && await field.evaluate((node) => !!node.closest('.block-editor-link-control')) &&
            String(value).includes(' ')) {
            throw Error('Family linking must search using only the first name');
        }
        const name = await field.getAttribute('name');
        if (name === 'is_stub') {
            throw Error('Leave stub status to Familypedia; complete biographies through the Gutenberg save');
        }
        if (name === 'father' || name === 'mother' || name?.endsWith('[spouse]')) {
            const current = await field.inputValue();
            if (current) throw Error(`Re-entered linked relative: ${name} = ${current} -> ${value}`);
        }
        if (name?.startsWith('children[')) {
            const children = await page.locator('[data-familypedia-repeat="children"] input[type=text]')
                .evaluateAll((fields) => fields.map((field) => field.value));
            if (children.some((label) => label === value || label.startsWith(value + ' ('))) {
                throw Error('Re-entered linked child: ' + value);
            }
        }
        return fill(target, value);
    };
    let visits = 0;
    for (const story of stories) {
        for (const step of story.steps.filter((step) => step.ability === 'familypedia/create-person')) {
            await person(ui, {
                ...step,
                portrait: undefined,
                biography: biographies ? step.biography : undefined,
                albumPhoto: undefined,
            });
            visits++;
            console.log('Verified', step.input.title);
        }
    }
    console.log('Verified', visits, 'family visits without rewriting linked relatives');
    if (biographies) console.log('Verified Gutenberg suggestions and saved biography links using first-name searches');
    if (biographies) console.log('Verified automatic stub completion after Gutenberg saves');
} finally {
    await browser?.close();
    local.close();
}
