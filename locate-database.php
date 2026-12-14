<?php
require '/wordpress/wp-load.php';

// Browser Playground can put the database in a randomized hidden directory.
// Capture the path now, then copy only after this request closes the connection.
foreach ($GLOBALS['@pdo']->query('PRAGMA database_list') as $database) {
    if ($database['name'] === 'main' && is_file($database['file'])) {
        if (file_put_contents('/tmp/anna-db-path', $database['file']) === false) {
            throw new RuntimeException('Could not save the Playground database path.');
        }
        return;
    }
}
throw new RuntimeException('Could not locate the active Playground SQLite database.');
