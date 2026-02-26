import urllib.request
import re

url = "https://www.deleadout.com/post/hier-is-em-dit-zijn-alle-rennersprogramma-s"
req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
try:
    with urllib.request.urlopen(req) as response:
        html = response.read().decode('utf-8')
        matches = set(re.findall(r'https://datawrapper\.dwcdn\.net/[a-zA-Z0-9]+/\d+/', html))
        with open('dw_urls.txt', 'w') as f:
            if matches:
                f.write('\n'.join(matches))
            else:
                f.write('No matches found.')
except Exception as e:
    with open('dw_urls.txt', 'w') as f:
        f.write(str(e))
