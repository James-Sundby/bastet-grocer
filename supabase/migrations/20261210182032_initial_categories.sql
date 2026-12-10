INSERT INTO public.item_categories (value, label)
VALUES
    ('bakery', 'Bakery'),
    ('bath and body', 'Bath and Body'),
    ('beverages', 'Beverages'),
    ('canned goods', 'Canned Goods'),
    ('condiments and sauces', 'Condiments & Sauces'),
    ('dairy', 'Dairy'),
    ('deli', 'Deli'),
    ('dry goods', 'Dry Goods'),
    ('frozen foods', 'Frozen Foods'),
    ('household', 'Household'),
    ('meat', 'Meat'),
    ('other', 'Other'),
    ('pharmacy', 'Pharmacy'),
    ('produce', 'Produce'),
    ('snacks', 'Snacks')
ON CONFLICT (value) DO NOTHING;