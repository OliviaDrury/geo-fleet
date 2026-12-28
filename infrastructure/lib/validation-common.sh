#!/bin/bash
# Shared validation utilities for infrastructure scripts

# Color codes
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[1;33m'
readonly BLUE='\033[0;34m'
readonly NC='\033[0m'

# Counters
PASSED=0
FAILED=0
WARNINGS=0

check_exists() {
    local file="$1"
    local pattern="$2"
    local desc="$3"
    
    if grep -q "$pattern" "$file"; then
        echo -e "${GREEN}✓${NC} $desc"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗${NC} $desc"
        ((FAILED++))
        return 1
    fi
}

check_value() {
    local file="$1"
    local pattern="$2"
    local expected="$3"
    local desc="$4"
    
    if grep -E "$pattern" "$file" | grep -q "$expected"; then
        echo -e "${GREEN}✓${NC} $desc"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗${NC} $desc"
        ((FAILED++))
        return 1
    fi
}

check_warning() {
    local file="$1"
    local pattern="$2"
    local desc="$3"
    
    if grep -q "$pattern" "$file"; then
        echo -e "${GREEN}✓${NC} $desc"
        ((PASSED++))
    else
        echo -e "${YELLOW}⚠${NC} $desc (optional)"
        ((WARNINGS++))
    fi
}

check_file() {
    local path="$1"
    if [ -f "$path" ]; then
        echo -e "${GREEN}✓${NC} $path"
        ((PASSED++))
    else
        echo -e "${RED}✗${NC} $path - MISSING"
        ((FAILED++))
    fi
}

check_dir() {
    local path="$1"
    if [ -d "$path" ]; then
        echo -e "${GREEN}✓${NC} $path/"
        ((PASSED++))
    else
        echo -e "${RED}✗${NC} $path/ - MISSING"
        ((FAILED++))
    fi
}

check_resource() {
    local type="$1"
    local expected="$2"
    local actual="$3"
    
    if [ "$actual" -ge "$expected" ]; then
        echo -e "${GREEN}✓${NC} ${type}: ${actual} found (expected ≥ ${expected})"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗${NC} ${type}: ${actual} found (expected ≥ ${expected})"
        ((FAILED++))
        return 1
    fi
}

print_summary() {
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}Summary${NC}"
    echo -e "${BLUE}========================================${NC}"
    echo ""
    echo -e "${GREEN}Passed:${NC} $PASSED"
    [ $FAILED -gt 0 ] && echo -e "${RED}Failed:${NC} $FAILED"
    [ $WARNINGS -gt 0 ] && echo -e "${YELLOW}Warnings:${NC} $WARNINGS"
    echo ""
    
    if [ $FAILED -gt 0 ]; then
        echo -e "${RED}VALIDATION FAILED${NC}"
        return 1
    else
        echo -e "${GREEN}VALIDATION PASSED${NC}"
        return 0
    fi
}
