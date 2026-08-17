#!/usr/bin/env python3
"""
Import script for migrating customer data into self-hosted Bottest instance.

This script:
1. Reads JSONL files exported from the SaaS instance (directory or zip file)
2. Validates the data and checks for conflicts
3. Imports data into the target PostgreSQL database

Usage:
    python import_data.py --db-url "postgresql://..." --input-dir "./export_data"
    python import_data.py --db-url "postgresql://..." --input-zip "./export.zip"
    python import_data.py  # Interactive mode - prompts for missing values
"""

import argparse
import atexit
import os
import shutil
import signal
import sys
import tempfile
import zipfile
from typing import Any, Dict, List, Optional, Tuple

try:
    import psycopg2
    from psycopg2.extras import execute_batch
    from rich.console import Console
    from rich.progress import (
        BarColumn,
        MofNCompleteColumn,
        Progress,
        SpinnerColumn,
        TaskProgressColumn,
        TextColumn,
        TimeElapsedColumn,
    )
    from rich.table import Table
    from rich.panel import Panel
except ImportError:
    print("Missing dependencies. Please run: pip install -r requirements.txt")
    sys.exit(1)

from utils import (
    IMPORT_ORDER,
    JSON_COLUMNS,
    TABLE_COLUMNS,
    build_insert_query,
    check_existing_records,
    prepare_value_for_insert,
    prompt_if_missing,
    prompt_yes_no,
    read_jsonl_streaming,
    read_manifest,
    count_jsonl_lines,
)

# Batch size for inserts
BATCH_SIZE = 1000

# Initialize Rich console
console = Console()

# Global connection for cleanup on interrupt
_global_conn = None


def signal_handler(signum, frame):
    """Handle Ctrl+C gracefully."""
    console.print("\n[yellow]Interrupt received. Cleaning up...[/yellow]")
    if _global_conn:
        try:
            _global_conn.rollback()
            _global_conn.close()
        except Exception:
            pass
    console.print("[yellow]Import cancelled.[/yellow]")
    sys.exit(1)


# Register signal handler for graceful Ctrl+C
signal.signal(signal.SIGINT, signal_handler)

# Track temp directory for cleanup
_temp_dir: Optional[str] = None


def cleanup_temp_dir():
    """Clean up temporary directory on exit."""
    global _temp_dir
    if _temp_dir and os.path.exists(_temp_dir):
        try:
            shutil.rmtree(_temp_dir)
            console.print(f"[dim]Cleaned up temp directory[/dim]")
        except Exception:
            pass


# Register cleanup on exit
atexit.register(cleanup_temp_dir)


def extract_zip_file(zip_path: str) -> str:
    """
    Extract a zip file to a temporary directory.
    Returns the path to the extracted directory.
    """
    global _temp_dir
    
    if not os.path.exists(zip_path):
        console.print(f"[red]Error: Zip file not found:[/red] {zip_path}")
        sys.exit(1)
    
    if not zipfile.is_zipfile(zip_path):
        console.print(f"[red]Error: Not a valid zip file:[/red] {zip_path}")
        sys.exit(1)
    
    # Create temp directory
    _temp_dir = tempfile.mkdtemp(prefix="bottest_import_")
    
    console.print(f"[blue]Extracting zip file...[/blue]")
    
    with zipfile.ZipFile(zip_path, 'r') as zf:
        # Get total size for progress
        total_files = len(zf.namelist())
        
        for i, member in enumerate(zf.namelist(), 1):
            zf.extract(member, _temp_dir)
            if i % 5 == 0 or i == total_files:
                console.print(f"  Extracted {i}/{total_files} files", end="\r")
        
        console.print(f"  Extracted {total_files} files        ")
    
    # Check if files are in a subdirectory
    contents = os.listdir(_temp_dir)
    if len(contents) == 1 and os.path.isdir(os.path.join(_temp_dir, contents[0])):
        # Files are in a subdirectory, return that path
        return os.path.join(_temp_dir, contents[0])
    
    return _temp_dir


def connect_to_database(db_url: str):
    """Establish connection to PostgreSQL database."""
    global _global_conn
    try:
        conn = psycopg2.connect(db_url)
        _global_conn = conn
        return conn
    except psycopg2.Error as e:
        console.print(f"[red]Error connecting to database:[/red] {e}")
        sys.exit(1)


def verify_database_schema(cursor) -> bool:
    """Verify that the target database has the expected schema."""
    required_tables = ["bot", "environment", "suite", "test", "variant", "evaluation"]

    cursor.execute(
        """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    """
    )
    existing_tables = {row[0] for row in cursor.fetchall()}

    missing_tables = set(required_tables) - existing_tables
    if missing_tables:
        console.print(f"[red]Error: Missing required tables:[/red] {', '.join(missing_tables)}")
        console.print("Please run database migrations first: [cyan]cd backend && alembic upgrade head[/cyan]")
        return False

    return True


def prepare_row_for_insert(table_name: str, row: Dict[str, Any], columns: List[str]) -> Tuple[Any, ...]:
    """Prepare a row dictionary for database insertion."""
    json_cols = JSON_COLUMNS.get(table_name, [])
    values = []

    for col in columns:
        value = row.get(col)
        is_json = col in json_cols
        prepared = prepare_value_for_insert(value, is_json)
        values.append(prepared)

    return tuple(values)


def import_table_streaming(
    conn,
    cursor,
    table_name: str,
    input_dir: str,
    progress: Progress,
    task_id,
    skip_existing: bool = False,
) -> Tuple[int, int, int]:
    """
    Import a single table from JSONL file with streaming and progress.

    Returns: (imported_count, skipped_count, error_count)
    """
    filepath = f"{input_dir}/{table_name}.jsonl"

    if not os.path.exists(filepath):
        progress.update(task_id, total=0, completed=0)
        return 0, 0, 0

    # Get total count for progress bar
    total_rows = count_jsonl_lines(filepath)
    if total_rows == 0:
        progress.update(task_id, total=0, completed=0)
        return 0, 0, 0

    progress.update(task_id, total=total_rows)

    columns = TABLE_COLUMNS.get(table_name)
    if not columns:
        console.print(f"  [yellow]Warning: Unknown table schema for {table_name}, skipping[/yellow]")
        return 0, 0, total_rows

    # Check for existing records (batch check for efficiency)
    existing_ids = set()
    if skip_existing:
        # Read all IDs first for checking
        all_ids = []
        for row in read_jsonl_streaming(filepath):
            if row.get("id"):
                all_ids.append(row["id"])
        
        # Check in batches
        for i in range(0, len(all_ids), BATCH_SIZE):
            batch_ids = all_ids[i:i + BATCH_SIZE]
            existing_ids.update(check_existing_records(cursor, table_name, batch_ids))
        
        if existing_ids:
            console.print(f"  [dim]Found {len(existing_ids)} existing records (will skip)[/dim]")

    # Prepare insert query
    insert_query = build_insert_query(table_name, columns)

    # Process rows in batches with streaming
    imported = 0
    skipped = 0
    errors = 0
    batch = []

    for row in read_jsonl_streaming(filepath):
        row_id = row.get("id")

        # Skip existing records if requested
        if skip_existing and row_id in existing_ids:
            skipped += 1
            progress.advance(task_id)
            continue

        try:
            prepared = prepare_row_for_insert(table_name, row, columns)
            batch.append(prepared)

            if len(batch) >= BATCH_SIZE:
                execute_batch(cursor, insert_query, batch)
                conn.commit()
                imported += len(batch)
                batch = []

        except Exception as e:
            console.print(f"  [red]Error preparing row {row_id}:[/red] {e}")
            errors += 1

        progress.advance(task_id)

    # Insert remaining batch
    if batch:
        try:
            execute_batch(cursor, insert_query, batch)
            conn.commit()
            imported += len(batch)
        except Exception as e:
            console.print(f"  [red]Error inserting final batch:[/red] {e}")
            conn.rollback()
            errors += len(batch)

    return imported, skipped, errors


def run_import(db_url: str, input_dir: str, skip_existing: bool = False, dry_run: bool = False) -> None:
    """
    Main import function.

    Args:
        db_url: PostgreSQL connection URL
        input_dir: Directory containing JSONL export files
        skip_existing: If True, skip records that already exist
        dry_run: If True, validate but don't import
    """
    # Validate input directory
    if not os.path.isdir(input_dir):
        console.print(f"[red]Error: Input directory does not exist:[/red] {input_dir}")
        sys.exit(1)

    # Check for manifest
    manifest = read_manifest(input_dir)
    if manifest:
        console.print(Panel.fit(
            f"[bold]Exported at:[/bold] {manifest.get('exported_at', 'Unknown')}\n"
            f"[bold]Source orgs:[/bold] {', '.join(manifest.get('source_org_ids', []))}\n"
            f"[bold]History:[/bold] {manifest.get('history_option', 'Unknown')}",
            title="Export Manifest",
            border_style="blue"
        ))
        
        # Show table counts from manifest
        table_counts = manifest.get("table_counts", {})
        if table_counts:
            table = Table(title="Expected Row Counts", show_header=True, header_style="bold cyan")
            table.add_column("Table", style="dim")
            table.add_column("Rows", justify="right")
            for tbl, count in table_counts.items():
                if count > 0:
                    table.add_row(tbl, f"{count:,}")
            console.print(table)
    else:
        console.print("[yellow]Warning: No manifest.json found. Proceeding without validation.[/yellow]")

    # Connect to database
    console.print("\n[bold blue]Connecting to database...[/bold blue]")
    conn = connect_to_database(db_url)
    cursor = conn.cursor()

    # Verify schema
    console.print("[bold blue]Verifying database schema...[/bold blue]")
    if not verify_database_schema(cursor):
        cursor.close()
        conn.close()
        sys.exit(1)
    console.print("[green]Schema verified.[/green]\n")

    if dry_run:
        console.print(Panel.fit("[bold yellow]DRY RUN MODE[/bold yellow] - No data will be imported", border_style="yellow"))

    # Track results
    results: Dict[str, Dict[str, int]] = {}
    total_imported = 0
    total_skipped = 0
    total_errors = 0

    # Create progress display
    with Progress(
        SpinnerColumn(),
        TextColumn("[bold blue]{task.description}[/bold blue]"),
        BarColumn(bar_width=40),
        TaskProgressColumn(),
        MofNCompleteColumn(),
        TimeElapsedColumn(),
        console=console,
        expand=False,
    ) as progress:
        
        for table_name in IMPORT_ORDER:
            filepath = f"{input_dir}/{table_name}.jsonl"

            if not os.path.exists(filepath):
                continue

            # Count rows
            total_rows = count_jsonl_lines(filepath)
            if total_rows == 0:
                continue

            task = progress.add_task(f"Importing {table_name}...", total=total_rows)

            if dry_run:
                results[table_name] = {"imported": 0, "skipped": 0, "errors": 0, "total": total_rows}
                # Simulate progress for dry run
                for _ in range(total_rows):
                    progress.advance(task)
                progress.update(task, description=f"[cyan]~ {table_name} (dry run)[/cyan]")
                continue

            try:
                imported, skipped, errors = import_table_streaming(
                    conn, cursor, table_name, input_dir, progress, task, skip_existing
                )

                results[table_name] = {"imported": imported, "skipped": skipped, "errors": errors}

                total_imported += imported
                total_skipped += skipped
                total_errors += errors

                # Update task description with result
                if errors > 0:
                    progress.update(task, description=f"[yellow]! {table_name}[/yellow]")
                else:
                    progress.update(task, description=f"[green]✓ {table_name}[/green]")

            except Exception as e:
                console.print(f"  [red]Error importing {table_name}:[/red] {e}")
                conn.rollback()
                results[table_name] = {"imported": 0, "skipped": 0, "errors": total_rows}
                total_errors += total_rows
                progress.update(task, description=f"[red]✗ {table_name}[/red]")

    # Clean up
    cursor.close()
    conn.close()

    # Print summary table
    console.print()
    summary_table = Table(
        title="Import Summary" if not dry_run else "Dry Run Summary",
        show_header=True,
        header_style="bold cyan"
    )
    summary_table.add_column("Table", style="dim")
    summary_table.add_column("Imported", justify="right", style="green")
    summary_table.add_column("Skipped", justify="right", style="yellow")
    summary_table.add_column("Errors", justify="right", style="red")

    for table_name, counts in results.items():
        if any(counts.values()):
            if dry_run:
                summary_table.add_row(
                    table_name,
                    f"{counts.get('total', 0):,}",
                    "-",
                    "-"
                )
            else:
                summary_table.add_row(
                    table_name,
                    f"{counts['imported']:,}",
                    f"{counts['skipped']:,}" if counts['skipped'] > 0 else "-",
                    f"{counts['errors']:,}" if counts['errors'] > 0 else "-"
                )

    if not dry_run:
        summary_table.add_section()
        summary_table.add_row(
            "[bold]Total[/bold]",
            f"[bold]{total_imported:,}[/bold]",
            f"[bold]{total_skipped:,}[/bold]" if total_skipped > 0 else "-",
            f"[bold]{total_errors:,}[/bold]" if total_errors > 0 else "-"
        )

    console.print(summary_table)

    # Final status panel
    if dry_run:
        console.print(Panel.fit(
            "[bold cyan]Dry run complete![/bold cyan]\n\n"
            "Run without --dry-run to perform the actual import.",
            border_style="cyan"
        ))
    elif total_errors > 0:
        console.print(Panel.fit(
            f"[bold yellow]Import completed with {total_errors} errors[/bold yellow]\n\n"
            "You may want to review the data and re-run with --skip-existing flag.",
            border_style="yellow"
        ))
    else:
        console.print(Panel.fit(
            f"[bold green]✓ Import complete![/bold green]\n\n"
            f"Total rows imported: [cyan]{total_imported:,}[/cyan]\n\n"
            "[bold]Verification steps:[/bold]\n"
            "1. Check bot count: [dim]SELECT COUNT(*) FROM bot;[/dim]\n"
            "2. Check suite runs: [dim]SELECT COUNT(*) FROM suite_run;[/dim]\n"
            "3. Test the application to ensure data integrity",
            border_style="green"
        ))


def main():
    parser = argparse.ArgumentParser(
        description="Import customer data into self-hosted Bottest instance.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python import_data.py --db-url "postgresql://..." --input-dir "./export_data"
  python import_data.py --db-url "postgresql://..." --input-zip "./export.zip"
  python import_data.py --dry-run  # Validate without importing
  python import_data.py --skip-existing  # Skip records that already exist
        """,
    )
    parser.add_argument("--db-url", help="PostgreSQL connection URL (e.g., postgresql://user:pass@host:5432/dbname)")
    parser.add_argument("--input-dir", help="Directory containing exported JSONL files")
    parser.add_argument("--input-zip", help="Zip file containing exported JSONL files")
    parser.add_argument("--skip-existing", action="store_true", help="Skip records that already exist in the database")
    parser.add_argument("--dry-run", action="store_true", help="Validate data without actually importing")

    args = parser.parse_args()

    # Interactive prompts for missing values
    console.print(Panel.fit(
        "[bold white]BOTTEST DATA IMPORT TOOL[/bold white]",
        border_style="blue"
    ))

    db_url = prompt_if_missing(args.db_url, "Enter target database URL (postgresql://user:pass@host:5432/db)")

    # Handle input source - either zip file or directory
    input_dir = args.input_dir
    if args.input_zip:
        # Extract zip file to temp directory
        input_dir = extract_zip_file(args.input_zip)
        console.print(f"[green]Extracted to:[/green] {input_dir}")
    elif not input_dir:
        # Prompt for input - check if it's a zip or directory
        input_path = prompt_if_missing(None, "Enter input path (directory or .zip file)")
        if input_path.endswith('.zip'):
            input_dir = extract_zip_file(input_path)
            console.print(f"[green]Extracted to:[/green] {input_dir}")
        else:
            input_dir = input_path

    skip_existing = args.skip_existing
    if not args.skip_existing and not args.dry_run:
        skip_existing = prompt_yes_no("Skip existing records?", default=False)

    dry_run = args.dry_run
    if not args.dry_run:
        dry_run = prompt_yes_no("Run in dry-run mode (validate only)?", default=False)

    # Configuration summary
    console.print(Panel.fit(
        f"[bold]Target database:[/bold] {db_url[:50]}...\n"
        f"[bold]Input:[/bold] {input_dir}\n"
        f"[bold]Skip existing:[/bold] {skip_existing}\n"
        f"[bold]Dry run:[/bold] {dry_run}",
        title="Configuration",
        border_style="blue"
    ))

    if not prompt_yes_no("Proceed with import?", default=True):
        console.print("[yellow]Import cancelled.[/yellow]")
        sys.exit(0)

    # Run the import
    run_import(db_url, input_dir, skip_existing, dry_run)


if __name__ == "__main__":
    main()
