<?php
/**
 * Plugin Name: Anna’s WordPress Demo
 * Description: Adds the demo’s invitation to try WordPress.
 */

add_filter('my_apps_plugins', function ($apps) {
    unset($apps['feedback']);
    $apps['try-wordpress'] = [
        'name' => 'Start your own',
        'url' => '#anna-try-wordpress',
        'dashicon' => 'dashicons-wordpress',
        'icon_background' => '#3858e9',
        'icon_color' => '#fff',
        'icon_shadow' => true,
    ];
    return $apps;
}, 20);

add_action('wp_footer', function () {
    global $wp_query;
    if (!isset($wp_query->query_vars['my_apps']) || !is_user_logged_in()) {
        return;
    }
    ?>
    <div class="modal-overlay" id="anna-try-dialog" role="dialog" aria-modal="true" aria-labelledby="anna-try-title" aria-describedby="anna-try-description">
        <div class="modal feedback-modal">
            <div class="modal-header">
                <h2 id="anna-try-title">A space of your own</h2>
                <button type="button" class="modal-close" aria-label="Close">&times;</button>
            </div>
            <form id="anna-try-form" style="padding: 20px">
                <div class="form-group">
                    <p id="anna-try-description" style="margin-top: 0">Keep your own recipes, notes, collections, and more. my.wordpress.net gives you a free, private space that runs in your browser. No account or hosting setup needed.</p>
                    <p>Your work stays saved in that browser on that device, ready for your next visit.</p>
                </div>
                <div class="form-actions">
                    <button type="button" class="btn-secondary" id="anna-try-cancel">Close</button>
                    <button type="submit" class="btn-add">Open my.wordpress.net</button>
                </div>
            </form>
        </div>
    </div>
    <style>
        .app-icon[data-slug="try-wordpress"] .app-title { max-height: none; }
        #anna-try-dialog { box-sizing: border-box; }
        #anna-try-dialog .modal {
            min-width: 0;
            max-height: calc(100dvh - 40px);
            background: #fff;
            color: #1e1e1e;
        }
        @media (prefers-color-scheme: dark) {
            #anna-try-dialog .modal { background: #1c1c1e; color: #f0f0f0; }
        }
        #anna-try-dialog .modal-header { gap: 12px; }
        #anna-try-dialog .modal-close { flex-shrink: 0; }
        #anna-try-form p { line-height: 1.5; overflow-wrap: anywhere; }
        @media (max-width: 480px) {
            #anna-try-dialog .form-actions { flex-direction: column; }
            #anna-try-dialog .form-actions button { width: 100%; }
        }
    </style>
    <script>
    (() => {
        const dialog = document.getElementById('anna-try-dialog');
        const hash = '#anna-try-wordpress';
        let opener;
        const close = () => {
            dialog.classList.remove('active');
            if (opener && opener.isConnected) opener.focus();
        };
        const open = () => {
            if (dialog.classList.contains('active')) return;
            opener = document.activeElement;
            dialog.classList.add('active');
            dialog.querySelector('.modal-close').focus();
        };
        document.addEventListener('click', (event) => {
            const link = event.target.closest('.app-link');
            if (!link || link.getAttribute('href') !== hash || document.body.classList.contains('edit-mode')) return;
            event.preventDefault();
            open();
        });
        const openFromHash = () => {
            if (location.hash !== hash) return;
            history.replaceState(null, '', location.pathname + location.search);
            open();
        };
        window.addEventListener('hashchange', openFromHash);
        dialog.querySelector('.modal-close').addEventListener('click', close);
        document.getElementById('anna-try-cancel').addEventListener('click', close);
        document.getElementById('anna-try-form').addEventListener('submit', (event) => {
            event.preventDefault();
            window.open('https://my.wordpress.net/', '_blank', 'noopener,noreferrer');
        });
        document.addEventListener('keydown', (event) => {
            if (!dialog.classList.contains('active')) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                close();
            }
            if (event.key === 'Tab') {
                const buttons = [...dialog.querySelectorAll('button')];
                const first = buttons[0];
                const last = buttons[buttons.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) close();
        });
        openFromHash();
    })();
    </script>
    <?php
});
