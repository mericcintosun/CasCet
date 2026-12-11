## Summary

<!-- What does this PR change, and why? -->

## Related issue

<!-- e.g. Closes #123 -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Smart contract change
- [ ] Payment path change (client, gateway, facilitator)
- [ ] Docs / tooling
- [ ] Refactor / chore

## Checklist

- [ ] `pnpm build`, `pnpm typecheck` and `pnpm test` pass
- [ ] `node scripts/check-docs.mjs` passes (no retired or false phrases; every `@cascet` command pins its version)
- [ ] Tests added or updated for the behaviour this PR changes
- [ ] `cargo fmt --check`, `cargo clippy --all-targets` and `cargo test` pass (if contracts changed)
- [ ] `pnpm-lock.yaml` updated in this PR if any `package.json` changed
- [ ] No secrets, private keys, or `.env` files committed
- [ ] Docs updated where relevant
