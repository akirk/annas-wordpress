<?php
require '/wordpress/wp-load.php';
wp_set_current_user( get_user_by( 'login', 'admin' )->ID );
$schemas = [];
foreach ( wp_get_abilities() as $ability ) {
    $schemas[$ability->get_name()] = [
        'description' => $ability->get_description(),
        'input' => $ability->get_input_schema(),
        'output' => $ability->get_output_schema(),
    ];
}
file_put_contents('/build/abilities.json', json_encode($schemas, JSON_PRETTY_PRINT));

function anna_checked($result) {
    if (is_wp_error($result)) {
        throw new RuntimeException($result->get_error_message().' '.json_encode($result->get_error_data()));
    }
    return $result;
}

function resolve_input($value, $refs) {
    if (is_array($value)) {
        return array_map(fn($v) => resolve_input($v, $refs), $value);
    }
    if (!is_string($value) || !preg_match('/^\{\{(.+)\}\}$/', $value, $matches)) {
        return $value;
    }
    if (str_starts_with($matches[1], 'date ')) {
        return current_datetime()->modify(substr($matches[1], 5))->format('Y-m-d');
    }
    foreach (explode('.', $matches[1]) as $key) {
        $refs = $refs[$key] ?? throw new Exception("Unknown reference $value");
    }
    return $refs;
}

update_option('blogname', 'Anna’s WordPress');
update_option('timezone_string', 'Europe/Vienna');
anna_checked(wp_update_user(['ID'=>get_current_user_id(),'display_name'=>'Anna','first_name'=>'Anna','last_name'=>'Berger']));
foreach (get_posts(['post_type'=>['post','page'],'post_status'=>'any','numberposts'=>-1]) as $post) {
    wp_delete_post($post->ID, true);
}
global $wp_rewrite;
$wp_rewrite->set_permalink_structure('/%postname%/');
flush_rewrite_rules();
// The launcher visibility ability currently rejects its own icon_background output.
update_user_option(get_current_user_id(), \My_Apps\My_Apps::HIDDEN_APPS_OPTION, ["personal-crm"]);

$refs = [];
$log = [];
$stories = json_decode(file_get_contents('/build/stories.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($stories as $story) {
    $time = current_datetime()->modify($story['date'])->setTime(12, 0);
    $backdate = function($data, $post, $raw, $update) use ($time) {
        // Memex creates the daily note first, then saves its content in an update.
        $daily = $update && $data['post_type'] === \Memex\CPT::POST_TYPE
            && get_post_meta($post['ID'], \Memex\CPT::META_DAILY, true) === $time->format('Y-m-d');
        if (!$update || $daily) {
            $data['post_date'] = $time->format('Y-m-d H:i:s');
            $data['post_date_gmt'] = gmdate('Y-m-d H:i:s', $time->getTimestamp());
            $data['post_modified'] = $data['post_date'];
            $data['post_modified_gmt'] = $data['post_date_gmt'];
        }
        return $data;
    };
    add_filter('wp_insert_post_data', $backdate, 10, 4);
    if (isset($story['collection'])) {
        $collection = $story['collection'];
        $refs[$collection['as']] = ['id' => anna_checked(wp_insert_post([
            'post_type' => \Collectibles\Collection::POST_TYPE,
            'post_title' => $collection['title'],
            'post_status' => 'publish',
            'meta_input' => [\Collectibles\Collection::KIND_META_KEY => \Collectibles\Schema::KIND_OTHER],
        ], true))];
    }
    $chat = null;
    foreach ($story['turns'] ?? [$story] as $turn) {
        if (isset($turn['prompt'])) {
            $chat ??= new AnnaChat();
            $chat->start($turn);
        }
        run_steps($turn['steps'] ?? [], $story['title'], $refs, $log, $time, $chat);
        $chat?->finish($turn, $refs);
    }
    if ($chat) {
        record_conversation($story, $chat->messages, $time->getTimestamp());
    }
    remove_filter('wp_insert_post_data', $backdate, 10);
}
file_put_contents('/build/refs.json', json_encode($refs));
file_put_contents('/build/origin', untrailingslashit(site_url()));

function run_steps($steps, $title, &$refs, &$log, $time, ?AnnaChat $chat = null) {
    foreach ($steps as $index => $step) {
        $name = $step['ability'];
        $input = resolve_input($step['input'] ?? [], $refs);
        $ability = wp_get_ability($name) ?? throw new Exception("Missing $name");
        try {
            if ($chat) {
                $result = $chat->execute($name, $input);
            } elseif ($name === 'memex/capture') {
                // Capture uses wp_date() for both the daily note and the visible time.
                $clock = static fn($value, $format) => in_array($format, ['Y-m-d', 'H:i'], true)
                    ? $time->format($format) : $value;
                add_filter('wp_date', $clock, 10, 2);
                try {
                    $result = anna_checked($ability->execute($input));
                } finally {
                    remove_filter('wp_date', $clock, 10);
                }
            } else {
                $result = anna_checked($ability->execute($input));
            }
            if (isset($step['expect']) && !str_contains(wp_json_encode($result, JSON_UNESCAPED_UNICODE), $step['expect'])) {
                throw new Exception('Expected '.$step['expect']);
            }
        } catch (Throwable $e) {
            throw new Exception($title." / $name: ".$e->getMessage(), 0, $e);
        }
        if ($name === 'familypedia/create-person') {
            write_family_page($result['person']['id'], $step['biography'] ?? []);
        }
        if (isset($step['photo'])) {
            attach_photo($result['id'], $step['photo'], $name === 'collectibles/add-item');
        }
        if (isset($step['as'])) {
            $refs[$step['as']] = $result;
        }
        $log[] = compact('name','input','result');
        if ($name === 'personal-crm/create-group' && $result['created']) {
            configure_group($result['slug'], $step['defaultGroup'] ?? false, $time->modify("+$index minutes"));
        }
        if ($name === 'personal-crm/add-people' && isset($step['contactDetails'])) {
            foreach ($result as $person) {
                if (!$person['created']) continue;
                $details = $step['contactDetails'][$person['name']] ?? throw new Exception('Missing details for '.$person['name']);
                $update = [
                    'ability' => 'personal-crm/update-person',
                    'input' => ['username'=>$person['username'], 'birthday'=>$details['birthday']],
                ];
                run_steps([$update], $title, $refs, $log, $time);
                backdate_contact($person['username'], current_datetime()->modify($details['added']));
            }
        }
        file_put_contents('/build/log.json', json_encode($log, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }
}

// Run chat tools through the same executor as AI Assistant. Reuse discovery
// within a conversation, but keep each saved conversation self-contained.
class AnnaChat {
    public array $messages = [];
    private array $categories = [];
    private array $abilities = [];
    private string $intro = '';
    private \AI_Assistant\Executor $executor;

    function __construct() {
        $this->executor = new \AI_Assistant\Executor(new \AI_Assistant\Tools());
    }

    function start($turn) {
        $this->messages[] = ['role'=>'user', 'content'=>$turn['prompt']];
        $this->intro = $turn['intro'] ?? '';
    }

    private function tool($name, $input) {
        $result = $this->executor->execute_tool($name, $input);
        $id = 'call' . count($this->messages);
        $blocks = [];
        if ($this->intro !== '') {
            $blocks[] = ['type'=>'text', 'text'=>$this->intro];
            $this->intro = '';
        }
        $blocks[] = ['type'=>'tool_use', 'id'=>$id, 'name'=>$name, 'input'=>$input];
        $this->messages[] = ['role'=>'assistant', 'content'=>$blocks];
        $this->messages[] = ['role'=>'user', 'content'=>[[
            'type'=>'tool_result', 'tool_use_id'=>$id,
            'content'=>wp_json_encode($result, JSON_UNESCAPED_SLASHES),
        ]]];
        return $result;
    }

    function execute($name, $input) {
        $category = explode('/', $name)[0];
        if (!isset($this->categories[$category])) {
            $list = $this->tool('ability', ['action'=>'list', 'category'=>$category]);
            $this->categories[$category] = array_column($list['abilities'], 'id');
        }
        if (!in_array($name, $this->categories[$category], true)) {
            throw new RuntimeException("Assistant did not discover $name");
        }
        if (!isset($this->abilities[$name])) {
            $this->tool('ability', ['action'=>'get', 'ability'=>$name]);
            $this->abilities[$name] = true;
        }
        return $this->tool('ability', ['action'=>'execute', 'ability'=>$name, 'arguments'=>$input])['result'];
    }

    function finish($turn, $refs) {
        $reply = preg_replace_callback('/{{[^{}]+}}/', fn($match) => resolve_input($match[0], $refs), $turn['reply']);
        if (isset($turn['navigate'])) {
            $this->intro = $reply;
            $link = $this->tool('navigate', resolve_input($turn['navigate'], $refs));
            // Match chat-execution.js getNavigationSuggestionContent on replay.
            $url = str_replace(')', '%29', $link['url']);
            $reply = "You can open [{$link['link_text']}]($url).";
        }
        $this->messages[] = ['role'=>'assistant', 'content'=>[['type'=>'text', 'text'=>$reply]]];
    }
}

function record_conversation($story, $messages, $time) {
    foreach ($messages as $i => &$message) {
        $message['_ts'] = ($time + $i * 20) * 1000;
    }
    $id = anna_checked(wp_insert_post(['post_type'=>'ai_conversation','post_status'=>'publish','post_title'=>$story['title'],
        'post_content'=>base64_encode(wp_json_encode($messages, JSON_UNESCAPED_SLASHES))],true));
    update_post_meta($id,'_ai_message_count',count($messages));
    update_post_meta($id,'_ai_title_status','generated');
}

// Familypedia’s creation ability handles facts and relationships only.
function write_family_page($id, $paragraphs) {
    if ($paragraphs) {
        $blocks = array_map(static fn($text) =>
            "<!-- wp:paragraph -->\n<p>".esc_html($text)."</p>\n<!-- /wp:paragraph -->",
            $paragraphs
        );
        anna_checked(wp_update_post(wp_slash([
            'ID' => $id,
            'post_content' => implode("\n\n", $blocks),
        ]), true));
    }
    \Family_Wiki\Person::update('is_stub', !$paragraphs, $id);
}

function configure_group($slug, $default, $time) {
    global $wpdb;
    $storage = \PersonalCRM\PersonalCrm::get_instance()->storage;
    if ($default) {
        $storage->set_default_group($slug);
    }
    $date = $time->format('Y-m-d H:i:s');
    $fields = ['created_at'=>$date, 'updated_at'=>$date];
    // The creation ability stores "social", but the Personal filter expects "group".
    if ($storage->get_group_type($slug) === 'social') {
        $fields['type'] = 'group';
    }
    $wpdb->update($wpdb->prefix.'personal_crm_groups', $fields, ['slug'=>$slug]);
}

function backdate_contact($username, $time) {
    global $wpdb;
    $id = \PersonalCRM\PersonalCrm::get_instance()->storage->get_person_id($username);
    $date = $time->format('Y-m-d H:i:s');
    $timestamps = ['created_at'=>$date, 'updated_at'=>$date];
    // Only the initial note and memberships exist immediately after the bulk call.
    $wpdb->update($wpdb->prefix.'personal_crm_people', $timestamps, ['id'=>$id]);
    $wpdb->update($wpdb->prefix.'personal_crm_notes', $timestamps, ['person_id'=>$id]);
    $wpdb->update($wpdb->prefix.'personal_crm_people_groups', ['created_at'=>$date], ['person_id'=>$id]);
}

function attach_photo($post_id, $key, $figure) {
    $source = $figure ? '/build/photos/figures' : '/build/photos';
    $credits = json_decode(file_get_contents("$source/credits.json"), true, 512, JSON_THROW_ON_ERROR);
    $photo = $credits[$key] ?? throw new Exception("Missing photo credit: $key");
    $directory = wp_upload_dir()['basedir'].($figure ? '/figures' : '/recipes');
    $file = "$directory/$key.jpg";
    if (!wp_mkdir_p($directory)) {
        throw new RuntimeException("Cannot create $directory");
    }
    if ($figure) {
        $crop = $photo['crop'];
        $editor = anna_checked(wp_get_image_editor("$source/$key.jpg"));
        anna_checked($editor->crop($crop['x'], $crop['y'], $crop['width'], $crop['height']));
        $editor->set_quality(75);
        anna_checked($editor->save($file, 'image/jpeg'));
        if (!wp_mkdir_p('/build/figure-thumbs') || !copy($file, "/build/figure-thumbs/$key.jpg")) {
            throw new RuntimeException("Cannot export figure photo: $key");
        }
    } elseif (!copy("$source/$key.jpg", $file)) {
        throw new RuntimeException("Cannot install recipe photo: $key");
    }
    $sourceName = $photo['source'] ?? ($figure ? 'Pixabay' : 'Unsplash');
    $caption = sprintf('Photo by <a href="%s">%s on %s</a>', esc_url($photo['url']), esc_html($photo['by']), esc_html($sourceName));
    if (isset($photo['licenseUrl'])) {
        $caption .= sprintf(' (<a href="%s">%s</a>)', esc_url($photo['licenseUrl']), esc_html($photo['license']));
    }
    $attachment = anna_checked(wp_insert_attachment([
        'post_title' => get_the_title($post_id),
        'post_mime_type' => 'image/jpeg',
        'post_excerpt' => $caption,
    ], $file, $post_id, true));
    // Keep the compact bundle to one web-sized JPEG per item.
    require_once ABSPATH.'wp-admin/includes/image.php';
    add_filter('intermediate_image_sizes_advanced', '__return_empty_array');
    wp_update_attachment_metadata($attachment, wp_generate_attachment_metadata($attachment, $file));
    remove_filter('intermediate_image_sizes_advanced', '__return_empty_array');
    update_post_meta($attachment, '_wp_attachment_image_alt', $photo['alt']);
    if (!set_post_thumbnail($post_id, $attachment)) {
        throw new RuntimeException("Cannot set photo: $key");
    }
}
