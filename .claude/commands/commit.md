---
description: Commit the current changes for a Zoho Projects task, following the CLAUDE.md commit and versioning rules
argument-hint: <zoho-task-id>
disable-model-invocation: true
---

Commit the current changes for Zoho Projects task `$ARGUMENTS`.

If no task ID was given above, ask for it and stop.

1. Run `git status` and review the diff. If files are already staged, commit only those. Otherwise commit all the changes, leaving out anything that looks like it contains secrets. If there is nothing to commit, say so and stop without bumping the version.
2. Create the feature commit. Follow the message style in the git history (`feat:`, `fix:`, `refactor:` and so on) and end the subject line with the task ID in square brackets, for example `fix: clear profile picture [$ARGUMENTS]`.
3. Bump the version and commit it separately, exactly as the "Commit and versioning rules" section of CLAUDE.md describes. The version commit's subject is only the version number, with no task ID.
4. Do not push.

Report both commit hashes and the new version.
