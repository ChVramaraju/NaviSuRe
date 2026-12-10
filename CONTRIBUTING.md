# Contributing to NaviSuRe

## Branch model
- `main`: verified release snapshots only.
- `develop`: integration branch.
- `ramaraju-backend`: backend and LLM integration.
- `sanjit-frontend-deployment`: frontend and deployment.
- `nikhil-database`: database and data policies.
- `sanju-ml-agents-automation`: ML, agents, and automation.

## Workflow
1. Start from the relevant workstream branch.
2. Use focused, descriptive commits.
3. Open a pull request into `develop`.
4. Link requirements/issues and include tests or explain why tests are not applicable.
5. Merge only after review and CI checks.
6. Promote verified releases from `develop` to `main`.

Do not fabricate authorship, test results, model metrics, or implementation status. Never commit secrets, customer data, credentials, or unapproved datasets.
