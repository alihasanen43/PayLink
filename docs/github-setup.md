# GitHub setup (manual - NOT yet verified)

Repo admin must do this. Nothing below is confirmed active until someone checks it.

1. Repo must be **private**; add the instructor and TAs as collaborators (brief, Sec. 7).
2. Settings -> Branches -> Add branch protection rule (or Rules -> Rulesets) for `main`:
   - Require a pull request before merging
   - Require at least 1 approval
   - Require status checks to pass (select the CI job once it has run at least once)
   - Require conversation resolution before merging
   - Do not allow bypassing / block direct pushes (include administrators if desired)
3. Verify: try `git push origin main` from a clone - it should be rejected.
4. Tag for submission: `git tag phase-1 && git push origin phase-1` (only after everything is merged and CI is green).
5. Note: branch protection on private repos may require a paid plan; if unavailable, tell the instructor.

Verification status: [ ] configured  [ ] push to main rejected  [ ] CI check required
