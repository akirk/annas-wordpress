<?php
// This CLI process has access only to the current take's local database.
define('ANNA_RECORDING', true);
$_SERVER['HTTP_HOST'] = $argv[1];
$_SERVER['REQUEST_URI'] = '/ai-assistant/conversations/';
$_SERVER['SERVER_PROTOCOL'] = 'HTTP/1.1';
require getcwd() . '/wp-load.php';
wp_set_current_user(1);
require dirname(__DIR__) . '/runner.php';

$data = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$turn = $data['turn'];
$refs = $data['refs'];
$chat = new AnnaChat();
$chat->messages = $data['messages'];
$chat->start($turn);
$log = [];
run_steps($turn['steps'] ?? [], $data['title'], $refs, $log, current_datetime(), $chat);
// The UI created these items. Recover their links from the assistant's reads.
foreach ($log as $call) {
    if ($call['name'] !== 'collectibles/get-item') continue;
    $item = $call['result'];
    $alias = $anna_data['figures'][$item['title']] ?? null;
    if ($alias) {
        $item['url'] = \Collectibles\App::get_url($item['collection_id'].'/item/'.$item['id']);
        $refs[$alias] = $item;
    }
}
$chat->finish($turn, $refs);
if ($data['last']) {
    record_conversation($data, $chat->messages, time());
}
echo wp_json_encode(['refs'=>$refs, 'messages'=>$chat->messages]);
