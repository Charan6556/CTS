"""Check local HTML assets, manifest paths, and repeated element IDs."""
import json
from html.parser import HTMLParser
from pathlib import Path
class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids=set()
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if 'id' in d:
            assert d['id'] not in self.ids,d['id']
            self.ids.add(d['id'])
        link=d.get('src') or d.get('href','')
        if link and not link.startswith(('https:', 'data:', '#')):
            name=link.split('?')[0].split('#')[0]
            assert Path(name).is_file(),name
for p in Path('.').glob('*.html'):
    Assets().feed(p.read_text())
m=json.loads(Path('manifest.json').read_text())
for name in [m['background']['service_worker'],m['action']['default_popup'],*m['icons'].values(),*m['content_scripts'][0]['js']]:
    assert Path(name).is_file(),name
print('Verified local page and manifest references')
