#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { loginCommand } from './commands/login';
import { registerProfilesCommands } from './commands/profiles';
import { loadCredentials, clearCredentials } from './credentials';
import { apiGet } from './api';

const program = new Command();

program
  .name('insighta')
  .description('Insighta Labs+ CLI')
  .version('1.0.0');

// login
program
  .command('login')
  .description('Log in with GitHub')
  .action(loginCommand);

// logout
program
  .command('logout')
  .description('Log out')
  .action(async () => {
    const creds = loadCredentials();
    if (!creds) {
      console.log(chalk.yellow('Not logged in.'));
      return;
    }
    const spinner = ora('Logging out...').start();
    try {
      await fetch(`${process.env.INSIGHTA_API_URL || 'http://localhost:8080'}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: creds.refresh_token }),
      });
    } catch { }
    clearCredentials();
    spinner.succeed(chalk.green('Logged out successfully'));
  });

// whoami
program
  .command('whoami')
  .description('Show current user')
  .action(async () => {
    const creds = loadCredentials();
    if (!creds?.access_token) {
      console.log(chalk.yellow('Not logged in. Run: insighta login'));
      return;
    }
    const spinner = ora('Fetching user...').start();
    try {
      const data = await apiGet('/auth/me');
      spinner.stop();
      console.log(chalk.bold(`@${data.data.username}`));
      console.log(chalk.gray(`Email:  ${data.data.email || 'N/A'}`));
      console.log(chalk.gray(`Role:   `) + chalk.yellow(data.data.role));
      console.log(chalk.gray(`Last login: ${new Date(data.data.last_login_at).toLocaleString()}`));
    } catch (err: any) {
      spinner.fail(chalk.red(err.message));
    }
  });

registerProfilesCommands(program);

program.parse(process.argv);