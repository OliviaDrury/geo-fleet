#!/bin/bash
# CloudWatch and X-Ray monitoring validation
#
# Usage: ./validate-monitoring.sh [environment]

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../lib/validation-common.sh"

ENV=${1:-dev}
STACK_NAME="vvfgeofleet-agentcore-wrapper-${ENV}"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Monitoring Validation - ${ENV}${NC}"
echo -e "${BLUE}========================================${NC}\n"

# Check dependencies
command -v aws &> /dev/null || { echo -e "${RED}✗ AWS CLI not found${NC}"; exit 1; }
HAS_JQ=false
command -v jq &> /dev/null && HAS_JQ=true || echo -e "${YELLOW}⚠ jq not found, output will be less formatted${NC}"

# Get stack region
REGION=$(aws cloudformation describe-stacks --stack-name "${STACK_NAME}" --query 'Stacks[0].StackId' --output text 2>/dev/null | cut -d: -f4)
[ -z "$REGION" ] && { echo -e "${RED}✗ Stack not found: ${STACK_NAME}${NC}"; exit 1; }
echo -e "${GREEN}✓ Stack found in ${REGION}${NC}\n"

# Validate CloudWatch Log Groups
echo -e "${BLUE}CloudWatch Log Groups${NC}"
LOG_GROUPS=$(aws logs describe-log-groups --region "${REGION}" --log-group-name-prefix "/aws/lambda/vvfgeofleet-agent" --query 'logGroups[*].[logGroupName,retentionInDays,kmsKeyId]' --output json)
LOG_COUNT=$(echo "$LOG_GROUPS" | jq '. | length')
check_resource "Lambda Log Groups" 3 "$LOG_COUNT"

[ "$HAS_JQ" = true ] && echo "$LOG_GROUPS" | jq -r '.[] | "  - \(.[0]): \(.[1] // "unlimited") days"'

API_LOG=$(aws logs describe-log-groups --region "${REGION}" --log-group-name-prefix "/aws/apigateway/vvfgeofleet-agent" --query 'logGroups[0].logGroupName' --output text 2>/dev/null)
[ "$API_LOG" != "None" ] && [ -n "$API_LOG" ] && echo -e "${GREEN}✓${NC} API Gateway log group found" && ((PASSED++)) || echo -e "${YELLOW}⚠${NC} API Gateway log group not found (normal if no requests yet)" && ((WARNINGS++))

echo ""

# Validate CloudWatch Dashboards
echo -e "${BLUE}CloudWatch Dashboards${NC}"
DASHBOARDS=$(aws cloudwatch list-dashboards --region "${REGION}" --query "DashboardEntries[?contains(DashboardName, 'VVFGeoFleet')].DashboardName" --output text)
DASH_COUNT=$(echo "$DASHBOARDS" | wc -w | tr -d ' ')
check_resource "Dashboards" 3 "$DASH_COUNT"
echo "$DASHBOARDS" | tr '\t' '\n' | sed 's/^/  - /'

echo ""

# Validate CloudWatch Alarms
echo -e "${BLUE}CloudWatch Alarms${NC}"
ALARMS=$(aws cloudwatch describe-alarms --region "${REGION}" --alarm-name-prefix "vvfgeofleet-agent" --query 'MetricAlarms[*].[AlarmName,StateValue]' --output json)
ALARM_COUNT=$(echo "$ALARMS" | jq '. | length')
check_resource "Alarms" 4 "$ALARM_COUNT"
[ "$HAS_JQ" = true ] && echo "$ALARMS" | jq -r '.[] | "  - \(.[0]): \(.[1])"'

echo ""

# Validate X-Ray Sampling Rule
echo -e "${BLUE}X-Ray Sampling${NC}"
SAMPLING=$(aws xray get-sampling-rules --region "${REGION}" --query "SamplingRuleRecords[?SamplingRule.RuleName=='vvfgeofleet-agent-${ENV}']" --output json)
if [ "$SAMPLING" != "[]" ] && [ -n "$SAMPLING" ]; then
    echo -e "${GREEN}✓${NC} X-Ray sampling rule: vvfgeofleet-agent-${ENV}"
    ((PASSED++))
    [ "$HAS_JQ" = true ] && {
        RATE=$(echo "$SAMPLING" | jq -r '.[0].SamplingRule.FixedRate')
        RES=$(echo "$SAMPLING" | jq -r '.[0].SamplingRule.ReservoirSize')
        echo "  - Fixed rate: ${RATE}, Reservoir: ${RES}"
    }
else
    echo -e "${RED}✗${NC} X-Ray sampling rule not found"
    ((FAILED++))
fi

echo ""

# Validate KMS Key
echo -e "${BLUE}KMS Encryption${NC}"
KMS_ARN=$(aws cloudformation describe-stacks --region "${REGION}" --stack-name "${STACK_NAME}" --query "Stacks[0].Outputs[?OutputKey=='LogsEncryptionKeyArn'].OutputValue" --output text)
if [ -n "$KMS_ARN" ] && [ "$KMS_ARN" != "None" ]; then
    echo -e "${GREEN}✓${NC} KMS encryption key configured"
    ((PASSED++))
    KEY_ID=$(echo "$KMS_ARN" | cut -d'/' -f2)
    KEY_STATE=$(aws kms describe-key --region "${REGION}" --key-id "${KEY_ID}" --query 'KeyMetadata.KeyState' --output text)
    echo "  - State: ${KEY_STATE}"
else
    echo -e "${RED}✗${NC} KMS key not found in stack outputs"
    ((FAILED++))
fi

echo ""

# Dashboard URLs
echo -e "${BLUE}Dashboard URLs${NC}"
URLS=$(aws cloudformation describe-stacks --region "${REGION}" --stack-name "${STACK_NAME}" --query "Stacks[0].Outputs[?contains(OutputKey, 'Dashboard')].{Name:OutputKey,URL:OutputValue}" --output json)
[ "$HAS_JQ" = true ] && echo "$URLS" | jq -r '.[] | "\n  \(.Name):\n  \(.URL)"' || echo "$URLS"

echo ""

# X-Ray Traces
echo -e "${BLUE}X-Ray Traces (last hour)${NC}"
END=$(date -u +%s)
START=$((END - 3600))
TRACES=$(aws xray get-trace-summaries --region "${REGION}" --start-time "${START}" --end-time "${END}" --query 'TraceSummaries[*].Id' --output text 2>/dev/null || echo "")
if [ -n "$TRACES" ]; then
    COUNT=$(echo "$TRACES" | wc -w | tr -d ' ')
    echo -e "${GREEN}✓${NC} Found ${COUNT} traces"
else
    echo -e "${YELLOW}⚠${NC} No traces found (normal if no requests yet)"
    ((WARNINGS++))
fi

print_summary

echo ""
echo -e "${BLUE}Next Steps:${NC}"
echo "- Send test requests to generate logs and traces"
echo "- Access dashboards via URLs above"
echo "- Use CloudWatch Logs Insights queries from CLOUDWATCH_QUICK_REFERENCE.md"

    fi
}

##############################################################################
# 1. Validate CloudWatch Log Groups
##############################################################################
echo -e "${BLUE}1. Checking CloudWatch Log Groups...${NC}"

LOG_GROUPS=$(aws logs describe-log-groups \
    --region "${REGION}" \
    --log-group-name-prefix "/aws/lambda/vvfgeofleet-agent" \
    --query 'logGroups[*].[logGroupName,retentionInDays,kmsKeyId]' \
    --output json)

LOG_GROUP_COUNT=$(echo "$LOG_GROUPS" | jq '. | length')

check_resource "Log Groups" 3 "$LOG_GROUP_COUNT"

# Check retention settings
if [ "$HAS_JQ" = true ]; then
    echo -e "\n  ${BLUE}Log Group Details:${NC}"
    echo "$LOG_GROUPS" | jq -r '.[] | "  - \(.[0]): \(.[1] // "unlimited") days, encrypted: \(if .[2] then "✓" else "✗" end)"'
fi

# Check API Gateway log group separately
API_GW_LOG_GROUP=$(aws logs describe-log-groups \
    --region "${REGION}" \
    --log-group-name-prefix "/aws/apigateway/vvfgeofleet-agent" \
    --query 'logGroups[0].[logGroupName,retentionInDays,kmsKeyId]' \
    --output json)

if [ "$API_GW_LOG_GROUP" != "null" ] && [ -n "$API_GW_LOG_GROUP" ]; then
    echo -e "${GREEN}✓ API Gateway Log Group found${NC}"
    if [ "$HAS_JQ" = true ]; then
        echo "$API_GW_LOG_GROUP" | jq -r '. | "  - \(.[0]): \(.[1] // "unlimited") days, encrypted: \(if .[2] then "✓" else "✗" end)"'
    fi
else
    echo -e "${YELLOW}⚠ API Gateway Log Group not found (may not be created until first API call)${NC}"
fi

echo ""

##############################################################################
# 2. Validate CloudWatch Dashboards
##############################################################################
echo -e "${BLUE}2. Checking CloudWatch Dashboards...${NC}"

DASHBOARDS=$(aws cloudwatch list-dashboards \
    --region "${REGION}" \
    --query "DashboardEntries[?contains(DashboardName, 'VVFGeoFleet')].[DashboardName]" \
    --output text)

DASHBOARD_COUNT=$(echo "$DASHBOARDS" | wc -l | tr -d ' ')

check_resource "Dashboards" 3 "$DASHBOARD_COUNT"

if [ -n "$DASHBOARDS" ]; then
    echo "$DASHBOARDS" | while read -r dashboard; do
        echo -e "  - ${dashboard}"
    done
fi

echo ""

##############################################################################
# 3. Validate CloudWatch Alarms
##############################################################################
echo -e "${BLUE}3. Checking CloudWatch Alarms...${NC}"

ALARMS=$(aws cloudwatch describe-alarms \
    --region "${REGION}" \
    --alarm-name-prefix "vvfgeofleet-agent" \
    --query 'MetricAlarms[*].[AlarmName,StateValue]' \
    --output json)

ALARM_COUNT=$(echo "$ALARMS" | jq '. | length')

check_resource "Alarms" 4 "$ALARM_COUNT"

if [ "$HAS_JQ" = true ]; then
    echo ""
    echo -e "  ${BLUE}Alarm Status:${NC}"
    echo "$ALARMS" | jq -r '.[] | "  - \(.[0]): \(.[1])"'
fi

echo ""

##############################################################################
# 4. Validate X-Ray Sampling Rule
##############################################################################
echo -e "${BLUE}4. Checking X-Ray Sampling Rule...${NC}"

SAMPLING_RULE=$(aws xray get-sampling-rules \
    --region "${REGION}" \
    --query "SamplingRuleRecords[?SamplingRule.RuleName=='vvfgeofleet-agent-${ENVIRONMENT}']" \
    --output json)

if [ "$SAMPLING_RULE" != "[]" ] && [ -n "$SAMPLING_RULE" ]; then
    echo -e "${GREEN}✓ X-Ray Sampling Rule found: vvfgeofleet-agent-${ENVIRONMENT}${NC}"
    
    if [ "$HAS_JQ" = true ]; then
        FIXED_RATE=$(echo "$SAMPLING_RULE" | jq -r '.[0].SamplingRule.FixedRate')
        RESERVOIR=$(echo "$SAMPLING_RULE" | jq -r '.[0].SamplingRule.ReservoirSize')
        echo -e "  - Fixed Rate: ${FIXED_RATE}"
        echo -e "  - Reservoir Size: ${RESERVOIR}"
    fi
else
    echo -e "${RED}✗ X-Ray Sampling Rule not found${NC}"
fi

echo ""

##############################################################################
# 5. Validate KMS Encryption Key
##############################################################################
echo -e "${BLUE}5. Checking KMS Encryption Key...${NC}"

KMS_KEY_ARN=$(aws cloudformation describe-stacks \
    --region "${REGION}" \
    --stack-name "${STACK_NAME}" \
    --query "Stacks[0].Outputs[?OutputKey=='LogsEncryptionKeyArn'].OutputValue" \
    --output text)

if [ -n "$KMS_KEY_ARN" ] && [ "$KMS_KEY_ARN" != "None" ]; then
    echo -e "${GREEN}✓ KMS Encryption Key found${NC}"
    echo -e "  - ARN: ${KMS_KEY_ARN}"
    
    # Check key status
    KEY_ID=$(echo "$KMS_KEY_ARN" | cut -d'/' -f2)
    KEY_STATE=$(aws kms describe-key \
        --region "${REGION}" \
        --key-id "${KEY_ID}" \
        --query 'KeyMetadata.KeyState' \
        --output text)
    
    echo -e "  - State: ${KEY_STATE}"
else
    echo -e "${RED}✗ KMS Encryption Key not found in stack outputs${NC}"
fi

echo ""

##############################################################################
# 6. Get Dashboard URLs
##############################################################################
echo -e "${BLUE}6. Getting Dashboard URLs...${NC}"

DASHBOARD_URLS=$(aws cloudformation describe-stacks \
    --region "${REGION}" \
    --stack-name "${STACK_NAME}" \
    --query "Stacks[0].Outputs[?contains(OutputKey, 'Dashboard')].{Name:OutputKey,URL:OutputValue}" \
    --output json)

if [ "$HAS_JQ" = true ]; then
    echo "$DASHBOARD_URLS" | jq -r '.[] | "\n  \(.Name):\n  \(.URL)"'
else
    echo "$DASHBOARD_URLS"
fi

echo ""

##############################################################################
# 7. Test X-Ray Tracing (if traces exist)
##############################################################################
echo -e "${BLUE}7. Checking for X-Ray Traces...${NC}"

# Get traces from the last hour
END_TIME=$(date -u +%s)
START_TIME=$((END_TIME - 3600))

TRACES=$(aws xray get-trace-summaries \
    --region "${REGION}" \
    --start-time "${START_TIME}" \
    --end-time "${END_TIME}" \
    --query 'TraceSummaries[*].[Id]' \
    --output text 2>/dev/null || echo "")

if [ -n "$TRACES" ]; then
    TRACE_COUNT=$(echo "$TRACES" | wc -l | tr -d ' ')
    echo -e "${GREEN}✓ Found ${TRACE_COUNT} traces in the last hour${NC}"
    echo -e "${YELLOW}  Note: Send test requests to generate more traces${NC}"
else
    echo -e "${YELLOW}⚠ No X-Ray traces found in the last hour${NC}"
    echo -e "${YELLOW}  This is normal if the system hasn't received requests yet.${NC}"
    echo -e "${YELLOW}  Send test requests to generate traces.${NC}"
fi

echo ""

##############################################################################
# Summary
##############################################################################
echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Validation Summary${NC}"
echo -e "${BLUE}========================================${NC}"

echo -e "\n${GREEN}Next Steps:${NC}"
echo "1. Send test requests to the API Gateway to generate logs and traces"
echo "2. Access dashboards using the URLs above"
echo "3. Check CloudWatch Logs Insights with queries from CLOUDWATCH_QUICK_REFERENCE.md"
echo "4. View X-Ray service map in the AWS Console"
echo "5. Configure alarm actions (SNS notifications) for operational alerts"

echo -e "\n${BLUE}References:${NC}"
echo "- Monitoring Guide: infrastructure/agentcore-wrapper/MONITORING_GUIDE.md"
echo "- Quick Reference: infrastructure/agentcore-wrapper/CLOUDWATCH_QUICK_REFERENCE.md"
echo "- Task Summary: infrastructure/agentcore-wrapper/TASK_1.7_SUMMARY.md"

echo ""
