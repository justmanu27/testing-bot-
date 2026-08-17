# Bottest Data Import Tool

This script imports customer data into a self-hosted Bottest instance from exported JSONL files (directory or zip file).


## Pre-Import Checklist

Before running the import, ensure:

1. **Database schema is applied**: Run Alembic migrations on the target database
   ```bash
   cd backend
   alembic upgrade head
   ```

2. **Database is empty or you're okay with adding data**: The import will add new records. Use `--skip-existing` to avoid duplicates if re-running.

3. **Exported files are accessible**: The import script needs read access to the JSONL files or zip archive.

## Installation

```bash
cd migration_scripts/import
pip install -r requirements.txt
```

## Usage

### Interactive Mode

Run the script without arguments to be prompted for all required values:

```bash
python import_data.py
```

You will be prompted for:
1. **Database URL**: PostgreSQL connection string for the target database
2. **Input Path**: Path to the exported JSONL files (directory or `.zip` file)
3. **Skip Existing**: Whether to skip records that already exist
4. **Dry Run**: Whether to validate without actually importing

### Command Line Mode

Provide all arguments via command line flags for non-interactive use:

```bash
# From a directory
python import_data.py \
  --db-url "postgresql://user:password@localhost:5432/bottest" \
  --input-dir "./export_data"

# From a zip file
python import_data.py \
  --db-url "postgresql://user:password@localhost:5432/bottest" \
  --input-zip "./export_data.zip"
```

### Command Line Options

| Option | Description | Required |
|--------|-------------|----------|
| `--db-url` | PostgreSQL connection URL | Yes |
| `--input-dir` | Directory containing exported JSONL files | Yes* |
| `--input-zip` | Zip file containing exported JSONL files | Yes* |
| `--skip-existing` | Skip records that already exist in the database | No |
| `--dry-run` | Validate data without importing | No |

\* Either `--input-dir` or `--input-zip` is required (or provide interactively).

## Progress Display

The import script shows real-time progress with:
- Progress bars for each table being imported
- Row counts and percentages
- Elapsed time per table
- Summary table at completion

```
⠸ Importing evaluations... ████████████░░░░░░░░░░░░ 52% 29,432/56,789 0:01:23
```

## Import Modes

### Standard Import

Imports all data, fails if any records already exist:

```bash
python import_data.py --db-url "..." --input-dir "./export_data"
```

### Import from Zip File

Automatically extracts and imports from a zip archive:

```bash
python import_data.py --db-url "..." --input-zip "./export_data.zip"
```

The zip file will be extracted to a temporary directory that is automatically cleaned up when the import completes.

### Skip Existing Records

Useful for re-running imports or adding incremental data:

```bash
python import_data.py --db-url "..." --input-dir "./export_data" --skip-existing
```

### Dry Run (Validation Only)

Validate the data and check for issues without making any changes:

```bash
python import_data.py --db-url "..." --input-dir "./export_data" --dry-run
```

## Import Order

Tables are imported in the following order to respect foreign key constraints:

1. `bot`
2. `environment`
3. `suite`
4. `evaluation_framework`
5. `framework_feedback`
6. `test`
7. `baseline`
8. `variant`
9. `suite_run_schedule`
10. `suite_run`
11. `test_run`
12. `variant_run`
13. `evaluation`
14. `sub_evaluation`
15. `evaluation_record`

## What Gets Imported

| Table | Description |
|-------|-------------|
| `bot` | Bot configurations |
| `environment` | Environment settings (URLs, auth) |
| `suite` | Test suites and their settings |
| `test` | Individual tests within suites |
| `variant` | Test variants (prompts, languages) |
| `baseline` | Expected response baselines |
| `suite_run` | Historical suite run results |
| `test_run` | Historical test run results |
| `evaluation` | Individual evaluation results |
| `evaluation_record` | Denormalized analytics data |

## Troubleshooting

### Connection Errors

**Error**: `Error connecting to database: connection refused`

- Verify the database host and port
- Check if PostgreSQL is running
- Ensure the database exists

**Error**: `FATAL: database "bottest" does not exist`

- Create the database first: `createdb bottest`
- Or specify the correct database name in the URL

### Schema Errors

**Error**: `Missing required tables: bot, environment, ...`

- Run Alembic migrations first:
  ```bash
  cd backend
  alembic upgrade head
  ```

### Duplicate Key Errors

**Error**: `duplicate key value violates unique constraint`

- Records with the same ID already exist
- Use `--skip-existing` flag to skip duplicates
- Or clear the database and re-import

### Foreign Key Errors

**Error**: `insert or update on table "X" violates foreign key constraint`

- This usually indicates corrupted export data
- Verify the export completed successfully
- Check that all JSONL files are present

### Zip File Errors

**Error**: `Not a valid zip file`

- Verify the file is a valid zip archive
- Check for file corruption during transfer

### Cancelling an Import

Press `Ctrl+C` to gracefully cancel an import. The script will:
- Rollback any pending transactions
- Clean up temporary files (if using zip input)
- Exit cleanly

## Verification After Import

After a successful import, verify the data:

```sql
-- Check bot count
SELECT COUNT(*) FROM bot;

-- Check suites
SELECT COUNT(*) FROM suite;

-- Check evaluations
SELECT COUNT(*) FROM evaluation;

-- Verify relationships
SELECT b.name, COUNT(s.id) as suite_count
FROM bot b
LEFT JOIN suite s ON s.bot_id = b.id
GROUP BY b.id, b.name;
```

## Rollback

If you need to undo an import:

1. **Full rollback**: Drop and recreate the database, then run migrations
   ```bash
   dropdb bottest
   createdb bottest
   cd backend
   alembic upgrade head
   ```

2. **Partial rollback**: Delete specific records by ID
   ```sql
   -- Delete imported bots (cascades to related tables)
   DELETE FROM bot WHERE id IN ('bot_xxx', 'bot_yyy');
   ```

## Support

For issues or questions, please refer to the main project documentation or open an issue on GitHub.
