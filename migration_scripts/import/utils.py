"""
Utility functions for the import script.
Handles database connections, validation, and batch operations.
"""

import json
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

# Import order respecting foreign key constraints
IMPORT_ORDER = [
    "bot",
    "environment",
    "suite",
    "evaluation_framework",
    "framework_feedback",
    "test",
    "baseline",
    "variant",
    "suite_run_schedule",
    "suite_run",
    "test_run",
    "variant_run",
    "evaluation",
    "sub_evaluation",
    "evaluation_record",
]

# Table column definitions for each table (for building INSERT statements)
TABLE_COLUMNS = {
    "bot": [
        "id",
        "name",
        "description",
        "interaction_type",
        "query_selector",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "environment": [
        "id",
        "name",
        "url",
        "auth_url",
        "html_guide",
        "interaction_type",
        "bot_id",
        "auth_replay_data",
        "status",
        "status_last_changed_at",
        "status_last_changed_by",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "suite": [
        "id",
        "name",
        "bot_id",
        "description",
        "status",
        "status_info",
        "default_success_criteria",
        "default_iteration_count",
        "default_variant_count",
        "default_variant_language_settings",
        "reporting_comparison_configuration",
        "reporting_comparison_suite_run_id",
        "reporting_comparison_environment_id",
        "reporting_performance_threshold_percent",
        "reporting_performance_threshold_seconds",
        "default_baselines_enabled",
        "policy_document",
        "idle_timeout_seconds",
        "total_timeout_seconds",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "test": [
        "id",
        "name",
        "suite_id",
        "success_criteria",
        "use_default_success_criteria",
        "iteration_count",
        "use_default_iteration_count",
        "variant_count",
        "use_default_variant_count",
        "full_run_enabled",
        "policy_snippet",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "baseline": [
        "id",
        "name",
        "html_blob",
        "cleaned_html",
        "language",
        "test_id",
        "conversation_json",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "variant": [
        "id",
        "test_id",
        "replay_json",
        "language",
        "interaction_type",
        "prompt_recording_id",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "suite_run": [
        "id",
        "name",
        "description",
        "initiation_type",
        "execution_environment",
        "suite_id",
        "environment_id",
        "status",
        "status_info",
        "pass_rate",
        "average_replayed_elapsed_seconds",
        "completed_at",
        "total_evaluations",
        "completed_evaluations",
        "concurrency_limit",
        "failure_categories",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "test_run": [
        "id",
        "environment_id",
        "test_id",
        "initiation_type",
        "suite_run_id",
        "status",
        "status_info",
        "pass_rate",
        "average_replayed_elapsed_seconds",
        "completed_at",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "variant_run": [
        "id",
        "test_run_id",
        "variant_id",
        "initiation_type",
        "status",
        "status_info",
        "pass_rate",
        "average_replayed_elapsed_seconds",
        "completed_at",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "evaluation": [
        "id",
        "variant_run_id",
        "html_blob",
        "cleaned_html",
        "replayed_elapsed_seconds",
        "initiation_type",
        "interaction_type",
        "evaluation_framework_id",
        "conversation_json",
        "status",
        "status_info",
        "pass_baseline_id",
        "completed_at",
        "replayed_elapsed_seconds_separated",
        "transcript_recording_id",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "sub_evaluation": ["id", "evaluation_id", "baseline_id", "status", "status_info", "problematic_snippets"],
    "suite_run_schedule": [
        "id",
        "suite_id",
        "environment_id",
        "schedule",
        "timezone",
        "last_run_at",
        "count_past_runs",
        "concurrency_limit",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "evaluation_framework": [
        "id",
        "active",
        "content",
        "steps",
        "suite_id",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "framework_feedback": [
        "id",
        "suite_id",
        "evaluation_status",
        "evaluation_status_info",
        "evaluation_id",
        "variant_run_id",
        "test_run_id",
        "user_comment",
        "framework_snippets",
        "created_by",
        "created_at",
        "last_updated_by",
        "last_updated_at",
    ],
    "evaluation_record": [
        "id",
        "evaluation_id",
        "variant_run_id",
        "test_run_id",
        "suite_run_id",
        "test_id",
        "variant_id",
        "suite_id",
        "environment_id",
        "bot_id",
        "evaluation_framework_id",
        "sub_evaluations",
        "initiation_type",
        "html_blob",
        "conversation_json",
        "status",
        "status_info",
        "pass_baseline_id",
        "completed_at",
        "replayed_elapsed_seconds",
        "replayed_elapsed_seconds_separated",
        "transcript_recording_id",
        "interaction_type",
        "created_at",
        "created_by",
        "last_updated_at",
        "last_updated_by",
        "language",
        "concurrency_limit",
        "execution_environment",
        "flagged_language_evaluation",
    ],
}


def parse_datetime(value: Any) -> Optional[datetime]:
    """Parse an ISO format datetime string to a datetime object."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    try:
        # Handle ISO format with Z suffix
        if isinstance(value, str):
            value = value.replace("Z", "+00:00")
            return datetime.fromisoformat(value)
    except (ValueError, TypeError):
        return None
    return None


def prepare_value_for_insert(value: Any, is_json_column: bool = False) -> Any:
    """Prepare a value for database insertion."""
    if value is None:
        return None

    # Handle datetime strings
    if isinstance(value, str) and ("T" in value or value.endswith("Z")):
        parsed = parse_datetime(value)
        if parsed:
            return parsed

    # Handle JSON columns
    if is_json_column and isinstance(value, (dict, list)):
        return json.dumps(value)

    return value


def read_jsonl_file(filepath: str) -> List[Dict[str, Any]]:
    """Read a JSONL file and return list of dictionaries."""
    rows = []
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            for line_num, line in enumerate(f, 1):
                line = line.strip()
                if line:
                    try:
                        rows.append(json.loads(line))
                    except json.JSONDecodeError as e:
                        print(f"  Warning: Invalid JSON at line {line_num}: {e}")
    except FileNotFoundError:
        pass  # File doesn't exist, return empty list
    return rows


def read_jsonl_streaming(filepath: str):
    """
    Stream rows from a JSONL file one at a time (memory efficient).
    Yields dictionaries for each valid JSON line.
    """
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        yield json.loads(line)
                    except json.JSONDecodeError:
                        continue  # Skip invalid lines
    except FileNotFoundError:
        return


def count_jsonl_lines(filepath: str) -> int:
    """
    Count the number of lines in a JSONL file efficiently.
    Uses a buffered read for performance on large files.
    """
    try:
        count = 0
        with open(filepath, "rb") as f:
            # Read in chunks for performance
            buf_size = 1024 * 1024  # 1MB buffer
            buf = f.read(buf_size)
            while buf:
                count += buf.count(b"\n")
                buf = f.read(buf_size)
        return count
    except FileNotFoundError:
        return 0


def read_manifest(input_dir: str) -> Optional[Dict[str, Any]]:
    """Read the manifest.json file from the input directory."""
    try:
        with open(f"{input_dir}/manifest.json", "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None
    except json.JSONDecodeError as e:
        print(f"Error reading manifest.json: {e}")
        return None


def check_existing_records(cursor, table_name: str, ids: List[str]) -> List[str]:
    """Check which IDs already exist in the target table."""
    if not ids:
        return []

    placeholders = ",".join(["%s"] * len(ids))
    query = f"SELECT id FROM {table_name} WHERE id IN ({placeholders})"
    cursor.execute(query, ids)
    return [row[0] for row in cursor.fetchall()]


def build_insert_query(table_name: str, columns: List[str]) -> str:
    """Build an INSERT query for a table."""
    cols = ", ".join(columns)
    placeholders = ", ".join(["%s"] * len(columns))
    return f"INSERT INTO {table_name} ({cols}) VALUES ({placeholders})"


def prompt_if_missing(value: Optional[str], prompt_text: str, default: Optional[str] = None) -> str:
    """Prompt user for input if value is not provided."""
    if value:
        return value

    if default:
        user_input = input(f"{prompt_text} [{default}]: ").strip()
        return user_input if user_input else default
    else:
        while True:
            user_input = input(f"{prompt_text}: ").strip()
            if user_input:
                return user_input
            print("This field is required. Please enter a value.")


def prompt_yes_no(prompt_text: str, default: bool = False) -> bool:
    """Prompt user for a yes/no response."""
    default_str = "Y/n" if default else "y/N"
    while True:
        response = input(f"{prompt_text} [{default_str}]: ").strip().lower()
        if not response:
            return default
        if response in ("y", "yes"):
            return True
        if response in ("n", "no"):
            return False
        print("Please enter 'y' or 'n'")


# JSON columns that need special handling
JSON_COLUMNS = {
    "bot": [],
    "environment": ["html_guide"],
    "suite": ["default_variant_language_settings", "failure_categories"],
    "suite_run": ["failure_categories"],
    "baseline": ["conversation_json"],
    "variant": ["replay_json"],
    "evaluation": ["conversation_json", "replayed_elapsed_seconds_separated"],
    "sub_evaluation": ["problematic_snippets"],
    "evaluation_framework": ["steps"],
    "framework_feedback": ["framework_snippets"],
    "evaluation_record": ["sub_evaluations", "conversation_json", "replayed_elapsed_seconds_separated"],
}
