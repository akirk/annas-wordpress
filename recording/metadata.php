<?php
// Supply metadata that the front-end forms don't expose. Never create content here.
$anna_data = json_decode(file_get_contents(dirname(ABSPATH) . '/metadata.json'), true);
add_action('save_post_memex_note', static function ($id, $post) use ($anna_data) {
    $tags = $anna_data['notes'][$post->post_title] ?? [];
    if ($tags) wp_set_object_terms($id, $tags, 'memex_tag');
}, 20, 2);

add_action('added_post_meta', static function ($meta, $post, $key, $value) {
    if ($key === '_thumbnail_id' && get_post_type($post) === 'familypedia_person'
        && get_the_title($post) === 'Anna Berger') {
        update_user_meta(1, 'anna_avatar_id', $value);
    }
}, 10, 4);

add_action('add_attachment', static function ($id) use ($anna_data) {
    $key = pathinfo(get_attached_file($id), PATHINFO_FILENAME);
    $photo = $anna_data['photos'][$key] ?? null;
    if (!$photo) return;
    update_post_meta($id, '_wp_attachment_image_alt', $photo['alt']);
    $caption = $photo['caption'] ?? sprintf('Photo by <a href="%s">%s on %s</a>',
        esc_url($photo['url']), esc_html($photo['by']), esc_html($photo['source'] ?? 'Unsplash'));
    if (isset($photo['licenseUrl'])) {
        $caption .= sprintf(' (<a href="%s">%s</a>)', esc_url($photo['licenseUrl']), esc_html($photo['license']));
    }
    wp_update_post(['ID'=>$id, 'post_excerpt'=>$caption]);
});

// The story supplies the provider, so its connection prompt doesn't apply.
add_action('wp_app_head', static function () {
    echo '<style>#ai-assistant-messages .ai-welcome-message { display:none }</style>';
});
