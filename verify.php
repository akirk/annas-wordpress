<?php
require '/wordpress/wp-load.php';
wp_set_current_user(get_user_by('login', 'admin')->ID);
$refs = json_decode(file_get_contents('/build/refs.json'), true);
$anna = wp_get_current_user();
if ((new \AI_Assistant\Assistant_Themes())->get_current_theme_id() !== 'sidebar') {
    throw new RuntimeException('AI Assistant did not restore Anna’s sidebar theme');
}
if (\Family_Wiki\My_Person::get() !== (int) $refs['anna']['person']['id']) {
    throw new RuntimeException('Anna’s personal family page was not restored');
}
$portraitUrl = get_the_post_thumbnail_url($refs['anna']['person']['id'], 'full');
if (!$portraitUrl || get_avatar_url($anna->ID) !== $portraitUrl ||
    get_avatar_url($anna->user_email) !== $portraitUrl ||
    !str_contains(get_avatar($anna, 26), $portraitUrl) ||
    get_avatar_url('someone@example.invalid') === $portraitUrl) {
    throw new RuntimeException('Unexpected WordPress user avatar');
}
function verify_read($name, $input, $needle) {
    $result = wp_get_ability($name)->execute($input);
    if (is_wp_error($result) || !str_contains(wp_json_encode($result, JSON_UNESCAPED_UNICODE), $needle)) {
        throw new RuntimeException("$name did not return $needle: ".wp_json_encode($result));
    }
    return $result;
}
if (\My_Apps\My_Apps::current_background_state_payload()["slug"] !== "gradient-coral") {
    throw new RuntimeException("My Apps did not restore Anna’s Coral background");
}
$widgets = verify_read('my-apps/get-widgets', null, 'my-apps-upcoming');
$byId = array_column($widgets['widgets'], null, 'id');
if (empty($byId['familypedia-history']['enabled'])) {
    throw new RuntimeException('Family history is missing from Anna’s launcher');
}
$familySettings = (array) $byId['familypedia-history']['settings'];
if (($familySettings['person'] ?? '') !== (string) $refs['helga']['person']['id']) {
    throw new RuntimeException('Helga was not restored as the family widget’s starting person');
}
$familyCard = \Family_Wiki\Highlights::family_history_widget($familySettings);
if (($familyCard['title'] ?? '') !== 'Helga Auer' ||
    !str_contains($familyCard['subtitle'] ?? '', 'grandmother')) {
    throw new RuntimeException('Family widget did not show Helga as Anna’s grandmother');
}
$anotherPerson = \Family_Wiki\Highlights::random_family_history_widget(
    array_replace($familySettings, ['person'=>'random']),
    (string) $refs['helga']['person']['id']
);
if (is_wp_error($anotherPerson) ||
    (string) ($anotherPerson['current'] ?? '') === (string) $refs['helga']['person']['id'] ||
    empty($anotherPerson['title'])) {
    throw new RuntimeException('Random family widget did not return another person');
}
$savedFamilySettings = (array) get_user_option('my_apps_widget_settings_familypedia-history');
if (($savedFamilySettings['person'] ?? '') !== (string) $refs['helga']['person']['id'] ||
    (\Family_Wiki\Highlights::family_history_widget($savedFamilySettings)['title'] ?? '') !== 'Helga Auer') {
    throw new RuntimeException('Exploring another person changed the widget’s saved starting person');
}
if (empty($byId['my-apps-upcoming']['enabled'])) {
    throw new RuntimeException('Upcoming is missing from Anna’s launcher');
}
$recipeWidget = $byId['cook-recipe'] ?? [];
$recipeSettings = (array) ($recipeWidget['settings'] ?? []);
if (empty($recipeWidget['enabled']) || ($recipeSettings['source'] ?? '') !== 'latest') {
    throw new RuntimeException('Latest recipe is missing from Anna’s launcher');
}
$launcher = \My_Apps\My_Apps::get_apps();
if (isset($launcher['feedback']) ||
    ($launcher['try-wordpress']['url'] ?? '') !== '#anna-try-wordpress' ||
    ($launcher['try-wordpress']['name'] ?? '') !== 'Start your own' ||
    !empty($launcher['try-wordpress']['hide'])) {
    throw new RuntimeException('Missing demo invitation or Feedback was not replaced');
}
file_put_contents('/build/launcher.json',wp_json_encode($launcher, JSON_PRETTY_PRINT));
foreach (['cook-app','memex','familypedia','ai-assistant','travel-app','collectibles'] as $slug) {
    if (!str_starts_with($launcher[$slug]['url'] ?? '', home_url('/'))) {
        throw new RuntimeException("Missing launcher entry or wrong URL for $slug");
    }
}
if (is_dir(WP_PLUGIN_DIR.'/personal-crm') || isset($launcher['personal-crm'])) {
    throw new RuntimeException('Unexpected Personal CRM installation');
}
if (!empty($launcher['collectibles']['hide'])) {
    throw new RuntimeException('Unexpected launcher visibility');
}
verify_read('collectibles/search-items', ['collection'=>$refs['figures']['id']], 'Football fan');
verify_read('cook-app/get-recipe',['id'=>$refs['strudel']['id']],'Helga');
$variation = verify_read('cook-app/get-recipe', ['id'=>$refs['veganDumplings']['id']], 'potato starch');
if ($variation['parent_id'] !== $refs['dumplings']['id'] || $variation['servings'] != 4) {
    throw new RuntimeException('Expected a four-serving variation of Oma’s Marillenknödel');
}
verify_read('cook-app/get-recipe', ['id'=>$variation['parent_id']], 'curd cheese');
$shopping = verify_read('memex/get-note', ['id'=>$refs['dumplingList']['id']], '4 more small apricots');
if (!str_contains($shopping['content'], '45 g potato starch') || !str_contains($shopping['content'], '120 g vegan breadcrumbs')) {
    throw new RuntimeException('Missing ingredients for twelve dumplings');
}
if ($refs['dumplingListUpdated']['id'] !== $shopping['id'] ||
    !str_contains($shopping['content'], '- [x] 4 more small apricots') ||
    !str_contains($shopping['content'], '- [x] 45 g potato starch') ||
    !str_contains($shopping['content'], '- [ ] 120 g vegan breadcrumbs') ||
    !in_array('shopping', $shopping['tags'], true)) {
    throw new RuntimeException('Shopping update lost the original note, tags or checklist');
}
$caption = verify_read('memex/get-note', ['id'=>$refs['captionNote']['id']], 'Rosa checked the caption');
if ($caption['id'] !== $refs['captionUpdated']['id'] ||
    $caption['id'] !== $refs['rosaNote']['id'] ||
    !str_contains($caption['content'], 'In pencil on the back:') ||
    !str_contains($caption['content'], 'The bicycle belonged to their father Leopold.') ||
    !str_contains($caption['content'], '- [x] Check with Rosa before printing.') ||
    !str_contains($caption['content'], 'Stein, nach dem Regen, 1958.') ||
    !in_array('archive', $caption['tags'], true)) {
    throw new RuntimeException('Caption update lost the original note, caption or tags');
}
$bookClub = verify_read('memex/get-note', ['id'=>$refs['bookClub']['id']], 'Leave Pia’s bone folder by the door');
if ($bookClub['id'] !== $refs['checklist']['id'] ||
    !str_contains($bookClub['content'], 'Pia suggested The Door.') ||
    !str_contains($bookClub['content'], 'Dora will bring her translation notes.') ||
    !str_contains($bookClub['content'], '- [ ] Borrow two chairs')) {
    throw new RuntimeException('Book club checklist did not update the existing note');
}
foreach ([$shopping, $caption, $bookClub] as $note) {
    $copies = get_posts(['post_type'=>'memex_note', 'post_status'=>'any', 'title'=>$note['title'], 'numberposts'=>-1]);
    if (count($copies) !== 1) throw new RuntimeException('Duplicate updated note: '.$note['title']);
}
$plan = $refs['london']['trip'];
$london = verify_read('travel-app/get-trip', ['id'=>$plan['id']], 'Studio Nord design review in London');
$segments = $london['segments'];
if (array_column($segments, 'type') !== ['flight', 'activity', 'activity', 'flight'] ||
    $london['starts_at'] !== $plan['starts_at'] || $london['ends_at'] !== $plan['ends_at'] ||
    $segments[0]['date'] !== $plan['starts_at'] || $segments[3]['date'] !== $plan['ends_at'] ||
    $segments[0]['location'] !== 'VIE' || $segments[0]['end_location'] !== 'LHR' ||
    $segments[3]['location'] !== 'LHR' || $segments[3]['end_location'] !== 'VIE' ||
    $segments[1]['id'] !== $refs['review']['item']['id'] ||
    $segments[2]['id'] !== $refs['juliaLunch']['item']['id'] || $segments[2]['date'] !== $segments[1]['date'] ||
    $segments[2]['time'] !== '14:00' || $segments[2]['timezone'] !== 'Europe/London') {
    throw new RuntimeException('Unexpected London flights, design review or lunch');
}
$lunchNote = verify_read('memex/get-note', ['id'=>$refs['londonNote']['id']], 'Padella near Borough Market at 2 pm');
if (!str_contains($lunchNote['content'], 'Tate Modern')) {
    throw new RuntimeException('Lost the optional walk when confirming lunch');
}
$people = array_column(\Family_Wiki\Person::get_all(), null, 'post_title');
$search = new WP_REST_Request('GET', '/wp/v2/search');
$search->set_query_params(['search'=>'Simon Berger', 'type'=>'post', 'subtype'=>'any']);
$response = rest_do_request($search);
$suggested = false;
if ($response->get_status() === 200) {
    foreach ($response->get_data() as $result) {
        if ($result['id'] === (int) $people['Simon Berger']->ID &&
            $result['url'] === \Family_Wiki\Person::url($people['Simon Berger'])) $suggested = true;
    }
}
if (!$suggested) throw new RuntimeException('Familypedia is missing from Gutenberg link suggestions');
$stubs = wp_list_pluck(\Family_Wiki\Stubs::people(), 'ID');
$expected = [];
foreach (json_decode(file_get_contents('/build/stories.json'), true, 512, JSON_THROW_ON_ERROR) as $story) {
    foreach ($story['turns'] ?? [$story] as $turn) {
        foreach ($turn['steps'] ?? [] as $step) {
            if ($step['ability'] === 'memex/capture') {
                $day = current_datetime()->modify($story['date'])->format('Y-m-d');
                $clock = $story['time'] ?? '12:00';
                $daily = verify_read('memex/get-note', ['daily_date'=>$day], strtok($step['input']['content'], "\n"));
                if (!in_array('daily', $daily['tags'], true) ||
                    !str_contains(get_post_field('post_content', $daily['id']), "<strong>$clock</strong>") ||
                    get_post_modified_time('Y-m-d', false, $daily['id']) !== $day) {
                    throw new RuntimeException("Unexpected daily note tags, timestamp or edit date for $day");
                }
            }
            if ($step['ability'] === 'familypedia/create-person') {
                $title = $step['input']['title'];
                $person = $people[$title] ?? throw new RuntimeException("Missing person: $title");
                $profile = verify_read('familypedia/get-person', ['person_id'=>$person->ID], $title)['person'];
                foreach (['mother', 'father'] as $parent) {
                    if (isset($step['input'][$parent]) && ($profile[$parent]['name'] ?? '') !== $step['input'][$parent]) {
                        throw new RuntimeException("Unexpected $parent for $title");
                    }
                }
                if (isset($step['input']['born_as']) && $profile['born_as'] !== $step['input']['born_as']) {
                    throw new RuntimeException("Unexpected birth name for $title");
                }
                $partners = [];
                foreach ($profile['marriages'] as $row) {
                    $partners[$row['spouse']['name'] ?? $row['spouse_name']] = $row['relationship_type'];
                }
                foreach ($step['input']['marriages'] ?? [] as $relationship) {
                    if (($partners[$relationship['spouse']] ?? null) !== ($relationship['relationship_type'] ?? 'marriage')) {
                        throw new RuntimeException("Unexpected relationship for $title");
                    }
                }
                if (isset($step['portrait'])) {
                    $portrait = get_post_thumbnail_id($person);
                    if (!$portrait || !is_file(get_attached_file($portrait)) ||
                        basename(get_attached_file($portrait)) !== $step['portrait'].'.jpg' ||
                        !get_post_meta($portrait, '_wp_attachment_image_alt', true) ||
                        !get_the_post_thumbnail($person, 'medium')) {
                        throw new RuntimeException("Missing family portrait: $title");
                    }
                }
                $caption = '';
                if (isset($step['albumPhoto'])) {
                    $photo = $step['albumPhoto'].'.jpg';
                    $url = wp_upload_dir()['baseurl'].'/family/'.$photo;
                    $album = get_attached_media('image', $person);
                    foreach ($album as $attachment) {
                        if (wp_get_attachment_url($attachment->ID) === $url) $caption = wp_get_attachment_caption($attachment->ID);
                    }
                    if (!$caption || !is_file(wp_upload_dir()['basedir'].'/family/'.$photo) ||
                        !str_contains($person->post_content, 'src="'.$url.'"')) {
                        throw new RuntimeException("Missing family album photo: $title");
                    }
                }
                $bio = $step['biography'] ?? [];
                $text = \Family_Wiki\Stubs::detail($person)['biography'];
                $rendered = \Family_Wiki\Links::filter_content($person->post_content);
                $plain = preg_replace_callback('/\[([^\]]+)\]\(([^)]+)\)/', static function ($match) use ($rendered) {
                    $url = home_url('/familypedia/'.$match[2].'/');
                    if (!str_contains($rendered, 'href="'.$url.'">'.$match[1].'</a>')) {
                        throw new RuntimeException("Broken family link: $match[0]");
                    }
                    return $match[1];
                }, implode(' ', $bio));
                if (in_array($person->ID, $stubs, true) !== !$bio ||
                    trim(preg_replace('/\s+/', ' ', $text)) !== trim($plain)) {
                    throw new RuntimeException("Wrong biography or stub status: $title");
                }
            }
            if (!isset($step['photo'])) continue;
            $title = $step['input']['title'];
            $figure = $step['ability'] === 'collectibles/add-item';
            $posts = get_posts(['post_type'=>$figure ? 'coll_item' : 'cb-recipes', 'title'=>$title, 'numberposts'=>1]);
            if (isset($step['input']['source_url'])) {
                $url = $step['input']['source_url'];
                if (!str_ends_with(wp_parse_url($url, PHP_URL_HOST), '.example') ||
                    !$posts || get_post_meta($posts[0]->ID, '_recipe_source_url', true) !== $url) {
                    throw new RuntimeException("Unexpected recipe source for $title");
                }
            }
            $image = $posts ? get_post_thumbnail_id($posts[0]) : 0;
            $caption = $image ? wp_get_attachment_caption($image) : '';
            $credit = $figure ? 'pixabay.com' : 'unsplash.com';
            if ($step['photo'] === 'birnen-walnuss-kuchen') $credit = 'AI-generated';
            if ($step['photo'] === 'marillenknoedel') {
                $credit = 'commons.wikimedia.org';
                if (!str_contains($caption, 'fotogoocom') || !str_contains($caption, 'https://creativecommons.org/licenses/by/3.0/')) {
                    throw new RuntimeException("Missing attribution for $title");
                }
            }
            if (!$image || !is_file(get_attached_file($image)) ||
                basename(get_attached_file($image)) !== $step['photo'].'.jpg' ||
                !get_post_meta($image, '_wp_attachment_image_alt', true) ||
                !str_contains($caption, $credit) ||
                !get_the_post_thumbnail($posts[0], 'thumbnail')) {
                throw new RuntimeException("Missing photo or credit: $title");
            }
            if ($figure) {
                [$width, $height] = getimagesize(get_attached_file($image));
                if (!$width || $width !== $height || (int) $posts[0]->post_parent !== $refs["figures"]["id"]) {
                    throw new RuntimeException("Wrong crop or collection for $title");
                }
            }
        }
    }
    $prompts = array_column($story['turns'] ?? [$story], 'prompt');
    if ($prompts) {
        $expected[$story['title']] = $prompts;
    }
}
$chats = get_posts(['post_type'=>'ai_conversation','numberposts'=>-1]);
if (count($chats) !== count($expected) || get_bloginfo('name') !== 'Anna’s WordPress') {
    throw new Exception('Missing conversations or site title');
}
foreach ($chats as $chat) {
    $body = base64_decode($chat->post_content);

    $messages = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    $prompts = [];
    $replies = 0;
    $calls = $results = $links = $suggestions = [];
    $sources = [];
    foreach ($messages as $message) {
        if (is_string($message['content'])) {
            $prompts[] = $message['content'];
            continue;
        }
        foreach ($message['content'] as $block) {
            switch ($block['type']) {
                case 'text':
                    if (count($message['content']) === 1) $replies++;
                    if (str_contains($block['text'], '{{')) throw new RuntimeException("Unresolved reference in $chat->post_title");
                    preg_match_all('/\[[^\]]+\]\(([^)]+)\)/', $block['text'], $matches);
                    foreach ($matches[1] as $url) {
                        if (!str_starts_with($url, home_url('/')) || !isset($sources[$url])) {
                            throw new RuntimeException("Unverified link in $chat->post_title: $url");
                        }
                        $links[] = $url;
                    }
                    break;
                case 'tool_use':
                    $calls[] = $block['id'];
                    if ($block['name'] === 'navigate') $suggestions[] = $block['input']['url'];
                    break;
                case 'tool_result':
                    $results[] = $block['tool_use_id'];
                    $payload = json_decode($block['content'], true, 512, JSON_THROW_ON_ERROR);
                    if (isset($payload['ability'], $payload['result'])) {
                        // Collectibles returns the URL on add-item but only IDs on get-item.
                        if ($payload['ability'] === 'collectibles/get-item') {
                            $item = $payload['result'];
                            $sources[\Collectibles\App::get_url($item['collection_id'].'/item/'.$item['id'])] = true;
                        }
                        array_walk_recursive($payload['result'], static function ($value) use (&$sources) {
                            if (is_string($value) && str_starts_with($value, home_url('/'))) $sources[$value] = true;
                        });
                    }
                    break;
            }
        }
    }
    if (($expected[$chat->post_title] ?? null) !== $prompts || count($prompts) !== $replies || $calls !== $results || $calls !== array_unique($calls)) {
        throw new RuntimeException("Incomplete conversation: $chat->post_title");
    }
    if (!$links || array_diff($suggestions, $links)) {
        throw new Exception("Missing restored links or results in $chat->post_title");
    }
}
file_put_contents('/build/verified',home_url());
