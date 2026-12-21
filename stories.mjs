import { readdirSync, readFileSync } from 'node:fs';

// Playback order is independent of the dates on Anna’s posts.
const order = [
    // The blue biscuit tin
    'Choosing a background',
    'Starting the family wiki',
    'Baking with Emma',
    'Oma’s recipe on the launcher',
    'Marillenknödel',

    // Rovinj
    'Packing list for the little flat',
    'Rovinj',
    'The bakery by the harbour',
    'Mangold mit Erdäpfeln',

    // The family album
    'Helga’s children',
    'Rosa’s photograph',
    'Family history on the launcher',
    'Stein, 1958',
    'A caption for the blue album',

    // Childhood treasures
    'Hippo with a pocket computer',
    'Dinosaur in an orange hard hat',
    'Measuring up in the kitchen',
    'Frittatensuppe',
    'Kaiserschmarrn',

    // Cooking for the family
    'Anna and Matthias',
    'Vegan Marillenknödel',
    'Courtyard supper',
    'Steirischer Käferbohnensalat',
    'Focaccia al rosmarino',

    // Bologna
    'Bologna print workshop',
    'Tagliatelle al burro e salvia',
    'Tiramisù',
    'Paper for the invitation',
    'Elephant with a telephoto lens',
    'Penguin with a red pencil',

    // Around the house
    'Simon and the cousins',
    'Cabinet width',
    'Käsespätzle',
    'Gurkensalat mit Rahm',
    'Nina’s opening in Graz',

    // Books and family
    'Books to take on a train',
    'Felix and Emma',
    'Emma’s birthday ideas',
    'Recipes for the week',
    'Krems',
    'Wiener Schnitzel',
    'Wiener Erdäpfelsalat',

    // London preparations
    'Studio Nord · review checklist',
    'A few days in London',
    'London on the launcher',
    'Hippo in a purple suit',
    'Dinosaur with a first aid kit',
    'Borrowed and lent',
    'Who has my Tove Jansson?',
    'Schokoladenkuchen',
    'Risotto ai funghi',

    // The flea market
    'Weekend in Linz',
    'Bike light',
    'Football fan in an armchair',
    'The dinosaur with the hard hat',

    // Hosting book club
    'Thursday book club · next pick',
    'Birnen-Walnuss-Kuchen',
    'Thursday at ours',

    // Back to London
    'A free afternoon by the Thames',
];

export function loadStories() {
    const byTitle = new Map();
    for (const file of readdirSync('stories').filter((name) => name.endsWith('.json'))) {
        const data = JSON.parse(readFileSync('stories/' + file, 'utf8'));
        for (const story of Array.isArray(data) ? data : [data]) {
            if (byTitle.has(story.title)) throw Error('Duplicate story title: ' + story.title);
            byTitle.set(story.title, story);
        }
    }
    const stories = order.map((title) => {
        const story = byTitle.get(title);
        if (!story) throw Error('Unknown or repeated story: ' + title);
        byTitle.delete(title);
        return story;
    });
    if (byTitle.size) throw Error('Missing from playback order: ' + [...byTitle.keys()].join(', '));
    return stories;
}
