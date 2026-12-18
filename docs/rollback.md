# Deployment rollback

The `deploy` job runs only for pushes to `main` and requires a Linux self-hosted
GitHub Actions runner on the Docker Compose deployment host. Configure Docker
Compose on that runner and add non-empty repository Actions secrets named
`ADMIN_API_KEY` and `POSTGRES_PASSWORD`; the deploy job fails closed if either
secret is missing. Do not rely on the development password fallback in
`docker-compose.yml` for a production database. The workflow builds the app image tagged with the commit SHA,
starts it with Compose, and checks `/health` for up to 60 seconds.

Before replacing a running app container, the job tags its current image as
`paylink-app:rollback-<run-id>`. If the new app fails its health check, the job
restarts the previous image and verifies its health. The failed deployment
still returns a failure status, so the CI run is not reported as successful.
On the first deployment, there is no previous image to restore; a failed app
container is stopped.

For a manual rollback, revert the deployment commit through a reviewed pull
request into `main`. The next main deployment builds and health-checks the
reverted source. Do not remove rollback-tagged images until the deployment is
confirmed stable.

Application image rollback does not automatically reverse database migrations.
Back up production data before schema changes, prefer backward-compatible
migrations, and only run `npm run migration:revert` after verifying that the
migration is reversible and that no required data would be lost.
