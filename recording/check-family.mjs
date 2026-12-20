import { site } from './site.mjs';
import { familyVisits } from './family.mjs';
import { controls } from './browser.mjs';
import { loadStories } from '../stories.mjs';
import { person } from './apps.mjs';
import { chromium } from 'playwright';

// Exercise the real forms and reject needless typing into existing links.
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
        const field = typeof target === 'string' ? page.locator(target).first() : target;
        const name = await field.getAttribute('name');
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
            // Relationship reuse needs the facts forms; prose and photos are unrelated.
            await person(ui, { ...step, portrait: undefined, biography: undefined, albumPhoto: undefined });
            visits++;
            console.log('Verified', step.input.title);
        }
    }
    console.log('Verified', visits, 'family visits without rewriting linked relatives');
} finally {
    await browser?.close();
    local.close();
}
