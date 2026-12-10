
-- Bastet Grocer
-- Harden existing and future table privileges.
--
-- Application users do not require administrative
-- table maintenance privileges.


-- 1. Restrict default privileges for future tables.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
IN SCHEMA public
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON TABLES
FROM anon, authenticated, service_role;


-- 2. Remove unnecessary privileges from existing
-- application tables.

REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON TABLE
    public.item_categories,
    public.item_category_preferences,
    public.items,
    public.lists,
    public.quick_add_items
FROM anon, authenticated, service_role;
