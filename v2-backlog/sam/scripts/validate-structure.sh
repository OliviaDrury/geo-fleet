#!/bin/bash
# Validation script for SAM project structure

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../lib/validation-common.sh"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}SAM Project Structure Validation${NC}"
echo -e "${BLUE}========================================${NC}\n"

echo "Checking core files..."
check_file "template.yaml"
check_file "samconfig.toml"
check_file "README.md"
check_file "DEPLOYMENT.md"
check_file "CHANGELOG.md"
check_file "Makefile"
check_file ".gitignore"

echo ""
echo "Checking Lambda function directories..."
check_dir "functions/authorization"
check_dir "functions/action-group"
check_dir "functions/handoff-processor"

echo ""
echo "Checking Lambda function files..."
check_file "functions/authorization/index.js"
check_file "functions/authorization/package.json"
check_file "functions/action-group/index.js"
check_file "functions/action-group/package.json"
check_file "functions/handoff-processor/index.js"
check_file "functions/handoff-processor/package.json"

echo ""
echo "Checking configuration files..."
check_dir "config"
check_file "config/dev-parameters.json"
check_file "config/staging-parameters.json"
check_file "config/production-parameters.json"

echo ""
echo "Checking event files..."
check_dir "events"
check_file "events/auth-event.json"
check_file "events/action-group-event.json"
check_file "events/handoff-event.json"

echo ""
echo "Checking scripts directory..."
check_dir "scripts"

print_summary
exit $?

