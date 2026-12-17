-- Fold the original shared workspace (slug `default`, from before sign-in existed) into its owner's own
-- workspace, then delete it. See docs/architecture/08-users-and-workspaces.md.
--
-- Target: the oldest other workspace owned by an owner of `default`. Where `default` has no members (a
-- database that had checks before sign-in, such as production), name the owner instead, in the same
-- transaction, with: SET LOCAL preflyte.owner_email = '<their email>';  (they must have signed in once).
--
-- Moves checks, scored items, invites and workspace API keys; sessions open in that workspace drop back to
-- the person's first one. Stops with an error, changing nothing, if `default` holds data and no target is found.
-- Running it again after it succeeded does nothing.
BEGIN;
DO $$
DECLARE
	from_id uuid;
	to_id uuid;
BEGIN
	SELECT id INTO from_id FROM workspace WHERE slug = 'default';
	IF from_id IS NULL THEN
		RAISE NOTICE 'No default workspace; nothing to do.';
		RETURN;
	END IF;

	SELECT own.workspace_id INTO to_id
	FROM member m
	JOIN "user" u ON u.id = m.user_id
	JOIN member own ON own.user_id = m.user_id AND own.role = 'owner' AND own.workspace_id <> from_id
	WHERE m.role = 'owner'
		AND (m.workspace_id = from_id
			OR lower(u.email) = lower(nullif(current_setting('preflyte.owner_email', true), '')))
	ORDER BY (m.workspace_id = from_id) DESC, m.created_at, own.created_at
	LIMIT 1;

	IF to_id IS NULL THEN
		IF EXISTS (SELECT 1 FROM rubric WHERE workspace_id = from_id)
			OR EXISTS (SELECT 1 FROM work_item WHERE workspace_id = from_id) THEN
			RAISE EXCEPTION 'default workspace has data but no owner workspace to fold it into; set preflyte.owner_email';
		END IF;
		RAISE NOTICE 'default workspace is empty and has no owner; deleting it.';
	ELSE
		UPDATE rubric SET workspace_id = to_id WHERE workspace_id = from_id;
		UPDATE work_item SET workspace_id = to_id WHERE workspace_id = from_id;
		UPDATE invitation SET workspace_id = to_id WHERE workspace_id = from_id;
		UPDATE apikey SET reference_id = to_id::text WHERE reference_id = from_id::text;
		RAISE NOTICE 'Folded default workspace into %.', to_id;
	END IF;

	UPDATE session SET active_workspace_id = NULL WHERE active_workspace_id = from_id;
	DELETE FROM workspace WHERE id = from_id; -- members go with it (cascade)
END $$;
COMMIT;
