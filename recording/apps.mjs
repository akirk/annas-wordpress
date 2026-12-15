// Widget providers register only after their apps are installed.
export async function workspace({ page, click, pause }, steps) {
    const ready = [];
    for (const step of steps) {
        if (!step.input.id || (await page.locator('.widget-add[value="' + step.input.id + '"]').count()))
            ready.push(step);
    }
    if (!ready.length) return steps;
    await click('.edit-btn');
    for (const { input, ability } of ready) {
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
    return steps.filter((step) => !ready.includes(step));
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

export async function note({ page, field, click, pause }, { input, ability }) {
    if (ability === 'memex/capture') {
        await field('[name=content]:visible', input.content);
        await click(page.getByRole('button', { name: 'Capture', exact: true }));
        await page.waitForFunction(() => !document.querySelector('[name=content]').value);
    } else {
        await field('[data-shell-create] input[name=title]', input.title);
        await click('[data-shell-create] button');
        await field('.overtype-input', input.content);
        await click('button[name=publish]');
        await page.locator('#selected-note-content').waitFor();
    }
    await pause(650);
}

export async function travel({ page, field, click, submit }, steps) {
    await field('#itinerary_text', steps[0].input.title);
    await submit('form:has(#itinerary_text) button[type=submit]');
    await click(page.getByRole('link', { name: steps[0].input.title, exact: true }).first());
    for (const {
        input: { segment },
    } of steps.slice(1)) {
        await click('[data-add-item-toggle]');
        for (const [key, value] of Object.entries(segment)) {
            await field('#add-item-form [name=segment_' + key + ']', value);
        }
        await submit('form.add-item-form button[type=submit]');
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

export async function person({ page, field, click, submit, upload, type, pause }, step) {
    const { input, portrait, biography, albumPhoto } = step;
    await click(page.getByRole('link', { name: 'Add Person', exact: true }).last());
    await field('[name=is_stub]', !biography);
    await field('[name=post_title]', input.title);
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
        await field('[name=' + key + ']', input[key]);
    }
    for (const [i, row] of (input.marriages || []).entries()) {
        for (const [key, value] of Object.entries(row)) await field(`[name="marriages[${i}][${key}]"]`, value);
    }
    await submit('.familypedia-form button[type=submit]');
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
            await type(text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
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
        );
        await page.goto(url);
    }
    return id;
}
