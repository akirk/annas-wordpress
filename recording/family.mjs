// The forms can create several relatives at once. The build still needs a
// separate ability call per person, with parents created before their children.
export function familyVisits(stories) {
    const isPerson = (step) => step.ability === 'familypedia/create-person';
    const people = stories.flatMap((story) => story.steps || []).filter(isPerson);
    const linkTargets = Object.fromEntries(people.map(({ input }) => [
        input.title.toLowerCase().replaceAll(' ', '-'), input.title,
    ]));
    const created = new Set();
    const visited = new Set();
    function visit(alias, factsOnly) {
        const step = people.find((person) => person.as === alias);
        if (!step) throw Error('Unknown family member: ' + alias);
        const input = { ...step.input };
        const newPerson = created.size === 0;
        if (!newPerson && !created.has(input.title)) throw Error('No stub yet for ' + input.title);
        input.children = people
            .filter(({ input: child }) => child.father === input.title || child.mother === input.title)
            .map(({ input }) => input.title);
        for (const { input: partner } of people) {
            const relation = partner.marriages?.find((row) => row.spouse === input.title);
            if (relation) {
                input.marriages = [...(input.marriages || []), { ...relation, spouse: partner.title }];
            }
        }
        created.add(input.title);
        for (const name of [input.father, input.mother, ...input.children]) if (name) created.add(name);
        for (const row of input.marriages || []) created.add(row.spouse);
        const biography = factsOnly ? undefined : step.biography;
        for (const text of biography || []) {
            for (const match of text.matchAll(/\[([^\]]+)\]\(([a-z0-9-]+)\)/g)) {
                const title = linkTargets[match[2]];
                if (!title || !created.has(title)) throw Error('No link target yet for ' + match[0] + ' on ' + input.title);
            }
        }
        const portrait = visited.has(alias) ? undefined : step.portrait;
        const biographyOnly = visited.has(alias) && !!biography;
        visited.add(alias);
        return { ...step, input, newPerson, biography, portrait, linkTargets, biographyOnly };
    }
    return stories.map((story) => story.recordPeople
        ? { ...story, steps: [
            ...story.recordPeople.map((alias) => visit(alias, story.recordFactsOnly?.includes(alias))),
            ...story.steps.filter((step) => !isPerson(step)),
        ] }
        : story);
}

// Follow the same personal tree and relationship links a visitor can use.
export async function familyTour({ page, click }, annaId) {
    await click('.familypedia-footer a[href$="/all/"]');
    await click(page.getByRole('link', { name: 'Anna Berger', exact: true }).first());
    await page.locator('.familypedia-you-badge').waitFor();
    const profile = page.url();
    await click('.familypedia-footer a[href$="/interactive-tree/"]');
    const explorer = page.locator('[data-tree-explorer]');
    await page.locator('.familypedia-explorer__canvas button').first().waitFor();
    if (Number(await explorer.getAttribute('data-root')) !== annaId ||
        Number(await explorer.getAttribute('data-me')) !== annaId) {
        throw Error('Family tree did not start from Anna');
    }
    await page.waitForTimeout(4000);
    await click('[data-tree-zoom="-1"]');
    await page.waitForTimeout(2500);
    await page.goto(profile);
    await click(page.getByRole('link', { name: 'Eva Berger', exact: true }).first());
    await click(page.getByRole('link', { name: 'Helga Auer', exact: true }).first());
    const relationship = page.locator('[data-relationship-summary]');
    await relationship.waitFor();
    if (!/grandmother/i.test(await relationship.innerText())) throw Error('Helga is not shown as Anna’s grandmother');
    await page.waitForTimeout(2500);
    // Follow the biography links before opening the relationship tree.
    await click(page.locator('p a[href$="/familypedia/rosa-leitner/"]').first());
    await page.waitForURL('**/familypedia/rosa-leitner/');
    await click(page.locator('p a[href$="/familypedia/helga-auer/"]').first());
    await page.waitForURL('**/familypedia/helga-auer/');
    await click('[data-relationship-tree]');
    const dialog = page.locator('dialog.familypedia-related[open]');
    await dialog.waitFor();
    const names = await dialog.locator('.familypedia-related__card strong').allTextContents();
    if (!['Anna Berger', 'Eva Berger', 'Helga Auer'].every((name) => names.includes(name))) {
        throw Error('Grandmother connection is missing a generation');
    }
    await page.waitForTimeout(6000);
    await click(dialog.getByRole('button', { name: 'Close', exact: true }));
    await page.goto(profile);
}
