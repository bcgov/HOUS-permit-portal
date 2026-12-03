# DevOps

The application relies on various deployments and services in order to run. These are all deployed into the government's Openshift environment.

## Helm Charts

There are helm charts available for each major service / application. Right now they are:

- permit-portal-routing (includes base network policies and nginx for reverse proxying to websocket / http servers)
- app (includes web, workers, RPC service for hous-permit-portal)
- anycable-go (websocket service)
- ha-postgres-crunchydb (HA Postgres, makes use of https://github.com/bcgov/crunchy-postgres)
- elasticsearch-v9 (Elasticsearch 9.5.7 using the HelmForge chart)
- redis-v8 (Redis 8 with Sentinel, deployed with the CloudPirates chart)
- gotenberg (internal HTML-to-PDF conversion for application and step-code reports)

Deploy Elasticsearch with the Helm workflow's `elasticsearch-v9` component or its `scripts/deploy NAMESPACE dev|test|prod` entry point. It bootstraps a fresh cluster once and removes the initial master list on upgrades.

For the application chart, these commands show a dry run and an upgrade:

Install Helm Chart (dry run)
`helm install hous-permit-portal . -f values.yaml -f values-dev.yaml -n bb18ab-dev --debug --dry-run`

Make updates to the Helm release
`helm upgrade hous-permit-portal . -f values.yaml -f values-dev.yaml -n bb18ab-dev`
