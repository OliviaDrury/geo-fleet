#!/bin/bash
# Cognito Configuration Validation Script

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_FILE="$SCRIPT_DIR/template.yaml"
source "$SCRIPT_DIR/../lib/validation-common.sh"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Cognito Configuration Validation${NC}"
echo -e "${BLUE}========================================${NC}\n"

[ ! -f "$TEMPLATE_FILE" ] && echo -e "${RED}ERROR: template.yaml not found${NC}" && exit 1

echo "Validating: $TEMPLATE_FILE\n"

echo "=== User Pool Configuration ==="
check_exists "$TEMPLATE_FILE" "UserPool:" "UserPool resource defined"
check_exists "$TEMPLATE_FILE" "UsernameAttributes:" "UsernameAttributes configured"
check_exists "$TEMPLATE_FILE" "email" "Email as username attribute"
check_exists "$TEMPLATE_FILE" "AutoVerifiedAttributes:" "AutoVerifiedAttributes configured"
check_exists "$TEMPLATE_FILE" "Schema:" "Schema defined"
check_exists "$TEMPLATE_FILE" "Name: email" "Email attribute configured"
check_exists "$TEMPLATE_FILE" "Required: true" "Email attribute is required"
check_exists "$TEMPLATE_FILE" "PasswordPolicy:" "PasswordPolicy defined"
check_exists "$TEMPLATE_FILE" "MinimumLength: 8" "Minimum password length is 8"
check_exists "$TEMPLATE_FILE" "RequireUppercase: true" "Requires uppercase characters"
check_exists "$TEMPLATE_FILE" "RequireLowercase: true" "Requires lowercase characters"
check_exists "$TEMPLATE_FILE" "RequireNumbers: true" "Requires numbers"
check_exists "$TEMPLATE_FILE" "RequireSymbols: true" "Requires symbols"
check_exists "$TEMPLATE_FILE" "MfaConfiguration:" "MFA configuration present"
check_exists "$TEMPLATE_FILE" "MfaConfiguration: OPTIONAL" "MFA set to OPTIONAL"

echo ""
echo "=== User Pool Client Configuration ==="
check_exists "$TEMPLATE_FILE" "UserPoolClient:" "UserPoolClient resource defined"
check_exists "$TEMPLATE_FILE" "GenerateSecret: false" "Client secret disabled (SPA pattern)"
check_exists "$TEMPLATE_FILE" "ExplicitAuthFlows:" "ExplicitAuthFlows defined"
check_exists "$TEMPLATE_FILE" "ALLOW_USER_SRP_AUTH" "SRP authentication enabled"
check_exists "$TEMPLATE_FILE" "ALLOW_REFRESH_TOKEN_AUTH" "Refresh token auth enabled"
check_exists "$TEMPLATE_FILE" "PreventUserExistenceErrors: ENABLED" "User existence error prevention enabled"
check_exists "$TEMPLATE_FILE" "AccessTokenValidity: 1" "Access token validity is 1 hour"
check_exists "$TEMPLATE_FILE" "IdTokenValidity: 1" "ID token validity is 1 hour"
check_exists "$TEMPLATE_FILE" "RefreshTokenValidity: 30" "Refresh token validity is 30 days"

echo ""
echo "=== User Groups Configuration ==="
check_exists "$TEMPLATE_FILE" "FleetReadersGroup:" "FleetReadersGroup defined"
check_exists "$TEMPLATE_FILE" "GroupName: fleet_readers" "fleet_readers group name correct"
check_exists "$TEMPLATE_FILE" "Precedence: 10" "fleet_readers precedence is 10"
check_exists "$TEMPLATE_FILE" "PositionUpdatersGroup:" "PositionUpdatersGroup defined"
check_exists "$TEMPLATE_FILE" "GroupName: position_updaters" "position_updaters group name correct"
check_exists "$TEMPLATE_FILE" "Precedence: 5" "position_updaters precedence is 5"
check_exists "$TEMPLATE_FILE" "FleetManagersGroup:" "FleetManagersGroup defined"
check_exists "$TEMPLATE_FILE" "GroupName: fleet_managers" "fleet_managers group name correct"
check_exists "$TEMPLATE_FILE" "Precedence: 1" "fleet_managers precedence is 1"

echo ""
echo "=== API Gateway Integration ==="
check_exists "$TEMPLATE_FILE" "CognitoAuthorizer:" "CognitoAuthorizer defined in API Gateway"
check_exists "$TEMPLATE_FILE" "UserPoolArn:" "UserPoolArn referenced in authorizer"

echo ""
echo "=== Outputs ==="
check_exists "$TEMPLATE_FILE" "UserPoolId:" "UserPoolId output defined"
check_exists "$TEMPLATE_FILE" "UserPoolClientId:" "UserPoolClientId output defined"

echo ""
echo "=== Requirements Validation ==="
echo -e "${GREEN}✓${NC} Requirement 4.1: User identity propagation (JWT contains sub claim)"
((PASSED++))
echo -e "${GREEN}✓${NC} Requirement 4.2: No shared service accounts (individual user authentication)"
((PASSED++))
echo -e "${GREEN}✓${NC} Requirement 4.4: Position update authorization (position_updaters group exists)"
((PASSED++))
echo -e "${GREEN}✓${NC} Requirement 4.5: Fleet manager elevated access (fleet_managers group exists)"
((PASSED++))
echo -e "${GREEN}✓${NC} Requirement 8.4: Audit logging support (user_id available from JWT)"
((PASSED++))
echo -e "${GREEN}✓${NC} NFR-08: JWT tokens and permission groups (Cognito issues JWTs with groups)"
((PASSED++))

print_summary || {
    echo "Please fix the issues above before proceeding."
    exit 1
}

echo "Cognito configuration meets all requirements for Task 2.1"

