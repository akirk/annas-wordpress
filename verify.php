<?php
require '/wordpress/wp-load.php';
wp_set_current_user(get_user_by('login', 'admin')->ID);
$refs = json_decode(file_get_contents('/build/refs.json'), true);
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
$launcher = \My_Apps\My_Apps::get_apps();
file_put_contents('/build/launcher.json',wp_json_encode($launcher, JSON_PRETTY_PRINT));
foreach (['cook-app','memex','familypedia','ai-assistant','travel-app','personal-crm'] as $slug) {
    if (!str_starts_with($launcher[$slug]['url'] ?? '', home_url('/'))) {
        throw new RuntimeException("Missing launcher entry or wrong URL for $slug");
    }
}
verify_read('cook-app/get-recipe',['id'=>$refs['strudel']['id']],'Helga');
verify_read('familypedia/get-person',['person_id'=>$refs['anna']['person']['id']],'Eva Berger');
verify_read('travel-app/get-trip',['id'=>$refs['london']['trip']['id']],'Studio Nord design review');
$groups = verify_read('personal-crm/list-groups', null, 'Studio Nord');
$members = array_column($groups, 'member_count', 'name');
foreach (['Family', 'Studio Nord'] as $name) {
    if (empty($members[$name])) {
        throw new RuntimeException("Missing or empty CRM group: $name");
    }
}
verify_read('personal-crm/search-people',['name'=>'Julia Steiner'],'Julia Steiner');
verify_read('memex/get-note',['slug'=>'julias-london-recommendations'],'Padella');
$expected = [];
foreach (json_decode(file_get_contents('/build/stories.json'), true, 512, JSON_THROW_ON_ERROR) as $story) {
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
    $calls = $results = [];
    foreach ($messages as $message) {
        if (is_string($message['content'])) {
            $prompts[] = $message['content'];
            continue;
        }
        foreach ($message['content'] as $block) {
            switch ($block['type']) {
                case 'text': $replies++; break;
                case 'tool_use': $calls[] = $block['id']; break;
                case 'tool_result': $results[] = $block['tool_use_id']; break;
            }
        }
    }
    if (($expected[$chat->post_title] ?? null) !== $prompts || count($prompts) !== $replies || $calls !== $results || $calls !== array_unique($calls)) {
        throw new RuntimeException("Incomplete conversation: $chat->post_title");
    }
    if (!str_contains($body, home_url()) || !str_contains($body, 'tool_result')) {
        throw new Exception("Missing restored links or results in $chat->post_title");
    }
}
file_put_contents('/build/verified',home_url());
