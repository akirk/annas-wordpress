import { readdirSync, readFileSync } from 'node:fs';

// Playback order is independent of the dates on Anna’s posts.
const order = [
    // The blue biscuit tin
    'Setting up My Apps',
    'The blue biscuit tin',
    'Helga’s kitchen on Albertgasse',
    'The back of the photo',
    'Baking with Emma',
    'Marillenknödel',

    // Rovinj
    'Packing list for the little flat',
    'Rovinj',
    'The bakery by the harbour',
    'Rovinj in five colours',
    'Dora’s trick with chard',
    'What to take back next time',
    'Mangold mit Erdäpfeln',

    // The family album
    'Helga’s children',
    'Rosa’s photograph',
    'Scanner settings',
    'Rosa identified the girl',
    'Paper test for the album',
    'A caption for the blue album',

    // Childhood treasures
    'Hippo with a pocket computer',
    'Dinosaur in an orange hard hat',
    'Measuring up in the kitchen',
    'The cupboard door',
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
    'Porticoes and painted letters',
    'Bologna · first walk',
    'Italian words I keep mixing up',
    'Tagliatelle al burro e salvia',
    'Tiramisù',
    'Paper for the invitation',
    'Elephant with a telephoto lens',
    'Penguin with a red pencil',

    // Around the house
    'Simon and the cousins',
    'Green bowls',
    'Cabinet width',
    'Käsespätzle',
    'Gurkensalat mit Rahm',
    'Nina’s opening in Graz',
    'Nina’s opening',

    // Books and family
    'Books to take on a train',
    'Borrowed and lent',
    'Thursday book club · The Summer Book',
    'Felix and Emma',
    'Emma’s birthday ideas',
    'Recipes for the week',
    'Krems',
    'Wiener Schnitzel',
    'Wiener Erdäpfelsalat',

    // London preparations
    'Studio Nord · review checklist',
    'A few days in London',
    'Hippo in a purple suit',
    'Dinosaur with a first aid kit',
    'Who has my Tove Jansson?',
    'Schokoladenkuchen',
    'Risotto ai funghi',

    // The flea market
    'Weekend in Linz',
    'Bike light',
    'Sunday bike ride',
    'Football fan in an armchair',
    'The dinosaur with the hard hat',

    // Hosting book club
    'Thursday book club · next pick',
    'Birnen-Walnuss-Kuchen',
    'Thursday at ours',

    // Back to London
    'A good line for a poster',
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
