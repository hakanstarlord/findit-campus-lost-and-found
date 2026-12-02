USE findit_db;

INSERT IGNORE INTO categories
    (category_name, retention_days, is_sensitive)
VALUES
    ('Electronics', 365, FALSE),
    ('Books', 365, FALSE),
    ('Clothing', 365, FALSE),
    ('Bags', 365, FALSE),
    ('Keys', 365, FALSE),
    ('ID Cards', 30, TRUE),
    ('Accessories', 365, FALSE),
    ('Other', 365, FALSE),
    ('Wallets', 365, TRUE);

INSERT IGNORE INTO locations
    (location_name, building)
VALUES
    ('Library', 'Unknown'),
    ('Classroom', 'Unknown');

INSERT IGNORE INTO users
    (full_name, email, password_hash, role, is_active)
VALUES
    ('Test Student', 'student@example.com',
     'disabled_test_account', 'student', FALSE),

    ('Test Staff', 'staff@example.com',
     'disabled_test_account', 'staff', FALSE),

    ('Test Officer', 'officer@example.com',
     'disabled_test_account', 'officer', FALSE),

    ('Test Admin', 'admin@example.com',
     'disabled_test_account', 'admin', FALSE);

INSERT INTO items
    (user_id, category_id, location_id,
     title, description, item_type, color, event_date)
SELECT
    u.user_id, c.category_id, l.location_id,
    'Black Wallet',
    'I lost my black wallet in the library.',
    'lost', 'Black', '2026-11-27'
FROM users u
CROSS JOIN categories c
CROSS JOIN locations l
WHERE u.email = 'student@example.com'
AND c.category_name = 'Wallets'
AND l.location_name = 'Library'
AND l.building = 'Unknown'
AND NOT EXISTS (
    SELECT 1 FROM items i
    WHERE i.user_id = u.user_id
    AND i.title = 'Black Wallet'
    AND i.item_type = 'lost'
);

INSERT INTO items
    (user_id, category_id, location_id,
     title, description, item_type, color,
     event_date, storage_location, qr_code,
     retention_until)
SELECT
    u.user_id, c.category_id, l.location_id,
    'Black Wallet',
    'I found a black wallet in the library.',
    'found', 'Black', '2026-11-27',
    'Shelf A1', 'FINDIT-TEST-001',
    DATE_ADD('2026-11-27',
             INTERVAL c.retention_days DAY)
FROM users u
CROSS JOIN categories c
CROSS JOIN locations l
WHERE u.email = 'staff@example.com'
AND c.category_name = 'Wallets'
AND l.location_name = 'Library'
AND l.building = 'Unknown'
AND NOT EXISTS (
    SELECT 1 FROM items i
    WHERE i.user_id = u.user_id
    AND i.title = 'Black Wallet'
    AND i.item_type = 'found'
);