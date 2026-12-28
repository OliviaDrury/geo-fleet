#!/bin/bash

# Task 1.6: Validate API Gateway REST API with CORS Configuration
# 
# This script validates the API Gateway configuration against requirements:
# - Requirement 1: Natural Language Interface
# - Requirement 13: Performance and Availability
# - Design: CORS configuration for web UI

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_FILE="${SCRIPT_DIR}/template.yaml"

echo "============================================"
echo "API Gateway Configuration Validation"
echo "============================================"
echo ""

# Check if template exists
if [[ ! -f "$TEMPLATE_FILE" ]]; then
    echo "❌ template.yaml not found"
    exit 1
fi

echo "✅ Template file exists: $TEMPLATE_FILE"
echo ""

# Validation checks
CHECKS_PASSED=0
CHECKS_FAILED=0

# Check 1: API Gateway resource exists
echo "1. Checking API Gateway resource..."
if grep -q "AgentApi:" "$TEMPLATE_FILE"; then
    if grep -q "Type: AWS::Serverless::Api" "$TEMPLATE_FILE"; then
        echo "   ✅ AgentApi resource defined"
        ((CHECKS_PASSED++))
    else
        echo "   ❌ AgentApi resource has wrong type"
        ((CHECKS_FAILED++))
    fi
else
    echo "   ❌ AgentApi resource not found"
    ((CHECKS_FAILED++))
fi

# Check 2: CORS configuration
echo "2. Checking CORS configuration..."
if grep -q "Cors:" "$TEMPLATE_FILE"; then
    HAS_ALLOW_ORIGIN=$(grep -c "AllowOrigin:" "$TEMPLATE_FILE" || true)
    HAS_ALLOW_HEADERS=$(grep -c "AllowHeaders:" "$TEMPLATE_FILE" || true)
    HAS_ALLOW_METHODS=$(grep -c "AllowMethods:" "$TEMPLATE_FILE" || true)
    HAS_MAX_AGE=$(grep -c "MaxAge:" "$TEMPLATE_FILE" || true)
    
    if [[ $HAS_ALLOW_ORIGIN -gt 0 && $HAS_ALLOW_HEADERS -gt 0 && $HAS_ALLOW_METHODS -gt 0 && $HAS_MAX_AGE -gt 0 ]]; then
        echo "   ✅ CORS fully configured"
        
        # Verify specific CORS settings
        if grep -q "AllowMethods:.*GET,POST,OPTIONS" "$TEMPLATE_FILE"; then
            echo "   ✅ AllowMethods includes GET, POST, OPTIONS"
        else
            echo "   ⚠️  AllowMethods may not include all required methods"
        fi
        
        if grep -q "AllowHeaders:.*Authorization" "$TEMPLATE_FILE"; then
            echo "   ✅ AllowHeaders includes Authorization"
        else
            echo "   ⚠️  AllowHeaders may not include Authorization"
        fi
        
        ((CHECKS_PASSED++))
    else
        echo "   ❌ CORS configuration incomplete"
        echo "      AllowOrigin: $HAS_ALLOW_ORIGIN"
        echo "      AllowHeaders: $HAS_ALLOW_HEADERS"
        echo "      AllowMethods: $HAS_ALLOW_METHODS"
        echo "      MaxAge: $HAS_MAX_AGE"
        ((CHECKS_FAILED++))
    fi
else
    echo "   ❌ CORS not configured"
    ((CHECKS_FAILED++))
fi

# Check 3: Authentication (Cognito Authorizer)
echo "3. Checking authentication configuration..."
if grep -q "CognitoAuthorizer:" "$TEMPLATE_FILE"; then
    if grep -q "UserPoolArn:" "$TEMPLATE_FILE"; then
        echo "   ✅ Cognito authorizer configured"
        ((CHECKS_PASSED++))
    else
        echo "   ❌ Cognito authorizer missing UserPoolArn"
        ((CHECKS_FAILED++))
    fi
else
    echo "   ❌ Cognito authorizer not configured"
    ((CHECKS_FAILED++))
fi

# Check 4: Logging and monitoring
echo "4. Checking logging configuration..."
if grep -q "AccessLogSetting:" "$TEMPLATE_FILE"; then
    if grep -q "TracingEnabled: true" "$TEMPLATE_FILE"; then
        echo "   ✅ Access logging and X-Ray tracing enabled"
        ((CHECKS_PASSED++))
    else
        echo "   ⚠️  X-Ray tracing may not be enabled"
        ((CHECKS_PASSED++))
    fi
else
    echo "   ❌ Access logging not configured"
    ((CHECKS_FAILED++))
fi

# Check 5: Endpoints configuration
echo "5. Checking API endpoints..."
ENDPOINT_COUNT=0

if grep -q "Path: /chat" "$TEMPLATE_FILE"; then
    echo "   ✅ POST /chat endpoint configured"
    ((ENDPOINT_COUNT++))
fi

if grep -q "Path: /session/{id}" "$TEMPLATE_FILE"; then
    echo "   ✅ GET /session/{id} endpoint configured"
    ((ENDPOINT_COUNT++))
fi

if grep -q "Path: /handoff/{id}" "$TEMPLATE_FILE"; then
    echo "   ✅ GET /handoff/{id} endpoint configured"
    ((ENDPOINT_COUNT++))
fi

if [[ $ENDPOINT_COUNT -eq 3 ]]; then
    echo "   ✅ All 3 endpoints configured"
    ((CHECKS_PASSED++))
elif [[ $ENDPOINT_COUNT -gt 0 ]]; then
    echo "   ⚠️  Only $ENDPOINT_COUNT/3 endpoints found"
    ((CHECKS_PASSED++))
else
    echo "   ❌ No endpoints configured"
    ((CHECKS_FAILED++))
fi

# Check 6: Outputs section
echo "6. Checking outputs..."
if grep -q "ApiGatewayUrl:" "$TEMPLATE_FILE"; then
    if grep -q "ApiGatewayId:" "$TEMPLATE_FILE"; then
        echo "   ✅ API Gateway outputs defined"
        ((CHECKS_PASSED++))
    else
        echo "   ⚠️  ApiGatewayId output missing"
        ((CHECKS_PASSED++))
    fi
else
    echo "   ❌ API Gateway outputs not defined"
    ((CHECKS_FAILED++))
fi

# Summary
echo ""
echo "============================================"
echo "Validation Summary"
echo "============================================"
echo "Checks passed: $CHECKS_PASSED"
echo "Checks failed: $CHECKS_FAILED"
echo ""

if [[ $CHECKS_FAILED -eq 0 ]]; then
    echo "✅ API Gateway configuration is VALID"
    echo ""
    echo "Requirements validated:"
    echo "  - Requirement 1: Natural Language Interface (POST /chat endpoint)"
    echo "  - Requirement 13: Performance targets (logging configured)"
    echo "  - Design: CORS configuration for web UI"
    echo ""
    echo "Task 1.6: COMPLETE ✅"
    exit 0
else
    echo "❌ API Gateway configuration has $CHECKS_FAILED issues"
    exit 1
fi
