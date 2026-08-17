"""
Utility functions for the export script.
Handles database connections, data transformations, and file operations.
"""

import json
from datetime import datetime, date
from typing import Any, Dict, List, Optional


# Tables that need multi-tenant fields removed
TABLES_WITH_ORG_ID = ["bot", "evaluation_record"]

# Tables with timestamp fields that need normalization
TABLES_WITH_TIMESTAMPS = [
    "bot",
    "environment",
    "suite",
    "suite_run",
    "test",
    "test_run",
    "baseline",
    "variant",
    "variant_run",
    "evaluation",
    "suite_run_schedule",
    "evaluation_framework",
    "framework_feedback",
    "evaluation_record",
]

# Fields to remove during transformation
FIELDS_TO_REMOVE = {
    "bot": ["organization_id", "user_id"],
    "environment": ["phone_number"],
    "evaluation_record": ["organization_id", "user_id"],
}

# Export order respecting foreign key constraints
EXPORT_ORDER_CONFIG = [
    "bot",
    "environment",
    "suite",
    "evaluation_framework",
    "framework_feedback",
    "test",
    "baseline",
    "variant",
    "suite_run_schedule",
]

EXPORT_ORDER_HISTORY = [
    "suite_run",
    "test_run",
    "variant_run",
    "evaluation",
    "sub_evaluation",
    "evaluation_record",
]


class DateTimeEncoder(json.JSONEncoder):
    """Custom JSON encoder for datetime objects."""

    def default(self, obj: Any) -> Any:
        if isinstance(obj, datetime):
            return obj.isoformat()
        if isinstance(obj, date):
            return obj.isoformat()
        return super().default(obj)


def transform_row(table_name: str, row: Dict[str, Any]) -> Dict[str, Any]:
    """
    Transform a row from the SaaS schema to the open-source schema.

    - Removes multi-tenant fields (organization_id, user_id)
    - Normalizes timestamp fields (created_by, last_updated_by -> 'system')
    - Removes deprecated fields (phone_number from environment)
    """
    transformed = dict(row)

    # Remove fields that don't exist in the new schema
    fields_to_remove = FIELDS_TO_REMOVE.get(table_name, [])
    for field in fields_to_remove:
        transformed.pop(field, None)

    # Normalize timestamp fields
    if table_name in TABLES_WITH_TIMESTAMPS:
        if "created_by" in transformed:
            transformed["created_by"] = "system"
        if "last_updated_by" in transformed:
            transformed["last_updated_by"] = "system"

    return transformed


def row_to_dict(cursor_description: List, row: tuple) -> Dict[str, Any]:
    """Convert a database row tuple to a dictionary using cursor description."""
    columns = [col[0] for col in cursor_description]
    return dict(zip(columns, row))


def write_jsonl(filepath: str, rows: List[Dict[str, Any]]) -> int:
    """
    Write rows to a JSONL file.
    Returns the number of rows written.
    """
    count = 0
    with open(filepath, "w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, cls=DateTimeEncoder, ensure_ascii=False) + "\n")
            count += 1
    return count


def write_jsonl_streaming(filepath: str, rows_iter) -> int:
    """
    Write rows to a JSONL file from an iterator (memory efficient).
    Returns the number of rows written.
    """
    count = 0
    with open(filepath, "w", encoding="utf-8") as f:
        for row in rows_iter:
            f.write(json.dumps(row, cls=DateTimeEncoder, ensure_ascii=False) + "\n")
            count += 1
    return count


def write_manifest(
    output_dir: str,
    org_ids: List[str],
    history_option: str,
    history_cutoff_date: Optional[datetime],
    table_counts: Dict[str, int],
) -> None:
    """Write the manifest.json file with export metadata."""
    manifest = {
        "version": "1.0",
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "source_org_ids": org_ids,
        "history_option": history_option,
        "history_cutoff_date": history_cutoff_date.isoformat() if history_cutoff_date else None,
        "table_counts": table_counts,
    }

    filepath = f"{output_dir}/manifest.json"
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)


def get_history_cutoff_date(history_option: str) -> Optional[datetime]:
    """
    Get the cutoff date for history based on the option.

    - 'none': No history (returns a future date to exclude all)
    - '30': Last 30 days
    - 'full': All history (returns None)
    """
    if history_option == "none":
        # Return a date far in the future to effectively exclude all history
        return datetime(9999, 12, 31)
    elif history_option == "30":
        from datetime import timedelta

        return datetime.utcnow() - timedelta(days=30)
    else:  # 'full'
        return None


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


def prompt_choice(value: Optional[str], prompt_text: str, choices: List[str], default: Optional[str] = None) -> str:
    """Prompt user to select from choices if value is not provided."""
    if value and value in choices:
        return value

    choices_str = "/".join(choices)
    while True:
        if default:
            user_input = input(f"{prompt_text} [{choices_str}] (default: {default}): ").strip()
            if not user_input:
                return default
        else:
            user_input = input(f"{prompt_text} [{choices_str}]: ").strip()

        if user_input in choices:
            return user_input
        print(f"Invalid choice. Please select one of: {choices_str}")
