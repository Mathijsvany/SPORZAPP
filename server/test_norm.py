import re
import unicodedata
import json
import csv

def normalize_name(name):
    if not name: return ""
    # Python equivalent of: name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    name = name.strip().lower()
    name = unicodedata.normalize("NFD", name)
    name = re.sub(r'[\u0300-\u036f]', '', name)
    return name

def run():
    print(normalize_name('POGACAR Tadej'))
    print(normalize_name('POGAČAR Tadej'))
    
    # 1. read csv
    with open('historische_punten_mannen.csv', 'r', encoding='utf-8') as f:
        reader = csv.reader(f)
        for row in reader:
            if not row: continue
            if 'OGA' in row[0].upper():
                print("CSV row:", row)

run()
