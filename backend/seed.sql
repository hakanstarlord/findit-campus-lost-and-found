USE findit_db;

INSERT IGNORE INTO categories (category_name)
VALUES
    ('Electronics'),
    ('Books'),
    ('Clothing'),
    ('Bags'),
    ('Keys'),
    ('ID Cards'),
    ('Accessories'),
    ('Other');

    INSERT IGNORE INTO users
    (full_name, email, password_hash, role)
VALUES
    ('Test Student', 'student@example.com',
     'disabled_test_account', 'student'),

    ('Test Staff', 'staff@example.com',
     'disabled_test_account', 'staff'),

    ('Test Officer', 'officer@example.com',
     'disabled_test_account', 'officer');

     INSERT INTO items
    (user_id, category_id, title, description,
     item_type, color, location, event_date)
SELECT
    u.user_id, c.category_id,
    'Black Wallet',
    'I lost my black wallet in the library.',
    'lost', 'Black', 'Library', '2026-11-27'
FROM users u
CROSS JOIN categories c
WHERE u.email = 'student@example.com'
AND c.category_name = 'Accessories'
AND NOT EXISTS (
    SELECT 1 FROM items i
    WHERE i.user_id = u.user_id
    AND i.title = 'Black Wallet'
    AND i.item_type = 'lost'
);

INSERT INTO items
    (user_id, category_id, title, description,
     item_type, color, location, event_date)
SELECT
    u.user_id, c.category_id,
    'Black Wallet',
    'I found a black wallet in the library.',
    'found', 'Black', 'Library', '2026-11-27'
FROM users u
CROSS JOIN categories c
WHERE u.email = 'staff@example.com'
AND c.category_name = 'Accessories'
AND NOT EXISTS (
    SELECT 1 FROM items i
    WHERE i.user_id = u.user_id
    AND i.title = 'Black Wallet'
    AND i.item_type = 'found'
);