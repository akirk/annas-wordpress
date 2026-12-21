// Add widgets only in their authored chapters, after their content exists.
export async function workspace({ page, click, pause }, steps) {
    await click('.edit-btn');
    for (const { input, ability } of steps) {
        if (ability === 'my-apps/set-background') {
            await click('.bg-btn');
            await click('[data-bg="' + input.background + '"]');
            await click('.bg-btn');
            continue;
        }
        const add = page.locator('.widget-add[value="' + input.id + '"]');
        if (!(await add.isVisible())) await click('.widgets-btn');
        await click(add);
        await pause(600);
        await page.waitForTimeout(350);
    }
    await page.keyboard.press('Escape');
    await page.reload();
    for (const { input, recordContent } of steps) {
        if (!recordContent) continue;
        const widget = page.locator('[data-widget-type="' + input.id + '"]');
        await widget.waitFor();
        const text = await widget.innerText();
        if (!recordContent.some((expected) => text.includes(expected))) {
            throw Error('Widget has no expected content: ' + input.id + ': ' + text);
        }
        await pause(1800);
    }
}

export async function recipe({ page, click, field, submit, upload }, { input, photo }) {
    if (page.url().includes('/recipe/')) await click('.cookbook-brand');
    if (input.source_url) {
        await click('#cookbook-search');
        await page.keyboard.insertText(input.source_url);
        await page.waitForTimeout(900);
        await page.keyboard.press('Enter');
        await page.waitForURL(/\/recipe\/\d+\/edit/);
        if (
            (await page.inputValue('#title')) !== input.title ||
            (await page.locator('[data-instruction-rows] textarea').count()) < input.instructions.length ||
            (await page.locator('input[name=remove_image]').count()) !== 1
        ) {
            throw Error('Incomplete import from ' + input.source_url);
        }
        await page.waitForTimeout(1100);
    } else {
        await click('a[href*="/cook-app/new"]:visible');
        await field('#title', input.title);
        if (photo) await upload('#image', 'photos/' + photo + '.jpg');
        await field('#description', input.description);
        await field('#servings', input.servings);
        for (const [i, row] of input.ingredients.entries()) {
            if (i) await click(page.locator('.insert-ingredient-here').last());
            for (const key of ['amount', 'unit', 'name', 'notes']) {
                await field(`[name="ingredient_parts[0][ingredients][${i}][${key}]"]`, row[key]);
            }
        }
        for (const [i, line] of input.instructions.entries()) {
            if (i) await click(page.locator('.insert-instruction-here').last());
            await field(page.locator('[data-instruction-rows] textarea').nth(i), line);
        }
    }
    await field('input[name="categories[]"]', input.categories?.join(', '));
    await submit('form:has(#title) button[type=submit]');
    await page.waitForURL(/\/recipe\/\d+/);
}

export async function masterbar({ page, move, click }, app, item) {
    const menu = '#wp-admin-bar-wp-app-link-' + app;
    await move(menu + ' > a');
    await page.waitForTimeout(600);
    const link = page.locator(menu + '-' + item + ' > a');
    const url = await link.getAttribute('href');
    await click(link);
    await page.waitForURL((current) => current.href === url || current.href === url + '/');
}

// Memex uses its bootstrap timestamp for the calendar and capture clock.
export async function captureToday(ui, day, time, content) {
    const { page, field, click } = ui;
    const bootstrap = '**/admin-ajax.php?action=memex_shell_bootstrap*';
    await page.route(bootstrap, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.serverTime = Date.parse(day + 'T' + time) / 1000;
        await route.fulfill({ response, json });
    }, { times: 1 });
    await masterbar(ui, 'memex', 'daily');
    await page.locator('[data-calendar-date="' + day + '"].is-today').waitFor();
    await page.waitForTimeout(1000);
    const form = page.locator(
        content.includes('\n') ? '[data-shell-quick-capture] form' : 'form[aria-label="Add daily entry"]',
    );
    await field(form.locator('[name=content]'), content);
    await click(form.locator('button[type=submit]'));
    await page.waitForURL('**/memex/note/*');
    await page.locator('[data-calendar-date="' + day + '"].is-today').waitFor();
    await page.getByText(content.split('\n')[0], { exact: false }).first().waitFor();
    await page.waitForTimeout(1000);
}

export async function note({ page, field, click, type, pause }, { input }) {
    await field('[data-shell-create] input[name=title]', input.title);
    await click('[data-shell-create] button');
    const editor = page.locator('.overtype-input');
    await click(editor);
    for (const [index, line] of input.content.split('\n').entries()) {
        if (index) await page.keyboard.press('Enter');
        // OverType continues lists on Enter, always starting with an unchecked box.
        const prefix = (await editor.inputValue()).split('\n').at(-1);
        if (line.startsWith(prefix)) {
            await type(line.slice(prefix.length));
        } else if (prefix === '- [ ] ' && line.startsWith('- [x] ')) {
            await page.keyboard.press('Shift+Home');
            await page.keyboard.insertText('- [x] ');
            await type(line.slice(prefix.length));
        } else {
            // Enter on the empty list item exits the list.
            await page.keyboard.press('Enter');
            await type(line);
        }
    }
    if ((await editor.inputValue()) !== input.content) throw Error('Unexpected note text: ' + input.title);
    await click('button[name=publish]');
    await page.locator('#selected-note-content').waitFor();
    await pause(650);
}

export async function travel({ page, field, click, submit }, steps) {
    await field('#itinerary_text', steps[0].input.title);
    await submit('form:has(#itinerary_text) button[type=submit]');
    await click(page.getByRole('link', { name: steps[0].input.title, exact: true }).first());
    for (const { input: { segment }, entry } of steps.slice(1)) {
        const home = entry === 'home';
        if (home) await click(page.getByText('Back to Travel App', { exact: true }));
        else await click('[data-add-item-toggle]');
        if (entry) {
            if (!home) await click('details:has(#trip_import_text) > summary');
            const box = home ? '#itinerary_text' : '#trip_import_text';
            const day = new Date(segment.date).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
            await field(box, `${segment.title} in ${segment.location} on ${day} at ${segment.time}`);
            await submit(`form:has(${box}) button[type=submit]`);
            const form = page.locator(home ? 'form:has([name=quick_plan_target])' : 'form.add-item-form');
            for (const key of ['title', 'date', 'time', 'location']) {
                const value = await form.locator('[name=segment_' + key + ']').inputValue();
                if (value !== segment[key]) throw Error('Unexpected ' + key + ' for ' + segment.title + ': ' + value);
            }
            if (home) {
                const match = form.locator('.quick-plan-choice:has(input:checked) strong');
                if ((await match.innerText()) !== steps[0].input.title) throw Error('Wrong suggested trip');
                await match.scrollIntoViewIfNeeded();
            }
            await page.waitForTimeout(1200);
            await submit(form.locator('button[type=submit]'));
        } else {
            for (const [key, value] of Object.entries(segment)) {
                await field('#add-item-form [name=segment_' + key + ']', value);
            }
            await submit('form.add-item-form button[type=submit]');
        }
        await page.getByText(segment.title, { exact: true }).first().waitFor({ state: 'attached' });
    }
}

export async function figure({ page, field, click, submit, upload }, { input, photo }, collection) {
    if (collection) {
        await click('a[href*="/collectibles/new"]:visible');
        await field('#coll_name', collection.title);
        await click('label:has([value=other])');
        await submit('form:has(#coll_name) button[type=submit]');
    } else if (new URL(page.url()).pathname === '/collectibles/') {
        await click('.collection-card h2 a');
    }
    await click('a[href*="/item/new"]:visible');
    await field('#coll_name', input.title);
    for (const [key, value] of Object.entries(input.values)) await field('#coll_field_' + key, value);
    await field('#coll_tags', input.tags);
    await field('#coll_notes', input.notes);
    await upload('#coll_photo_front', 'cache/figure-thumbs/' + photo + '.jpg');
    await submit('form:has(#coll_name) button[type=submit]');
    await page.getByText(input.title, { exact: true }).first().waitFor();
}

export async function person(ui, step) {
    const { page, field, click, submit, upload } = ui;
    const { input, portrait } = step;
    if (step.newPerson) {
        await click('.familypedia-footer a[href$="/new/"]');
        await field('[name=post_title]', input.title);
        if (step.thisIsMe) await field('[name=this_is_me]', true);
    } else {
        const link = page.getByRole('link', { name: input.title, exact: true }).first();
        if (!(await link.isVisible())) await click('.familypedia-footer a[href$="/all/"]');
        await click(link);
        if (step.biographyOnly) return personBiography(ui, step);
        await click('.familypedia-infobox__edit');
        if ((await page.inputValue('[name=post_title]')) !== input.title) throw Error('Wrong relative: ' + input.title);
    }
    if (portrait) {
        await click('[data-photo-choose]');
        const tab = page.getByRole('tab', { name: 'Upload files' });
        if (await tab.isVisible()) await click(tab);
        await upload(
            '.media-modal .browser:visible',
            (portrait === 'anna' ? 'photos/family/' : 'cache/family-thumbs/') + portrait + '.jpg',
        );
        await click('.media-modal .media-button-select:not([disabled])');
        await page.locator('[data-photo-preview] img').waitFor();
    }
    // Picker labels include birth years (and more detail for duplicate names).
    // Compare against the live picker so a linked person keeps their label.
    const labels = await page.locator('#familypedia-people-list option').evaluateAll((options) =>
        options.map((option) => option.value),
    );
    function matchesRelative(value, name) {
        if (value === name) return true;
        const candidates = labels.filter((label) =>
            label === name || label.startsWith(name + ' (') || label.startsWith(name + ' · '),
        );
        if (candidates.length > 1) throw Error('Ambiguous family member: ' + name);
        return candidates.length === 1 && value === candidates[0];
    }
    for (const key of [
        'born_as',
        'sex',
        'alive',
        'birth_date',
        'birth_place',
        'death_date',
        'death_place',
        'father',
        'mother',
    ]) {
        if (input[key] == null) continue;
        const selector = '[name=' + key + ']';
        const current = await page.inputValue(selector);
        if (key === 'father' || key === 'mother') {
            if (matchesRelative(current, input[key])) continue;
            if (current) throw Error('Unexpected existing ' + key + ' for ' + input.title + ': ' + current);
        }
        if (current !== input[key]) await field(selector, input[key]);
    }
    const children = page.locator('[data-familypedia-repeat="children"] input[type=text]');
    const names = await children.evaluateAll((fields) => fields.map((el) => el.value));
    for (const child of input.children) {
        if (names.some((name) => matchesRelative(name, child))) continue;
        if (await children.last().inputValue()) await click('[data-familypedia-repeat="children"] [data-familypedia-add]');
        await field(children.last(), child);
        names.push(child);
    }
    const marriages = page.locator('[data-familypedia-repeat="marriages"] [data-familypedia-row]');
    for (const row of input.marriages || []) {
        const spouses = await marriages.locator('input[name$="[spouse]"]').evaluateAll((fields) =>
            fields.map((el) => el.value),
        );
        let index = spouses.findIndex((name) => matchesRelative(name, row.spouse));
        if (index < 0) {
            index = spouses.indexOf('');
            if (index < 0) {
                await click('[data-familypedia-repeat="marriages"] [data-familypedia-add]');
                index = await marriages.count() - 1;
            }
            await field(marriages.nth(index).locator('input[name$="[spouse]"]'), row.spouse);
        }
        for (const [key, value] of Object.entries(row)) {
            if (key === 'spouse') continue;
            const selector = `[name="marriages[${index}][${key}]"]`;
            if ((await page.inputValue(selector)) !== value) await field(selector, value);
        }
    }
    await submit('.familypedia-form button[type=submit]');
    if (step.thisIsMe) await page.locator('.familypedia-you-badge').waitFor();
    return personBiography(ui, step);
}

async function personBiography({ page, field, click, upload, type, pause }, step) {
    const { biography, albumPhoto } = step;
    const link = page.locator('a[href*="wp-admin/post.php?post="]:visible').first();
    const id = Number(new URL(await link.getAttribute('href')).searchParams.get('post'));
    if (biography) {
        const url = page.url();
        await click(link);
        await page.locator('.editor-header').waitFor();
        await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
        await pause(500);
        if (await page.locator('[role=dialog]:visible').count()) await page.keyboard.press('Escape');
        const editor = page.frameLocator('iframe[name=editor-canvas]');
        await click(
            editor.locator('[data-type="core/paragraph"],.block-editor-default-block-appender__content').first(),
        );
        for (const [i, text] of biography.entries()) {
            if (i) await page.keyboard.press('Enter');
            let offset = 0;
            for (const match of text.matchAll(/\[([^\]]+)\]\(([a-z0-9-]+)\)/g)) {
                await type(text.slice(offset, match.index) + match[1]);
                await page.keyboard.down('Shift');
                for (const char of match[1]) await page.keyboard.press('ArrowLeft');
                await page.keyboard.up('Shift');
                await page.keyboard.press('Control+k');
                const url = new URL('/familypedia/' + match[2] + '/', page.url()).href;
                const title = step.linkTargets[match[2]];
                await field('.block-editor-link-control input[type="text"]', title.split(' ')[0]);
                const suggestion = page.locator('.block-editor-link-control__search-item')
                    .filter({ hasText: title }).filter({ hasText: '/familypedia/' });
                await click(suggestion);
                await editor.locator('a[href="' + url + '"]').waitFor();
                await page.keyboard.press('Escape');
                await page.keyboard.press('ArrowRight');
                offset = match.index + match[0].length;
            }
            await type(text.slice(offset));
        }
        if (albumPhoto) {
            await page.keyboard.press('Enter');
            await page.keyboard.type('/image');
            await page.getByRole('option', { name: 'Image', exact: true }).first().waitFor();
            await page.keyboard.press('Enter');
            await upload(
                editor.getByRole('button', { name: 'Upload', exact: true }).first(),
                'photos/family/' + albumPhoto + '.jpg',
            );
            await editor.locator('figure img[src^="http"]').waitFor();
        }
        await click(page.getByRole('button', { name: 'Save', exact: true }).first());
        await page.waitForFunction(
            () =>
                !wp.data.select('core/editor').isSavingPost() &&
                !wp.data.select('core/editor').isEditedPostDirty(),
            undefined,
            { timeout: 60000 },
        );
        const links = await page.evaluate(() => {
            const content = wp.data.select('core/editor').getEditedPostContent();
            const document = new DOMParser().parseFromString(content, 'text/html');
            return [...document.querySelectorAll('a')].map((link) => ({
                url: link.getAttribute('href'), text: link.textContent,
            }));
        });
        for (const text of biography) {
            for (const match of text.matchAll(/\[([^\]]+)\]\(([a-z0-9-]+)\)/g)) {
                const expected = new URL('/familypedia/' + match[2] + '/', url).href;
                if (!links.some((link) => link.url === expected && link.text === match[1])) {
                    throw Error('Biography link was not saved: ' + match[0]);
                }
            }
        }
        await page.goto(url);
        await page.locator('.familypedia-person__stub').waitFor({ state: 'hidden' });
    }
    return id;
}
