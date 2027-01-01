-- Folders of Notes & materials.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.fails(p_sql text, p_state text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_state THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END IF;
    RAISE EXCEPTION 'FAIL: % (% %)', p_msg, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
RESET ROLE;
INSERT INTO study_materials (title, course_id, file_type, file_size_bytes, material_category) SELECT 'Folder test', id, 'pdf', 1, 'Model Papers' FROM courses LIMIT 1;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000606', false); SET ROLE authenticated;
SELECT pg_temp.ok((SELECT count(*) = 5 FROM material_folders), 'students see the folders');
SELECT pg_temp.fails($$INSERT INTO material_folders (name) VALUES ('Mine')$$, '42501', 'students cannot add a folder');
UPDATE material_folders SET name = 'Hacked'; DELETE FROM material_folders;
RESET ROLE; SELECT pg_temp.ok((SELECT count(*) = 5 AND bool_and(name <> 'Hacked') FROM material_folders), 'nor rename or remove one');
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); SET ROLE authenticated;
INSERT INTO material_folders (name, list_by) VALUES ('Formula Sheets', 'chapter');
UPDATE material_folders SET name = 'Sample Papers' WHERE name = 'Model Papers';
SELECT pg_temp.ok((SELECT material_category = 'Sample Papers' FROM study_materials WHERE title = 'Folder test'), 'an admin adds folders, and renaming one keeps its files');
SELECT pg_temp.fails($$DELETE FROM material_folders WHERE name = 'Sample Papers'$$, '23503', 'a folder with files cannot be removed');
SELECT pg_temp.fails($$INSERT INTO material_folders (name) VALUES ('formula sheets')$$, '23505', 'two folders cannot share a name');
DELETE FROM material_folders WHERE name = 'Formula Sheets';
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM material_folders WHERE name = 'Formula Sheets'), 'an empty folder can be removed');
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
DELETE FROM study_materials WHERE title = 'Folder test'; UPDATE material_folders SET name = 'Model Papers' WHERE name = 'Sample Papers';
