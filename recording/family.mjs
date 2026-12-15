// The forms can create several relatives at once. The build still needs a
// separate ability call per person, with parents created before their children.
export function familyVisits(stories) {
    const isPerson = (step) => step.ability === 'familypedia/create-person';
    const people = stories.flatMap((story) => story.steps || []).filter(isPerson);
    const created = new Set();
    function visit(alias) {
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
        return { ...step, input, newPerson };
    }
    return stories.map((story) => story.recordPeople
        ? { ...story, steps: [...story.recordPeople.map(visit), ...story.steps.filter((step) => !isPerson(step))] }
        : story);
}
