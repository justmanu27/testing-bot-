# Bottest Data Export Tool

This script exports customer data from the original Bottest database for migration to a self-hosted instance.

## Installation

```bash
cd migration_scripts/export
pip install -r requirements.txt
```

## Usage

### Interactive Mode

Run the script without arguments to be prompted for all required values:

```bash
python export.py
```

You will be prompted for:
1. **Database URL**: PostgreSQL connection string (e.g., `postgresql://user:pass@host:5432/dbname`)
2. **Organization IDs**: Comma-separated list of organization IDs to export
3. **History Option**: How much historical run data to include
4. **Output Directory**: Where to save the exported files

### Command Line Mode

Provide all arguments via command line flags for non-interactive use:

```bash
python export.py \
  --db-url "postgresql://user:password@rds-host:5432/bottest" \
  --org-ids "org_abc123,org_def456" \
  --history full \
  --output-dir "./export_data"
```

### Command Line Options

| Option | Description | Required |
|--------|-------------|----------|
| `--db-url` | PostgreSQL connection URL | Yes |
| `--org-ids` | Comma-separated organization IDs | Yes |
| `--history` | History option: `none`, `30`, or `full` | Yes |
| `--output-dir` | Output directory (default: `./export_data`) | No |

## History Options

| Option | Description |
|--------|-------------|
| `none` | Export configuration only (bots, environments, suites, tests, variants, baselines). No run history. |
| `30` | Export configuration plus run history from the last 30 days. |
| `full` | Export all configuration and complete run history. |

## Output Format

The script exports data as JSON Lines (`.jsonl`) files, one per table:

```
export_data/
  manifest.json           # Export metadata
  bot.jsonl
  environment.jsonl
  suite.jsonl
  test.jsonl
  baseline.jsonl
  variant.jsonl
  evaluation_framework.jsonl
  framework_feedback.jsonl
  suite_run_schedule.jsonl
  suite_run.jsonl         # (if history enabled)
  test_run.jsonl
  variant_run.jsonl
  evaluation.jsonl
  sub_evaluation.jsonl
  evaluation_record.jsonl
```

### Manifest File

The `manifest.json` file contains metadata about the export:

```json
{
  "version": "1.0",
  "exported_at": "2026-01-29T12:00:00Z",
  "source_org_ids": ["org_abc123", "org_def456"],
  "history_option": "full",
  "history_cutoff_date": null,
  "table_counts": {
    "bot": 5,
    "environment": 12,
    "suite": 8
  }
}
```

## Data Transformations

During export, the following transformations are applied to convert from multi-tenant SaaS schema to single-tenant open-source schema:

1. **Removed Fields**:
   - `organization_id` and `user_id` from `bot` table
   - `organization_id` and `user_id` from `evaluation_record` table
   - `phone_number` from `environment` table

2. **Normalized Fields**:
   - `created_by` → `"system"`
   - `last_updated_by` → `"system"`

3. **Preserved Fields**:
   - All primary keys and foreign keys maintain their original values
   - All timestamps (`created_at`, `last_updated_at`) are preserved

## Troubleshooting

### Connection Errors

**Error**: `Error connecting to database: connection refused`

- Verify the database host and port are correct
- Check if your IP is allowed in the database security group
- Ensure the database is running

**Error**: `FATAL: password authentication failed`

- Verify username and password in the connection URL
- Check if the user has access to the specified database

### No Data Found

**Error**: `No bots found for the specified organization IDs`

- Verify the organization IDs are correct
- Check if the organizations have any bots in the database
- Query the database directly: `SELECT id FROM bot WHERE organization_id = 'your_org_id'`

### Large Exports

For organizations with large amounts of data:

1. Consider using `--history 30` instead of `full` for the initial migration
2. Run the export during off-peak hours
3. Ensure sufficient disk space in the output directory

## Next Steps

After export completes:

1. Transfer the export directory to the target server
2. Navigate to `migration_scripts/import/`
3. Run the import script: `python import_data.py`

## Support

For issues or questions, please refer to the main project documentation or open an issue on GitHub.
