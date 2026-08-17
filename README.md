# BotTest – AI Chatbot Testing Platform

A testing platform designed to automate and evaluate AI chatbot conversations.  
The project records chatbot interactions, replays test scenarios, and evaluates chatbot responses against expected results.

## Project Overview

This project focuses on testing AI chatbots by creating reusable test scenarios and automatically checking whether the chatbot behaves as expected.

It includes:

- Chatbot test recording
- Test case creation and management
- Test replay
- Expected response (baseline) comparison
- AI-based response evaluation
- Pass/Fail test results
- Test suites and test runs
- Test execution reports and analytics

## My Work

I worked on understanding and testing the application's main workflow, including:

- Creating and organizing chatbot test cases
- Recording chatbot conversations
- Replaying recorded test scenarios
- Validating chatbot responses
- Checking expected vs actual results
- Verifying Pass/Fail evaluation
- Testing different test scenarios and variants
- Reviewing test execution results
- Identifying functional issues and unexpected behavior

## Main Features

### 1. Test Recording

User interactions with a chatbot can be recorded and saved as reusable test scenarios.

### 2. Test Replay

Recorded conversations can be replayed automatically to check whether the chatbot produces the expected behavior.

### 3. Test Suites

Related test cases can be grouped into suites and executed together.

### 4. Baselines

Expected chatbot responses are stored as baselines and used for comparison during testing.

### 5. Variants

Different versions of the same test scenario can be created to test variations in user input.

### 6. AI Evaluation

The chatbot's actual response is compared with the expected response using an LLM-based evaluation process.

The result is reported as:

- Pass
- Fail

### 7. Test Runs & Reports

The platform stores test execution results and provides information about individual test runs and suite runs.

## Technology Used

- Python
- FastAPI
- PostgreSQL
- Redis
- React
- Next.js
- TypeScript
- Chrome Extension
- Puppeteer
- Docker
- Selenium-style browser automation concepts
- LLM APIs
- Git & GitHub

## Project Structure

```text
bottest/
│
├── backend/              # FastAPI backend
├── frontend/             # Web dashboard
├── extension/            # Chrome extension
├── puppeteer/            # Automated browser execution
├── migration_scripts/    # Database migration scripts
├── branding/             # Project images and branding
│

├── .env.example
├── README.md
└── LICENSE
