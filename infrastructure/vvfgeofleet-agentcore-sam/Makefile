.DEFAULT_GOAL := help

REGION := ca-central-1
STACK_DEV := dev-vvfgeofleet-agentcore
STACK_STAGING := staging-vvfgeofleet-agentcore
STACK_PROD := production-vvfgeofleet-agentcore

help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

install: ## Install dependencies
	@npm install
	@npm run install:all

build: ## Build TypeScript functions
	@npm run build

test: ## Run tests
	@npm test

lint: ## Run ESLint
	@npm run lint

validate: ## Validate SAM template
	@sam validate

sam-build: build ## Build SAM application
	@sam build --config-env dev

deploy-dev: sam-build ## Deploy to dev
	@sam deploy --config-env dev --no-confirm-changeset

deploy-staging: sam-build ## Deploy to staging
	@sam deploy --config-env staging

deploy-prod: sam-build ## Deploy to production
	@echo "WARNING: Deploying to PRODUCTION"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam deploy --config-env production || echo "Cancelled"

logs: ## Tail CloudWatch logs (dev)
	@sam logs --stack-name $(STACK_DEV) --tail

local: build ## Start local API Gateway
	@sam local start-api --config-env dev

quick-deploy: build ## Quick deploy to dev (skip tests)
	@sam build --config-env dev
	@sam deploy --config-env dev --no-confirm-changeset

delete-dev: ## Delete dev stack
	@echo "WARNING: Deleting dev stack"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam delete --stack-name $(STACK_DEV) --region $(REGION) --no-prompts || echo "Cancelled"

outputs: ## Show dev stack outputs
	@aws cloudformation describe-stacks --stack-name $(STACK_DEV) --region $(REGION) --query 'Stacks[0].Outputs' --output table

resources: ## Show dev stack resources
	@aws cloudformation list-stack-resources --stack-name $(STACK_DEV) --region $(REGION) --output table

all: ## Full rebuild (clean + install + build + test + lint)
	@npm run clean && rm -rf .aws-sam/
	@npm install
	@npm run install:all
	@npm run build
	@npm test
	@npm run lint

.PHONY: help install build test lint validate sam-build deploy-dev deploy-staging deploy-prod logs local quick-deploy delete-dev outputs resources all
