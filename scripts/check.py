from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import re, subprocess, sys
root=Path(__file__).resolve().parents[1]
errors=[]
class Document(HTMLParser):
 def __init__(self): super().__init__(); self.refs=[]; self.ids=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if 'id' in a: self.ids.append(a['id'])
  for key in ('href','src'):
   if key in a: self.refs.append(a[key])
docs={}
for f in root.rglob('*.html'):
 d=Document();d.feed(f.read_text());docs[f]=d
 if len(set(d.ids))!=len(d.ids): errors.append(f'Duplicate IDs: {f.relative_to(root)}')
for f,d in docs.items():
 for ref in d.refs:
  u=urlsplit(ref)
  if u.scheme or u.netloc: continue
  target=(f.parent/unquote(u.path)).resolve() if u.path else f
  if not target.exists(): errors.append(f'{f.relative_to(root)}: missing {ref}')
  elif u.fragment and target in docs and u.fragment not in docs[target].ids: errors.append(f'{f.relative_to(root)}: missing anchor {ref}')
for f in root.rglob('*.js'):
 result=subprocess.run(['node','--check',str(f)],capture_output=True,text=True)
 if result.returncode: errors.append(result.stderr)
 for ref in re.findall(r'from\s+[\'\"]([^\'\"]+)',f.read_text()):
  if ref.startswith('.') and not (f.parent/ref).resolve().exists(): errors.append(f'Missing import: {f}: {ref}')
if errors:
 print('\n'.join(errors));sys.exit(1)
print(f'PASS: {len(docs)} HTML pages; local links, anchors, duplicate IDs, JavaScript syntax and imports.')
