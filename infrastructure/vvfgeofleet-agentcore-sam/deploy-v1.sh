#!/bin/bash
set -e

echo "Building V1 prototype..."
sam build --template template-v1.yaml --use-container

echo ""
echo "Deploying V1 prototype..."
sam deploy --config-file samconfig-v1.toml \
  --template template-v1.yaml \
  --guided

echo ""
echo "Deployment complete!"
