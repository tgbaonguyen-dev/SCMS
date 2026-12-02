#!/usr/bin/env python3
"""
Upload official sports coaching PDF manuals to a Google Gemini File Search Store.

Usage:
    pip install -U google-genai
    export GEMINI_API_KEY="your-api-key"
    python3 backend/tools/upload_knowledge_to_gemini.py

Optional flags:
    --manifest path/to/manifest.json
    --store-name fileSearchStores/existing-store-id   (reuse an existing store)
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path

from google import genai


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Upload official sports PDFs to Gemini File Search.")
    parser.add_argument(
        "--manifest",
        default="docs/decisions/antigravity/knowledge-pdfs/manifest.json",
        help="Path to manifest.json listing the downloaded official PDFs.",
    )
    parser.add_argument(
        "--store-name",
        default="",
        help="Optional existing File Search Store name (e.g. fileSearchStores/...). Creates a new store if omitted.",
    )
    return parser.parse_args()


def main() -> None:
    if not os.environ.get("GEMINI_API_KEY"):
        print("ERROR: Missing GEMINI_API_KEY environment variable.", file=sys.stderr)
        print('Run: export GEMINI_API_KEY="AIza..."', file=sys.stderr)
        sys.exit(1)

    args = parse_args()
    manifest_path = Path(args.manifest).resolve()
    if not manifest_path.exists():
        print(f"ERROR: Manifest not found at {manifest_path}", file=sys.stderr)
        sys.exit(1)

    manifest_dir = manifest_path.parent
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    documents = data.get("documents", [])
    if not documents:
        print("ERROR: No documents listed in manifest.json", file=sys.stderr)
        sys.exit(1)

    client = genai.Client()

    if args.store_name:
        store_name = args.store_name.strip()
        print(f"Reusing File Search Store: {store_name}")
    else:
        print("Creating Gemini File Search Store (embedding_model = models/gemini-embedding-2)...")
        store = client.file_search_stores.create(
            config={
                "display_name": "kinetra-sports-manuals",
                "embedding_model": "models/gemini-embedding-2",
            }
        )
        store_name = store.name
        print(f"Created store: {store_name}")

    for idx, doc in enumerate(documents, start=1):
        pdf_path = manifest_dir / doc["file"]
        if not pdf_path.exists():
            print(f"  [SKIP] Missing file: {pdf_path}")
            continue

        sport_code = doc["sportCode"]
        title = doc["title"]
        org = doc["organization"]
        print(f"[{idx}/{len(documents)}] Uploading {doc['file']} (sport={sport_code})...")

        operation = client.file_search_stores.upload_to_file_search_store(
            file=str(pdf_path),
            file_search_store_name=store_name,
            config={
                "display_name": f"{title} ({org})",
                "custom_metadata": [
                    {"key": "sport", "string_value": sport_code},
                    {"key": "organization", "string_value": org},
                ],
            },
        )

        while not operation.done:
            time.sleep(3)
            operation = client.operations.get(operation)

        print(f"  [OK] Indexed: {title}")

    print("\n=== DONE! Save with dotnet user-secrets (recommended) ===")
    print('dotnet user-secrets set "Gemini:ApiKey" "<your-GEMINI_API_KEY>" --project backend/src/SCMS.Api')
    print(f'dotnet user-secrets set "Gemini:FileSearchStoreName" "{store_name}" --project backend/src/SCMS.Api')
    print("\nOr paste into backend/src/SCMS.Api/appsettings.Local.json:")
    print(json.dumps({
        "Gemini": {
            "ApiKey": "<paste-your-GEMINI_API_KEY-here>",
            "Model": "gemini-4-hydrogen",
            "FileSearchStoreName": store_name,
            "TimeoutSeconds": 60,
        }
    }, indent=2))


if __name__ == "__main__":
    main()
