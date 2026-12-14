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

$refs = [];
$log = [];
$stories = json_decode(file_get_contents('/build/stories.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($stories as $story) {
    $time = current_datetime()->modify($story['date'])->setTime(12, 0);
    $backdate = function($data, $post, $raw, $update) use ($time) {
        if (!$update) {
            $data['post_date'] = $time->format('Y-m-d H:i:s');
            $data['post_date_gmt'] = gmdate('Y-m-d H:i:s', $time->getTimestamp());
            $data['post_modified'] = $data['post_date'];
            $data['post_modified_gmt'] = $data['post_date_gmt'];
        }
        return $data;
    };
    add_filter('wp_insert_post_data', $backdate, 10, 4);
    $messages = [];
    foreach ($story['turns'] ?? [$story] as $turn) {
        $calls = run_steps($turn['steps'] ?? [], $story['title'], $refs, $log);
        if (isset($turn['prompt'])) {
            append_turn($messages, $turn, $calls);
        }
    }
    if ($messages) {
        record_conversation($story, $messages, $time->getTimestamp());
    }
    remove_filter('wp_insert_post_data', $backdate, 10);
}
file_put_contents('/build/refs.json', json_encode($refs));
file_put_contents('/build/origin', untrailingslashit(site_url()));

function run_steps($steps, $title, &$refs, &$log) {
    $calls = [];
    foreach ($steps as $step) {
        $name = $step['ability'];
        $input = resolve_input($step['input'] ?? [], $refs);
        $ability = wp_get_ability($name) ?? throw new Exception("Missing $name");
        try {
            $result = anna_checked($ability->execute($input));
            if (isset($step['expect']) && !str_contains(wp_json_encode($result, JSON_UNESCAPED_UNICODE), $step['expect'])) {
                throw new Exception('Expected '.$step['expect']);
            }
        } catch (Throwable $e) {
            throw new Exception($title." / $name: ".$e->getMessage(), 0, $e);
        }
        if (isset($step['as'])) {
            $refs[$step['as']] = $result;
        }
        $calls[] = $log[] = compact('name','input','result');
        file_put_contents('/build/log.json', json_encode($log, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }
    return $calls;
}

function append_turn(&$messages, $turn, $calls) {
    $messages[] = ['role'=>'user','content'=>$turn['prompt']];
    foreach ($calls as $call) {
        $id = 'call' . count($messages);
        $messages[] = ['role'=>'assistant','content'=>[[
            'type'=>'tool_use', 'id'=>$id, 'name'=>'ability',
            'input'=>['action'=>'execute','ability'=>$call['name'],'arguments'=>$call['input']],
        ]]];
        $messages[] = ['role'=>'user','content'=>[[
            'type'=>'tool_result', 'tool_use_id'=>$id,
            'content'=>wp_json_encode($call['result'], JSON_UNESCAPED_SLASHES),
        ]]];
    }
    $messages[] = ['role'=>'assistant','content'=>[['type'=>'text','text'=>$turn['reply']]]];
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
