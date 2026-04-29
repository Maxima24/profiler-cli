import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import Table from 'cli-table3';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { apiGet, apiPost, apiDelete } from '../api';

export function registerProfilesCommands(program: Command) {
  const profiles = program.command('profiles').description('Manage profiles');

  // list
  profiles
    .command('list')
    .description('List profiles')
    .option('--gender <gender>', 'Filter by gender (male/female)')
    .option('--country <code>', 'Filter by country code (e.g. NG)')
    .option('--age-group <group>', 'Filter by age group')
    .option('--min-age <n>', 'Minimum age')
    .option('--max-age <n>', 'Maximum age')
    .option('--sort-by <field>', 'Sort field (age/created_at/gender_probability)')
    .option('--order <dir>', 'Sort direction (asc/desc)')
    .option('--page <n>', 'Page number', '1')
    .option('--limit <n>', 'Results per page', '10')
    .action(async (opts) => {
      const spinner = ora('Fetching profiles...').start();
      try {
        const params: Record<string, string> = { page: opts.page, limit: opts.limit };
        if (opts.gender) params.gender = opts.gender;
        if (opts.country) params.country_id = opts.country;
        if (opts.ageGroup) params.age_group = opts.ageGroup;
        if (opts.minAge) params.min_age = opts.minAge;
        if (opts.maxAge) params.max_age = opts.maxAge;
        if (opts.sortBy) params.sort_by = opts.sortBy;
        if (opts.order) params.order = opts.order;

        const data = await apiGet('/api/profiles', params);
        spinner.stop();
        printTable(data.data);
        console.log(chalk.gray(`\nPage ${data.page}/${data.total_pages} · ${data.total} total`));
        if (data.links?.next) console.log(chalk.gray(`Next: --page ${data.page + 1}`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
        process.exit(1);
      }
    });

  // get
  profiles
    .command('get <id>')
    .description('Get a profile by ID')
    .action(async (id) => {
      const spinner = ora('Fetching profile...').start();
      try {
        const data = await apiGet(`/api/profiles/${id}`);
        spinner.stop();
        printDetail(data.data);
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
        process.exit(1);
      }
    });

  // search
  profiles
    .command('search <query>')
    .description('Natural language search')
    .option('--page <n>', 'Page number', '1')
    .option('--limit <n>', 'Results per page', '10')
    .action(async (query, opts) => {
      const spinner = ora('Searching...').start();
      try {
        const data = await apiGet('/api/profiles/search', {
          q: query,
          page: opts.page,
          limit: opts.limit,
        });
        spinner.stop();
        if (data.status === 'error') {
          console.log(chalk.yellow(`⚠ ${data.message}`));
          return;
        }
        printTable(data.data);
        console.log(chalk.gray(`\n${data.total} results · Page ${data.page}/${data.total_pages}`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
        process.exit(1);
      }
    });

  // create
  profiles
    .command('create')
    .description('Create a profile (admin only)')
    .requiredOption('--name <name>', 'Profile name')
    .action(async (opts) => {
      const spinner = ora(`Creating profile for "${opts.name}"...`).start();
      try {
        const data = await apiPost('/api/profiles', { name: opts.name });
        spinner.succeed(chalk.green('Profile created'));
        printDetail(data.data);
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
        process.exit(1);
      }
    });

  // export
  profiles
    .command('export')
    .description('Export profiles as CSV')
    .requiredOption('--format <format>', 'Export format (csv)')
    .option('--gender <gender>', 'Filter by gender')
    .option('--country <code>', 'Filter by country code')
    .option('--age-group <group>', 'Filter by age group')
    .action(async (opts) => {
      if (opts.format !== 'csv') {
        console.error(chalk.red('Only --format csv is supported'));
        process.exit(1);
      }
      const spinner = ora('Exporting profiles...').start();
      try {
        const params: Record<string, string> = { format: 'csv' };
        if (opts.gender) params.gender = opts.gender;
        if (opts.country) params.country_id = opts.country;
        if (opts.ageGroup) params.age_group = opts.ageGroup;

        const result = await apiGet('/api/profiles/export', params);
        if (!result.__csv) {
          spinner.fail('Unexpected response');
          process.exit(1);
        }

        const disposition = result.headers.get('content-disposition') || '';
        const match = disposition.match(/filename="([^"]+)"/);
        const filename = match?.[1] || `profiles_${Date.now()}.csv`;
        const outputPath = join(process.cwd(), filename);
        writeFileSync(outputPath, result.data);
        spinner.succeed(chalk.green(`Exported to ${outputPath}`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
        process.exit(1);
      }
    });
}

function printTable(profiles: any[]) {
  if (!profiles?.length) {
    console.log(chalk.yellow('No profiles found.'));
    return;
  }
  const table = new Table({
    head: [
      chalk.cyan('Name'),
      chalk.cyan('Gender'),
      chalk.cyan('Age'),
      chalk.cyan('Age Group'),
      chalk.cyan('Country'),
      chalk.cyan('ID'),
    ],
    colWidths: [20, 10, 6, 12, 10, 38],
    style: { border: ['gray'] },
  });
  for (const p of profiles) {
    table.push([p.name, p.gender || '-', p.age ?? '-', p.age_group || '-', p.country_id || '-', chalk.gray(p.id)]);
  }
  console.log(table.toString());
}

function printDetail(p: any) {
  const table = new Table({ style: { border: ['gray'] } });
  table.push(
    [chalk.cyan('ID'), p.id],
    [chalk.cyan('Name'), p.name],
    [chalk.cyan('Gender'), `${p.gender || '-'} (${p.gender_probability ?? '-'})`],
    [chalk.cyan('Age'), `${p.age ?? '-'} (${p.age_group || '-'})`],
    [chalk.cyan('Country'), `${p.country_name || p.country_id || '-'} (${p.country_probability ?? '-'})`],
    [chalk.cyan('Created'), new Date(p.created_at).toLocaleString()],
  );
  console.log(table.toString());
}