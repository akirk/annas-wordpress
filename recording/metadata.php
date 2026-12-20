<?php
// Skip email notifications for the temporary recording site.
add_filter('pre_wp_mail', '__return_false');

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

// Let Cook App fetch just the fictional pages and images in this recording.
add_filter('pre_http_request', static function ($response, $args, $url) use ($anna_data) {
    $recipes = $anna_data['recipes'];
    if (isset($recipes[$url])) {
        $type = 'text/html';
        $body = '<script type="application/ld+json">'.wp_json_encode($recipes[$url], JSON_HEX_TAG).'</script>';
    } elseif (in_array($url, array_column($recipes, 'image'), true)) {
        $type = 'image/jpeg';
        $file = dirname(ABSPATH).'/'.basename($url);
        // WordPress download_url() streams to a temporary file.
        if ($args['stream']) {
            if (!copy($file, $args['filename'])) return new WP_Error('anna_recipe_image', $url);
            $body = '';
        } else {
            $body = file_get_contents($file);
        }
    } else {
        return $response;
    }
    return [
        'headers' => ['content-type' => $type],
        'body' => $body,
        'response' => ['code' => 200, 'message' => 'OK'],
        'cookies' => [],
    ];
}, 10, 3);
