<?php
require '/wordpress/wp-load.php';
if (get_option('blogname') !== 'Anna’s WordPress' || !class_exists('My_Apps\My_Apps') || !wp_count_posts('cb-recipes')->publish) {
    throw new RuntimeException('Anna’s WordPress did not load from the restored database.');
}
$old = OLD_ORIGIN;
$new = untrailingslashit(home_url());
global $wpdb;
foreach (['siteurl','home'] as $key) {
    $wpdb->update($wpdb->options, ['option_value'=>$new], ['option_name'=>$key]);
}
$wpdb->query($wpdb->prepare("UPDATE $wpdb->posts SET guid = REPLACE(guid, %s, %s)", $old, $new));
$wpdb->query($wpdb->prepare("UPDATE $wpdb->posts SET post_content = REPLACE(post_content, %s, %s) WHERE post_type = 'familypedia_person'", $old, $new));
foreach ($wpdb->get_results("SELECT ID, post_content FROM $wpdb->posts WHERE post_type = 'ai_conversation'") as $chat) {
    $content = str_replace($old, $new, base64_decode($chat->post_content));
    $wpdb->update($wpdb->posts, ['post_content'=>base64_encode($content)], ['ID'=>$chat->ID]);
}
$apps = get_option('my_apps_additional_apps', []);
array_walk_recursive($apps, function(&$v) use ($old, $new) {
    if (is_string($v)) $v = str_replace($old, $new, $v);
});
update_option('my_apps_additional_apps', $apps);
flush_rewrite_rules();
