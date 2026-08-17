#!/usr/bin/env python3
"""
Export script for migrating customer data from SaaS PostgreSQL to open-source format.

This script:
1. Connects to the source SaaS PostgreSQL database
2. Extracts data filtered by organization ID(s)
3. Transforms data to match the open-source schema
4. Exports to JSONL files for import into self-hosted instance

Usage:
    python export.py --db-url "postgresql://..." --org-ids "org_abc,org_def" --history full
    python export.py  # Interactive mode - prompts for missing values
"""

import argparse
import json
import os
import signal
import sys
from datetime import datetime
from typing import Dict, Iterator, List, Optional, Set

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    from rich.console import Console
    from rich.progress import (
        BarColumn,
        MofNCompleteColumn,
        Progress,
        SpinnerColumn,
        TaskProgressColumn,
        TextColumn,
        TimeElapsedColumn,
        TimeRemainingColumn,
    )
    from rich.table import Table
    from rich.panel import Panel
except ImportError:
    print("Missing dependencies. Please run: pip install -r requirements.txt")
    sys.exit(1)

from utils import (
    EXPORT_ORDER_CONFIG,
    EXPORT_ORDER_HISTORY,
    DateTimeEncoder,
    get_history_cutoff_date,
    prompt_choice,
    prompt_if_missing,
    row_to_dict,
    transform_row,
    write_jsonl_streaming,
    write_manifest,
)

# Batch size for chunking large IN queries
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
            _global_conn.close()
        except Exception:
            pass
    console.print("[yellow]Export cancelled.[/yellow]")
    sys.exit(1)


# Register signal handler for graceful Ctrl+C
signal.signal(signal.SIGINT, signal_handler)


def _row_to_json(row: Dict) -> str:
    """Convert a row dict to JSON string."""
    return json.dumps(row, cls=DateTimeEncoder, ensure_ascii=False)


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


def get_row_count(
    cursor,
    table_name: str,
    fk_column: str,
    fk_values: Set[str],
    date_filter: Optional[datetime] = None,
    date_column: str = "created_at",
) -> int:
    """Get the count of rows that will be exported (for progress bar)."""
    if not fk_values:
        return 0

    # For large ID sets, we batch the count queries too
    total_count = 0
    fk_list = list(fk_values)

    for i in range(0, len(fk_list), BATCH_SIZE):
        batch = fk_list[i : i + BATCH_SIZE]
        placeholders = ",".join(["%s"] * len(batch))
        query = f"SELECT COUNT(*) as cnt FROM {table_name} WHERE {fk_column} IN ({placeholders})"
        params = batch

        if date_filter:
            query += f" AND {date_column} >= %s"
            params = batch + [date_filter]

        cursor.execute(query, params)
        result = cursor.fetchone()
        total_count += result["cnt"]

    return total_count


def export_bots(cursor, org_ids: List[str], progress: Progress, task_id) -> List[Dict]:
    """Export bots filtered by organization IDs."""
    placeholders = ",".join(["%s"] * len(org_ids))

    # Get count first
    cursor.execute(f"SELECT COUNT(*) as cnt FROM bot WHERE organization_id IN ({placeholders})", org_ids)
    result = cursor.fetchone()
    total = result["cnt"]
    progress.update(task_id, total=total)

    # Fetch rows
    cursor.execute(f"SELECT * FROM bot WHERE organization_id IN ({placeholders})", org_ids)

    rows = []
    for row in cursor:
        transformed = transform_row("bot", dict(row))
        rows.append(transformed)
        progress.advance(task_id)

    return rows


def export_related_table_batched(
    conn,
    table_name: str,
    fk_column: str,
    fk_values: Set[str],
    progress: Progress,
    task_id,
    date_filter: Optional[datetime] = None,
    date_column: str = "created_at",
) -> Iterator[Dict]:
    """
    Export rows from a table filtered by foreign key values using batched queries.
    Uses server-side cursors to stream results and avoid memory/timeout issues.
    Yields rows one at a time for memory efficiency and streaming writes.
    """
    if not fk_values:
        progress.update(task_id, total=0, completed=0)
        return

    fk_list = list(fk_values)

    # Use a regular cursor for count query
    with conn.cursor(cursor_factory=RealDictCursor) as count_cursor:
        total_count = get_row_count(count_cursor, table_name, fk_column, fk_values, date_filter, date_column)
    progress.update(task_id, total=total_count)

    # Process in batches to avoid huge IN clauses
    for i in range(0, len(fk_list), BATCH_SIZE):
        batch = fk_list[i:i + BATCH_SIZE]
        placeholders = ",".join(["%s"] * len(batch))
        query = f"SELECT * FROM {table_name} WHERE {fk_column} IN ({placeholders})"
        params = list(batch)

        if date_filter:
            query += f" AND {date_column} >= %s"
            params.append(date_filter)

        # Use a named cursor (server-side) for streaming large results
        # This fetches rows in chunks of 2000 instead of all at once
        cursor_name = f"export_{table_name}_{i}"
        with conn.cursor(name=cursor_name, cursor_factory=RealDictCursor) as server_cursor:
            server_cursor.itersize = 2000  # Fetch 2000 rows at a time from server
            server_cursor.execute(query, params)

            for row in server_cursor:
                transformed = transform_row(table_name, dict(row))
                progress.advance(task_id)
                yield transformed


def run_export(db_url: str, org_ids: List[str], output_dir: str, history_option: str) -> None:
    """
    Main export function.

    Args:
        db_url: PostgreSQL connection URL
        org_ids: List of organization IDs to export
        output_dir: Directory to write export files
        history_option: 'none', '30', or 'full'
    """
    # Create output directory
    os.makedirs(output_dir, exist_ok=True)

    # Connect to database
    console.print("\n[bold blue]Connecting to database...[/bold blue]")
    conn = connect_to_database(db_url)
    cursor = conn.cursor(cursor_factory=RealDictCursor)

    # Track counts for manifest
    table_counts: Dict[str, int] = {}

    # Track IDs for cascading exports
    bot_ids: Set[str] = set()
    suite_ids: Set[str] = set()
    test_ids: Set[str] = set()
    variant_ids: Set[str] = set()
    suite_run_ids: Set[str] = set()
    test_run_ids: Set[str] = set()
    variant_run_ids: Set[str] = set()
    evaluation_ids: Set[str] = set()

    # Get history cutoff date
    history_cutoff = get_history_cutoff_date(history_option)
    include_history = history_option != "none"

    # Print export configuration
    console.print(
        Panel.fit(
            f"[bold]Organizations:[/bold] {', '.join(org_ids)}\n"
            f"[bold]History:[/bold] {history_option}"
            + (f" (since {history_cutoff.strftime('%Y-%m-%d')})" if history_cutoff and history_option == "30" else "")
            + "\n"
            f"[bold]Output:[/bold] {output_dir}",
            title="Export Configuration",
            border_style="blue",
        )
    )

    # Create progress display for all tables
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

        # ===================
        # EXPORT CONFIG TABLES
        # ===================

        # 1. Export bots
        task = progress.add_task("Exporting bots...", total=None)
        bots = export_bots(cursor, org_ids, progress, task)
        bot_ids = {b["id"] for b in bots}
        table_counts["bot"] = write_jsonl_streaming(f"{output_dir}/bot.jsonl", iter(bots))
        progress.update(task, description=f"[green]✓ Exported bots[/green]")

        if not bot_ids:
            console.print("\n[yellow]No bots found for the specified organization IDs.[/yellow]")
            cursor.close()
            conn.close()
            return

        # 2. Export environments
        task = progress.add_task("Exporting environments...", total=None)
        environments = list(export_related_table_batched(conn, "environment", "bot_id", bot_ids, progress, task))
        environment_ids = {e["id"] for e in environments}
        table_counts["environment"] = write_jsonl_streaming(f"{output_dir}/environment.jsonl", iter(environments))
        progress.update(task, description=f"[green]✓ Exported environments[/green]")

        # 3. Export suites
        task = progress.add_task("Exporting suites...", total=None)
        suites = list(export_related_table_batched(conn, "suite", "bot_id", bot_ids, progress, task))
        suite_ids = {s["id"] for s in suites}
        table_counts["suite"] = write_jsonl_streaming(f"{output_dir}/suite.jsonl", iter(suites))
        progress.update(task, description=f"[green]✓ Exported suites[/green]")

        # 4. Export evaluation frameworks
        task = progress.add_task("Exporting frameworks...", total=None)
        frameworks = list(
            export_related_table_batched(conn, "evaluation_framework", "suite_id", suite_ids, progress, task)
        )
        table_counts["evaluation_framework"] = write_jsonl_streaming(
            f"{output_dir}/evaluation_framework.jsonl", iter(frameworks)
        )
        progress.update(task, description=f"[green]✓ Exported frameworks[/green]")

        # 5. Export framework feedback
        task = progress.add_task("Exporting feedback...", total=None)
        feedback = list(
            export_related_table_batched(conn, "framework_feedback", "suite_id", suite_ids, progress, task)
        )
        table_counts["framework_feedback"] = write_jsonl_streaming(
            f"{output_dir}/framework_feedback.jsonl", iter(feedback)
        )
        progress.update(task, description=f"[green]✓ Exported feedback[/green]")

        # 6. Export tests
        task = progress.add_task("Exporting tests...", total=None)
        tests = list(export_related_table_batched(conn, "test", "suite_id", suite_ids, progress, task))
        test_ids = {t["id"] for t in tests}
        table_counts["test"] = write_jsonl_streaming(f"{output_dir}/test.jsonl", iter(tests))
        progress.update(task, description=f"[green]✓ Exported tests[/green]")

        # 7. Export baselines
        task = progress.add_task("Exporting baselines...", total=None)
        baselines = list(export_related_table_batched(conn, "baseline", "test_id", test_ids, progress, task))
        table_counts["baseline"] = write_jsonl_streaming(f"{output_dir}/baseline.jsonl", iter(baselines))
        progress.update(task, description=f"[green]✓ Exported baselines[/green]")

        # 8. Export variants
        task = progress.add_task("Exporting variants...", total=None)
        variants = list(export_related_table_batched(conn, "variant", "test_id", test_ids, progress, task))
        variant_ids = {v["id"] for v in variants}
        table_counts["variant"] = write_jsonl_streaming(f"{output_dir}/variant.jsonl", iter(variants))
        progress.update(task, description=f"[green]✓ Exported variants[/green]")

        # 9. Export suite run schedules
        task = progress.add_task("Exporting schedules...", total=None)
        schedules = list(
            export_related_table_batched(conn, "suite_run_schedule", "suite_id", suite_ids, progress, task)
        )
        table_counts["suite_run_schedule"] = write_jsonl_streaming(
            f"{output_dir}/suite_run_schedule.jsonl", iter(schedules)
        )
        progress.update(task, description=f"[green]✓ Exported schedules[/green]")

        # ===================
        # EXPORT HISTORY TABLES (conditional)
        # ===================

        if include_history:
            console.print("\n[bold cyan]--- Exporting history data ---[/bold cyan]\n")

            # 10. Export suite runs
            task = progress.add_task("Exporting suite runs...", total=None)
            suite_runs = list(
                export_related_table_batched(
                    conn,
                    "suite_run",
                    "suite_id",
                    suite_ids,
                    progress,
                    task,
                    date_filter=history_cutoff if history_option == "30" else None,
                )
            )
            suite_run_ids = {sr["id"] for sr in suite_runs}
            table_counts["suite_run"] = write_jsonl_streaming(f"{output_dir}/suite_run.jsonl", iter(suite_runs))
            progress.update(task, description=f"[green]✓ Exported suite runs[/green]")

            # 11. Export test runs
            task = progress.add_task("Exporting test runs...", total=None)
            test_runs = list(
                export_related_table_batched(
                    conn,
                    "test_run",
                    "test_id",
                    test_ids,
                    progress,
                    task,
                    date_filter=history_cutoff if history_option == "30" else None,
                )
            )
            test_run_ids = {tr["id"] for tr in test_runs}
            table_counts["test_run"] = write_jsonl_streaming(f"{output_dir}/test_run.jsonl", iter(test_runs))
            progress.update(task, description=f"[green]✓ Exported test runs[/green]")

            # 12. Export variant runs (streaming with filter)
            task = progress.add_task("Exporting variant runs...", total=None)

            # For variant runs, we need to filter by test_run_id after fetching
            # Stream directly to file while collecting IDs
            variant_runs_path = f"{output_dir}/variant_run.jsonl"
            variant_run_count = 0

            with open(variant_runs_path, "w", encoding="utf-8") as f:
                for vr in export_related_table_batched(
                    conn, "variant_run", "variant_id", variant_ids, progress, task
                ):
                    if vr["test_run_id"] in test_run_ids:
                        variant_run_ids.add(vr["id"])
                        f.write(_row_to_json(vr) + "\n")
                        variant_run_count += 1

            table_counts["variant_run"] = variant_run_count
            progress.update(task, description=f"[green]✓ Exported variant runs[/green]")

            # 13. Export evaluations (this is the slow one - stream directly to file)
            task = progress.add_task("Exporting evaluations...", total=None)

            evaluations_path = f"{output_dir}/evaluation.jsonl"
            evaluation_count = 0

            with open(evaluations_path, "w", encoding="utf-8") as f:
                for ev in export_related_table_batched(
                    conn, "evaluation", "variant_run_id", variant_run_ids, progress, task
                ):
                    evaluation_ids.add(ev["id"])
                    f.write(_row_to_json(ev) + "\n")
                    evaluation_count += 1

            table_counts["evaluation"] = evaluation_count
            progress.update(task, description=f"[green]✓ Exported evaluations[/green]")

            # 14. Export sub-evaluations (also potentially large)
            task = progress.add_task("Exporting sub-evaluations...", total=None)

            sub_evaluations_path = f"{output_dir}/sub_evaluation.jsonl"
            sub_eval_count = 0

            with open(sub_evaluations_path, "w", encoding="utf-8") as f:
                for se in export_related_table_batched(
                    conn, "sub_evaluation", "evaluation_id", evaluation_ids, progress, task
                ):
                    f.write(_row_to_json(se) + "\n")
                    sub_eval_count += 1

            table_counts["sub_evaluation"] = sub_eval_count
            progress.update(task, description=f"[green]✓ Exported sub-evaluations[/green]")

            # 15. Export evaluation records (analytics)
            task = progress.add_task("Exporting eval records...", total=None)
            eval_records = list(
                export_related_table_batched(
                    conn,
                    "evaluation_record",
                    "bot_id",
                    bot_ids,
                    progress,
                    task,
                    date_filter=history_cutoff if history_option == "30" else None,
                )
            )
            table_counts["evaluation_record"] = write_jsonl_streaming(
                f"{output_dir}/evaluation_record.jsonl", iter(eval_records)
            )
            progress.update(task, description=f"[green]✓ Exported eval records[/green]")
        else:
            # Create empty files for history tables
            for table in EXPORT_ORDER_HISTORY:
                table_counts[table] = 0
                write_jsonl_streaming(f"{output_dir}/{table}.jsonl", iter([]))

    # Write manifest
    console.print("\n[bold blue]Writing manifest...[/bold blue]")
    write_manifest(
        output_dir, org_ids, history_option, history_cutoff if history_option == "30" else None, table_counts
    )

    # Clean up
    cursor.close()
    conn.close()

    # Print summary table
    console.print()
    table = Table(title="Export Summary", show_header=True, header_style="bold cyan")
    table.add_column("Table", style="dim")
    table.add_column("Rows", justify="right", style="green")

    total_rows = 0
    for tbl, count in table_counts.items():
        if count > 0:
            table.add_row(tbl, f"{count:,}")
            total_rows += count

    table.add_section()
    table.add_row("[bold]Total[/bold]", f"[bold]{total_rows:,}[/bold]")

    console.print(table)

    console.print(
        Panel.fit(
            f"[bold green]✓ Export complete![/bold green]\n\n"
            f"Output directory: [cyan]{output_dir}[/cyan]\n\n"
            "[bold]Next steps:[/bold]\n"
            "1. Transfer the export directory to the target server\n"
            "2. Run the import script on the target server",
            border_style="green",
        )
    )


def main():
    parser = argparse.ArgumentParser(
        description="Export customer data from SaaS PostgreSQL for migration to self-hosted.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python export.py --db-url "postgresql://user:pass@host:5432/db" --org-ids "org_abc" --history full
  python export.py  # Interactive mode
        """,
    )
    parser.add_argument("--db-url", help="PostgreSQL connection URL (e.g., postgresql://user:pass@host:5432/dbname)")
    parser.add_argument("--org-ids", help="Comma-separated list of organization IDs to export")
    parser.add_argument(
        "--output-dir", default="./export_data", help="Output directory for exported files (default: ./export_data)"
    )
    parser.add_argument(
        "--history",
        choices=["none", "30", "full"],
        help="History export option: none (config only), 30 (last 30 days), full (all history)",
    )

    args = parser.parse_args()

    # Interactive prompts for missing values
    console.print(Panel.fit("[bold white]BOTTEST DATA EXPORT TOOL[/bold white]", border_style="blue"))

    db_url = prompt_if_missing(args.db_url, "Enter source database URL (postgresql://user:pass@host:5432/db)")

    org_ids_str = prompt_if_missing(args.org_ids, "Enter organization IDs to export (comma-separated)")
    org_ids = [oid.strip() for oid in org_ids_str.split(",") if oid.strip()]

    if not org_ids:
        console.print("[red]Error: At least one organization ID is required.[/red]")
        sys.exit(1)

    history_option = prompt_choice(args.history, "Select history option", ["none", "30", "full"], default="full")

    output_dir = prompt_if_missing(
        args.output_dir if args.output_dir != "./export_data" else None,
        "Enter output directory",
        default="./export_data",
    )

    # Run the export
    run_export(db_url, org_ids, output_dir, history_option)


if __name__ == "__main__":
    main()
