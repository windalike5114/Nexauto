import argparse
import collections
import hashlib
import json
import pathlib
import re
import shutil

import openpyxl


def table(sheet):
    values = iter(sheet.values)
    headers = [str(value or '').strip() for value in next(values)]
    return [{'sheet': sheet.title, 'row': number, 'values': dict(zip(headers, row))}
            for number, row in enumerate(values, 2) if any(value is not None for value in row)]


def extract(path, output):
    content = path.read_bytes()
    name = re.sub(r'^\d+-', '', path.name)
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    vehicles = table(book['1_车型总目录'])
    details = table(book['2_拆开版'])
    scoped = [row for row in details if row['values'].get('产品类别') in ['Oil Filter', 'Air Filter']]
    makes = {row['values']['品牌'] for row in vehicles}
    if len(makes) != 1 or not makes.issubset({'TOYOTA', 'NISSAN'}):
        raise ValueError(f'Unexpected workbook make: {name}')
    make = next(iter(makes))
    sha256 = hashlib.sha256(content).hexdigest()
    (output / 'source').mkdir(exist_ok=True)
    shutil.copy2(path, output / 'source' / name)
    rows = [{'file': name, 'file_sha256': sha256, **row} for row in scoped]
    manifest = {'file': name, 'sha256': sha256, 'bytes': len(content), 'make': make,
                'source_code': f'RYCO_USER_{make}_V01_{sha256[:12].upper()}',
                'vehicle_rows': len(vehicles), 'detail_rows': len(details), 'scoped_rows': len(scoped),
                'category_counts': dict(collections.Counter(row['values'].get('产品类别') for row in details)),
                'models': dict(collections.Counter(row['values']['车型'] for row in vehicles)),
                'no_product_vehicle_rows': sum(not row['values'].get('本车产品数') for row in vehicles),
                'declared_provenance': [list(row) for row in book['3_统计说明'].values][:9]}
    book.close()
    return {'manifest': manifest, 'vehicles': [{'file': name, **row} for row in vehicles], 'rows': rows}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True)
    parser.add_argument('files', nargs='+')
    args = parser.parse_args()
    output = pathlib.Path(args.out)
    output.mkdir(parents=True, exist_ok=True)
    books = [extract(pathlib.Path(file), output) for file in args.files]
    (output / 'extracted-workbooks.json').write_text(json.dumps(books, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps([book['manifest'] for book in books], ensure_ascii=False))
