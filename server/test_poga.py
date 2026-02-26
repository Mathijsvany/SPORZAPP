import csv
import json

def get_poga():
    with open('historische_punten_mannen.csv', 'r', encoding='utf-8') as f:
        reader = csv.reader(f)
        for row in reader:
            if row and 'OGA' in row[0].upper():
                print(f"HIST: {row[0]} -> {row}")
                
    with open('rennersprogramma.csv', 'r', encoding='utf-8') as f:
        reader = csv.reader(f)
        for row in reader:
            if row and 'OGA' in row[0].upper():
                print(f"PROG: {row[0]} -> {row[1]}M, Races: {row[25]}")
                
    with open('pcs_data.json', 'r', encoding='utf-8') as f:
        data = json.load(f)
        for k in data['2026'].keys():
            if 'OGA' in k.upper():
                print(f"PCS: {k} -> {data['2026'][k]}")

if __name__ == '__main__':
    get_poga()
