#!/bin/bash
# API Gateway configuration validation

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_FILE="$SCRIPT_DIR/template.yaml"
source "$SCRIPT_DIR/../lib/validation-common.sh"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}API Gateway Configuration Tests${NC}"
echo -e "${BLUE}========================================${NC}\n"

[ ! -f "$TEMPLATE_FILE" ] && echo -e "${RED}ERROR: template.yaml not found${NC}" && exit 1

check_exists "$TEMPLATE_FILE" "AgentAPI:" "API Gateway resource defined"
check_exists "$TEMPLATE_FILE" "AllowOrigin:" "CORS AllowOrigin configured"
check_exists "$TEMPLATE_FILE" "AllowHeaders:" "CORS AllowHeaders configured"
check_exists "$TEMPLATE_FILE" "AllowMethods:" "CORS AllowMethods configured"
check_exists "$TEMPLATE_FILE" "MaxAge:" "CORS MaxAge configured"
check_exists "$TEMPLATE_FILE" "AllowCredentials: true" "CORS AllowCredentials enabled"
check_exists "$TEMPLATE_FILE" "CognitoAuthorizer:" "Cognito authorizer configured"
check_exists "$TEMPLATE_FILE" "TracingEnabled: true" "X-Ray tracing enabled"
check_exists "$TEMPLATE_FILE" "AccessLogSetting:" "Access logging configured"
check_exists "$TEMPLATE_FILE" "MethodSettings:" "Method settings configured"
check_exists "$TEMPLATE_FILE" "LoggingLevel: INFO" "Logging level set to INFO"
check_exists "$TEMPLATE_FILE" "MetricsEnabled: true" "CloudWatch metrics enabled"
check_exists "$TEMPLATE_FILE" "UNAUTHORIZED:" "Gateway response for UNAUTHORIZED configured"
check_exists "$TEMPLATE_FILE" "ACCESS_DENIED:" "Gateway response for ACCESS_DENIED configured"
check_exists "$TEMPLATE_FILE" "THROTTLED:" "Gateway response for THROTTLED configured"
check_exists "$TEMPLATE_FILE" "DEFAULT_4XX:" "Gateway response for DEFAULT_4XX configured"
check_exists "$TEMPLATE_FILE" "DEFAULT_5XX:" "Gateway response for DEFAULT_5XX configured"
check_exists "$TEMPLATE_FILE" "RequestValidator:" "Request validator configured"
check_exists "$TEMPLATE_FILE" "ThrottlingBurstLimit:" "Throttling burst limit configured"
check_exists "$TEMPLATE_FILE" "ThrottlingRateLimit:" "Throttling rate limit configured"
check_exists "$TEMPLATE_FILE" "ApiGatewayCloudWatchRole:" "CloudWatch IAM role configured"
check_exists "$TEMPLATE_FILE" "ApiGatewayAccount:" "API Gateway Account resource configured"
check_exists "$TEMPLATE_FILE" "APIAccessLogGroup:" "API Access Log Group configured"
check_exists "$TEMPLATE_FILE" "ReauthorizeEvery:" "Token reauthorization interval configured"
check_exists "$TEMPLATE_FILE" "Variables:" "Stage variables configured"

print_summary
exit $?

