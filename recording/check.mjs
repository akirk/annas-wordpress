import { execFileSync } from 'node:child_process';

// Verify persisted records, including Memex's asynchronous browser saves.
export function check(php, database, stories, date) {
    const rows = JSON.parse(
        execFileSync('php', [
            ...php,
            '-r',
            `
        $db = new SQLite3($argv[1], SQLITE3_OPEN_READONLY);
        $result = $db->query("SELECT post_type, post_title FROM wp_posts WHERE post_status IN ('publish','private')
            UNION ALL SELECT taxonomy, name FROM wp_terms JOIN wp_term_taxonomy USING (term_id)");
        $rows = [];
        while ($row = $result->fetchArray(SQLITE3_NUM)) $rows[] = $row;
        echo json_encode($rows, JSON_THROW_ON_ERROR);
    `,
            database,
        ]),
    );
    const types = {
        'familypedia/create-person': 'familypedia_person',
        'travel-app/create-travel-plan': 'travel_app_trip',
        'travel-app/add-itinerary-item': 'travel_app_item',
        'memex/save-note': 'memex_note',
        'cook-app/save-recipe': 'cb-recipes',
        'cook-app/create-recipe-variation': 'cb-recipes',
        'collectibles/add-item': 'coll_item',
    };
    let count = 0;
    function saved(type, title) {
        const matches = rows.filter(([kind, name]) => kind === type && name === title);
        if (matches.length !== 1) throw Error(`Expected one ${type} named "${title}", found ${matches.length}`);
        count++;
    }
    for (const story of stories) {
        if (story.collection) saved('coll_collection', story.collection.title);
        if (story.turns) saved('ai_conversation', story.title);
        for (const turn of story.turns || [story]) {
            for (const { ability, input } of turn.steps || []) {
                if (ability === 'memex/capture') saved('memex_note', date(parseInt(story.date, 10)));
                if (types[ability]) saved(types[ability], input.segment?.title ?? input.title);
            }
        }
    }
    console.log('Verified', count, 'saved records');
}
