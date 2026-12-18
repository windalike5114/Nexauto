"""Extract supplied Partmaster workbooks without executing archived scripts."""

import argparse
import collections
import hashlib
import io
import json
import pathlib
import re
import zipfile

import openpyxl


def decoded_name(info):
    if info.flag_bits & 0x800:
        return info.filename
    try:
        return info.filename.encode("cp437").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return info.filename


def save(root, name, data):
    (root / name).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def batch_date(name):
    match = re.search(r"(\d{2})-(\d{2})-(\d{4})", name)
    return "-".join(reversed(match.groups())) if match else ""


def workbook_kind(name):
    match = re.search(r"-(0[1-7])_", pathlib.PurePosixPath(name).name)
    if match:
        return match.group(1)
    return "vehicles" if "车型总表" in name else None


def read_table(archive, info):
    workbook = openpyxl.load_workbook(io.BytesIO(archive.read(info)), read_only=True, data_only=True)
    tables = []
    for sheet in workbook:
        if sheet.title == "说明":
            continue
        values = iter(sheet.values)
        headers = [str(value or "").strip() for value in next(values, [])]
        rows = []
        for number, values_row in enumerate(values, 2):
            if not any(value is not None and str(value).strip() for value in values_row):
                continue
            row = dict(zip(headers, values_row))
            rows.append({"sheet": sheet.title, "row": number, "values": row})
        tables.append({"sheet": sheet.title, "headers": headers, "rows": rows})
    workbook.close()
    return tables


def raw_records(archive, entries):
    records = []
    for info, name in entries:
        if not name.endswith(".json"):
            continue
        document = json.loads(archive.read(info))
        if not isinstance(document, dict) or not isinstance(document.get("results"), list):
            continue
        for number, result in enumerate(document["results"], 1):
            vehicle = {key: value for key, value in result.items() if key not in ("items", "parts")}
            items = []
            for item_number, item in enumerate(result.get("items", []), 1):
                fields = ("SKU", "Partno", "Partid", "Subcat", "Brand", "ManufacturerCode",
                          "SubCatDescription", "Footnote", "LongFootnote", "Grade", "PCQ",
                          "Unverified", "PartDescription", "Description", "Description2", "LineType")
                items.append({"item_number": item_number, **{key: item.get(key) for key in fields}})
            records.append({"file": name, "record": number, "document_brand": document.get("brand"),
                            "vehicle": vehicle, "items": items})
    return records


def inventory(archive, entries):
    books = []
    for info, name in entries:
        if not name.endswith(".xlsx"):
            continue
        kind = workbook_kind(name)
        if not kind:
            continue
        brand = re.search(r"按品牌-(.+?)-\d{2}-\d{2}-\d{4}/", name)
        if not brand or "剩33品牌" in brand.group(1):
            continue
        version = re.search(r"V(\d+)", name)
        books.append({"file": name, "brand": brand.group(1), "kind": kind,
                      "date": batch_date(name), "version": int(version.group(1)) if version else 0,
                      "sha256": hashlib.sha256(archive.read(info)).hexdigest(), "info": info})
    return books


def extract(archive_path, output):
    output.mkdir(parents=True, exist_ok=True)
    archive = zipfile.ZipFile(archive_path)
    entries = [(info, decoded_name(info)) for info in archive.infolist()
               if not info.is_dir() and not info.filename.startswith("__MACOSX/")]
    books = inventory(archive, entries)
    chosen = {}
    for book in books:
        key = (book["brand"], book["kind"])
        if key not in chosen or (book["date"], book["version"]) > (chosen[key]["date"], chosen[key]["version"]):
            chosen[key] = book
    rows, vehicles = [], []
    for book in chosen.values():
        target = vehicles if book["kind"] == "vehicles" else rows
        for table in read_table(archive, book["info"]):
            target.extend({"file": book["file"], "batch_date": book["date"], "brand_key": book["brand"],
                           "kind": book["kind"], **row} for row in table["rows"])
    raw = raw_records(archive, entries)
    selected = {book["file"] for book in chosen.values()}
    manifest = [{key: value for key, value in book.items() if key != "info"} |
                {"selected": book["file"] in selected} for book in books]
    save(output, "source-rows.json", rows)
    save(output, "source-vehicles.json", vehicles)
    save(output, "source-raw.json", raw)
    save(output, "source-manifest.json", manifest)
    summary = {"archive_sha256": hashlib.sha256(archive_path.read_bytes()).hexdigest(),
               "archive_files": len(entries), "xlsx_files": sum(name.endswith(".xlsx") for _, name in entries),
               "selected_workbooks": len(chosen), "brands": len({book["brand"] for book in chosen.values()}),
               "data_rows": len(rows), "vehicle_rows": len(vehicles), "raw_vehicle_records": len(raw),
               "rows_by_kind": dict(collections.Counter(row["kind"] for row in rows))}
    save(output, "source-summary.json", summary)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    arguments = parser.parse_args()
    extract(arguments.archive, arguments.output)
