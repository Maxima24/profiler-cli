markdown
# GitHub OAuth CLI Tool

A secure command-line interface tool for authenticating with GitHub OAuth using PKCE (Proof Key for Code Exchange) flow.

## Features

- 🔐 **PKCE Security**: Industry-standard OAuth flow for native/CLI applications
- 🍪 **Cookie-based Sessions**: Automatic session management with HTTP-only cookies
- 🔄 **Auto-refresh Tokens**: Seamless token refresh without user intervention
- 🚀 **Zero Config**: Simple authentication workflow with minimal setup

## Prerequisites

- Node.js 18+ or Go 1.21+ (depending on your implementation)
- GitHub OAuth App configured for CLI

## Installation

### From Source

```bash
git clone https://github.com/yourusername/cli-auth-tool.git
cd cli-auth-tool
npm install
npm run build
npm link
Global Install
bash
npm install -g @yourorg/cli-auth
Using npx
bash
npx @yourorg/cli-auth login
Configuration
Environment Variables
Create a .env file in your project root:

env
# GitHub OAuth Configuration
GITHUB_CLI_CLIENT_ID=your_client_id_here
GITHUB_CLI_CLIENT_SECRET=your_client_secret_here

# Backend API
BACKEND_URL=https://ideal-eureka-production.up.railway.app

# Optional: Custom redirect URI
REDIRECT_URI=http://localhost:8080/auth/github/cli
GitHub OAuth App Setup
Go to GitHub Settings → Developer settings → OAuth Apps

Click New OAuth App

Fill in the form:

Application name: Your CLI Tool Name

Homepage URL: https://github.com/yourusername/cli-tool

Authorization callback URL: https://ideal-eureka-production.up.railway.app/auth/github/cli

Click Register application

Copy the Client ID and generate a Client Secret

Usage
Basic Commands
bash
# Start authentication flow
cli auth login

# Check authentication status
cli auth me

# Refresh tokens
cli auth refresh

# Logout
cli auth logout
all in one copy and paster
markdown
# GitHub OAuth CLI Tool

A secure command-line interface tool for authenticating with GitHub OAuth using PKCE (Proof Key for Code Exchange) flow.

## Features

- 🔐 **PKCE Security**: Industry-standard OAuth flow for native/CLI applications
- 🍪 **Cookie-based Sessions**: Automatic session management with HTTP-only cookies
- 🔄 **Auto-refresh Tokens**: Seamless token refresh without user intervention
- 🚀 **Zero Config**: Simple authentication workflow with minimal setup

## Prerequisites

- Node.js 18+ or Go 1.21+ (depending on your implementation)
- GitHub OAuth App configured for CLI

## Installation

### From Source

```bash
git clone https://github.com/yourusername/cli-auth-tool.git
cd cli-auth-tool
npm install
npm run build
npm link
Global Install
bash
npm install -g @yourorg/cli-auth
Using npx
bash
npx @yourorg/cli-auth login
Configuration
Environment Variables
Create a .env file in your project root:

env
# GitHub OAuth Configuration
GITHUB_CLI_CLIENT_ID=your_client_id_here
GITHUB_CLI_CLIENT_SECRET=your_client_secret_here

# Backend API
BACKEND_URL=https://ideal-eureka-production.up.railway.app

# Optional: Custom redirect URI
REDIRECT_URI=http://localhost:8080/auth/github/cli
GitHub OAuth App Setup
Go to GitHub Settings → Developer settings → OAuth Apps

Click New OAuth App

Fill in the form:

Application name: Your CLI Tool Name

Homepage URL: https://github.com/yourusername/cli-tool

Authorization callback URL: https://ideal-eureka-production.up.railway.app/auth/github/cli

Click Register application

Copy the Client ID and generate a Client Secret

Usage
Basic Commands
bash
# Start authentication flow
cli auth login

# Check authentication status
cli auth me

# Refresh tokens
cli auth refresh

# Logout
cli auth logout
Authentication Flow
Login: Opens browser for GitHub authorization

Callback: Automatically handles the OAuth callback

Token Storage: Securely stores session tokens

API Access: Use authenticated requests to the backend

Example Workflow
bash
# First time setup
$ cli auth login
🔐 Opening browser for GitHub authorization...
✅ Authentication successful!
Welcome, username!

# Check your status
$ cli auth me
{
  "id": "123",
  "username": "githubuser",
  "email": "user@example.com",
  "role": "analyst"
}

# Make authenticated API calls
$ cli api get /profiles
{
  "profiles": [...]
}

# Logout when done
$ cli auth logout
👋 Goodbye! You have been logged out.
API Endpoints
Authentication Endpoints
Method	Endpoint	Description
POST	/auth/github/cli	Exchange PKCE code for tokens
POST	/auth/refresh	Refresh access token
GET	/auth/me	Get current user info
POST	/auth/logout	Invalidate session
Protected Endpoints
Method	Endpoint	Description
GET	/api/profiles	List user profiles
GET	/api/profiles/:id	Get specific profile
POST	/api/profiles	Create new profile
PUT	/api/profiles/:id	Update profile
DELETE	/api/profiles/:id	Delete profile
CLI Implementation Example
Node.js Implementation
javascript
#!/usr/bin/env node

import express from 'express';
import open from 'open';
import crypto from 'crypto';
import fetch from 'node-fetch';
import { program } from 'commander';

const API_URL = process.env.BACKEND_URL || 'https://ideal-eureka-production.up.railway.app';
let accessToken = null;
let refreshToken = null;

// Generate PKCE code verifier and challenge
function generatePKCE() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
  return { verifier, challenge };
}

// Start OAuth flow
async function startAuth() {
  const { verifier, challenge } = generatePKCE();
  const state = crypto.randomBytes(16).toString('hex');
  
  // Store PKCE verifier for callback
  global.codeVerifier = verifier;
  global.oauthState = state;
  
  // Start local callback server
  const app = express();
  const server = app.listen(8080);
  
  const authUrl = `https://github.com/login/oauth/authorize?` + 
    `client_id=${process.env.GITHUB_CLI_CLIENT_ID}&` +
    `redirect_uri=http://localhost:8080/callback&` +
    `scope=read:user user:email&` +
    `state=${state}&` +
    `code_challenge=${challenge}&` +
    `code_challenge_method=S256`;
  
  console.log('🔐 Opening browser for GitHub authorization...');
  await open(authUrl);
  
  // Handle callback
  app.get('/callback', async (req, res) => {
    const { code, state: returnedState } = req.query;
    
    if (returnedState !== global.oauthState) {
      res.send('❌ State mismatch. Possible CSRF attack.');
      server.close();
      return;
    }
    
    // Exchange code for tokens
    const response = await fetch(`${API_URL}/auth/github/cli`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: global.codeVerifier,
        redirect_uri: 'http://localhost:8080/callback',
        state: global.oauthState
      })
    });
    
    const data = await response.json();
    
    if (response.ok) {
      accessToken = data.access_token;
      refreshToken = data.refresh_token;
      
      // Save tokens
      saveTokens(accessToken, refreshToken);
      
      res.send(`
        <html>
          <body style="font-family: sans-serif; text-align: center; margin-top: 50px;">
            <h2>✅ Authentication Successful!</h2>
            <p>You can now close this window and return to the CLI.</p>
            <script>setTimeout(() => window.close(), 2000);</script>
          </body>
        </html>
      `);
      
      console.log('✅ Authentication successful!');
      server.close();
    } else {
      res.send(`❌ Authentication failed: ${data.message}`);
      console.error('❌ Authentication failed:', data.message);
      server.close();
    }
  });
  
  // Wait for callback
  await new Promise((resolve) => setTimeout(resolve, 300000)); // 5 minute timeout
}

// Save tokens to disk
function saveTokens(access, refresh) {
  const tokenPath = `${process.env.HOME}/.cli-auth-tokens.json`;
  require('fs').writeFileSync(tokenPath, JSON.stringify({
    access_token: access,
    refresh_token: refresh,
    timestamp: Date.now()
  }));
}

// Load tokens from disk
function loadTokens() {
  try {
    const tokenPath = `${process.env.HOME}/.cli-auth-tokens.json`;
    const data = require('fs').readFileSync(tokenPath, 'utf8');
    const tokens = JSON.parse(data);
    accessToken = tokens.access_token;
    refreshToken = tokens.refresh_token;
    return true;
  } catch {
    return false;
  }
}

// Refresh access token
async function refreshAccessToken() {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  
  if (response.ok) {
    const data = await response.json();
    accessToken = data.access_token;
    refreshToken = data.refresh_token;
    saveTokens(accessToken, refreshToken);
    return true;
  }
  return false;
}

// Make authenticated request
async function apiRequest(path, options = {}) {
  if (!accessToken && !loadTokens()) {
    console.log('🔐 Please login first: cli auth login');
    process.exit(1);
  }
  
  let response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...options.headers
    }
  });
  
  // If token expired, refresh and retry
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          ...options.headers
        }
      });
    } else {
      console.log('🔐 Session expired. Please login again: cli auth login');
      process.exit(1);
    }
  }
  
  return response.json();
}

// CLI Commands
program
  .name('cli')
  .description('GitHub OAuth CLI Tool')
  .version('1.0.0');

program
  .command('login')
  .description('Login with GitHub')
  .action(async () => {
    await startAuth();
  });

program
  .command('me')
  .description('Get current user info')
  .action(async () => {
    const user = await apiRequest('/auth/me');
    console.log(JSON.stringify(user, null, 2));
  });

program
  .command('logout')
  .description('Logout and clear session')
  .action(() => {
    const tokenPath = `${process.env.HOME}/.cli-auth-tokens.json`;
    require('fs').unlinkSync(tokenPath);
    console.log('👋 Successfully logged out!');
  });

program
  .command('refresh')
  .description('Refresh access token')
  .action(async () => {
    const success = await refreshAccessToken();
    if (success) {
      console.log('✅ Tokens refreshed successfully!');
    } else {
      console.log('❌ Failed to refresh tokens. Please login again.');
    }
  });

program.parse();
Go Implementation
go
