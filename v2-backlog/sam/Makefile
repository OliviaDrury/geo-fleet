.DEFAULT_GOAL := help

REGION := ca-central-1
STACK_DEV := dev-vvfgeofleet-agentcore
STACK_STAGING := staging-vvfgeofleet-agentcore
STACK_PROD := production-vvfgeofleet-agentcore

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies
	@cd functions/authorization && npm install
	@cd functions/action-group && npm install
	@cd functions/handoff-processor && npm install

build: ## Build SAM application
	@sam build

validate: ## Validate SAM template
	@sam validate

deploy-dev: build ## Deploy to dev
	@sam deploy --config-env dev

deploy-staging: build ## Deploy to staging
	@sam deploy --config-env staging

deploy-prod: build ## Deploy to production
	@echo "WARNING: Deploying to PRODUCTION"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam deploy --config-env production || echo "Cancelled"

logs-auth: ## Tail authorization logs (dev)
	@sam logs --stack-name $(STACK_DEV) --name AuthorizationFunction --tail

logs-action: ## Tail action group logs (dev)
	@sam logs --stack-name $(STACK_DEV) --name ActionGroupFunction --tail

logs-handoff: ## Tail handoff logs (dev)
	@sam logs --stack-name $(STACK_DEV) --name HandoffProcessorFunction --tail

test-local-auth: ## Test authorization locally
	@sam local invoke AuthorizationFunction --event events/auth-event.json

test-local-action: ## Test action group locally
	@sam local invoke ActionGroupFunction --event events/action-group-event.json

test-local-handoff: ## Test handoff locally
	@sam local invoke HandoffProcessorFunction --event events/handoff-event.json

start-api: ## Start local API Gateway
	@sam local start-api --port 3001

outputs: ## Show dev stack outputs
	@aws cloudformation describe-stacks --stack-name $(STACK_DEV) --query 'Stacks[0].Outputs' --output table --region $(REGION)

delete-dev: ## Delete dev stack
	@echo "WARNING: Deleting dev stack"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam delete --stack-name $(STACK_DEV) --region $(REGION) || echo "Cancelled"

delete-staging: ## Delete staging stack
	@echo "WARNING: Deleting staging stack"
	@read -p "Continue? [y/N] " -n 1 -r; \
	echo; \
	[[ $$REPLY =~ ^[Yy]$$ ]] && sam delete --stack-name $(STACK_STAGING) --region $(REGION) || echo "Cancelled"

list-tables: ## List DynamoDB tables
	@aws dynamodb list-tables --region $(REGION) | grep -E "(dev|staging|prod)-"

describe-stack: ## Describe dev stack
	@aws cloudformation describe-stacks --stack-name $(STACK_DEV) --region $(REGION)

all: ## Full build pipeline (clean + install + build + validate)
	@rm -rf .aws-sam functions/*/node_modules
	@cd functions/authorization && npm install
	@cd functions/action-group && npm install
	@cd functions/handoff-processor && npm install
	@sam build
	@sam validate

.PHONY: help install build validate deploy-dev deploy-staging deploy-prod logs-auth logs-action logs-handoff test-local-auth test-local-action test-local-handoff start-api outputs delete-dev delete-staging list-tables describe-stack all
