.DEFAULT_GOAL := help

AWS_REGION ?= ca-central-1
STACK_DEV := vvfgeofleet-agentcore-wrapper-dev
STACK_STAGING := vvfgeofleet-agentcore-wrapper-staging
STACK_PROD := vvfgeofleet-agentcore-wrapper-production

help: ## Show available targets
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  %-20s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies
	@npm install
	@cd functions/authorizer && npm install
	@cd functions/action-group && npm install
	@cd functions/handoff-processor && npm install

build: ## Build Lambda functions
	@npm run build

test: ## Run tests
	@npm test

lint: ## Lint TypeScript
	@npm run lint

lint-fix: ## Fix linting issues
	@npm run lint:fix

validate: ## Validate SAM template
	@sam validate --lint

sam-build: ## Build SAM application
	@sam build

deploy-dev: sam-build ## Deploy to dev
	@sam deploy --config-env dev

deploy-staging: sam-build ## Deploy to staging
	@sam deploy --config-env staging

deploy-prod: sam-build ## Deploy to production
	@echo "WARNING: Deploying to PRODUCTION"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam deploy --config-env production || echo "Cancelled"

logs-authorizer: ## Tail authorizer logs (dev)
	@sam logs -n AuthorizerFunction --stack-name $(STACK_DEV) --tail

logs-action-group: ## Tail action group logs (dev)
	@sam logs -n ActionGroupFunction --stack-name $(STACK_DEV) --tail

logs-handoff: ## Tail handoff logs (dev)
	@sam logs -n HandoffProcessorFunction --stack-name $(STACK_DEV) --tail

describe-dev: ## Show dev stack outputs
	@aws cloudformation describe-stacks --stack-name $(STACK_DEV) --region $(AWS_REGION) --query 'Stacks[0].Outputs' --output table

describe-staging: ## Show staging stack outputs
	@aws cloudformation describe-stacks --stack-name $(STACK_STAGING) --region $(AWS_REGION) --query 'Stacks[0].Outputs' --output table

describe-prod: ## Show production stack outputs
	@aws cloudformation describe-stacks --stack-name $(STACK_PROD) --region $(AWS_REGION) --query 'Stacks[0].Outputs' --output table

delete-dev: ## Delete dev stack
	@echo "WARNING: Deleting dev stack"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam delete --stack-name $(STACK_DEV) --region $(AWS_REGION) --no-prompts || echo "Cancelled"

local-api: ## Start local API Gateway
	@sam local start-api

local-invoke-authorizer: ## Invoke authorizer locally
	@sam local invoke AuthorizerFunction --event events/auth-event.json

format: ## Format TypeScript
	@npx prettier --write "functions/**/*.ts"

check-deps: ## Check outdated dependencies
	@npm outdated || true
	@cd functions/authorizer && npm outdated || true
	@cd functions/action-group && npm outdated || true
	@cd functions/handoff-processor && npm outdated || true

update-deps: ## Update dependencies
	@npm update
	@cd functions/authorizer && npm update
	@cd functions/action-group && npm update
	@cd functions/handoff-processor && npm update

all: ## Full build pipeline (clean + install + build + test + validate)
	@npm run clean
	@npm install
	@cd functions/authorizer && npm install
	@cd functions/action-group && npm install
	@cd functions/handoff-processor && npm install
	@npm run build
	@npm test
	@sam validate --lint

.PHONY: help install build test lint lint-fix validate sam-build deploy-dev deploy-staging deploy-prod logs-authorizer logs-action-group logs-handoff describe-dev describe-staging describe-prod delete-dev local-api local-invoke-authorizer format check-deps update-deps all
