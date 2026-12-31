# Commit and versioning rules

After every commit, bump the app version. Pick the level from what the commit
actually changed (read the diff, not just the message):

| Level | When                                                                                                                   | Example       |
| ----- | ---------------------------------------------------------------------------------------------------------------------- | ------------- |
| major | Breaks existing users or needs them to act: removed features, incompatible API or stored data changes, a full redesign | 1.4.2 → 2.0.0 |
| minor | Adds something users can see or use: a new screen, feature or setting                                                  | 1.4.2 → 1.5.0 |
| patch | Everything else: bug fixes, styling, copy, refactors, dependency updates                                               | 1.4.2 → 1.4.3 |

Size alone does not decide the level. A large refactor is a patch, and a small
new feature is a minor. If a commit fits more than one level, use the highest.
Ask before making a major bump.
