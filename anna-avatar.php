<?php
/**
 * Plugin Name: Anna’s local avatar
 * Description: Reuses the demo user's Familypedia portrait across WordPress.
 */

add_filter('pre_get_avatar_data', static function ($args, $identity) {
    if ($args['force_default']) {
        return $args;
    }

    $userId = match (true) {
        $identity instanceof WP_User => $identity->ID,
        $identity instanceof WP_Post => $identity->post_author,
        $identity instanceof WP_Comment => $identity->user_id,
        is_numeric($identity) => (int) $identity,
        is_string($identity) => get_user_by('email', $identity)->ID ?? 0,
        default => 0,
    };
    $attachment = $userId ? get_user_meta($userId, 'anna_avatar_id', true) : 0;
    if ($attachment && ($url = wp_get_attachment_url($attachment))) {
        $args['url'] = $url;
        $args['found_avatar'] = true;
    }
    return $args;
}, 10, 2);
